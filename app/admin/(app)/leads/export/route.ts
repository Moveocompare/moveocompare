// Export CSV des leads (mêmes filtres que la liste). Séparateur « ; » et BOM : s'ouvre tel quel dans Excel.
import { requireAdmin } from '@/lib/admin/session';
import { asAdmin } from '@/lib/admin/db';
import { readFilters, where } from '@/lib/admin/leads-query';
import { STATUT_LABEL, SOURCE_LABEL, LOGEMENT_LABEL, FLEX_LABEL, OPTIONS } from '@/lib/admin/model';

export const dynamic = 'force-dynamic';

const COLS: [string, (l: Record<string, unknown>) => unknown][] = [
  ['Numéro', (l) => l.numero], ['Reçu le', (l) => new Date(l.created_at as string).toLocaleString('fr-FR', { timeZone: 'Europe/Paris' })],
  ['Statut', (l) => STATUT_LABEL[l.statut as never]], ['Prénom', (l) => l.prenom], ['Téléphone', (l) => l.telephone], ['E-mail', (l) => l.email],
  ['Départ', (l) => l.dep_label], ['Dépt départ', (l) => l.dep_dept], ['Arrivée', (l) => l.arr_label], ['Dépt arrivée', (l) => l.arr_dept], ['Distance (km)', (l) => l.distance_km],
  ['Logement', (l) => LOGEMENT_LABEL[l.logement as string] || l.logement], ['Volume (m³)', (l) => l.volume], ['Étage départ', (l) => l.etage_dep], ['Ascenseur départ', (l) => l.asc_dep],
  ['Étage arrivée', (l) => l.etage_arr], ['Ascenseur arrivée', (l) => l.asc_arr], ['Services', (l) => ((l.options as string[]) || []).map((o) => OPTIONS[o] || o).join(', ')],
  ['Date', (l) => (l.date_demenagement ? new Date(l.date_demenagement as string).toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris' }) : '')], ['Flexibilité', (l) => FLEX_LABEL[l.flexibilite as string] || ''],
  ['Créneau', (l) => l.moment_appel], ['Estimation', (l) => l.estimation], ['Hors zone', (l) => (l.hors_zone ? 'oui' : 'non')],
  ['Source', (l) => SOURCE_LABEL[l.source as string] || ''], ['Page', (l) => l.page], ['Landing', (l) => l.landing], ['Référent', (l) => l.referrer], ['gclid', (l) => l.gclid],
  ['utm_source', (l) => l.utm_source], ['utm_medium', (l) => l.utm_medium], ['utm_campaign', (l) => l.utm_campaign], ['utm_term', (l) => l.utm_term], ['utm_content', (l) => l.utm_content],
  ['Partenaires', (l) => l.partenaires],
];
const cell = (v: unknown) => { let s = v == null ? '' : String(v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export async function GET(req: Request) {
  const a = await requireAdmin();
  const f = readFilters(Object.fromEntries(new URL(req.url).searchParams));
  const rows = await asAdmin(a.claims, (tx) => tx`select l.*, (select string_agg(coalesce(p.nom_commercial, p.raison_sociale), ', ') from public.lead_partners lp join public.partners p on p.id = lp.partner_id where lp.lead_id = l.id) as partenaires
    from public.leads l where ${where(tx, f)} order by l.created_at desc limit 20000`);
  const csv = '﻿' + [COLS.map((c) => c[0]).join(';'), ...rows.map((l) => COLS.map(([, g]) => cell(g(l))).join(';'))].join('\r\n');
  return new Response(csv, { headers: {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="leads-moveocompare-${new Date().toISOString().slice(0, 10)}.csv"`,
    'Cache-Control': 'no-store',
  } });
}
