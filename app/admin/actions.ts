'use server';
// Actions du back-office. Chaque action commence par requireAdmin() (session Supabase + table admins),
// puis passe par asAdmin() : la RLS de Supabase s'applique à chaque requête.
import { redirect } from 'next/navigation';
import { revalidatePath } from 'next/cache';
import { requireAdmin, type Admin } from '@/lib/admin/session';
import { asAdmin } from '@/lib/admin/db';
import { getSettings, setSetting, addEvent, assignedPartners, candidates, scheduleFollowups, deleteLeadData, type Row } from '@/lib/admin/data';
import { sendLogged, resendStatus, type Exec } from '@/lib/admin/mailer';
import { miseEnRelation, informerClient, demandeDocuments, refusCandidature, libre, TEMPLATES } from '@/lib/admin/templates';
import { STATUTS, STATUT_LABEL, DOC_TYPES, DOC_DUREE_MOIS, COMMISSION_LABEL, OPTIONS, FORMULES, parseDepts } from '@/lib/admin/model';
import type { Mail } from '@/lib/lead/emails';

/* ── Outils ──────────────────────────────────────────────────────── */
const s = (fd: FormData, k: string) => String(fd.get(k) ?? '').trim();
const n = (fd: FormData, k: string) => { const v = s(fd, k).replace(/\s/g, '').replace(',', '.'); return v === '' || isNaN(Number(v)) ? null : Number(v); };
const d = (fd: FormData, k: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s(fd, k)) ? s(fd, k) : null);
const list = (fd: FormData, k: string, allowed: string[]) => fd.getAll(k).map(String).filter((x) => allowed.includes(x));
const uuid = (v: string) => (/^[0-9a-f-]{36}$/i.test(v) ? v : null);
// « _ » change à chaque action : la page se recharge entièrement (champs à jour, message affiché)
const back = (path: string, msg: string, err = false): never => redirect(`${path}${path.includes('?') ? '&' : '?'}${err ? 'err' : 'ok'}=${encodeURIComponent(msg)}&_=${Date.now().toString(36)}`);
const execFor = (a: Admin): Exec => (fn) => asAdmin(a.claims, fn);
const who = (a: Admin) => a.email || 'admin';
/** Refus de la base (règles des documents, migration 5) : message lisible, sinon l'erreur remonte. */
const ruleMsg = (e: unknown): string => {
  const m = String((e as { message?: string })?.message || '');
  if ((e as { code?: string })?.code === '23514' && /^(Activation impossible|Document non vérifiable)/.test(m)) return m;
  throw e;
};
const pname = (p: Row) => p.nom_commercial || p.raison_sociale;
const asTest = (m: Mail, to: string): Mail => ({ ...m, to, subject: '[TEST] ' + m.subject });

/* ── Leads ───────────────────────────────────────────────────────── */
export async function setStatut(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id')), statut = s(fd, 'statut');
  if (!id || !(STATUTS as readonly string[]).includes(statut)) back('/admin/leads', 'Statut inconnu.', true);
  const choisi = uuid(s(fd, 'partenaire_choisi')), formule = Object.keys(FORMULES).includes(s(fd, 'formule')) ? s(fd, 'formule') : null;
  await asAdmin(a.claims, async (tx) => {
    const [old] = await tx`select statut from public.leads where id = ${id}`;
    await tx`update public.leads set statut = ${statut}, rappel_le = ${statut === 'a_rappeler' ? d(fd, 'rappel_le') : null},
      partenaire_choisi = ${statut === 'gagne' ? choisi : null}, formule = ${formule} where id = ${id}`;
    if (old && old.statut !== statut) await addEvent(tx, { lead_id: id, type: 'statut', message: `Statut : ${STATUT_LABEL[old.statut as never]} → ${STATUT_LABEL[statut as never]}${statut === 'a_rappeler' && d(fd, 'rappel_le') ? ` (rappel le ${d(fd, 'rappel_le')})` : ''}`, auteur: who(a) });
  });
  back(`/admin/leads/${id}`, 'Lead mis à jour.');
}

