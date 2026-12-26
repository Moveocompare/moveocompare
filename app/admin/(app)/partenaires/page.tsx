// Partenaires : liste, couverture, documents à surveiller. Seuls les actifs reçoivent des leads ;
// le bandeau du site n'affiche que les actifs avec accord de logo.
import { requireSession, adminTx } from '@/lib/admin/session';
import { showDepts, formatPhone, euros, DOC_ALERTE_JOURS } from '@/lib/admin/model';
import { Flash, Head, Badge, type SP, Page, Pager, pageOf, PER_PAGE } from '@/components/admin/bits';
import { Submit } from '@/components/admin/ui';
import { rebuildSite } from '../../actions';

export const metadata = { title: 'Partenaires' };

export default async function Partners({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const a = await requireSession();
  const page = pageOf(sp);
  const rows = await adminTx(a.claims, (tx) => tx`select p.*,
      (select count(*)::int from public.lead_partners lp where lp.partner_id = p.id) as nb_leads,
      (select count(*)::int from public.leads l where l.partenaire_choisi = p.id and l.statut = 'gagne') as gagnes,
      (select coalesce(sum(lp.commission), 0) from public.lead_partners lp where lp.partner_id = p.id) as commissions,
      (select count(*)::int from public.documents d where d.partner_id = p.id and d.type = any (public.documents_obligatoires()) and d.valide_jusqu is not null and d.valide_jusqu <= public.jour_paris() + ${DOC_ALERTE_JOURS}::int) as docs_alerte,
      5 - cardinality(public.documents_manquants(p.id)) as docs_ok,
      count(*) over ()::int as total, (count(*) filter (where p.actif) over ())::int as actifs
    from public.partners p order by p.actif desc, p.ordre, p.raison_sociale limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`);
  const total = (rows[0]?.total as number) || 0, actifs = (rows[0]?.actifs as number) || 0;
  return (
    <Page sp={sp}>
      <Head title="Partenaires" sub={`${actifs} actifs sur ${total}`}>
        <form action={rebuildSite}><input type="hidden" name="back" value="/admin/partenaires" /><Submit pendingText="Lancement…">Mettre à jour le site</Submit></form>
        <a className="btn btn--primary" href="/admin/partenaires/nouveau">Nouveau partenaire</a>
      </Head>
      <Flash sp={sp} />
      <div className="adm-card" style={{ padding: 0, overflow: 'hidden' }}>
        {rows.length ? (
          <table className="adm-table">
            <thead><tr><th>Partenaire</th><th>Couverture</th><th>Documents</th><th className="num">Leads</th><th className="num">Commissions</th></tr></thead>
            <tbody>{rows.map((p) => (
              <tr key={p.id as string}>
                <td data-label=""><a className="adm-row-link" href={`/admin/partenaires/${p.id}`}>{(p.nom_commercial || p.raison_sociale) as string}</a>{' '}
                  {p.actif ? <Badge k="ok">Actif</Badge> : p.pause_motif ? <Badge k="warn">En pause</Badge> : <Badge k="perdu">Inactif</Badge>}{p.actif && (p.docs_ok as number) < 5 ? <> <Badge k="alerte">À régulariser</Badge></> : null}{p.logo_accord && p.actif ? <> <Badge k="nouveau">Logo sur le site</Badge></> : null}
                  <br /><span className="adm-note">{(p.contact_nom as string) || ''}{p.telephone ? ` · ${formatPhone(p.telephone as string)}` : ''}</span></td>
                <td data-label="Départ / arrivée">{showDepts(p.dep_depart as string[])} → {showDepts(p.dep_arrivee as string[])}</td>
                <td data-label="Documents">{p.docs_ok as number}/5 vérifiés{(p.docs_alerte as number) > 0 ? <> <Badge k="alerte">{p.docs_alerte as number} expire</Badge></> : null}</td>
                <td data-label="Leads" className="num">{p.nb_leads as number}{(p.nb_leads as number) > 0 ? <span className="adm-note"> · {Math.round(((p.gagnes as number) / (p.nb_leads as number)) * 100)} % gagnés</span> : null}</td>
                <td data-label="Commissions" className="num">{euros(p.commissions as number) || '0 €'}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="adm-empty">Aucun partenaire.</p>}
      </div>
      <Pager page={page} total={total} href={(n) => `/admin/partenaires?page=${n}`} />
    </Page>
  );
}
