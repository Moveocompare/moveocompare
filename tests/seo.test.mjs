// Pages de référencement (trajets, nouvelles villes, page des trajets, nouveaux articles) :
// pages servies, titres et descriptions uniques, un seul H1, données structurées valides, une seule FAQ,
// plan du site complet, aucun lien interne cassé, pas de contenu dupliqué entre pages trajets,
// formulaire prérempli (départ et arrivée), aucune donnée de stationnement sans source.
//   BASE=http://127.0.0.1:3100/ node tests/seo.test.mjs   (lancé par tests/run-all.mjs)
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { allPages } from '../lib/site/routes.mjs';
import { TRAJETS, NOUVELLES, VILLES, HUB, cityRel } from '../lib/site/seo.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3100/';
let pass = 0, fail = 0;
const ok = (c, msg, info = '') => { if (c) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg + (info ? '\n      ' + String(info).slice(0, 400) : '')); } };
const text = (h) => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;|\s+/g, ' ').trim();

const pages = allPages(process.cwd());
const NEW = [HUB, ...TRAJETS.map((t) => t.rel), ...NOUVELLES.map(cityRel), 'blog/demenagement-longue-distance.html', 'blog/stationnement-demenagement.html', 'blog/comparer-devis-demenagement.html'];
console.log(`\nPages SEO : ${TRAJETS.length} trajets, ${NOUVELLES.length} nouvelles villes, page des trajets, 3 articles`);

const html = {};
for (const rel of pages) {
  const r = await fetch(BASE + rel, { redirect: 'manual' });
  html[rel] = r.status === 200 ? await r.text() : '';
}
// Aucun texte « à vérifier » entre crochets ne doit être en ligne (pages et 404)
html['__404'] = await (await fetch(BASE + 'cette-page-n-existe-pas')).text();
const brackets = Object.entries(html).filter(([, h]) => h.includes('[À')).map(([rel, h]) => rel + ' : ' + h.slice(Math.max(0, h.indexOf('[À') - 40), h.indexOf('[À') + 60).replace(/\s+/g, ' '));
ok(!brackets.length, `aucune page ne contient « [À » (${Object.keys(html).length} pages)`, brackets.join(' | '));
const delai = Object.entries(html).filter(([, h]) => /24\s*(?:à|-|–)\s*48\s*h|48\s*h\s*ouvr/i.test(h.replace(/&nbsp;|\u00a0/g, " "))).map(([rel]) => rel);
ok(!delai.length, `délai d'appel : « en général sous 24 h » partout, aucune mention « 24 à 48 h » (${Object.keys(html).length} pages)`, delai.join(" | "));
const homeHtml = await (await fetch(BASE)).text();
ok(/en général sous 24\s*(?:&nbsp;|\u00a0| )h/.test(homeHtml), "accueil : « en général sous 24 h » présent");
delete html['__404'];
const missing = NEW.filter((rel) => !html[rel]);
ok(!missing.length, `${NEW.length} nouvelles pages servies (200)`, missing.join(', '));
const cleanBad = [];
for (const rel of NEW) { const r = await fetch(BASE + rel.replace(/\.html$/, ''), { redirect: 'manual' }); if (r.status !== 200) cleanBad.push(rel + ' ' + r.status); }
ok(!cleanBad.length, 'adresses sans .html servies aussi (200)', cleanBad.join(', '));