export async function addNote(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id')), note = s(fd, 'note').slice(0, 4000);
  if (!id || !note) back(`/admin/leads/${id}`, 'Note vide.', true);
  const kind = s(fd, 'kind');
  const ref = kind === 'partner' ? { partner_id: id } : kind === 'app' ? { application_id: id } : { lead_id: id };
  await asAdmin(a.claims, (tx) => addEvent(tx, { ...ref, type: 'note', message: note, auteur: who(a) }));
  const path = kind === 'partner' ? `/admin/partenaires/${id}` : kind === 'app' ? `/admin/candidatures/${id}` : `/admin/leads/${id}`;
  back(path, 'Note ajoutée.');
}

export async function assignPartners(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id'));
  const ids = fd.getAll('partner').map(String).map(uuid).filter(Boolean) as string[];
  if (!id) back('/admin/leads', 'Lead introuvable.', true);
  const added = await asAdmin(a.claims, async (tx) => {
    const cur = await tx`select count(*)::int as c from public.lead_partners where lead_id = ${id}`;
    const room = Math.max(0, 5 - (cur[0].c as number));
    const ok = (await tx`select id, raison_sociale, nom_commercial from public.partners p where actif and id = any(${ids}::uuid[]) and not exists (select 1 from public.documents d where d.partner_id = p.id and d.verifie and d.valide_jusqu < public.jour_paris())`).slice(0, room);
    for (const p of ok) await tx`insert into public.lead_partners (lead_id, partner_id) values (${id}, ${p.id}) on conflict do nothing`;
    if (ok.length) await addEvent(tx, { lead_id: id, type: 'attribution', message: `Attribué à : ${ok.map(pname).join(', ')}`, auteur: who(a) });
    return ok.length;
  });
  back(`/admin/leads/${id}`, added ? `${added} partenaire${added > 1 ? 's' : ''} attribué${added > 1 ? 's' : ''}.` : 'Aucun partenaire ajouté (5 au maximum, partenaires actifs seulement).', !added);
}

export async function removeAssignment(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id')), lp = uuid(s(fd, 'lp'));
  await asAdmin(a.claims, async (tx) => {
    const [r] = await tx`delete from public.lead_partners where id = ${lp} and lead_id = ${id} and envoye_at is null returning partner_id`;
    if (r) await addEvent(tx, { lead_id: id, type: 'attribution', message: 'Partenaire retiré de l\'attribution', auteur: who(a) });
  });
  back(`/admin/leads/${id}`, 'Attribution mise à jour.');
}

/** Après une transmission : statut Transmis (si le lead n'est pas plus avancé) et relances programmées. */
async function markTransmitted(a: Admin, l: Row, message: string) {
  await asAdmin(a.claims, async (tx) => {
    await tx`update public.leads set statut = 'transmis' where id = ${l.id} and statut in ('nouveau', 'a_rappeler')`;
    await addEvent(tx, { lead_id: l.id, type: 'envoi', message, auteur: who(a) });
    await scheduleFollowups(tx, l);
  });
}

export async function sendRelation(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id')), test = s(fd, 'mode') === 'test', path = `/admin/leads/${id}`;
  const { l, ps, st } = await asAdmin(a.claims, async (tx) => ({
    l: (await tx`select * from public.leads where id = ${id}`)[0], ps: (await assignedPartners(tx, id as string)).filter((p) => p.actif), st: await getSettings(tx),
  }));
  if (!l) back('/admin/leads', 'Lead introuvable.', true);
  if (!ps.length) back(path, 'Attribuez d\'abord au moins un partenaire actif.', true);
  const exec = execFor(a);
  if (test) {
    const o = await sendLogged(exec, 'test', asTest(miseEnRelation(l, ps[0], st.conditions_commission), st.email_admin), { lead_id: id });
    back(`${path}?apercu=relation`, o.ok ? `Test envoyé à ${st.email_admin} (exemple : ${pname(ps[0])}).` : o.error, !o.ok);
  }
  const sent: string[] = [], dup: string[] = [], errs: string[] = [];
  for (const p of ps) {
    if (!p.email) { errs.push(`${pname(p)} : pas d'e-mail`); continue; }
    const o = await sendLogged(exec, 'mise_en_relation', miseEnRelation(l, p, st.conditions_commission), { lead_id: id, partner_id: p.partner_id }, `relation:${id}:${p.partner_id}`);
    if (o.ok) { sent.push(pname(p)); await exec((db) => db`update public.lead_partners set envoye_at = now() where id = ${p.id}`); }
    else if (o.duplicate) dup.push(pname(p)); else errs.push(`${pname(p)} : ${o.error}`);
  }
  if (sent.length) await markTransmitted(a, l, `Mise en relation envoyée à : ${sent.join(', ')}`);
  const msg = [sent.length && `Envoyé à ${sent.join(', ')}.`, dup.length && `Déjà envoyé (rien renvoyé) : ${dup.join(', ')}.`, errs.length && `Échec : ${errs.join(' ; ')}.`].filter(Boolean).join(' ');
  back(path, msg || 'Rien à envoyer.', !sent.length);
}

