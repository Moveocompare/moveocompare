/* ==========================================================================
   Moveocompare — moteur d'estimation (unique)
   Utilisé par le formulaire, les « exemples indicatifs » de l'accueil, les pages
   (tableaux de prix) et le serveur (e-mail de récapitulatif).
   Le navigateur reçoit ce même code, compilé dans public/js/tarifs.js
   (scripts/prepare.mjs, avant chaque construction).
   ========================================================================== */

/* ──────────────────────────────────────────────────────────────────────────
   1. PARAMÈTRES TARIFAIRES — à ajuster librement
   Prix moyens du marché français (déménagement par un professionnel,
   formule standard : chargement, transport, déchargement).
   ────────────────────────────────────────────────────────────────────────── */
export type Etage = '0' | '1-2' | '3-4' | '5+';
export type Logement = 'studio' | 't2' | 't3' | 't4' | 'maison';
export type Quantite = 'peu' | 'normal' | 'beaucoup';
export type Service = 'emballage' | 'montage' | 'gardeMeuble';

export const TARIFS = {
  forfaitDossier: 150,          // € : déplacement de l'équipe, matériel, couvertures
  mainOeuvreParM3: 35,          // € par m³ : chargement + déchargement
  coutKmBase: 0.9,              // € par km de route : camion
  coutKmParM3: 0.025,           // € par km et par m³ : camion plus grand, carburant
  coefRoutier: 1.25,            // distance route ≈ distance à vol d'oiseau × 1,25
  courteDistanceKm: 15,         // en dessous (ou même commune) : trajet intra-ville
  forfaitCourteDistance: 60,    // € : remplace le coût kilométrique pour un trajet court
  longueDistance: { seuilKm: 600, supplement: 250 }, // € : nuit de l'équipe
  etageSansAscenseurParM3: 3,   // € par m³ et par étage, sans ascenseur (au départ et à l'arrivée)
  // Étage retenu pour chaque tranche du formulaire (milieu de la tranche ; 5 pour « 5 et plus »)
  etages: { '0': 0, '1-2': 1.5, '3-4': 3.5, '5+': 5 } as Record<string, number>,
  etagesLibelles: { '0': 'rez-de-chaussée', '1-2': '1er ou 2e étage', '3-4': '3e ou 4e étage', '5+': '5e étage ou plus' } as Record<string, string>,
  hauteSaison: { mois: [6, 7, 8, 9], coef: 1.15 },   // juin à septembre : +15 %
  services: {
    emballage: { fixe: 0, parM3: 12, libelle: 'Emballage des cartons' },
    montage: { fixe: 120, parM3: 3, libelle: 'Démontage et remontage' },
    gardeMeuble: { fixe: 150, parM3: 20, libelle: 'Garde-meuble (1er mois)' },
  } as Record<string, { fixe: number; parM3: number; libelle: string }>,
  prixMinimum: 290,             // € : en dessous, aucun déménageur ne se déplace
  fourchette: { bas: 0.85, haut: 1.2 },     // fourchette affichée autour du calcul
  arrondi: 10,                  // arrondi à 10 €
  corseSurMesure: true,         // traversée maritime : pas d'estimation automatique
};

/* Volumes déduits (m³) selon le logement et la quantité d'affaires */
export const VOLUMES = {
  logement: { studio: 10, t2: 20, t3: 30, t4: 45, maison: 60 } as Record<string, number>,
  quantite: { peu: 0.75, normal: 1, beaucoup: 1.3 } as Record<string, number>,
  // Au-delà, on soupçonne une confusion entre m² (surface) et m³ (volume)
  maxPlausible: { studio: 20, t2: 35, t3: 50, t4: 75, maison: 130 } as Record<string, number>,
  habituel: { studio: '6 à 15', t2: '15 à 30', t3: '25 à 45', t4: '40 à 65', maison: '50 à 100' } as Record<string, string>,
  // Calculateur : tranches qui se suivent sans trou ni chevauchement (volumes arrondis à 0,5 m³).
  // Sous « petit » : petit volume ; puis studio jusqu'à 15 exclu, T2 jusqu'à 25 exclu, etc.
  petit: 6,
  bornes: { studio: 15, t2: 25, t3: 40, t4: 55 } as Record<string, number>,
};