// Titres, descriptions, H1, canonical, données structurées, FAQ
const seen = { t: {}, d: {} }, probs = [];
for (const rel of pages) {
  const h = html[rel]; if (!h) continue;
  const t = (h.match(/<title>([^<]*)<\/title>/) || [])[1], d = (h.match(/<meta name="description" content="([^"]*)"/) || [])[1];
  (seen.t[t] ||= []).push(rel); (seen.d[d] ||= []).push(rel);
  if ((h.match(/<h1[\s>]/g) || []).length !== 1) probs.push(`${rel} : H1 ≠ 1`);
  if (!/<meta name="robots" content="[^"]*noindex/.test(h) && !h.includes(`<link rel="canonical" href="https://moveocompare.fr/${rel === 'index.html' ? '' : rel}">`)) probs.push(`${rel} : canonical`);
  let faq = 0;
  for (const [, j] of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
    try { const o = JSON.parse(j); faq += JSON.stringify(o).split('"FAQPage"').length - 1; if (/aggregateRating|"Review"/.test(j)) probs.push(`${rel} : note ou avis structuré`); } catch (e) { probs.push(`${rel} : JSON-LD invalide`); }
  }
  if (faq > 1) probs.push(`${rel} : ${faq} FAQPage`);
  for (const im of h.matchAll(/<img\b[^>]*>/g)) if (!/\salt="/.test(im[0])) probs.push(`${rel} : image sans alt`);
}
const dupT = Object.entries(seen.t).filter(([, l]) => l.length > 1), dupD = Object.entries(seen.d).filter(([, l]) => l.length > 1);
ok(!dupT.length && !dupD.length, `titres et descriptions uniques sur les ${pages.length} pages`, JSON.stringify([...dupT, ...dupD]));
ok(!probs.length, 'un seul H1, canonical juste, JSON-LD valide, une seule FAQPage, aucune note structurée, toutes les images avec alt', probs.join(' | '));
const routeSchema = TRAJETS.every((t) => /"BreadcrumbList"/.test(html[t.rel]) && /"FAQPage"/.test(html[t.rel]));
const artSchema = ['demenagement-longue-distance', 'stationnement-demenagement', 'comparer-devis-demenagement'].every((s) => /"@type":"Article"/.test(html[`blog/${s}.html`]));
ok(routeSchema && artSchema && /"ItemList"/.test(html[HUB]), 'trajets : fil d\'Ariane et FAQ structurés ; articles : Article ; page des trajets : ItemList');

// Plan du site
const sm = await (await fetch(BASE + 'sitemap.xml')).text();
const notIn = NEW.filter((rel) => !sm.includes(`<loc>https://moveocompare.fr/${rel}</loc>`));
ok(!notIn.length, `plan du site : les ${NEW.length} nouvelles pages y sont`, notIn.join(', '));

