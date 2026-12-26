// Tâches automatiques (fonctions planifiées Netlify, voir netlify/functions/) et réponses des clients aux relances.
// Chaque relance part une seule fois : la ligne est « réservée » (envoye_at) avant l'envoi, et la clé
// unique du journal des e-mails bloque tout second envoi, même si deux exécutions se chevauchent.
import { type Q, sql } from './db';
import { getSettings, addEvent, assignedPartners, type Row } from './data';
import { sendLogged, type Exec } from './mailer';
import { relanceContact, relanceApres, relanceAvis } from './templates';
import type { Mail } from '../lead/emails';

const owner: Exec = (fn) => fn(sql());
const TYPES = ['contact_j2', 'apres_demenagement', 'avis'] as const;
type FuType = (typeof TYPES)[number];
const MAIL_TYPE: Record<FuType, string> = { contact_j2: 'relance_contact', apres_demenagement: 'relance_apres', avis: 'relance_avis' };

export interface RunReport { sent: number; skipped: number; errors: string[] }

/** Envoie les relances dues (activées dans Réglages). Une relance en retard de plus de 3 jours n'est plus envoyée. */
export async function runRelances(): Promise<RunReport> {
  const db = sql();
  const st = await getSettings(db);
  const rep: RunReport = { sent: 0, skipped: 0, errors: [] };
  for (const type of TYPES) {
    if (!st.relances[type]) continue;
    if (type === 'avis' && !st.avis_google_url) continue;
    const due = await db`select f.id as fu_id, l.* from public.followups f join public.leads l on l.id = f.lead_id
      where f.type = ${type} and f.envoye_at is null and f.prevu_le <= now() and f.prevu_le > now() - interval '3 days'
        and not l.relances_off and l.statut <> 'faux_contact' order by f.prevu_le limit 200`;
    for (const l of due) {
      if (skip(type, l) || (type === 'avis' && await movedNotYet(l.id))) { rep.skipped++; await db`update public.followups set envoye_at = now(), reponse = coalesce(reponse, 'non_envoyee') where id = ${l.fu_id}`; continue; }
      const claimed = await db`update public.followups set envoye_at = now() where id = ${l.fu_id} and envoye_at is null returning id`;
      if (!claimed.length) continue; // déjà pris par une autre exécution
      let m: Mail;
      if (type === 'contact_j2') m = relanceContact(l);
      else if (type === 'apres_demenagement') m = relanceApres(l, (await assignedPartners(db, l.id)).filter((p) => p.envoye_at).map((p) => ({ ...p, id: p.partner_id })));
      else m = relanceAvis(l, st.avis_google_url);
      const o = await sendLogged(owner, MAIL_TYPE[type], m, { lead_id: l.id }, `relance:${type}:${l.id}`);
      if (o.ok) { rep.sent++; await addEvent(db, { lead_id: l.id, type: 'relance', message: `Relance envoyée : ${m.subject}` }); }
      else if (o.duplicate) rep.skipped++;
      else { rep.errors.push(`${l.id} : ${o.error}`); await db`update public.followups set envoye_at = null where id = ${l.fu_id}`; }
    }
  }
  return rep;
}

/** Cas où la relance n'a plus de sens (le lead est déjà conclu ou perdu). */
function skip(type: FuType, l: Row): boolean {
  if (type === 'contact_j2') return ['gagne', 'perdu'].includes(l.statut);
  if (type === 'apres_demenagement') return l.statut === 'perdu' || (l.statut === 'gagne' && !!l.partenaire_choisi);
  return l.statut === 'perdu';
}
async function movedNotYet(leadId: string) {
  const r = await sql()`select 1 from public.followups where lead_id = ${leadId} and type = 'apres_demenagement' and reponse = 'pas_encore'`;
  return r.length > 0;
}

export type Answer = { ok: true; message: string } | { ok: false; message: string };

