// Filtres de la liste des leads (page et export CSV partagent la même requête).
import type { Q } from './db';
import { STATUTS, SOURCES } from './model';

type Tx = Q;
export interface LeadFilters { q: string; statut: string; source: string; dept: string; du: string; au: string; hz: boolean }
const date = (v: string) => (/^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

export function readFilters(sp: Record<string, string | string[] | undefined>): LeadFilters {
  const g = (k: string) => { const v = sp[k]; return String((Array.isArray(v) ? v[0] : v) || '').trim(); };
  return {
    q: g('q').slice(0, 100),
    statut: (STATUTS as readonly string[]).includes(g('statut')) ? g('statut') : '',
    source: (SOURCES as readonly string[]).includes(g('source')) ? g('source') : '',
    dept: /^(\d{2,3}|2A|2B)$/i.test(g('dept')) ? g('dept').toUpperCase().padStart(2, '0') : '',
    du: date(g('du')), au: date(g('au')), hz: g('hz') === '1',
  };
}

export const toQuery = (f: LeadFilters) => new URLSearchParams(Object.entries({ ...f, hz: f.hz ? '1' : '' }).filter(([, v]) => v) as [string, string][]).toString();

export function where(tx: Tx, f: LeadFilters) {
  const like = `%${f.q.replace(/[%_\\]/g, (m) => '\\' + m)}%`;
  const digits = f.q.replace(/\D/g, '').replace(/^33/, '0');
  // recherche : expressions identiques aux index leads_recherche et leads_recherche_tel (migration 20261225000004)
  return tx`true
    ${f.statut ? tx`and l.statut = ${f.statut}` : tx``}
    ${f.source ? tx`and l.source = ${f.source}` : tx``}
    ${f.dept ? tx`and (l.dep_dept = ${f.dept} or l.arr_dept = ${f.dept})` : tx``}
    ${f.du ? tx`and l.created_at >= (${f.du}::date at time zone 'Europe/Paris')` : tx``}
    ${f.au ? tx`and l.created_at < ((${f.au}::date + 1) at time zone 'Europe/Paris')` : tx``}
    ${f.hz ? tx`and l.hors_zone` : tx``}
    ${f.q ? tx`and ((coalesce(l.prenom, '') || ' ' || coalesce(l.email, '') || ' ' || coalesce(l.dep_ville, '') || ' ' || coalesce(l.arr_ville, '')
      || ' ' || coalesce(l.dep_label, '') || ' ' || coalesce(l.arr_label, '')) ilike ${like} or l.numero::text = ${f.q.replace(/^#/, '')}
      ${digits.length >= 4 ? tx`or regexp_replace(regexp_replace(coalesce(l.telephone, ''), '\\D', '', 'g'), '^33', '0') like ${'%' + digits + '%'}` : tx``})` : tx``}`;
}