export async function sendClient(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id')), test = s(fd, 'mode') === 'test', path = `/admin/leads/${id}`;
  const { l, ps, st } = await asAdmin(a.claims, async (tx) => ({
    l: (await tx`select * from public.leads where id = ${id}`)[0], ps: (await assignedPartners(tx, id as string)).filter((p) => p.actif), st: await getSettings(tx),
  }));
  if (!l) back('/admin/leads', 'Lead introuvable.', true);
  if (!ps.length) back(path, 'Attribuez d\'abord au moins un partenaire actif.', true);
  const exec = execFor(a), m = informerClient(l, ps);
  if (test) { const o = await sendLogged(exec, 'test', asTest(m, st.email_admin), { lead_id: id }); back(`${path}?apercu=client`, o.ok ? `Test envoyé à ${st.email_admin}.` : o.error, !o.ok); }
  const o = await sendLogged(exec, 'informer_client', m, { lead_id: id }, `client:${id}`);
  if (o.ok) await markTransmitted(a, l, `Client informé (${ps.map(pname).join(', ')})`);
  back(path, o.ok ? `E-mail envoyé à ${l.email}.` : o.error, !o.ok);
}

export async function saveCommission(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id')), lp = uuid(s(fd, 'lp')), statut = s(fd, 'commission_statut');
  if (!Object.keys(COMMISSION_LABEL).includes(statut)) back(`/admin/leads/${id}`, 'Statut de commission inconnu.', true);
  await asAdmin(a.claims, async (tx) => {
    const [p] = await tx`select p.commission_taux from public.lead_partners lp join public.partners p on p.id = lp.partner_id where lp.id = ${lp}`;
    const ht = n(fd, 'montant_ht'), com = n(fd, 'commission') ?? (ht != null && p ? Math.round(ht * Number(p.commission_taux)) / 100 : null);
    await tx`update public.lead_partners set montant_ht = ${ht}, commission = ${com}, commission_statut = ${statut} where id = ${lp} and lead_id = ${id}`;
    await addEvent(tx, { lead_id: id, type: 'commission', message: `Commission : ${ht ?? '—'} € HT, ${com ?? '—'} € dus, ${COMMISSION_LABEL[statut]}`, auteur: who(a) });
  });
  back(`/admin/leads/${id}`, 'Commission enregistrée.');
}

export async function deleteLead(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id'));
  if (s(fd, 'confirm') !== 'SUPPRIMER') back(`/admin/leads/${id}`, 'Tapez SUPPRIMER pour confirmer la suppression.', true);
  await asAdmin(a.claims, (tx) => deleteLeadData(tx, id as string));
  back('/admin/leads', 'Lead supprimé définitivement (RGPD).');
}

export async function closeAlert(fd: FormData) {
  const a = await requireAdmin();
  await asAdmin(a.claims, (tx) => tx`update public.alerts set traitee = true where id = ${uuid(s(fd, 'alert'))}`);
  back(s(fd, 'back') || '/admin', 'Alerte traitée.');
}

