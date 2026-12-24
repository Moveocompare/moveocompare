// Fiche partenaire (ou création avec /admin/partenaires/nouveau) : coordonnées, couverture, statut,
// logo et accord, documents, historique des leads, taux de réussite, commissions, notes, e-mails.
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin/session';
import { asAdmin } from '@/lib/admin/db';
import type { Row } from '@/lib/admin/data';
import { euros, frDate, frDateTime } from '@/lib/admin/model';
import { Flash, Head, Badge, StatutBadge, ComBadge, type SP, Page } from '@/components/admin/bits';
import { Submit } from '@/components/admin/ui';
import { CompanyFields, DocsForm } from '@/components/admin/partner-fields';
import { EmailLog, Timeline, NoteForm, FreeMail } from '@/components/admin/blocks';
import { savePartner } from '../../../actions';

export const metadata = { title: 'Fiche partenaire' };
const iso = (v: unknown) => (v ? new Date(v as string).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }) : '');

export default async function PartnerPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const sp = await searchParams;
  const isNew = id === 'nouveau';
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const a = await requireAdmin();
  const data = isNew ? null : await asAdmin(a.claims, async (tx) => {
    const [p] = await tx`select * from public.partners where id = ${id}`;
    if (!p) return null;
    return {
      p,
      docs: await tx`select * from public.documents where partner_id = ${id}`,
      leads: await tx`select lp.*, l.numero, l.prenom, l.dep_ville, l.arr_ville, l.statut, l.created_at as lead_at, l.partenaire_choisi
        from public.lead_partners lp join public.leads l on l.id = lp.lead_id where lp.partner_id = ${id} order by lp.created_at desc limit 200`,
      events: await tx`select * from public.events where partner_id = ${id} order by at desc`,
      emails: await tx`select * from public.emails where partner_id = ${id} order by at desc limit 100`,
    };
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
        sub={isNew ? 'Créé inactif tant que vous ne cochez pas « Actif ».' : p.raison_sociale}>
        {!isNew && (p.actif ? <Badge k="ok">Actif</Badge> : <Badge k="perdu">Inactif : ne reçoit aucun lead</Badge>)}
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
              <div className="adm-field adm-span"><label className="adm-check"><input type="checkbox" name="actif" defaultChecked={!!p.actif} /> Actif : reçoit des leads</label><p className="adm-hint">Un partenaire inactif n&apos;est jamais attribué et son logo n&apos;apparaît pas sur le site.</p></div>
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
            <section className="adm-card"><h2>Documents</h2><DocsForm kind="partner" id={id} docs={data.docs} /></section>
            <section className="adm-card"><h2>Notes et historique</h2><NoteForm kind="partner" id={id} /><Timeline events={data.events} /></section>
            <section className="adm-card"><h2>E-mails</h2><EmailLog rows={data.emails} />{p.email && <FreeMail kind="partner" id={id} to={p.email} greeting={`Bonjour${p.contact_nom ? ' ' + p.contact_nom : ''},`} />}</section>
          </aside>
        )}
      </div>
    </Page>
  );
}
