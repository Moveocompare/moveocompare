// Tableau de bord : chiffres sur 7 jours, 30 jours ou depuis le début, leads par jour, « À faire aujourd'hui ».
import { requireSession, adminTx } from '@/lib/admin/session';
import { getSettings } from '@/lib/admin/data';
import { SOURCE_LABEL, euros, frDate, frDateTime, DOCS, DOC_ALERTE_JOURS } from '@/lib/admin/model';
import { joursRestants } from '@/components/admin/partner-fields';
import { Flash, Head, HZ, one, type SP, Page } from '@/components/admin/bits';
import { Submit } from '@/components/admin/ui';
import { closeAlert } from '../actions';
import { verifications } from '@/lib/admin/verifications';

export const metadata = { title: 'Tableau de bord' };
const PERIODS = { '7': '7 jours', '30': '30 jours', tout: 'Depuis le début' } as Record<string, string>;
const FU_LABEL: Record<string, string> = { contact_j2: 'Relance J+2', apres_demenagement: 'Après le déménagement', avis: 'Demande d\'avis' };
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)} %` : '—');

export default async function Dashboard({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const p = PERIODS[one(sp.p)] ? one(sp.p) : '30';
  const a = await requireSession();
  const days = p === 'tout' ? null : Number(p);
  const chartDays = days ?? 90;
  const data = await adminTx(a.claims, async (tx) => {
    const since = days ? tx`l.created_at > now() - make_interval(days => ${days})` : tx`true`;
    // toutes les requêtes partent ensemble (un seul aller-retour vers la base)
    const kQ = tx`select count(*)::int as recus,
        count(*) filter (where exists (select 1 from public.lead_partners lp where lp.lead_id = l.id and lp.envoye_at is not null)
          or l.statut in ('transmis', 'devis_envoyes', 'gagne'))::int as transmis,
        count(*) filter (where l.statut = 'gagne')::int as gagnes,
        count(*) filter (where l.statut = 'perdu')::int as perdus,
        count(*) filter (where l.hors_zone)::int as hz
      from public.leads l where ${since}`;
    const sourcesQ = tx`select coalesce(l.source, 'autre') as source, count(*)::int as c from public.leads l where ${since} group by 1 order by 2 desc`;
    const comQ = tx`select coalesce(sum(lp.commission) filter (where lp.commission_statut = 'a_facturer'), 0) as a_facturer,
        coalesce(sum(lp.commission) filter (where lp.commission_statut = 'facturee'), 0) as facturee,
        coalesce(sum(lp.commission) filter (where lp.commission_statut = 'payee'), 0) as payee
      from public.lead_partners lp join public.leads l on l.id = lp.lead_id where ${since} and lp.commission is not null`;
    // une seule lecture des demandes de la période (index sur created_at), regroupées par jour
    const perDayQ = tx`select to_char(g.d, 'YYYY-MM-DD') as jour, coalesce(n.c, 0)::int as c
      from generate_series((now() at time zone 'Europe/Paris')::date - ${chartDays - 1}::int, (now() at time zone 'Europe/Paris')::date, interval '1 day') as g(d)
      left join (select (l.created_at at time zone 'Europe/Paris')::date as d, count(*) as c from public.leads l
        where l.created_at >= ((now() at time zone 'Europe/Paris')::date - ${chartDays}::int)::timestamp at time zone 'Europe/Paris' group by 1) n on n.d = g.d::date`;
    const nouveauxQ = tx`select id, numero, prenom, dep_ville, arr_ville, created_at, hors_zone from public.leads where statut = 'nouveau' order by created_at limit 20`;
    const rappelsQ = tx`select id, numero, prenom, dep_ville, arr_ville, rappel_le from public.leads where statut = 'a_rappeler'
      and (rappel_le is null or rappel_le <= (now() at time zone 'Europe/Paris')::date) order by rappel_le nulls first limit 20`;
    const relancesQ = tx`select f.type, f.prevu_le, l.id, l.numero, l.prenom from public.followups f join public.leads l on l.id = f.lead_id
      where f.envoye_at is null and f.prevu_le < now() + interval '1 day' and not l.relances_off order by f.prevu_le limit 20`;
    const alertesQ = tx`select a.id, a.message, a.created_at, a.partner_id, l.id as lead_id, l.numero, l.prenom from public.alerts a left join public.leads l on l.id = a.lead_id
      where not a.traitee order by a.created_at desc limit 20`;
    // Alerte 15 jours avant l'expiration d'un document obligatoire
    const docsQ = tx`select d.type, d.valide_jusqu, d.verifie, p.id, p.raison_sociale, p.nom_commercial from public.documents d join public.partners p on p.id = d.partner_id
      where d.valide_jusqu is not null and d.valide_jusqu <= public.jour_paris() + ${DOC_ALERTE_JOURS}::int and d.type = any (public.documents_obligatoires())
        order by d.valide_jusqu limit 20`;
    // Partenaires actifs sans dossier complet (activés avant la vérification obligatoire) : à régulariser
    const regulQ = tx`select id, raison_sociale, nom_commercial, public.documents_manquants(id) as manquants from public.partners
      where actif and cardinality(public.documents_manquants(id)) > 0 order by ordre, raison_sociale`;
    const [[k], sources, [com], perDay, nouveaux, rappels, relances, alertes, docs, regul, st] = await Promise.all([kQ, sourcesQ, comQ, perDayQ, nouveauxQ, rappelsQ, relancesQ, alertesQ, docsQ, regulQ, getSettings(tx)]);
    return { k, sources, com, perDay, nouveaux, rappels, relances, alertes, docs, regul, st };
  });
  const { k } = data;
  const relOn = data.st.relances;
  const max = Math.max(1, ...data.perDay.map((r) => r.c as number));
  const W = 720, H = 160, bw = W / data.perDay.length;
  const verifs = verifications(), verifsDues = verifs.filter((v) => v.due);
  const todo = data.nouveaux.length + data.rappels.length + data.relances.length + data.alertes.length + data.docs.length + data.regul.length + verifsDues.length;

  return (
    <Page sp={sp}>
      <Head title="Tableau de bord">
        <nav className="adm-period" aria-label="Période">
          {Object.entries(PERIODS).map(([v, lab]) => <a key={v} href={`/admin?p=${v}`} aria-current={v === p ? 'true' : undefined}>{lab}</a>)}
        </nav>
      </Head>
      <Flash sp={sp} />

      <section className="adm-grid adm-grid--4" aria-label="Chiffres clés">
        <div className="adm-kpi"><span className="adm-kpi__v">{k.recus}</span><span className="adm-kpi__k">Leads reçus{k.hz ? ` · ${k.hz} hors zone` : ''}</span></div>
        <div className="adm-kpi"><span className="adm-kpi__v">{k.transmis}</span><span className="adm-kpi__k">Transmis · {pct(k.transmis, k.recus)}</span></div>
        <div className="adm-kpi"><span className="adm-kpi__v">{k.gagnes}</span><span className="adm-kpi__k">Gagnés · conversion {pct(k.gagnes, k.transmis)}</span></div>
        <div className="adm-kpi"><span className="adm-kpi__v">{k.perdus}</span><span className="adm-kpi__k">Perdus</span></div>
      </section>

      <div className="adm-grid adm-grid--2" style={{ marginTop: 16 }}>
        <section className="adm-card">
          <h2>Leads par jour</h2>
          <svg className="adm-chart" viewBox={`0 0 ${W} ${H + 2}`} role="img" aria-label={`Leads par jour sur ${chartDays} jours`}>
            <line x1="0" x2={W} y1={H} y2={H} stroke="var(--line)" />
            {data.perDay.map((r, i) => {
              const h = ((r.c as number) / max) * (H - 14);
              return <rect key={r.jour as string} x={i * bw + bw * 0.15} y={H - h} width={Math.max(1, bw * 0.7)} height={h} rx={Math.min(3, bw * 0.2)}><title>{`${frDate(r.jour as string)} : ${r.c}`}</title></rect>;
            })}
          </svg>
          <div className="adm-chart__axis"><span>{frDate(data.perDay[0].jour as string)}</span><span>maximum {max} par jour</span><span>aujourd&apos;hui</span></div>
        </section>
        <section className="adm-card">
          <h2>Par source</h2>
          {data.sources.length ? (
            <table className="adm-table adm-table--keep"><tbody>
              {data.sources.map((r) => <tr key={r.source as string}><td>{SOURCE_LABEL[r.source as string] || r.source}</td><td className="num">{r.c}</td><td className="num">{pct(r.c as number, k.recus)}</td></tr>)}
            </tbody></table>
          ) : <p className="adm-empty">Aucun lead sur la période.</p>}
          <h2 style={{ margin: '20px 0 10px' }}>Commissions</h2>
          <dl className="adm-dl">
            <dt>À facturer</dt><dd>{euros(data.com.a_facturer) || '0 €'}</dd>
            <dt>Facturées, non payées</dt><dd>{euros(data.com.facturee) || '0 €'}</dd>
            <dt>Payées</dt><dd>{euros(data.com.payee) || '0 €'}</dd>
          </dl>
        </section>
      </div>

      <section className="adm-card" style={{ marginTop: 16 }}>
        <div className="adm-card__head"><h2>À faire aujourd&apos;hui</h2><span className="adm-badge">{todo}</span></div>
        {!todo && <p className="adm-empty">Rien en attente. Bonne journée.</p>}
        {data.alertes.length > 0 && <><h3>Alertes</h3><ul className="adm-todo">
          {data.alertes.map((x) => <li key={x.id as string}>
            <span>{x.lead_id ? <a href={`/admin/leads/${x.lead_id}`}>{x.message as string}</a> : x.partner_id ? <a href={`/admin/partenaires/${x.partner_id}`}>{x.message as string}</a> : x.message as string}<br /><span className="adm-note">{frDateTime(x.created_at as string)}</span></span>
            <form action={closeAlert} className="adm-todo__meta"><input type="hidden" name="alert" value={x.id as string} /><Submit className="btn btn--ghost btn--sm">Traité</Submit></form>
          </li>)}
        </ul></>}
        {data.nouveaux.length > 0 && <><h3 style={{ marginTop: 12 }}>Nouveaux leads</h3><ul className="adm-todo">
          {data.nouveaux.map((x) => <li key={x.id as string}><a href={`/admin/leads/${x.id}`}>#{x.numero} {x.prenom}</a> {x.dep_ville} → {x.arr_ville} {x.hors_zone && <HZ />}<span className="adm-todo__meta">{frDateTime(x.created_at as string)}</span></li>)}
        </ul></>}
        {data.rappels.length > 0 && <><h3 style={{ marginTop: 12 }}>À rappeler</h3><ul className="adm-todo">
          {data.rappels.map((x) => <li key={x.id as string}><a href={`/admin/leads/${x.id}`}>#{x.numero} {x.prenom}</a> {x.dep_ville} → {x.arr_ville}<span className="adm-todo__meta">{x.rappel_le ? frDate(x.rappel_le as string) : 'sans date'}</span></li>)}
        </ul></>}
        {data.relances.length > 0 && <><h3 style={{ marginTop: 12 }}>Relances prévues (24 h)</h3><ul className="adm-todo">
          {data.relances.map((x) => <li key={`${x.id}${x.type}`}><a href={`/admin/leads/${x.id}`}>#{x.numero} {x.prenom}</a> {FU_LABEL[x.type as string]}{!relOn[x.type as keyof typeof relOn] && <span className="adm-badge">désactivée</span>}<span className="adm-todo__meta">{frDateTime(x.prevu_le as string)}</span></li>)}
        </ul></>}
        {data.docs.length > 0 && <><h3 style={{ marginTop: 12 }}>Documents partenaires qui expirent (moins de {DOC_ALERTE_JOURS} jours)</h3><ul className="adm-todo" data-docs-alertes>
          {data.docs.map((x) => { const left = joursRestants(x.valide_jusqu)!; return <li key={`${x.id}${x.type}`}><a href={`/admin/partenaires/${x.id}#documents`}>{(x.nom_commercial || x.raison_sociale) as string}</a> {DOCS[x.type as string]}{left >= 0 && x.verifie ? <span className="adm-note"> · mise en pause automatique à l&apos;expiration</span> : null}<span className="adm-todo__meta"><span className={`adm-badge adm-badge--${left < 0 ? 'alerte' : 'warn'}`}>{left < 0 ? 'expiré le' : 'expire le'} {frDate(x.valide_jusqu as string)}</span></span></li>; })}
        </ul></>}
        {data.regul.length > 0 && <><h3 style={{ marginTop: 12 }}>Partenaires actifs à régulariser (documents non vérifiés)</h3><ul className="adm-todo" data-regul>
          {data.regul.map((x) => <li key={x.id as string}><a href={`/admin/partenaires/${x.id}#documents`}>{(x.nom_commercial || x.raison_sociale) as string}</a> <span className="adm-note">manque : {(x.manquants as string[]).map((t) => DOCS[t] || t).join(', ')}</span></li>)}
        </ul></>}
        {verifsDues.length > 0 && <><h3 style={{ marginTop: 12 }}>Contenus du site à revérifier (tous les 6 mois)</h3><ul className="adm-todo" data-verifs>
          {verifsDues.map((v) => <li key={v.page}><a href={v.page} target="_blank" rel="noopener">{v.libelle}</a> <span className="adm-note">puis mettre à jour « verifie_le » dans content/data/paris.json</span><span className="adm-todo__meta"><span className="adm-badge adm-badge--warn">dernière vérification le {frDate(v.derniere)}</span></span></li>)}
        </ul></>}
        {verifs.filter((v) => !v.due).map((v) => <p key={v.page} className="adm-note" style={{ marginTop: 12 }} data-verif-prochaine>{v.libelle} : prochaine vérification le {frDate(v.prochaine)}.</p>)}
      </section>
    </Page>
  );
}
