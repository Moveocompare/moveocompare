// Accès aux données du back-office (requêtes SQL partagées par les pages, les actions et les tâches planifiées).
import { sql, withTimeout, type Q } from './db';
import { deptOf, isHorsZone } from './model';
import type { Lead } from '../lead/validate';
import type { Estimation } from '../tarifs';

/* eslint-disable @typescript-eslint/no-explicit-any */
export type Db = Q;
export type Row = Record<string, any>;

/* ── Réglages ─────────────────────────────────────────────────────── */
export interface Settings { zone: string[]; relances: { contact_j2: boolean; apres_demenagement: boolean; avis: boolean }; avis_google_url: string; email_admin: string; conditions_commission: string }
export async function getSettings(db: Db): Promise<Settings> {
  const rows = await db`select key, value from public.settings`;
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value])) as Row;
  return {
    zone: (m.zone && m.zone.departements) || [],
    relances: { contact_j2: false, apres_demenagement: false, avis: false, ...(m.relances || {}) },
    avis_google_url: m.avis_google_url || '',
    email_admin: m.email_admin || 'contact@moveocompare.fr',
    conditions_commission: m.conditions_commission || '',
  };
}
export async function setSetting(db: Db, key: string, value: unknown) {
  await db`insert into public.settings (key, value) values (${key}, ${db.json(value as never)}) on conflict (key) do update set value = excluded.value`;
}

export async function addEvent(db: Db, e: { lead_id?: string | null; partner_id?: string | null; application_id?: string | null; type: string; message: string; auteur?: string }) {
  await db`insert into public.events (lead_id, partner_id, application_id, type, message, auteur)
    values (${e.lead_id ?? null}, ${e.partner_id ?? null}, ${e.application_id ?? null}, ${e.type}, ${e.message}, ${e.auteur || 'système'})`;
}

/* ── Enregistrement d'une demande (site public) ───────────────────── */
/** Enregistre la demande. Ne lève jamais d'erreur : si la base est indisponible, la demande part quand même par e-mail. */
export async function saveLead(lead: Lead, est: Estimation, source: string, volume: number): Promise<string | null> {
  if (!process.env.DATABASE_URL) return null;
  try {
    return await withTimeout(sql().begin(async (tx) => {
      const db = tx as unknown as Q;
      const s = await getSettings(db);
      const dd = deptOf(lead.dep.cp), ad = deptOf(lead.arr.cp);
      const a = lead.attribution;
      const bas = est.surMesure ? null : est.bas, haut = est.surMesure ? null : est.haut;
      const [r] = await db`insert into public.leads ${db({
        prenom: lead.prenom, telephone: lead.tel, email: lead.email, moment_appel: lead.moment || null,
        dep_label: lead.dep.label, dep_cp: lead.dep.cp, dep_ville: lead.dep.city, dep_citycode: lead.dep.citycode, dep_dept: dd, dep_lat: lead.dep.lat, dep_lon: lead.dep.lon,
        arr_label: lead.arr.label, arr_cp: lead.arr.cp, arr_ville: lead.arr.city, arr_citycode: lead.arr.citycode, arr_dept: ad, arr_lat: lead.arr.lat, arr_lon: lead.arr.lon,
        distance_km: est.surMesure ? null : (est.km ?? null),
        logement: lead.type, quantite: lead.quantite, etage_dep: lead.etageDep || null, asc_dep: lead.ascDep || null, etage_arr: lead.etageArr || null, asc_arr: lead.ascArr || null,
        volume, volume_source: lead.volumeManuel != null ? (lead.volumeSource || 'saisi') : 'logement',
        options: lead.services, date_demenagement: lead.date, flexibilite: lead.flex,
        estimation: lead.estimationAffichee || null, est_bas: bas, est_haut: haut,
        page: lead.page || null, landing: a.landing || null, referrer: a.referrer || null, gclid: a.gclid || null,
        utm_source: a.utm_source || null, utm_medium: a.utm_medium || null, utm_campaign: a.utm_campaign || null, utm_term: a.utm_term || null, utm_content: a.utm_content || null,
        source, hors_zone: isHorsZone(s.zone, dd, ad),
      } as Row)} returning id`;
      await addEvent(db, { lead_id: r.id, type: 'creation', message: 'Demande reçue depuis le site' });
      return r.id as string;
    }), 4000);
  } catch (e) {
    console.error('[devis] enregistrement en base impossible (la demande part quand même par e-mail) :', (e as Error).message);
    return null;
  }
}