/* ── E-mail libre depuis une fiche ───────────────────────────────── */
export async function sendFree(fd: FormData) {
  const a = await requireAdmin();
  const kind = s(fd, 'kind'), id = uuid(s(fd, 'id')), test = s(fd, 'mode') === 'test';
  const path = kind === 'partner' ? `/admin/partenaires/${id}` : kind === 'app' ? `/admin/candidatures/${id}` : `/admin/leads/${id}`;
  const to = s(fd, 'to'), subject = s(fd, 'subject').slice(0, 200), message = s(fd, 'message').slice(0, 10000);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) || !subject || !message) back(path, 'Destinataire, objet et message sont obligatoires.', true);
  const st = await asAdmin(a.claims, (tx) => getSettings(tx));
  const refs = kind === 'partner' ? { partner_id: id } : kind === 'app' ? { application_id: id } : { lead_id: id };
  const m = libre(to, subject, message);
  const o = await sendLogged(execFor(a), test ? 'test' : 'libre', test ? asTest(m, st.email_admin) : m, refs, test ? null : `libre:${id}:${s(fd, 'nonce') || Date.now()}`);
  if (o.ok && !test) await asAdmin(a.claims, (tx) => addEvent(tx, { ...refs, type: 'email', message: `E-mail envoyé à ${to} : « ${subject} »`, auteur: who(a) }));
  back(path, o.ok ? (test ? `Test envoyé à ${st.email_admin}.` : `E-mail envoyé à ${to}.`) : o.error, !o.ok);
}

/* ── Partenaires ─────────────────────────────────────────────────── */
function partnerFields(fd: FormData) {
  const siren = s(fd, 'siren').replace(/\s/g, '');
  return {
    raison_sociale: s(fd, 'raison_sociale'), nom_commercial: s(fd, 'nom_commercial') || null,
    siren: /^\d{9}$/.test(siren) ? siren : null, registre_numero: s(fd, 'registre_numero') || null,
    contact_nom: s(fd, 'contact_nom') || null, telephone: s(fd, 'telephone') || null, whatsapp: s(fd, 'whatsapp') || null, email: s(fd, 'email').toLowerCase() || null,
    dep_depart: parseDepts(s(fd, 'dep_depart')), dep_arrivee: parseDepts(s(fd, 'dep_arrivee')),
    formules: list(fd, 'formules', Object.keys(FORMULES)), options: list(fd, 'options', Object.keys(OPTIONS)),
    volume_max: n(fd, 'volume_max'),
  };
}

export async function savePartner(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id'));
  // « actif » ne se change pas ici : boutons Activer / Mettre en pause (setPartnerActif), contrôlés par la base
  const f = { ...partnerFields(fd),
    logo_path: s(fd, 'logo_path') || null, logo_echelle: n(fd, 'logo_echelle') ?? 1,
    logo_accord: fd.get('logo_accord') === 'on', logo_accord_date: d(fd, 'logo_accord_date'), commission_taux: n(fd, 'commission_taux') ?? 10,
    notes: s(fd, 'notes') || null, ordre: n(fd, 'ordre') ?? 100 };
  if (!f.raison_sociale) back(id ? `/admin/partenaires/${id}` : '/admin/partenaires/nouveau', 'La raison sociale est obligatoire.', true);
  if (s(fd, 'siren') && !f.siren) back(id ? `/admin/partenaires/${id}` : '/admin/partenaires/nouveau', 'Le SIREN fait 9 chiffres.', true);
  const pid = await asAdmin(a.claims, async (tx) => {
    if (id) {
      await tx`update public.partners set ${tx(f as Row)} where id = ${id}`;
      return id;
    }
    const [r] = await tx`insert into public.partners ${tx(f as Row)} returning id`;
    await addEvent(tx, { partner_id: r.id, type: 'creation', message: 'Fiche partenaire créée', auteur: who(a) });
    return r.id as string;
  });
  back(`/admin/partenaires/${pid}`, 'Fiche enregistrée.');
}