/* ──────────────────────────────────────────────────────────────────────────
   2. CALCUL (ne pas modifier sauf besoin)
   ────────────────────────────────────────────────────────────────────────── */
export interface Lieu { lat?: number | null; lon?: number | null; cp?: string; citycode?: string; city?: string; label?: string }
export interface Acces { cote: string; etage: string | number; ascenseur?: string }
export interface Params {
  dep: Lieu | null | undefined; arr: Lieu | null | undefined; volume: number | null | undefined;
  type?: string; acces?: Acces[]; etage?: string | number; ascenseur?: string;
  mois?: number | null; services?: string[];
}
export interface Ligne { cle: string; libelle: string; montant: number }
export type Estimation =
  | { surMesure: true; raison: 'adresse' | 'hors-metropole' | 'corse' | 'volume' }
  | { surMesure: false; km: number; court: boolean; volume: number; total: number; bas: number; haut: number; detail: Ligne[] };

function haversine(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const R = 6371;
  const rad = (d: number) => d * Math.PI / 180;
  const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.asin(Math.sqrt(h));
}
export function hasCoords(p: Lieu | null | undefined): p is Lieu & { lat: number; lon: number } {
  return !!p && typeof p.lat === 'number' && typeof p.lon === 'number' && !isNaN(p.lat) && !isNaN(p.lon);
}
export function zone(p: Lieu & { lat: number; lon: number }): 'outremer' | 'corse' | 'metro' {
  const cp = p.cp || '';
  if (/^9[78]/.test(cp)) return 'outremer';
  if (/^20/.test(cp) || (!cp && p.lon > 8.4 && p.lat < 43.1)) return 'corse';
  if (p.lat < 41.2 || p.lat > 51.2 || p.lon < -5.3 || p.lon > 9.7) return 'outremer';
  return 'metro';
}
export function roadKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  return Math.round(haversine(a, b) * TARIFS.coefRoutier);
}
// Logement le plus proche d'un volume : seuils à mi-chemin entre les volumes de référence (VOLUMES.logement)
export function typeFromVolume(v: number): Logement {
  const order: Logement[] = ['studio', 't2', 't3', 't4'], B = VOLUMES.bornes, r = Math.round(v * 2) / 2;
  for (const t of order) if (r < B[t]) return t;
  return 'maison';
}
export function autoVolume(type: string | null | undefined, quantite?: string | null): number | null {
  if (!type || !VOLUMES.logement[type]) return null;
  return Math.round(VOLUMES.logement[type] * (VOLUMES.quantite[quantite || 'normal'] || 1));
}
// Espace insécable classique : l'espace fine (U+202F) manque dans certaines polices
export function num(n: number): string { return Math.round(n).toLocaleString('fr-FR').replace(/[  \s]/g, ' '); }
const round = (n: number) => Math.round(n / TARIFS.arrondi) * TARIFS.arrondi;
// Volumes : arrondis à 0,5 m³ près, partout (calculateur, bouton, formulaire, devis)
export function half(v: number): number { return Math.round(v * 2) / 2; }
export function vol(v: number): string { return String(half(v)).replace('.', ','); }
export function euros(n: number): string { return num(n) + ' €'; }

/**
 * p = { dep:{lat,lon,cp,citycode}, arr:{…}, volume, type,
 *       acces: [{ cote:'Départ'|'Arrivée', etage:'0'|'1-2'|'3-4'|'5+', ascenseur:'oui'|'non' }]
 *       (ou, pour les exemples : etage (nombre), ascenseur),
 *       mois (1-12 ou null), services: ['emballage', …] }
 * Renvoie { surMesure:true, raison } ou { bas, haut, km, court, volume, detail:[…] }
 */
