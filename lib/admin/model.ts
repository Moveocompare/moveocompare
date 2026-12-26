// Vocabulaire du back-office : statuts, libellés, départements, zone.
export const STATUTS = ['nouveau', 'a_rappeler', 'transmis', 'devis_envoyes', 'gagne', 'perdu', 'faux_contact'] as const;
export type Statut = (typeof STATUTS)[number];
export const STATUT_LABEL: Record<Statut, string> = {
  nouveau: 'Nouveau', a_rappeler: 'À rappeler', transmis: 'Transmis', devis_envoyes: 'Devis envoyés',
  gagne: 'Gagné', perdu: 'Perdu', faux_contact: 'Faux contact',
};
export const SOURCES = ['google_ads', 'seo', 'ia', 'direct', 'autre'] as const;
export const SOURCE_LABEL: Record<string, string> = { google_ads: 'Google Ads', seo: 'SEO', ia: 'IA', direct: 'Direct', autre: 'Autre' };
export const LOGEMENT_LABEL: Record<string, string> = { studio: 'Studio', t2: 'T2', t3: 'T3', t4: 'T4 et +', maison: 'Maison' };
export const FLEX_LABEL: Record<string, string> = { fixe: 'Date fixe', semaine: '± 1 semaine', mois: '± 1 mois' };
export const MOMENT_LABEL: Record<string, string> = { matin: 'Matin', midi: 'Midi', soir: 'Soir' };
export const ETAGE_LABEL: Record<string, string> = { '0': 'Rez-de-chaussée', '1-2': '1er ou 2e', '3-4': '3e ou 4e', '5+': '5e ou plus' };
export const QUANTITE_LABEL: Record<string, string> = { peu: 'Peu', normal: 'Normal', beaucoup: 'Beaucoup' };
export const OPTIONS = { emballage: 'Emballage des cartons', montage: 'Démontage et remontage', gardeMeuble: 'Garde-meuble' } as Record<string, string>;
export const FORMULES = { economique: 'Économique', standard: 'Standard', cle_en_main: 'Clé en main' } as Record<string, string>;
/** Les 5 documents obligatoires avant toute activation (règle appliquée aussi par la base, migration 5). */
export const DOCS = {
  registre: 'Inscription au registre des transporteurs', kbis: 'Extrait Kbis de moins de 3 mois',
  rc_pro: 'Attestation d\'assurance RC professionnelle', marchandises: 'Assurance des marchandises transportées',
  urssaf: 'Attestation URSSAF de moins de 6 mois',
} as Record<string, string>;
export const DOC_TYPES = Object.keys(DOCS);
/** Validité calculée à partir de la date du document (Kbis : 3 mois ; URSSAF : 6 mois). */
export const DOC_DUREE_MOIS: Record<string, number> = { kbis: 3, urssaf: 6 };
/** Une alerte apparaît dans le back-office ce nombre de jours avant l'expiration. */
export const DOC_ALERTE_JOURS = 15;
export const COMMISSION_LABEL: Record<string, string> = { a_facturer: 'À facturer', facturee: 'Facturée', payee: 'Payée' };
export const APP_STATUT_LABEL: Record<string, string> = { a_verifier: 'À vérifier', documents_demandes: 'Documents demandés', convertie: 'Convertie', refusee: 'Refusée' };

/** Département à partir du code postal : 75001 → 75 ; 20000 → 2A ; 20200 → 2B ; 97400 → 974. */
export function deptOf(cp: string | null | undefined): string {
  const c = String(cp || '').trim();
  if (!/^\d{5}$/.test(c)) return '';
  if (c.startsWith('97') || c.startsWith('98')) return c.slice(0, 3);
  if (c.startsWith('20')) return +c < 20200 ? '2A' : '2B';
  return c.slice(0, 2);
}

/** Liste « 75, 92 93 ; 2a » → ['75', '92', '93', '2A'] ; « toute la France » ou « * » → ['*']. */
export function parseDepts(v: string | null | undefined): string[] {
  const s = String(v || '').trim();
  if (!s) return [];
  if (/^\*$|toute|france/i.test(s)) return ['*'];
  return [...new Set(s.toUpperCase().split(/[\s,;]+/).map((x) => (/^\d$/.test(x) ? '0' + x : x)).filter((x) => /^(\d{2,3}|2A|2B)$/.test(x)))];
}
export const showDepts = (d: string[] | null | undefined) => (!d || !d.length ? 'aucun' : d.includes('*') ? 'toute la France' : d.join(', '));

/** Hors zone : départ ou arrivée hors des départements de la zone configurée. */
export function isHorsZone(zone: string[], depDept: string, arrDept: string): boolean {
  if (!zone.length || zone.includes('*')) return false;
  return [depDept, arrDept].some((d) => !d || !zone.includes(d));
}

export const euros = (n: number | string | null | undefined) => (n == null || n === '' ? '' : Math.round(Number(n)).toLocaleString('fr-FR').replace(/\s/g, ' ') + ' €');
export const frDate = (d: string | Date | null | undefined) => {
  if (!d) return '';
  const x = typeof d === 'string' ? new Date(d.length === 10 ? d + 'T12:00:00' : d) : d;
  return x.toLocaleDateString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric' });
};
export const frDateTime = (d: string | Date | null | undefined) => {
  if (!d) return '';
  return new Date(d).toLocaleString('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};
export const formatPhone = (v: string | null | undefined) => String(v || '').replace(/[\s.\-()]/g, '').replace(/^(\+33|0033)/, '0').replace(/(\d{2})(?=\d)/g, '$1 ').trim();
export const telHref = (v: string | null | undefined) => 'tel:' + String(v || '').replace(/[\s.\-()]/g, '').replace(/^0033/, '+33').replace(/^0(?=\d{9}$)/, '+33');
export const waHref = (v: string | null | undefined, text = '') => {
  const n = String(v || '').replace(/[\s.\-()+]/g, '').replace(/^0033/, '33').replace(/^0(?=\d{9}$)/, '33');
  return `https://wa.me/${n}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
};
export const siteUrl = () => (process.env.SITE_URL || 'https://moveocompare.fr').replace(/\/$/, '');