export async function saveDocs(fd: FormData) {
  const a = await requireAdmin();
  const kind = s(fd, 'kind'), id = uuid(s(fd, 'id'));
  const col = kind === 'app' ? 'application_id' : 'partner_id';
  const path = kind === 'app' ? `/admin/candidatures/${id}` : `/admin/partenaires/${id}`;
  let err = '';
  await asAdmin(a.claims, async (tx) => {
    for (const t of DOC_TYPES) {
      const verifie = fd.get(`${t}_verifie`) === 'on';
      const v: Row = { recu: verifie || fd.get(`${t}_recu`) === 'on', recu_le: d(fd, `${t}_recu_le`), date_document: d(fd, `${t}_date`), verifie };
      // Kbis et URSSAF : validité calculée par la base à partir de la date du document
      if (!DOC_DUREE_MOIS[t]) v.valide_jusqu = d(fd, `${t}_valide`);
      const ex = await tx`select id, recu_le from public.documents where ${tx(col)} = ${id} and type = ${t}`;
      if (v.recu && !v.recu_le) v.recu_le = ex[0]?.recu_le || new Date().toISOString().slice(0, 10);
      if (!v.recu_le) delete v.recu_le;
      if (ex.length) await tx`update public.documents set ${tx(v)} where id = ${ex[0].id}`;
      else if (v.recu || v.valide_jusqu || v.date_document) await tx`insert into public.documents ${tx({ ...v, type: t, [col]: id } as Row)}`;
    }
    if (kind !== 'app') await addEvent(tx, { partner_id: id, type: 'documents', message: 'Documents mis à jour', auteur: who(a) });
  }).catch((e) => { err = ruleMsg(e); });
  if (err) back(path, err + ' Rien n\'a été enregistré.', true);
  back(path, 'Documents enregistrés.');
}

/** Activer (dossier complet exigé par la base) ou mettre en pause un partenaire. */
export async function setPartnerActif(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id')), on = s(fd, 'actif') === '1';
  const path = `/admin/partenaires/${id}`;
  let err = '';
  await asAdmin(a.claims, async (tx) => {
    const [p] = await tx`select actif from public.partners where id = ${id}`;
    if (!p || p.actif === on) return;
    await tx`update public.partners set actif = ${on}, pause_motif = ${on ? null : 'Mis en pause par ' + who(a)}, pause_le = ${on ? null : new Date().toISOString()} where id = ${id}`;
    await addEvent(tx, { partner_id: id, type: 'statut', message: on ? 'Partenaire activé (5 documents vérifiés)' : 'Partenaire mis en pause', auteur: who(a) });
  }).catch((e) => { err = ruleMsg(e); });
  if (err) back(path, err, true);
  back(path, on ? 'Partenaire activé : il peut recevoir des demandes.' : 'Partenaire mis en pause : il ne reçoit plus de demandes.');
}

/* ── Candidatures ────────────────────────────────────────────────── */
export async function saveApp(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id'));
  await asAdmin(a.claims, (tx) => tx`update public.applications set ${tx({ ...partnerFields(fd), notes: s(fd, 'notes') || null } as Row)} where id = ${id}`);
  back(`/admin/candidatures/${id}`, 'Candidature enregistrée.');
}

export async function requestDocs(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id')), relance = s(fd, 'relance') === '1', test = s(fd, 'mode') === 'test', path = `/admin/candidatures/${id}`;
  const { app, docs, st } = await asAdmin(a.claims, async (tx) => ({
    app: (await tx`select * from public.applications where id = ${id}`)[0], docs: await tx`select * from public.documents where application_id = ${id}`, st: await getSettings(tx),
  }));
  if (!app) back('/admin/candidatures', 'Candidature introuvable.', true);
  const m = demandeDocuments(app, docs, relance);
  if (test) { const o = await sendLogged(execFor(a), 'test', asTest(m, st.email_admin), { application_id: id }); back(`${path}?apercu=documents`, o.ok ? `Test envoyé à ${st.email_admin}.` : o.error, !o.ok); }
  const day = new Date().toISOString().slice(0, 10);
  const o = await sendLogged(execFor(a), relance ? 'relance_documents' : 'demande_documents', m, { application_id: id }, relance ? `docs-relance:${id}:${day}` : `docs:${id}`);
  if (o.ok) await asAdmin(a.claims, async (tx) => {
    if (relance) await tx`update public.applications set relance_at = now() where id = ${id}`;
    else await tx`update public.applications set documents_demandes_at = now(), statut = case when statut = 'a_verifier' then 'documents_demandes' else statut end where id = ${id}`;
    await addEvent(tx, { application_id: id, type: 'envoi', message: relance ? 'Relance des documents envoyée' : 'Demande de documents envoyée', auteur: who(a) });
  });
  back(path, o.ok ? `E-mail envoyé à ${app.email}.` : o.error, !o.ok);
}

