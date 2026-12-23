// Adresses du site : la liste des pages, leurs URL propres et les redirections.
// Utilisé par le moteur de pages (lib/site/engine.mjs) et par next.config.ts.
// Les adresses officielles (canonical, plan du site) restent celles du site actuel, en .html ;
// l'URL sans .html affiche la même page ; avec « / » final, redirection 301 vers l'URL sans « / ».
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
  ...NOUVELLES.map(cityRel), HUB, ...TRAJETS.map((t) => t.rel)];

/* « villes/demenagement-lyon.html » → « /villes/demenagement-lyon » ; « index.html » → « / » */
export const clean = (rel) => (rel === 'index.html' ? '/' : '/' + rel.replace(/\.html$/, ''));

/* Redirections 301 (mêmes règles que l'ancien fichier _redirects de Netlify) */
export function redirectRules(root) {
  const r = (source, destination) => ({ source, destination, statusCode: 301 });
  const rules = [];
  for (const rel of allPages(root)) if (rel !== 'index.html') rules.push(r(clean(rel) + '/', clean(rel)));
  rules.push(r('/confidentialite', '/politique-confidentialite'), r('/confidentialite/', '/politique-confidentialite'));
  for (const [from, to] of MERGED) for (const x of ['.html', '', '/']) rules.push(r(clean(from) + x, clean(to)));
  for (const [s] of CITIES) rules.push(r(`/demenagement-${s}`, `/villes/demenagement-${s}`), r(`/demenagement-${s}/`, `/villes/demenagement-${s}`));
  return rules;
}

/* Réécritures : l'adresse en .html (officielle) sert la page de l'URL propre, sans redirection */
export function rewriteRules(root) {
  return allPages(root).map((rel) => ({ source: '/' + rel, destination: clean(rel) }));
}