export function estimate(p: Params): Estimation {
  const d = p.dep, a = p.arr, v = p.volume;
  if (!hasCoords(d) || !hasCoords(a)) return { surMesure: true, raison: 'adresse' };
  const zd = zone(d), za = zone(a);
  if (zd === 'outremer' || za === 'outremer') return { surMesure: true, raison: 'hors-metropole' };
  if (TARIFS.corseSurMesure && (zd === 'corse') !== (za === 'corse')) return { surMesure: true, raison: 'corse' };
  if (!v) return { surMesure: true, raison: 'volume' };

  const km = roadKm(d, a);
  const court = km < TARIFS.courteDistanceKm || (!!d.citycode && d.citycode === a.citycode);
  const detail: Ligne[] = [];
  const forfait = TARIFS.forfaitDossier;
  const mo = v * TARIFS.mainOeuvreParM3;
  let transport = court ? TARIFS.forfaitCourteDistance : km * (TARIFS.coutKmBase + TARIFS.coutKmParM3 * v);
  if (km >= TARIFS.longueDistance.seuilKm) transport += TARIFS.longueDistance.supplement;
  detail.push({ cle: 'distance', libelle: court ? 'Trajet court (moins de ' + TARIFS.courteDistanceKm + ' km)' : 'Transport sur environ ' + num(km) + ' km' + (km >= TARIFS.longueDistance.seuilKm ? ', nuit de l\'équipe comprise' : ''), montant: transport });
  detail.push({ cle: 'volume', libelle: 'Chargement et déchargement de ' + vol(v) + ' m³', montant: mo });
  detail.push({ cle: 'forfait', libelle: 'Déplacement de l\'équipe et matériel', montant: forfait });

  let total = forfait + mo + transport;
  const acces: Acces[] = p.acces || [{ cote: '', etage: p.type === 'maison' ? 0 : (parseInt(String(p.etage), 10) || 0), ascenseur: p.ascenseur }];
  acces.forEach((x) => {
    const n = typeof x.etage === 'number' ? x.etage : (TARIFS.etages[x.etage] || 0);
    if (!n) return;
    let lib = typeof x.etage === 'number' ? n + (n === 1 ? 'er' : 'e') + ' étage' : TARIFS.etagesLibelles[x.etage];
    lib = (x.cote ? x.cote + ' : ' : '') + lib + (x.ascenseur === 'non' ? ' sans ascenseur' : ' avec ascenseur');
    const et = x.ascenseur === 'non' ? n * v * TARIFS.etageSansAscenseurParM3 : 0;
    total += et;
    detail.push({ cle: 'etage', libelle: lib.charAt(0).toUpperCase() + lib.slice(1), montant: et });
  });
  (p.services || []).forEach((s) => {
    const t = TARIFS.services[s];
    if (!t) return;
    const m = t.fixe + t.parM3 * v;
    total += m;
    detail.push({ cle: 'service', libelle: t.libelle, montant: m });
  });
  if (p.mois && TARIFS.hauteSaison.mois.indexOf(p.mois) !== -1) {
    const s = total * (TARIFS.hauteSaison.coef - 1);
    total += s;
    detail.push({ cle: 'saison', libelle: 'Haute saison (juin à septembre) : +' + Math.round((TARIFS.hauteSaison.coef - 1) * 100) + ' %', montant: s });
  } else {
    detail.push({ cle: 'saison', libelle: p.mois ? 'Hors haute saison' : 'Date non précisée : tarif hors haute saison', montant: 0 });
  }
  if (total < TARIFS.prixMinimum) {
    detail.push({ cle: 'minimum', libelle: 'Minimum de facturation d\'un déménageur', montant: TARIFS.prixMinimum - total });
    total = TARIFS.prixMinimum;
  }
  return {
    surMesure: false, km, court, volume: v, total,
    bas: round(total * TARIFS.fourchette.bas),
    haut: round(total * TARIFS.fourchette.haut),
    detail,
  };
}

/* Même interface que l'ancien window.MC_PRICING (formulaire, calculateur, exemples) */
export const MC_PRICING = {
  TARIFS, VOLUMES,
  estimate, autoVolume, typeFromVolume, roadKm,
  hasCoords, zone,
  num, half, vol, euros,
};
