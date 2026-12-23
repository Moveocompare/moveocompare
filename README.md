# Moveocompare — site Next.js

Comparateur de devis de déménagement. Next.js (App Router, TypeScript), pages générées à la construction.
Les visiteurs reçoivent du HTML statique, avec les scripts du site (`public/js/`) et aucun JavaScript de Next.js ni de React.

## Commandes

| Commande | Effet |
| --- | --- |
| `npm install` | installe les dépendances (une fois) |
| `npm run dev` | site en local sur http://localhost:3000, rechargé à chaque modification |
| `npm run build` | construit le site (compile `lib/tarifs.ts` pour le navigateur, minifie la CSS, génère les pages) |
| `npm test` | construit si besoin, démarre le site en **mode test** (aucun e-mail réel), lance tous les tests |
| `node tests/visual.mjs` | compare l'ancien site et le nouveau, page par page (les deux serveurs doivent tourner) |

## Où modifier quoi

| Quoi | Où |
| --- | --- |
| Articles du blog | `content/blog/*.mdx` (en-tête YAML, texte en Markdown, tableaux et encadrés en HTML) |
| Pages villes, pages légales, merci, 404 | `content/pages/…` (HTML : seuls l'en-tête et le pied de page sont générés) |
| Chiffres, avis, partenaires, entreprise, volumes des meubles | `content/data/*.json` (voir `AIDE-AVIS.md`) |
| Accueil, page blog, outils, en-tête, pied de page, FAQ | `lib/site/engine.mjs` |
| Prix (moteur d'estimation) | `lib/tarifs.ts` (utilisé par le navigateur, les pages et le serveur) |
| Styles | `styles/site.css` (la version minifiée `public/css/site.min.css` est produite à la construction) |
| Adresses, redirections 301 | `lib/site/routes.mjs` |
| Envoi des demandes de devis | `app/api/devis/route.ts` et `lib/lead/` (validation, anti-spam, origine, e-mails) |
| Photos | `tools/photos.mjs` (originaux dans `tools/photos-src/`, crédits dans `CREDITS.md`) |

## Demandes de devis (Resend)

Le formulaire envoie la demande à `/api/devis`. Le serveur vérifie chaque champ, bloque les robots
(champ piège, 5 demandes par heure et par adresse IP), calcule l'estimation et la source du contact
(google_ads, seo, ia, direct, autre), puis envoie deux e-mails via Resend :

1. à contact@moveocompare.fr : la demande complète et son origine (page d'arrivée, site référent, gclid, utm) ;
2. au client : le récapitulatif et l'estimation.

Expéditeur : `Moveocompare <bonjour@mail.moveocompare.fr>`. Réponse à : contact@moveocompare.fr (e-mail client),
adresse du client (e-mail interne, pour lui répondre directement).

La clé Resend vient **uniquement** de la variable d'environnement `RESEND_API_KEY` (voir `.env.example`).
Elle n'est jamais écrite dans le code.

## Mesure (Google)

GA4 (G-2BC8LJBT5D) et Google Ads (AW-18203640088) : mode consentement v2, tout refusé par défaut ;
le script Google n'est chargé qu'après « Accepter ». La conversion Google Ads est envoyée au chargement de /merci,
une fois par demande envoyée.
