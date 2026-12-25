// Balises de résultat de recherche : titre de 60 caractères au plus, description de 140 à 155 caractères.
export const TITLE_MAX = 60, DESC_MIN = 140, DESC_MAX = 155;
const SUFFIX = ' | Moveocompare';
/** Titre de l'onglet : « … | Moveocompare » seulement si le tout tient en 60 caractères. */
export const fullTitle = (t) => ((t + SUFFIX).length <= TITLE_MAX ? t + SUFFIX : t);
/** Première description (parmi les variantes) de 140 à 155 caractères ; sinon la plus proche. */
export function fitDesc(...variants) {
  const ok = variants.find((v) => v.length >= DESC_MIN && v.length <= DESC_MAX);
  if (ok) return ok;
  const gap = (v) => (v.length < DESC_MIN ? DESC_MIN - v.length : v.length > DESC_MAX ? v.length - DESC_MAX : 0);
  return variants.slice().sort((a, b) => gap(a) - gap(b))[0];
}
/** Description d'une page ville (anciennes et nouvelles villes : même modèle). */
export const cityDesc = (nom, de) => fitDesc(
  `Déménagement à ${nom} ou au départ ${de} : prix du studio à la maison, stationnement du camion, trajets fréquents. Estimation immédiate, devis gratuits.`,
  `Déménagement à ${nom} ou au départ ${de} : prix du studio à la maison, stationnement du camion et trajets fréquents. Estimation immédiate et devis gratuits.`,
  `Déménagement à ${nom} ou au départ ${de} : prix calculés du studio à la maison, stationnement du camion, trajets fréquents. Estimation immédiate et devis gratuits.`,
  `Déménager à ${nom} : prix du studio à la maison, stationnement du camion, trajets fréquents. Estimation immédiate et devis gratuits, sans engagement.`,
  `Déménagement à ${nom} : prix du studio à la maison, stationnement, trajets fréquents. Estimation immédiate, devis gratuits.`,
);
/** Description d'une page trajet. */
export const routeDesc = (a, b, km) => fitDesc(
  `Déménagement ${a} – ${b} (${km} km) : prix du studio à la maison, effet de la haute saison, stationnement à l'arrivée. Estimation immédiate, devis gratuits.`,
  `Déménagement ${a} – ${b} (${km} km) : prix du studio à la maison, haute saison, stationnement à l'arrivée. Estimation immédiate et devis gratuits.`,
  `Déménagement ${a} – ${b} (${km} km) : prix du studio à la maison, haute saison, stationnement. Estimation immédiate et devis gratuits.`,
  `Déménagement ${a} – ${b} (${km} km) : prix du studio à la maison, haute saison, stationnement. Estimation immédiate, devis gratuits.`,
  `Déménager de ${a} à ${b} (${km} km) : prix du studio à la maison, haute saison, stationnement. Estimation et devis gratuits.`,
);
