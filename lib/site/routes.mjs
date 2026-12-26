// Adresses du site : la liste des pages, leurs URL propres et les redirections.
// Utilisé par le moteur de pages (lib/site/engine.mjs) et par next.config.ts.
// Adresse officielle de chaque page : sans .html et sans « / » final. Toute autre forme (.html, « / » final, .html/)
// redirige en 301, en un seul saut. Sur Netlify, www mène à https://moveocompare.fr par une seule règle (netlify.toml).
import fs from 'node:fs';
import path from 'node:path';

import { NOUVELLES, TRAJETS, HUB, cityRel } from './seo.mjs';

export const SITE = 'https://moveocompare.fr';
export const CITIES = [['paris', 'Paris'], ['lyon', 'Lyon'], ['marseille', 'Marseille'], ['bordeaux', 'Bordeaux'], ['toulouse', 'Toulouse'], ['nice', 'Nice']];
export const TOOL_PAGES = ['outils/calcul-volume-demenagement.html', 'outils/checklist-demenagement.html'];
/* Articles fusionnés : l'ancienne adresse redirige vers l'article qui reprend son contenu */
export const MERGED = [['blog/combien-coute-demenagement.html', 'blog/prix-demenagement-ce-qui-fait-varier.html']];
/* Pages au contenu écrit à la main (content/pages/…) : seuls l'en-tête et le pied de page sont générés */
export const KEPT = ['404.html', 'merci.html', 'cgu.html', 'cookies.html', 'mentions-legales.html', 'politique-confidentialite.html',
  ...CITIES.map(([s]) => `villes/demenagement-${s}.html`)];

export const articleSlugs = (root = process.cwd()) => fs.readdirSync(path.join(root, 'content/blog')).filter((f) => f.endsWith('.mdx')).map((f) => f.replace(/\.mdx$/, '')).sort();

/* Toutes les pages servies (sauf 404, servie par app/not-found.tsx) */
export const allPages = (root) => ['index.html', ...KEPT.filter((r) => r !== '404.html'), 'blog.html', ...TOOL_PAGES, ...articleSlugs(root).map((s) => `blog/${s}.html`),
  ...NOUVELLES.map(cityRel), HUB, ...TRAJETS.map((t) => t.rel), DESIGN_SYSTEM, PARTNER_PAGE, BADGE_PAGE, HOW_PAGE, ABOUT_PAGE];
/* Candidature des déménageurs partenaires */
export const PARTNER_PAGE = 'devenir-partenaire.html';
/* Information loyale (art. L111-7 du Code de la consommation) et présentation */
export const HOW_PAGE = 'comment-nous-fonctionnons.html';
export const ABOUT_PAGE = 'a-propos.html';
/* Page interne (non indexée) : la bibliothèque de composants */
export const DESIGN_SYSTEM = 'design-system.html';
/* Badge « Partenaire Moveocompare » (non indexée, hors plan du site) */
export const BADGE_PAGE = 'partenaires/badge.html';

/* « villes/demenagement-lyon.html » → « /villes/demenagement-lyon » ; « index.html » → « / » */
export const clean = (rel) => (rel === 'index.html' ? '/' : '/' + rel.replace(/\.html$/, ''));

export const OLD_BRAND = [
  ['/favicon.svg', '/brand/favicon.svg'], ['/favicon-16.png', '/brand/favicon-16.png'], ['/favicon-32.png', '/brand/favicon-32.png'],
  ['/apple-touch-icon.png', '/brand/apple-touch-icon.png'], ['/assets/logo/og-image.png', '/brand/og-image.png'],
  ['/assets/logo/logo.svg', '/brand/logo.svg'], ['/assets/logo/logo-light.svg', '/brand/logo-fond-nuit.svg'], ['/assets/logo/logo-icon.svg', '/brand/icone.svg'],
  ['/assets/logo/logo-email.png', '/brand/logo-email@2x.png'], ['/assets/logo/icon-192.png', '/brand/icon-192.png'],
  ['/assets/logo/icon-512.png', '/brand/icon-512.png'], ['/assets/logo/icon-maskable-512.png', '/brand/icon-maskable-512.png'],
];

/* Redirections 301, en un seul saut. D'abord les cas particuliers (anciennes adresses, articles fusionnés, ancien logo),
   puis trois règles génériques valables pour toutes les pages : « .html », « .html/ » et « / » final → adresse sans .html.
   Next.js applique la première règle qui correspond : l'ordre compte. /api et /_next ne sont jamais redirigés,
   ni les pages supprimées exprès (SUPPRIMEES : elles répondent 404 directement, pour sortir de Google). */
export const SUPPRIMEES = ['logo-lab'];
const HORS = `(?!api/|_next/|(?:${SUPPRIMEES.join('|')})\\.html)`;
export function redirectRules(root) {
  void root;
  const r = (source, destination) => ({ source, destination, statusCode: 301 });
  const rules = [r('/index.html', '/'), r('/index.html/', '/')];
  rules.push(r('/confidentialite', '/politique-confidentialite'), r('/confidentialite/', '/politique-confidentialite'));
  for (const [from, to] of MERGED) for (const x of ['.html', '.html/', '', '/']) rules.push(r(clean(from) + x, clean(to)));
  for (const [s] of CITIES) for (const x of ['', '/', '.html', '.html/']) rules.push(r(`/demenagement-${s}${x}`, `/villes/demenagement-${s}`));
  // Ancien logo : ses adresses (partages déjà en cache, e-mails envoyés, icône iPhone demandée à la racine) mènent au nouveau
  for (const [from, to] of OLD_BRAND) rules.push(r(from, to));
  // Règles génériques (anciens liens, favoris)
  rules.push(r(`/:path(${HORS}.+)\\.html/`, '/:path'), r(`/:path(${HORS}.+)\\.html`, '/:path'), r(`/:path(${HORS}.+)/`, '/:path'));
  return rules;
}

/* Réécritures : l'adresse en .html (officielle) sert la page de l'URL propre, sans redirection */
export function rewriteRules(root) {
  void root; return []; // plus de réécriture : les adresses en .html redirigent (301) vers l'adresse sans .html
}

/* Domaine www : une seule règle par protocole dans netlify.toml (forcée, appliquée avant le site).
   http://moveocompare.fr → https : réglage « Force HTTPS » de Netlify. */
export const WWW_RULES = ['https://www.moveocompare.fr', 'http://www.moveocompare.fr'].map((h) => ({ from: h + '/*', to: SITE + '/:splat' }));