export async function convertApp(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id'));
  const pid = await asAdmin(a.claims, async (tx) => {
    const [app] = await tx`select * from public.applications where id = ${id} for update`;
    if (!app) return null;
    if (app.partner_id) return app.partner_id as string;
    const [p] = await tx`insert into public.partners ${tx({
      raison_sociale: app.raison_sociale, siren: app.siren, registre_numero: app.registre_numero, contact_nom: app.contact_nom, telephone: app.telephone, whatsapp: app.whatsapp, email: app.email,
      dep_depart: app.dep_depart, dep_arrivee: app.dep_arrivee, formules: app.formules, options: app.options, volume_max: app.volume_max, actif: false,
      notes: [app.notes, app.message && `Message de candidature : ${app.message}`].filter(Boolean).join('\n\n') || null,
    } as Row)} returning id`;
    await tx`insert into public.documents (partner_id, type, recu, recu_le, valide_jusqu, date_document, verifie) select ${p.id}, type, recu, recu_le, valide_jusqu, date_document, coalesce(verifie and valide_jusqu >= public.jour_paris(), false) from public.documents where application_id = ${id}`;
    await tx`update public.applications set statut = 'convertie', partner_id = ${p.id} where id = ${id}`;
    await addEvent(tx, { application_id: id, type: 'statut', message: 'Convertie en partenaire (inactif)', auteur: who(a) });
    await addEvent(tx, { partner_id: p.id, type: 'creation', message: 'Créé depuis une candidature (inactif : à activer après vérification)', auteur: who(a) });
    return p.id as string;
  });
  if (!pid) back('/admin/candidatures', 'Candidature introuvable.', true);
  back(`/admin/partenaires/${pid}`, 'Partenaire créé, inactif. Vérifiez la fiche puis activez-le.');
}

export async function refuseApp(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id')), mail = fd.get('email') === 'on', path = `/admin/candidatures/${id}`;
  const app = await asAdmin(a.claims, async (tx) => {
    const [r] = await tx`update public.applications set statut = 'refusee' where id = ${id} returning *`;
    if (r) await addEvent(tx, { application_id: id, type: 'statut', message: `Candidature refusée${mail ? ' (e-mail envoyé)' : ''}`, auteur: who(a) });
    return r;
  });
  if (!app) back('/admin/candidatures', 'Candidature introuvable.', true);
  if (mail) { const o = await sendLogged(execFor(a), 'refus', refusCandidature(app), { application_id: id }, `refus:${id}`); if (!o.ok) back(path, o.error, true); }
  back(path, 'Candidature refusée.');
}

/* ── Avis ────────────────────────────────────────────────────────── */
export async function saveReview(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id'));
  const note = Math.round(n(fd, 'note') ?? 5);
  const f = { texte: s(fd, 'texte'), prenom: s(fd, 'prenom'), trajet: s(fd, 'trajet'), logement: s(fd, 'logement') || null, note: Math.min(5, Math.max(1, note)),
    date_avis: d(fd, 'date_avis'), source: s(fd, 'source') || null, preuve: s(fd, 'preuve') || null, accord_publication: fd.get('accord_publication') === 'on', ordre: n(fd, 'ordre') ?? 100 };
  if (!f.texte || !f.prenom || !f.trajet) back(id ? `/admin/avis/${id}` : '/admin/avis/nouveau', 'Texte, prénom et trajet sont obligatoires.', true);
  await asAdmin(a.claims, (tx) => (id ? tx`update public.reviews set ${tx(f as Row)} where id = ${id}` : tx`insert into public.reviews ${tx(f as Row)}`));
  back('/admin/avis', 'Avis enregistré. Cliquez sur « Mettre à jour le site » pour le publier.');
}

export async function deleteReview(fd: FormData) {
  const a = await requireAdmin();
  await asAdmin(a.claims, (tx) => tx`delete from public.reviews where id = ${uuid(s(fd, 'id'))}`);
  back('/admin/avis', 'Avis supprimé.');
}

