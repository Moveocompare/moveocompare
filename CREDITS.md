# Crédits photo

Les photos du site viennent de Pexels. La [licence Pexels](https://www.pexels.com/license/) autorise l'usage commercial gratuit, sans obligation de citer l'auteur. Nous les citons quand même ici.

| Fichier dans `public/assets/img/` | Où elle apparaît | Photo d'origine | Auteur |
|---|---|---|---|
| `accueil-couple-cartons-960.webp`, `-560.webp` | Accueil, en haut de page | [Happy young couple among boxes at new home](https://www.pexels.com/photo/happy-young-couple-among-boxes-at-new-home-4246186/) | Ketut Subiyanto |
| `appel-final-pieces-cartons-1920.webp`, `-960.webp` | Accueil, appel final (photo assombrie) | [Couple unpacking carton boxes with household in new apartment](https://www.pexels.com/photo/couple-unpacking-carton-boxes-with-household-in-new-apartment-7204019/) | SHVETS production |

## Photos des articles et des pages villes

Une photo par page, jamais réutilisée ailleurs. Les originaux sont rangés dans `tools/photos-src/` (non versionnés) ; `tools/photos.mjs` les recadre (16:9 pour les articles, 4:5 pour les villes) et les exporte en AVIF, WebP et JPEG.

| Fichier (`public/assets/img/`) | Page | Photo d'origine | Auteur et licence |
|---|---|---|---|
| `blog/prix-demenagement-ce-qui-fait-varier-*` | Article « Prix d'un déménagement » | [Pexels 7203789](https://www.pexels.com/photo/young-man-carrying-heap-of-cardboard-boxes-during-relocation-in-new-flat-7203789/) | licence Pexels |
| `blog/calculer-volume-demenagement-*` | Article « Calculer le volume » | [Pexels 7203788](https://www.pexels.com/photo/pile-of-cardboard-boxes-scattered-on-floor-during-relocation-7203788/) | licence Pexels |
| `blog/checklist-demenagement-*` | Article « Checklist » | [Pexels 4506243](https://www.pexels.com/photo/crop-woman-taking-notes-in-clipboard-near-carton-boxes-4506243/) | licence Pexels |
| `blog/demenager-haute-saison-*` | Article « Haute saison » | [Pexels 4246267, Ketut Subiyanto](https://www.pexels.com/photo/couple-carrying-carton-boxes-while-moving-out-of-old-home-4246267/) | licence Pexels |
| `blog/demenagement-paris-guide-complet-*` | Article « Déménager à Paris » | [Pexels 20496389](https://www.pexels.com/photo/beautiful-buildings-in-a-city-of-paris-france-20496389/) | licence Pexels |
| `ville-paris-*` | Page Paris | [Avenue des Champs-Élysées from top of Arc de triomphe](https://commons.wikimedia.org/wiki/File:Avenue_des_Champs-Elys%C3%A9es_from_top_of_Arc_de_triomphe_Paris.jpg) | Jebulon, CC0 |
| `ville-lyon-*` | Page Lyon | [Pexels 8430273](https://www.pexels.com/photo/view-of-the-notre-dame-de-fourviere-basilica-in-lyon-france-8430273/) | licence Pexels |
| `ville-marseille-*` | Page Marseille | [Marseille, Vieux-Port (panorama)](https://commons.wikimedia.org/wiki/File:1_marseille_vieux_port_pano.jpg) | Chensiyuan, CC BY-SA 4.0 |
| `ville-bordeaux-*` | Page Bordeaux | [Place de la Bourse et le miroir d'eau](https://commons.wikimedia.org/wiki/File:138_-_Place_de_la_Bourse_et_le_miroir_d%27eau_-_Bordeaux.jpg) | Patrick Despoix, CC BY-SA 4.0 |
| `ville-toulouse-*` | Page Toulouse | [Pexels 30753301](https://www.pexels.com/photo/bustling-street-in-historic-toulouse-30753301/) | TBD Traveller, licence Pexels |
| `ville-nice-*` | Page Nice | [Nice from Castle Hill](https://commons.wikimedia.org/wiki/File:Nice_from_Castle_Hill_01.jpg) | Spike, CC BY-SA 4.0 |

Les photos Wikimedia sous CC BY-SA demandent de citer l'auteur et la licence : c'est fait ici et sur la page Mentions légales (rubrique « Crédits photo »). Les recadrages de ces photos restent sous la même licence.

Les images `etape-1-logement.webp`, `etape-2-estimation.webp` et `etape-3-devis.webp` sont des captures du formulaire du site lui-même.

## Remplacer une photo

1. Préparez votre image au même format : portrait 4:5 (par exemple 960 × 1200 px) pour l'accueil et les villes, paysage 3:2 (1920 × 1280 px) pour l'appel final.
2. Exportez-la en WebP en deux tailles, avec exactement le même nom de fichier que celle à remplacer.
3. Déposez les deux fichiers dans `public/assets/img/` à la place des anciens. Aucun code à modifier.

Vos propres photos (vraie équipe, vrais clients avec leur accord) seront toujours plus convaincantes que des photos de banque d'images.

### Ajouts du 23 décembre 2026 (pages villes et articles)

| Fichier | Page | Source | Auteur / licence |
|---|---|---|---|
| `ville-nantes-*` | Page Nantes | [Pexels 29477010](https://www.pexels.com/photo/29477010/) | licence Pexels |
| `ville-lille-*` | Page Lille | [Pexels 12040634](https://www.pexels.com/photo/12040634/) | licence Pexels |
| `ville-strasbourg-*` | Page Strasbourg | [Pexels 22591531](https://www.pexels.com/photo/22591531/) | licence Pexels |
| `ville-rennes-*` | Page Rennes | [Pexels 30504816](https://www.pexels.com/photo/30504816/) | licence Pexels |
| `ville-montpellier-*` | Page Montpellier | [Pexels 20350451](https://www.pexels.com/photo/20350451/) | licence Pexels |
| `blog/demenagement-longue-distance-*` | Article « Longue distance » | [Pexels 14091245](https://www.pexels.com/photo/a-truck-moving-on-the-road-14091245/) | licence Pexels |
| `blog/comparer-devis-demenagement-*` | Article « Comparer des devis » | [Pexels 4506260](https://www.pexels.com/photo/happy-male-taking-notes-with-carton-boxes-4506260/) | licence Pexels |
| `blog/stationnement-demenagement-*` | Article « Stationnement » | [Pexels 7464401](https://www.pexels.com/photo/men-working-for-a-moving-company-7464401/) | licence Pexels |
