// Leads : filtres (statut, source, département, dates, hors zone), recherche, export CSV.
import { requireAdmin } from '@/lib/admin/session';
import { asAdmin } from '@/lib/admin/db';
import { readFilters, toQuery, where } from '@/lib/admin/leads-query';
import { STATUTS, STATUT_LABEL, SOURCES, SOURCE_LABEL, LOGEMENT_LABEL, frDate, frDateTime, formatPhone } from '@/lib/admin/model';
import { Flash, Head, HZ, StatutBadge, one, type SP, Page } from '@/components/admin/bits';

export const metadata = { title: 'Leads' };
const PER = 50;

export default async function Leads({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const f = readFilters(sp);
  const page = Math.max(1, Number(one(sp.page)) || 1);
  const a = await requireAdmin();
  const { rows, total } = await asAdmin(a.claims, async (tx) => {
    const w = where(tx, f);
    const [t] = await tx`select count(*)::int as c from public.leads l where ${w}`;
    const rows = await tx`select l.id, l.numero, l.created_at, l.statut, l.prenom, l.telephone, l.dep_ville, l.dep_dept, l.arr_ville, l.arr_dept,
        l.date_demenagement, l.logement, l.volume, l.source, l.hors_zone, l.rappel_le,
        (select count(*)::int from public.lead_partners lp where lp.lead_id = l.id) as nb_part
      from public.leads l where ${w} order by l.created_at desc limit ${PER} offset ${(page - 1) * PER}`;
    return { rows, total: t.c as number };
  });
  const qs = toQuery(f);
  const pages = Math.max(1, Math.ceil(total / PER));
  const pageHref = (n: number) => `/admin/leads?${new URLSearchParams({ ...Object.fromEntries(new URLSearchParams(qs)), page: String(n) })}`;

  return (
    <Page sp={sp}>
      <Head title="Leads" sub={`${total} lead${total > 1 ? 's' : ''}${qs ? ' (filtrés)' : ''}`}>
        <a className="btn btn--ghost" href={`/admin/leads/export${qs ? '?' + qs : ''}`}>Exporter en CSV</a>
      </Head>
      <Flash sp={sp} />
      <form className="adm-card adm-filters" method="get" role="search">
        <input className="input" name="q" defaultValue={f.q} placeholder="Nom, téléphone, e-mail, ville, n°" aria-label="Rechercher" type="search" />
        <select className="select" name="statut" defaultValue={f.statut} aria-label="Statut"><option value="">Tous statuts</option>{STATUTS.map((s) => <option key={s} value={s}>{STATUT_LABEL[s]}</option>)}</select>
        <select className="select" name="source" defaultValue={f.source} aria-label="Source"><option value="">Toutes sources</option>{SOURCES.map((s) => <option key={s} value={s}>{SOURCE_LABEL[s]}</option>)}</select>
        <input className="input" name="dept" defaultValue={f.dept} placeholder="Dépt (ex. 75)" aria-label="Département" maxLength={3} />
        <div className="adm-filters__more">
          <label className="adm-note">Du <input className="input" type="date" name="du" defaultValue={f.du} /></label>
          <label className="adm-note">au <input className="input" type="date" name="au" defaultValue={f.au} /></label>
          <label className="adm-check"><input type="checkbox" name="hz" value="1" defaultChecked={f.hz} /> Hors zone</label>
          <button type="submit" className="btn btn--ghost">Filtrer</button>
          {qs && <a href="/admin/leads" className="adm-note">Effacer</a>}
        </div>
      </form>

      <div className="adm-card" style={{ padding: 0, marginTop: 16, overflow: 'hidden' }}>
        {rows.length ? (
          <table className="adm-table">
            <thead><tr><th>Lead</th><th>Trajet</th><th>Déménagement</th><th>Statut</th><th>Source</th><th className="num">Reçu</th></tr></thead>
            <tbody>
              {rows.map((l) => (
                <tr key={l.id as string}>
                  <td data-label=""><a className="adm-row-link" href={`/admin/leads/${l.id}`}>#{l.numero as number} {l.prenom as string}</a><br /><span className="adm-note">{formatPhone(l.telephone as string)}</span></td>
                  <td data-label="">{l.dep_ville as string} ({l.dep_dept as string}) → {l.arr_ville as string} ({l.arr_dept as string}) {l.hors_zone ? <HZ /> : null}</td>
                  <td data-label="Date">{frDate(l.date_demenagement as string)}<br /><span className="adm-note">{LOGEMENT_LABEL[l.logement as string] || ''}{l.volume ? ` · ${Math.round(Number(l.volume))} m³` : ''}</span></td>
                  <td data-label=""><StatutBadge s={l.statut as string} />{l.statut === 'a_rappeler' && l.rappel_le ? <span className="adm-note"> {frDate(l.rappel_le as string)}</span> : null}{(l.nb_part as number) > 0 ? <span className="adm-note"> · {l.nb_part as number} part.</span> : null}</td>
                  <td data-label="Source">{SOURCE_LABEL[l.source as string] || '—'}</td>
                  <td data-label="Reçu" className="num">{frDateTime(l.created_at as string)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : <p className="adm-empty">Aucun lead ne correspond.</p>}
      </div>
      {pages > 1 && (
        <nav className="adm-actions" style={{ marginTop: 16 }} aria-label="Pages">
          {page > 1 && <a className="btn btn--ghost" href={pageHref(page - 1)}>← Précédents</a>}
          <span className="adm-note">Page {page} sur {pages}</span>
          {page < pages && <a className="btn btn--ghost" href={pageHref(page + 1)}>Suivants →</a>}
        </nav>
      )}
    </Page>
  );
}