/* ── E-mails ─────────────────────────────────────────────────────── */
export async function sendTemplateTest(fd: FormData) {
  const a = await requireAdmin();
  const t = TEMPLATES.find((x) => x.id === s(fd, 'modele'));
  if (!t) return back('/admin/emails', 'Modèle inconnu.', true);
  const st = await asAdmin(a.claims, (tx) => getSettings(tx));
  const o = await sendLogged(execFor(a), 'test', asTest(t.build({ conditions: st.conditions_commission, googleUrl: st.avis_google_url, adminEmail: st.email_admin }), st.email_admin));
  back(`/admin/emails?modele=${t.id}`, o.ok ? `Test envoyé à ${st.email_admin}.` : o.error, !o.ok);
}

export async function refreshStatuses() {
  const a = await requireAdmin();
  const rows = await asAdmin(a.claims, (tx) => tx`select id, resend_id from public.emails where resend_id is not null and resend_id not like 'test-%' and statut not in ('echec') order by at desc limit 40`);
  let k = 0;
  for (const r of rows) {
    const st = await resendStatus(r.resend_id as string);
    if (st) { k++; await asAdmin(a.claims, (tx) => tx`update public.emails set statut = ${st} where id = ${r.id}`); }
  }
  back('/admin/emails', `${k} statut${k > 1 ? 's' : ''} mis à jour depuis Resend.`);
}

/* ── Réglages ────────────────────────────────────────────────────── */
export async function saveSettings(fd: FormData) {
  const a = await requireAdmin();
  const zone = parseDepts(s(fd, 'zone'));
  const email = s(fd, 'email_admin').toLowerCase(), url = s(fd, 'avis_google_url');
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) back('/admin/reglages', 'E-mail de notification invalide.', true);
  if (url && !/^https:\/\//.test(url)) back('/admin/reglages', 'Le lien d\'avis Google doit commencer par https://', true);
  await asAdmin(a.claims, async (tx) => {
    await setSetting(tx, 'zone', { departements: zone });
    await setSetting(tx, 'relances', { contact_j2: fd.get('contact_j2') === 'on', apres_demenagement: fd.get('apres_demenagement') === 'on', avis: fd.get('avis') === 'on' });
    await setSetting(tx, 'avis_google_url', url);
    await setSetting(tx, 'email_admin', email || 'contact@moveocompare.fr');
    await setSetting(tx, 'conditions_commission', s(fd, 'conditions_commission'));
  });
  revalidatePath('/admin', 'layout');
  back('/admin/reglages', 'Réglages enregistrés.');
}

/** Reconstruit le site (bandeau des logos, avis) à partir de la base : déclenche le build hook Netlify. */
export async function rebuildSite(fd: FormData) {
  await requireAdmin();
  const path = s(fd, 'back') || '/admin/reglages';
  const hook = process.env.NETLIFY_BUILD_HOOK_URL;
  if (!hook) back(path, 'Variable NETLIFY_BUILD_HOOK_URL absente : mise à jour impossible.', true);
  let ok = false;
  try { ok = (await fetch(hook as string, { method: 'POST', signal: AbortSignal.timeout(8000) })).ok; } catch { /* */ }
  back(path, ok ? 'Mise à jour du site lancée : en ligne dans 2 à 3 minutes.' : 'Netlify n\'a pas répondu. Réessayez dans un instant.', !ok);
}

/** Bouton « Attribuer automatiquement » : les partenaires actifs qui couvrent le trajet (5 au maximum). */
export async function autoAssign(fd: FormData) {
  const a = await requireAdmin();
  const id = uuid(s(fd, 'id'));
  const k = await asAdmin(a.claims, async (tx) => {
    const [l] = await tx`select * from public.leads where id = ${id}`;
    const c = l ? await candidates(tx, l) : [];
    for (const p of c) await tx`insert into public.lead_partners (lead_id, partner_id) values (${id}, ${p.id}) on conflict do nothing`;
    if (c.length) await addEvent(tx, { lead_id: id, type: 'attribution', message: `Attribué à : ${c.map(pname).join(', ')}`, auteur: who(a) });
    return c.length;
  });
  back(`/admin/leads/${id}`, k ? `${k} partenaire${k > 1 ? 's' : ''} attribué${k > 1 ? 's' : ''}.` : 'Aucun partenaire ne couvre ce trajet.', !k);
}
