// Demande de devis : validation de tous les champs, côté serveur.
// Mêmes règles que le formulaire (public/js/lead-form.js) : rien n'est cru sur parole.
import { TARIFS } from '../tarifs';

export interface Place { label: string; cp: string; city: string; citycode: string; lat: number | null; lon: number | null }
export interface Lead {
  prenom: string; tel: string; email: string; consentement: true;
  dep: Place; arr: Place;
  date: string; flex: 'fixe' | 'semaine' | 'mois';
  type: 'studio' | 't2' | 't3' | 't4' | 'maison';
  etageDep: string; ascDep: string; etageArr: string; ascArr: string;
  quantite: 'peu' | 'normal' | 'beaucoup';
  volumeManuel: number | null; volumeSource: '' | 'calculateur';
  services: string[]; moment: '' | 'matin' | 'midi' | 'soir';
  estimationAffichee: string; page: string;
  attribution: { utm_source: string; utm_medium: string; utm_campaign: string; utm_term: string; utm_content: string; gclid: string; landing: string; referrer: string };
}
export type Result = { ok: true; lead: Lead } | { ok: false; errors: string[] };

const FLOORS = ['0', '1-2', '3-4', '5+'];
const str = (v: unknown, max: number): string | null => (typeof v === 'string' && v.length <= max * 4 ? v.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, max) : v == null ? '' : null);
export const normalizePhone = (v: string) => String(v || '').replace(/[\s.\-()]/g, '').replace(/^(\+33|0033)0/, '$1');
export const phoneOk = (v: string) => /^(?:\+33|0033|0)[1-9]\d{8}$/.test(normalizePhone(v));
export const formatPhone = (v: string) => normalizePhone(v).replace(/^(\+33|0033)/, '0').replace(/(\d{2})(?=\d)/g, '$1 ').trim();
export const emailOk = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim());
const iso = (d: Date) => d.toISOString().slice(0, 10);

function place(v: unknown, name: string, errors: string[]): Place {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const label = str(o.label, 200) ?? '';
  const cp = str(o.cp, 5) ?? '';
  const num = (x: unknown, lo: number, hi: number) => (typeof x === 'number' && isFinite(x) && x >= lo && x <= hi ? x : null);
  const lat = num(o.lat, -90, 90), lon = num(o.lon, -180, 180);
  if (!label) errors.push(`${name} : adresse manquante`);
  if (cp && !/^\d{5}$/.test(cp)) errors.push(`${name} : code postal invalide`);
  if ((lat === null) !== (lon === null)) errors.push(`${name} : coordonnées incomplètes`);
  return { label, cp, city: str(o.city, 100) ?? '', citycode: str(o.citycode, 10) ?? '', lat, lon };
}

export function validateLead(body: unknown, now = new Date()): Result {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const errors: string[] = [];
  const pick = <T extends string>(v: unknown, list: readonly T[], label: string, allowEmpty = false): T => {
    if (allowEmpty && (v === '' || v == null)) return '' as T;
    if (typeof v === 'string' && (list as readonly string[]).includes(v)) return v as T;
    errors.push(`${label} invalide`); return '' as T;
  };

  const prenom = str(b.prenom, 60);
  if (!prenom) errors.push('prénom manquant');
  const tel = str(b.tel, 30) ?? '';
  if (!phoneOk(tel)) errors.push('téléphone invalide');
  const email = (str(b.email, 200) ?? '').toLowerCase();
  if (!emailOk(email)) errors.push('e-mail invalide');
  if (b.consentement !== true) errors.push('consentement manquant');

  const dep = place(b.dep, 'départ', errors), arr = place(b.arr, 'arrivée', errors);

  const date = str(b.date, 10) ?? '';
  const today = iso(new Date(now.getTime() - 864e5)); // un jour de marge (fuseaux horaires)
  const max = iso(new Date(now.getTime() + 2 * 366 * 864e5));
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || isNaN(Date.parse(date + 'T12:00:00Z'))) errors.push('date invalide');
  else if (date < today || date > max) errors.push('date hors des deux prochaines années');

  const flex = pick(b.flex ?? 'fixe', ['fixe', 'semaine', 'mois'] as const, 'flexibilité');
  const type = pick(b.type, ['studio', 't2', 't3', 't4', 'maison'] as const, 'logement');
  const house = type === 'maison';
  const etageDep = house ? '' : pick(b.etageDep, FLOORS, 'étage de départ');
  const etageArr = pick(b.etageArr, FLOORS, 'étage d\'arrivée');
  const needAsc = (e: string) => !!e && e !== '0';
  const ascDep = needAsc(etageDep) ? pick(b.ascDep, ['oui', 'non'], 'ascenseur au départ') : '';
  const ascArr = needAsc(etageArr) ? pick(b.ascArr, ['oui', 'non'], 'ascenseur à l\'arrivée') : '';
  const quantite = pick(b.quantite ?? 'normal', ['peu', 'normal', 'beaucoup'] as const, 'quantité');

  let volumeManuel: number | null = null;
  if (b.volumeManuel != null) {
    if (typeof b.volumeManuel === 'number' && isFinite(b.volumeManuel) && b.volumeManuel > 0 && b.volumeManuel <= 300) volumeManuel = b.volumeManuel;
    else errors.push('volume invalide');
  }
  const volumeSource = volumeManuel != null && b.volumeSource === 'calculateur' ? 'calculateur' : '';

  const services = Array.isArray(b.services) ? b.services : [];
  if (!Array.isArray(b.services ?? []) || services.length > 5 || services.some((s) => typeof s !== 'string' || !TARIFS.services[s])) errors.push('services invalides');
  const moment = pick(b.moment ?? '', ['matin', 'midi', 'soir'] as const, 'moment d\'appel', true);

  const a = (b.attribution && typeof b.attribution === 'object' ? b.attribution : {}) as Record<string, unknown>;
  const attribution = {
    utm_source: str(a.utm_source, 200) ?? '', utm_medium: str(a.utm_medium, 200) ?? '', utm_campaign: str(a.utm_campaign, 200) ?? '',
    utm_term: str(a.utm_term, 200) ?? '', utm_content: str(a.utm_content, 200) ?? '', gclid: str(a.gclid, 200) ?? '',
    landing: str(a.landing, 300) ?? '', referrer: str(a.referrer, 300) ?? '',
  };
  const page = str(b.page, 200) ?? '';

  if (errors.length) return { ok: false, errors };
  return {
    ok: true,
    lead: {
      prenom: prenom as string, tel, email, consentement: true, dep, arr, date, flex, type, etageDep, ascDep, etageArr, ascArr, quantite,
      volumeManuel, volumeSource, services: [...new Set(services as string[])], moment,
      estimationAffichee: str(b.estimationAffichee, 100) ?? '', page: page.startsWith('/') ? page : '', attribution,
    },
  };
}