/** Réponse d'un client à une relance (lien de l'e-mail, puis bouton de confirmation). */
export async function recordAnswer(token: string, q: string, r: string): Promise<Answer> {
  if (!/^[0-9a-f-]{36}$/i.test(token) || !(TYPES as readonly string[]).includes(q)) return { ok: false, message: 'Ce lien n\'est pas valide.' };
  return sql().begin(async (tx) => {
    const db = tx as unknown as Q;
    const [l] = await db`select * from public.leads where token = ${token}`;
    if (!l) return { ok: false, message: 'Ce lien a expiré.' } as Answer;
    const [f] = await db`select * from public.followups where lead_id = ${l.id} and type = ${q}`;
    if (!f || !f.envoye_at) return { ok: false, message: 'Ce lien a expiré.' } as Answer;
    if (q === 'contact_j2') {
      if (!['oui', 'pas_encore'].includes(r)) return { ok: false, message: 'Réponse inconnue.' } as Answer;
      await db`update public.followups set reponse = ${r}, repondu_at = now() where id = ${f.id}`;
      await addEvent(db, { lead_id: l.id, type: 'reponse', message: `Relance J+2 : ${r === 'oui' ? 'le client a été contacté' : 'le client n\'a pas encore été contacté'}`, auteur: 'client' });
      if (r === 'pas_encore') await db`insert into public.alerts (type, lead_id, message) values ('pas_contacte', ${l.id}, ${`#${l.numero} ${l.prenom} : pas encore contacté par les déménageurs (J+2)`})`;
      return { ok: true, message: r === 'oui' ? 'Merci ! Bon déménagement.' : 'Merci, nous relançons les déménageurs pour vous.' } as Answer;
    }
    if (q === 'apres_demenagement') {
      const ps = await assignedPartners(db, l.id);
      const p = ps.find((x) => x.partner_id === r);
      if (!p && !['autre', 'pas_encore'].includes(r)) return { ok: false, message: 'Réponse inconnue.' } as Answer;
      await db`update public.followups set reponse = ${r}, repondu_at = now() where id = ${f.id}`;
      if (p) {
        await db`update public.leads set statut = 'gagne', partenaire_choisi = ${p.partner_id} where id = ${l.id}`;
        await addEvent(db, { lead_id: l.id, type: 'reponse', message: `Le client a déménagé avec ${p.nom_commercial || p.raison_sociale} : statut Gagné`, auteur: 'client' });
      } else if (r === 'autre') {
        await db`update public.leads set statut = 'perdu', partenaire_choisi = null where id = ${l.id} and statut <> 'gagne'`;
        await addEvent(db, { lead_id: l.id, type: 'reponse', message: 'Le client a déménagé avec un autre déménageur : statut Perdu', auteur: 'client' });
      } else await addEvent(db, { lead_id: l.id, type: 'reponse', message: 'Le client n\'a pas encore déménagé', auteur: 'client' });
      return { ok: true, message: 'Merci pour votre réponse !' } as Answer;
    }
    return { ok: false, message: 'Réponse inconnue.' } as Answer;
  });
}

/** Désinscription des relances (lien de chaque relance). */
export async function unsubscribe(token: string): Promise<boolean> {
  if (!/^[0-9a-f-]{36}$/i.test(token)) return false;
  const [l] = await sql()`update public.leads set relances_off = true where token = ${token} returning id`;
  if (!l) return false;
  await addEvent(sql(), { lead_id: l.id as string, type: 'desinscription', message: 'Le client s\'est désinscrit des relances', auteur: 'client' });
  return true;
}

/** RGPD : leads de plus de 3 ans supprimés ; leurs e-mails anonymisés dans le journal. */
export async function purge(): Promise<number> {
  return sql().begin(async (tx) => {
    const db = tx as unknown as Q;
    await db`update public.emails set destinataire = 'supprimé (RGPD)' where lead_id in (select id from public.leads where created_at < now() - interval '3 years')`;
    await db`update public.emails set destinataire = 'supprimé (RGPD)' where at < now() - interval '3 years' and destinataire <> 'supprimé (RGPD)'`;
    const [r] = await db`select public.purge_old_leads() as n`;
    return r.n as number;
  });
}

/** Toutes les heures : met en pause les partenaires actifs dont un document vérifié a expiré (règle en base,
 *  public.verifier_documents : alerte au tableau de bord et entrée d'historique). Renvoie le nombre de pauses. */
export async function verifierDocuments(): Promise<number> {
  const [r] = await sql()`select public.verifier_documents() as n`;
  return Number(r?.n || 0);
}
