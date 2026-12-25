// Candidatures partenaires reçues par /devenir-partenaire.
import { requireSession, adminTx } from '@/lib/admin/session';
import { APP_STATUT_LABEL, showDepts, frDateTime, formatPhone } from '@/lib/admin/model';
import { Flash, Head, AppBadge, one, type SP, Page, Pager, pageOf, PER_PAGE } from '@/components/admin/bits';

export const metadata = { title: 'Candidatures' };

export default async function Apps({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const statut = APP_STATUT_LABEL[one(sp.statut)] ? one(sp.statut) : '';
  const a = await requireSession();
  const page = pageOf(sp);
  const rows = await adminTx(a.claims, (tx) => tx`select a.*, (select count(*)::int from public.documents d where d.application_id = a.id and d.recu) as docs,
      count(*) over ()::int as total
    from public.applications a where ${statut ? tx`a.statut = ${statut}` : tx`true`} order by a.created_at desc limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`);
  const total = (rows[0]?.total as number) || 0;
  return (
    <Page sp={sp}>
      <Head title="Candidatures" sub={<>Formulaire public : <a href="/devenir-partenaire" target="_blank">moveocompare.fr/devenir-partenaire</a></>} />
      <Flash sp={sp} />
      <nav className="adm-period" aria-label="Statut" style={{ marginBottom: 16, flexWrap: 'wrap' }}>
        <a href="/admin/candidatures" aria-current={!statut ? 'true' : undefined}>Toutes</a>
        {Object.entries(APP_STATUT_LABEL).map(([k, v]) => <a key={k} href={`/admin/candidatures?statut=${k}`} aria-current={statut === k ? 'true' : undefined}>{v}</a>)}
      </nav>
      <div className="adm-card" style={{ padding: 0, overflow: 'hidden' }}>
        {rows.length ? (
          <table className="adm-table">
            <thead><tr><th>Entreprise</th><th>Couverture</th><th>Documents</th><th>Statut</th><th className="num">Reçue</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id as string}>
                <td data-label=""><a className="adm-row-link" href={`/admin/candidatures/${r.id}`}>{r.raison_sociale as string}</a><br /><span className="adm-note">{r.contact_nom as string} · {formatPhone(r.telephone as string)}</span></td>
                <td data-label="Départ / arrivée">{showDepts(r.dep_depart as string[])} → {showDepts(r.dep_arrivee as string[])}</td>
                <td data-label="Documents">{r.docs as number}/5</td>
                <td data-label=""><AppBadge s={r.statut as string} /></td>
                <td data-label="Reçue" className="num">{frDateTime(r.created_at as string)}</td>
              </tr>
            ))}</tbody>
          </table>
        ) : <p className="adm-empty">Aucune candidature.</p>}
      </div>
      <Pager page={page} total={total} href={(n) => `/admin/candidatures?${new URLSearchParams({ ...(statut ? { statut } : {}), page: String(n) })}`} />
    </Page>
  );
}
