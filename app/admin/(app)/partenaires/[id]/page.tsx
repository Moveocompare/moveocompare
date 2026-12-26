// Fiche partenaire (ou création avec /admin/partenaires/nouveau) : coordonnées, couverture, statut,
// logo et accord, documents, historique des leads, taux de réussite, commissions, notes, e-mails.
import { notFound } from 'next/navigation';
import { requireSession, adminTx } from '@/lib/admin/session';
import type { Row } from '@/lib/admin/data';
import { euros, frDate, frDateTime, DOCS, DOC_ALERTE_JOURS } from '@/lib/admin/model';
import { Flash, Head, Badge, StatutBadge, ComBadge, type SP, Page } from '@/components/admin/bits';
import { Submit } from '@/components/admin/ui';
import { CompanyFields, DocsForm, joursRestants } from '@/components/admin/partner-fields';
import { EmailLog, Timeline, NoteForm, FreeMail } from '@/components/admin/blocks';
import { savePartner, setPartnerActif } from '../../../actions';

export const metadata = { title: 'Fiche partenaire' };
const iso = (v: unknown) => (v ? new Date(v as string).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }) : '');

export default async function PartnerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const sp = await searchParams;
  const isNew = id === 'nouveau';
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const a = await requireSession();
  const data = isNew ? null : await adminTx(a.claims, async (tx) => {
    const [[p], docs, leads, events, emails] = await Promise.all([
      tx`select *, public.documents_manquants(id) as manquants from public.partners where id = ${id}`,
      tx`select * from public.documents where partner_id = ${id}`,
      tx`select lp.*, l.numero, l.prenom, l.dep_ville, l.arr_ville, l.statut, l.created_at as lead_at, l.partenaire_choisi
        from public.lead_partners lp join public.leads l on l.id = lp.lead_id where lp.partner_id = ${id} order by lp.created_at desc limit 200`,
      tx`select * from public.events where partner_id = ${id} order by at desc`,
      tx`select * from public.emails where partner_id = ${id} order by at desc limit 100`,
    ]);
    if (!p) return null;
    return { p, docs, leads, events, emails };
  });
  if (!isNew && !data) notFound();
  const p: Row = data?.p || { actif: false, logo_echelle: 1, commission_taux: 10, ordre: 100 };
  const leads = data?.leads || [];
  const won = leads.filter((l) => l.statut === 'gagne' && l.partenaire_choisi === id).length;
  const total = leads.reduce((s, l) => s + Number(l.commission || 0), 0);
  const paid = leads.filter((l) => l.commission_statut === 'payee').reduce((s, l) => s + Number(l.commission || 0), 0);

  return (
    <Page sp={sp}>
      <Head title={isNew ? 'Nouveau partenaire' : (p.nom_commercial || p.raison_sociale)} back={{ href: '/admin/partenaires', label: 'Partenaires' }}
        sub={isNew ? 'Créé inactif : activable une fois les 5 documents obligatoires vérifiés.' : p.raison_sociale}>
        {!isNew && (p.actif ? <Badge k="ok">Actif</Badge> : p.pause_motif ? <Badge k="warn">En pause : ne reçoit aucune demande</Badge> : <Badge k="perdu">Inactif : ne reçoit aucune demande</Badge>)}
      </Head>
      <Flash sp={sp} />

      {!isNew && (
        <section className="adm-grid adm-grid--4" style={{ marginBottom: 16 }}>
          <div className="adm-kpi"><span className="adm-kpi__v">{leads.length}</span><span className="adm-kpi__k">Leads attribués</span></div>
          <div className="adm-kpi"><span className="adm-kpi__v">{leads.length ? `${Math.round((won / leads.length) * 100)} %` : '—'}</span><span className="adm-kpi__k">Taux de réussite ({won} gagné{won > 1 ? 's' : ''})</span></div>
          <div className="adm-kpi"><span className="adm-kpi__v">{euros(total) || '0 €'}</span><span className="adm-kpi__k">Commissions totales</span></div>
          <div className="adm-kpi"><span className="adm-kpi__v">{euros(paid) || '0 €'}</span><span className="adm-kpi__k">Dont payées</span></div>
        </section>
      )}

      <div className="adm-split">
        <div>
          <form action={savePartner} className="adm-card">
            <h2>Fiche</h2>
            {!isNew && <input type="hidden" name="id" value={id} />}
            <div className="adm-form adm-form--2">
              <CompanyFields p={p} />
              <div className="adm-field"><label htmlFor="commission_taux">Commission (% du montant HT)</label><input id="commission_taux" className="input" name="commission_taux" inputMode="decimal" defaultValue={p.commission_taux ?? 10} /></div>
              <h3 className="adm-span" style={{ marginTop: 8 }}>Logo sur le site</h3>
              <div className="adm-field"><label htmlFor="logo_path">Fichier du logo</label><input id="logo_path" className="input" name="logo_path" defaultValue={p.logo_path || ''} placeholder="assets/partenaires/bandeau/nom.png" /><p className="adm-hint">Fichier déjà présent dans le site. Pour un nouveau logo, envoyez-le-moi : je le prépare et l&apos;ajoute.</p></div>
              <div className="adm-field"><label htmlFor="logo_echelle">Taille relative</label><input id="logo_echelle" className="input" name="logo_echelle" inputMode="decimal" defaultValue={p.logo_echelle ?? 1} /><p className="adm-hint">1 = normal ; 0,7 = plus petit.</p></div>
              <div className="adm-field"><label className="adm-check"><input type="checkbox" name="logo_accord" defaultChecked={!!p.logo_accord} /> Accord écrit pour afficher le logo</label></div>
              <div className="adm-field"><label htmlFor="logo_accord_date">Date de l&apos;accord</label><input id="logo_accord_date" className="input" type="date" name="logo_accord_date" defaultValue={iso(p.logo_accord_date)} /></div>
              {p.logo_path && <div className="adm-span"><img src={`/${String(p.logo_path).replace(/^\//, '')}`} alt={`Logo ${p.raison_sociale}`} style={{ height: 40, width: 'auto', background: '#fff', border: '1px solid var(--line)', borderRadius: 8, padding: 6 }} /></div>}
              <div className="adm-field"><label htmlFor="ordre">Ordre d&apos;affichage</label><input id="ordre" className="input" name="ordre" inputMode="numeric" defaultValue={p.ordre ?? 100} /></div>
              <div className="adm-field adm-span"><label htmlFor="notes">Notes</label><textarea id="notes" className="input" name="notes" rows={4} defaultValue={p.notes || ''} /></div>
            </div>
            <div className="adm-actions" style={{ marginTop: 16 }}><Submit className="btn btn--primary">{isNew ? 'Créer le partenaire' : 'Enregistrer'}</Submit></div>
          </form>

          {!isNew && data && (
            <section className="adm-card">
              <h2>Leads attribués</h2>
              {leads.length ? (
                <table className="adm-table">
                  <thead><tr><th>Lead</th><th>Statut</th><th>Envoi</th><th className="num">Commission</th></tr></thead>
                  <tbody>{leads.map((l) => (
                    <tr key={l.id}>
                      <td data-label=""><a className="adm-row-link" href={`/admin/leads/${l.lead_id}`}>#{l.numero} {l.prenom}</a><br /><span className="adm-note">{l.dep_ville} → {l.arr_ville} · {frDate(l.lead_at)}</span></td>
                      <td data-label=""><StatutBadge s={l.statut} />{l.statut === 'gagne' && l.partenaire_choisi === id ? <> <Badge k="ok">avec lui</Badge></> : null}</td>
                      <td data-label="Envoi">{l.envoye_at ? frDateTime(l.envoye_at) : 'non envoyé'}</td>
                      <td data-label="Commission" className="num">{l.commission != null ? <>{euros(l.commission)} <ComBadge s={l.commission_statut} /></> : '—'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              ) : <p className="adm-note">Aucun lead pour l&apos;instant.</p>}
            </section>
          )}
        </div>

        {!isNew && data && (
          <aside>
            <StatusCard id={id} p={p} docs={data.docs} />
            <section className="adm-card" id="documents"><h2>Documents obligatoires</h2><DocsForm kind="partner" id={id} docs={data.docs} /></section>
            <section className="adm-card"><h2>Notes et historique</h2><NoteForm kind="partner" id={id} /><Timeline events={data.events} /></section>
            <section className="adm-card"><h2>E-mails</h2><EmailLog rows={data.emails} />{p.email && <FreeMail kind="partner" id={id} to={p.email} greeting={`Bonjour${p.contact_nom ? ' ' + p.contact_nom : ''},`} />}</section>
          </aside>
        )}
      </div>
    </Page>
  );
}

/** Statut : « Activer » n'est possible qu'avec les 5 documents vérifiés et valables (la base refuse sinon). */
function StatusCard({ id, p, docs }: { id: string; p: Row; docs: Row[] }) {
  const manquants = (p.manquants as string[]) || [];
  const bientot = docs.filter((d) => { const j = joursRestants(d.valide_jusqu); return j != null && j >= 0 && j <= DOC_ALERTE_JOURS && DOCS[d.type as string]; });
  return (
    <section className="adm-card" data-statut>
      <h2>Statut</h2>
      {p.actif ? <p><Badge k="ok">Actif</Badge> reçoit des demandes.</p>
        : p.pause_motif ? <p><Badge k="warn">En pause</Badge> {p.pause_motif as string}{p.pause_le ? ` (depuis le ${frDate(p.pause_le)})` : ''}.</p>
        : <p><Badge k="perdu">Inactif</Badge> ne reçoit aucune demande ; son logo n&apos;apparaît pas sur le site.</p>}
      {bientot.map((d) => <p key={d.type as string} className="adm-flash adm-flash--err" data-alerte-doc={d.type as string}>Alerte : {DOCS[d.type as string]} expire le {frDate(d.valide_jusqu)} (dans {joursRestants(d.valide_jusqu)} jour{joursRestants(d.valide_jusqu)! > 1 ? 's' : ''}). Sans nouveau document vérifié, le partenaire sera mis en pause automatiquement.</p>)}
      {manquants.length > 0 && (
        <div data-manquants>
          <p className="adm-note" style={{ margin: '8px 0 4px' }}>{p.actif ? 'Dossier incomplet (partenaire activé avant la vérification obligatoire) : à régulariser.' : 'Documents manquants pour activer :'}</p>
          <ul style={{ margin: '0 0 8px', paddingLeft: 18 }}>{manquants.map((t) => <li key={t}>{DOCS[t] || t}</li>)}</ul>
        </div>
      )}
      <form action={setPartnerActif} className="adm-actions">
        <input type="hidden" name="id" value={id} />
        {p.actif
          ? <><input type="hidden" name="actif" value="0" /><Submit className="btn btn--ghost" confirm="Mettre ce partenaire en pause ? Il ne recevra plus de demandes.">Mettre en pause</Submit></>
          : <><input type="hidden" name="actif" value="1" /><Submit className="btn btn--primary" disabled={manquants.length > 0} title={manquants.length ? `Manquant : ${manquants.map((t) => DOCS[t] || t).join(', ')}` : undefined}>Activer</Submit></>}
      </form>
    </section>
  );
}