// Liens internes
const broken = new Set();
const known = new Set(pages);
for (const rel of pages) {
  const h = html[rel]; if (!h) continue;
  for (const [, href] of h.matchAll(/href="([^"#?]+)(?:[#?][^"]*)?"/g)) {
    if (/^(https?:|mailto:|tel:|\/\/)/.test(href)) continue;
    let abs = path.posix.normalize(path.posix.join(path.posix.dirname(rel), href));
    if (abs === '.' || abs === './' || abs.endsWith('/')) abs = (abs === '.' || abs === './' ? '' : abs) + 'index.html';
    abs = abs.replace(/^\//, '');
    if (!known.has(abs) && abs !== 'index.html' && !fs.existsSync(path.join('public', abs))) broken.add(`${rel} → ${href}`);
  }
}
ok(!broken.size, 'aucun lien interne cassé (toutes les pages)', [...broken].slice(0, 8).join(' | '));

// Maillage : accueil → villes → trajets → articles → outils
const home = html['index.html'];
ok(VILLES.every((v) => home.includes(`href="${cityRel(v)}"`)) && home.includes(`href="${HUB}"`), 'accueil : liens vers les 11 villes et la page des trajets (pied de page)');
const cityToRoutes = VILLES.filter((v) => TRAJETS.some((t) => t.a === v || t.b === v)).every((v) => TRAJETS.filter((t) => t.a === v || t.b === v).every((t) => html[cityRel(v)].includes(`href="../${t.rel}"`)));
ok(cityToRoutes, 'chaque page ville renvoie vers tous ses trajets');
const routeLinks = TRAJETS.every((t) => { const h = html[t.rel]; return h.includes(`href="../${cityRel(t.a)}"`) && h.includes(`href="../${cityRel(t.b)}"`) && (h.match(/<h2[^>]*>Trajets(?:&nbsp;| )proches<\/h2>\s*<ul class="(?:city-links|chips)">([\s\S]*?)<\/ul>/) || ['', ''])[1].split('href="../demenagement/').length - 1 === 3 && /href="\.\.\/blog\/[a-z-]+\.html"/.test(h) && h.includes('href="../outils/calcul-volume-demenagement.html"'); });
ok(routeLinks, 'chaque trajet renvoie vers ses 2 villes, 3 trajets proches, des articles et les outils');
const hubAll = TRAJETS.every((t) => html[HUB].includes(`href="${t.rel}"`)) && VILLES.every((v) => html[HUB].includes(`href="${cityRel(v)}"`));
ok(hubAll, 'page des trajets : tous les trajets et toutes les villes');
const artLinks = ['demenagement-longue-distance', 'stationnement-demenagement', 'comparer-devis-demenagement'].every((s) => { const h = html[`blog/${s}.html`]; return /href="\.\.\/(demenagement\/[a-z-]+|villes\/demenagement-[a-z]+)\.html"/.test(h) && /href="\.\.\/outils\//.test(h); });
ok(artLinks, 'chaque nouvel article renvoie vers une page trajet ou ville et vers un outil');

// Contenu : prix par logement, FAQ de 4 questions, pas de doublon entre pages trajets
const routeContent = TRAJETS.every((t) => { const h = html[t.rel]; return ['Studio', 'T2', 'T3', 'Maison'].every((x) => new RegExp(`<td>${x} <small>`).test(h)) && (h.match(/<details class="acc"/g) || []).length === 4 && /Haute saison/.test(h); });
ok(routeContent, 'chaque trajet : tableau studio, T2, T3, maison, haute saison, FAQ de 4 questions');
const sh = (s) => { const w = text(s.slice(s.indexOf('<main'), s.indexOf('</main>'))).toLowerCase().split(' '); const set = new Set(); for (let i = 0; i + 5 <= w.length; i++) set.add(w.slice(i, i + 5).join(' ')); return set; };
const S = TRAJETS.map((t) => [t.rel, sh(html[t.rel])]);
let worst = [0, ''];
for (let i = 0; i < S.length; i++) for (let j = i + 1; j < S.length; j++) {
  const [a, A] = S[i], [b, B] = S[j]; let n = 0; for (const x of A) if (B.has(x)) n++;
  const jac = n / (A.size + B.size - n); if (jac > worst[0]) worst = [jac, `${a} / ${b}`];
}
ok(worst[0] < 0.75, `pages trajets : pas de doublon (ressemblance maximale ${Math.round(worst[0] * 100)} %, ${worst[1]})`);
const srcOk = TRAJETS.every((t) => [t.a, t.b].every((v) => !v.stationnement || html[t.rel].includes(`href="${v.stationnement.source}"`)));
ok(srcOk, 'chaque règle de stationnement citée renvoie vers sa page officielle');
const words = ['demenagement-longue-distance', 'stationnement-demenagement', 'comparer-devis-demenagement'].map((s) => +(html[`blog/${s}.html`].match(/"wordCount":(\d+)/) || [])[1]);
ok(words.every((n) => n >= 1200 && n <= 1800), 'nouveaux articles : 1 200 à 1 800 mots', words.join(', '));

// Formulaire prérempli sur une page trajet
const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
{
  const p = await browser.newPage();
  await p.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await p.setRequestInterception(true);
  p.on('request', (r) => (/google|doubleclick|resend|geopf/.test(r.url()) ? r.abort() : r.continue()));
  await p.evaluateOnNewDocument(() => localStorage.setItem('cookieConsent', 'refused'));
  await p.goto(BASE + 'demenagement/paris-lyon.html', { waitUntil: 'networkidle0' });
  await p.tap('[data-hero] [data-quick-type="t2"]');
  await p.waitForFunction(() => window.MC_FORM && window.MC_FORM.isOpen(), { timeout: 5000 });
  const st = await p.evaluate(() => ({ dep: MC_FORM.state.dep && MC_FORM.state.dep.label, arr: MC_FORM.state.arr && MC_FORM.state.arr.label, type: MC_FORM.state.type }));
  ok(st.dep === 'Paris' && st.arr === 'Lyon' && st.type === 't2', 'Paris – Lyon : formulaire prérempli (départ Paris, arrivée Lyon, T2)', JSON.stringify(st));
  const ov = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  ok(!ov, 'Paris – Lyon à 390 px : aucun débordement horizontal');
  await p.close();
}
for (const [rel, w] of [[HUB, 375], ['villes/demenagement-nantes.html', 375], ['demenagement/lille-strasbourg.html', 1440], ['blog/stationnement-demenagement.html', 375]]) {
  const p = await browser.newPage();
  await p.setViewport({ width: w, height: 900, isMobile: w < 800 });
  await p.setRequestInterception(true);
  p.on('request', (r) => (/google|doubleclick|resend|geopf/.test(r.url()) ? r.abort() : r.continue()));
  await p.goto(BASE + rel, { waitUntil: 'networkidle0' });
  ok(!(await p.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `${rel} à ${w} px : aucun débordement horizontal`);
  await p.close();
}
await browser.close();
console.log(`\n${pass} réussis, ${fail} échoués`);
process.exit(fail ? 1 : 0);