/* ── Attribution ──────────────────────────────────────────────────── */
/**
 * Partenaires actifs qui couvrent le trajet (départ ET arrivée), la formule (si le lead en a une) et le
 * volume. Les services demandés figurent dans la demande envoyée (pas un critère d'exclusion).
 * 5 au maximum ; les moins sollicités sur 30 jours d'abord.
 */
export async function candidates(db: Db, lead: Row, limit = 5): Promise<Row[]> {
  return db`
    select p.*, (select count(*)::int from public.lead_partners lp where lp.partner_id = p.id and lp.created_at > now() - interval '30 days') as recents
    from public.partners p
    where p.actif and not exists (select 1 from public.documents d where d.partner_id = p.id and d.verifie and d.valide_jusqu < public.jour_paris())
      and (${lead.dep_dept || ''} = any(p.dep_depart) or '*' = any(p.dep_depart))
      and (${lead.arr_dept || ''} = any(p.dep_arrivee) or '*' = any(p.dep_arrivee))
      and (p.volume_max is null or ${lead.volume ?? 0} <= p.volume_max)
      and (${lead.formule || null}::text is null or cardinality(p.formules) = 0 or ${lead.formule || ''} = any(p.formules))
    order by recents, p.ordre, p.raison_sociale
    limit ${limit}`;
}

/** Même sélection que candidates(), à partir de l'identifiant de la demande : une seule requête, envoyable avec les autres. */
export function candidatesForLead(db: Db, leadId: string, limit = 5) {
  return db`
    with l as (select dep_dept, arr_dept, volume, formule from public.leads where id = ${leadId})
    select p.*, (select count(*)::int from public.lead_partners lp where lp.partner_id = p.id and lp.created_at > now() - interval '30 days') as recents
    from public.partners p, l
    where p.actif and not exists (select 1 from public.documents d where d.partner_id = p.id and d.verifie and d.valide_jusqu < public.jour_paris())
      and not exists (select 1 from public.lead_partners x where x.lead_id = ${leadId} and x.partner_id = p.id)
      and (coalesce(l.dep_dept, '') = any(p.dep_depart) or '*' = any(p.dep_depart))
      and (coalesce(l.arr_dept, '') = any(p.dep_arrivee) or '*' = any(p.dep_arrivee))
      and (p.volume_max is null or coalesce(l.volume, 0) <= p.volume_max)
      and (l.formule is null or l.formule = '' or cardinality(p.formules) = 0 or l.formule = any(p.formules))
    order by recents, p.ordre, p.raison_sociale
    limit ${limit}`;
}

export async function assignedPartners(db: Db, leadId: string): Promise<Row[]> {
  return db`select lp.*, p.raison_sociale, p.nom_commercial, p.email, p.telephone, p.whatsapp, p.registre_numero, p.contact_nom, p.commission_taux, p.actif
    from public.lead_partners lp join public.partners p on p.id = lp.partner_id where lp.lead_id = ${leadId} order by lp.created_at`;
}

/** Relances à prévoir après la transmission : J+2, lendemain du déménagement (9 h), avis 7 jours après. */
export async function scheduleFollowups(db: Db, lead: Row) {
  await db`insert into public.followups (lead_id, type, prevu_le) values (${lead.id}, 'contact_j2', now() + interval '2 days') on conflict (lead_id, type) do nothing`;
  if (lead.date_demenagement) {
    const d = typeof lead.date_demenagement === 'string' ? lead.date_demenagement.slice(0, 10) : new Date(lead.date_demenagement).toISOString().slice(0, 10);
    await db`insert into public.followups (lead_id, type, prevu_le) values (${lead.id}, 'apres_demenagement', (${d}::date + 1 + time '09:00') at time zone 'Europe/Paris') on conflict (lead_id, type) do nothing`;
    await db`insert into public.followups (lead_id, type, prevu_le) values (${lead.id}, 'avis', (${d}::date + 7 + time '10:00') at time zone 'Europe/Paris') on conflict (lead_id, type) do nothing`;
  }
}

/** Suppression RGPD : le lead et tout ce qui s'y rattache ; le journal des e-mails est anonymisé. */
export async function deleteLeadData(db: Db, leadId: string) {
  await db`update public.emails set destinataire = 'supprimé (RGPD)', lead_id = null where lead_id = ${leadId}`;
  await db`delete from public.leads where id = ${leadId}`;
}
