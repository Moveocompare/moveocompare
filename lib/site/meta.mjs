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
/** Titre d'une page ville : « Déménageur [Ville] : devis gratuits et prix immédiat » (60 caractères au plus),
 *  sinon « Déménageur [Ville] : devis gratuits ». */
export const cityTitle = (nom) => {
  const t = `Déménageur ${nom} : devis gratuits et prix immédiat`;
  return t.length <= TITLE_MAX ? t : `Déménageur ${nom} : devis gratuits`;
};
/** H1 d'une page ville : « Déménageur à [Ville] : votre prix tout de suite ». */
export const cityH1 = (a) => `Déménageur ${a}&nbsp;: votre prix tout de suite`;
/** Description d'une page ville : « déménageurs », « devis gratuits », la ville et « prix immédiat ». */
export const cityDesc = (nom) => fitDesc(
  `Déménageur à ${nom} : prix immédiat pour votre logement, puis devis gratuits des déménageurs qui couvrent votre trajet. Stationnement, tarifs, conseils.`,
  `Déménageur à ${nom} : prix immédiat pour votre logement, puis devis gratuits des déménageurs qui couvrent votre trajet. Stationnement et conseils.`,
  `Déménageur à ${nom} : prix immédiat du studio à la maison, puis devis gratuits des déménageurs qui couvrent votre trajet. Stationnement du camion.`,
  `Déménageur à ${nom} : prix immédiat, puis devis gratuits des déménageurs qui couvrent votre trajet. Prix du studio à la maison, stationnement du camion.`,
);
/** Description d'une page trajet. */
export const routeDesc = (a, b, km) => fitDesc(
  `Déménagement ${a} – ${b} (${km} km) : prix du studio à la maison, effet de la haute saison, stationnement à l'arrivée. Estimation immédiate, devis gratuits.`,
  `Déménagement ${a} – ${b} (${km} km) : prix du studio à la maison, haute saison, stationnement à l'arrivée. Estimation immédiate et devis gratuits.`,
  `Déménagement ${a} – ${b} (${km} km) : prix du studio à la maison, haute saison, stationnement. Estimation immédiate et devis gratuits.`,
  `Déménagement ${a} – ${b} (${km} km) : prix du studio à la maison, haute saison, stationnement. Estimation immédiate, devis gratuits.`,
  `Déménager de ${a} à ${b} (${km} km) : prix du studio à la maison, haute saison, stationnement. Estimation et devis gratuits.`,
);
