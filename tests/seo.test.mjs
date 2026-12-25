// Pages de référencement (trajets, nouvelles villes, page des trajets, nouveaux articles) :
// pages servies, titres et descriptions uniques, un seul H1, données structurées valides, une seule FAQ,
// plan du site complet, aucun lien interne cassé, pas de contenu dupliqué entre pages trajets,
// formulaire prérempli (départ et arrivée), aucune donnée de stationnement sans source.
//   BASE=http://127.0.0.1:3100/ node tests/seo.test.mjs   (lancé par tests/run-all.mjs)
import fs from 'node:fs';
import path from 'node:path';
import puppeteer from 'puppeteer-core';
import { allPages, clean } from '../lib/site/routes.mjs';
// adresse canonique sans .html : « villes/demenagement-lyon.html » → « villes/demenagement-lyon »
const noext = (rel) => rel.replace(/\.html$/, '');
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
  const r = await fetch(BASE + clean(rel).slice(1), { redirect: 'manual' });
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
for (const rel of NEW) { const r = await fetch(BASE + rel, { redirect: 'manual' }); if (r.status !== 301 || new URL(r.headers.get('location'), BASE).pathname !== clean(rel)) cleanBad.push(rel + ' ' + r.status); }
ok(!cleanBad.length, 'adresses en .html : redirection permanente (301) vers l\'adresse sans .html', cleanBad.join(', '));

// Titres, descriptions, H1, canonical, données structurées, FAQ
const seen = { t: {}, d: {} }, probs = [];
for (const rel of pages) {
  const h = html[rel]; if (!h) continue;
  const t = (h.match(/<title>([^<]*)<\/title>/) || [])[1], d = (h.match(/<meta name="description" content="([^"]*)"/) || [])[1];
  (seen.t[t] ||= []).push(rel); (seen.d[d] ||= []).push(rel);
  if ((h.match(/<h1[\s>]/g) || []).length !== 1) probs.push(`${rel} : H1 ≠ 1`);
  if (!/<meta name="robots" content="[^"]*noindex/.test(h) && !h.includes(`<link rel="canonical" href="https://moveocompare.fr${clean(rel)}">`)) probs.push(`${rel} : canonical`);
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
const notIn = NEW.filter((rel) => !sm.includes(`<loc>https://moveocompare.fr${clean(rel)}</loc>`));
ok(!notIn.length, `plan du site : les ${NEW.length} nouvelles pages y sont`, notIn.join(', '));

// Liens internes
const broken = new Set();
const known = new Set(pages.map(noext));
for (const rel of pages) {
  const h = html[rel]; if (!h) continue;
  for (const [, href] of h.matchAll(/href="([^"#?]+)(?:[#?][^"]*)?"/g)) {
    if (/^(https?:|mailto:|tel:|\/\/)/.test(href)) continue;
    let abs = path.posix.normalize(path.posix.join(path.posix.dirname(rel), href));
    if (abs === '.' || abs === './' || abs.endsWith('/')) abs = (abs === '.' || abs === './' ? '' : abs) + 'index';
    abs = abs.replace(/^\//, '');
    if (/\.html$/.test(abs)) { broken.add(`${rel} → ${href} (en .html)`); continue; }
    if (!known.has(abs) && !fs.existsSync(path.join('public', abs))) broken.add(`${rel} → ${href}`);
  }
}
ok(!broken.size, 'aucun lien interne cassé (toutes les pages)', [...broken].slice(0, 8).join(' | '));

// Maillage : accueil → villes → trajets → articles → outils
const home = html['index.html'];
ok(VILLES.every((v) => home.includes(`href="${noext(cityRel(v))}"`)) && home.includes(`href="${noext(HUB)}"`), 'accueil : liens vers les 11 villes et la page des trajets (pied de page)');
const cityToRoutes = VILLES.filter((v) => TRAJETS.some((t) => t.a === v || t.b === v)).every((v) => TRAJETS.filter((t) => t.a === v || t.b === v).every((t) => html[cityRel(v)].includes(`href="../${noext(t.rel)}"`)));
ok(cityToRoutes, 'chaque page ville renvoie vers tous ses trajets');
const routeLinks = TRAJETS.every((t) => { const h = html[t.rel]; return h.includes(`href="../${noext(cityRel(t.a))}"`) && h.includes(`href="../${noext(cityRel(t.b))}"`) && (h.match(/<h2[^>]*>Trajets(?:&nbsp;| )proches<\/h2>\s*<ul class="(?:city-links|chips)">([\s\S]*?)<\/ul>/) || ['', ''])[1].split('href="../demenagement/').length - 1 === 3 && /href="\.\.\/blog\/[a-z-]+"/.test(h) && h.includes('href="../outils/calcul-volume-demenagement"'); });
ok(routeLinks, 'chaque trajet renvoie vers ses 2 villes, 3 trajets proches, des articles et les outils');
const hubAll = TRAJETS.every((t) => html[HUB].includes(`href="${noext(t.rel)}"`)) && VILLES.every((v) => html[HUB].includes(`href="${noext(cityRel(v))}"`));
ok(hubAll, 'page des trajets : tous les trajets et toutes les villes');
const artLinks = ['demenagement-longue-distance', 'stationnement-demenagement', 'comparer-devis-demenagement'].every((s) => { const h = html[`blog/${s}.html`]; return /href="\.\.\/(demenagement\/[a-z-]+|villes\/demenagement-[a-z]+)"/.test(h) && /href="\.\.\/outils\//.test(h); });
ok(artLinks, 'chaque nouvel article renvoie vers une page trajet ou ville et vers un outil');

// V15.3 · SEO technique, toutes les pages indexables : titre ≤ 60, description 140–155, un H1, canonique sans .html, JSON-LD valide
{
  const dec = (x) => x.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;|&#160;|&#8239;/g, ' ');
  const bad = [];
  const types = {};
  for (const rel of pages) {
    const h = html[rel]; if (!h) { bad.push(rel + ' : page absente'); continue; }
    if (/<meta name="robots" content="[^"]*noindex/.test(h)) continue;
    const t = dec((h.match(/<title>([^<]*)<\/title>/) || [])[1] || ''), d = dec((h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '');
    const canon = (h.match(/<link rel="canonical" href="([^"]+)"/) || [])[1] || '';
    if (t.length > 60) bad.push(`${rel} : titre ${t.length} caractères`);
    if (d.length < 140 || d.length > 155) bad.push(`${rel} : description ${d.length} caractères`);
    if ((h.match(/<h1[\s>]/g) || []).length !== 1) bad.push(`${rel} : ${(h.match(/<h1[\s>]/g) || []).length} H1`);
    if (canon !== 'https://moveocompare.fr' + clean(rel)) bad.push(`${rel} : canonique ${canon}`);
    const ty = types[rel] = new Set();
    for (const [, j] of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try { const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if (x['@type']) [].concat(x['@type']).forEach((k) => ty.add(k)); Object.values(x).forEach(walk); } }; walk(JSON.parse(j)); } catch { bad.push(`${rel} : JSON-LD invalide`); }
    }
    if (/<details class="acc"/.test(h) && rel !== 'index.html' && !ty.has('FAQPage') && !rel.startsWith('blog/')) bad.push(`${rel} : FAQ sans FAQPage`);
  }
  ok(!bad.length, `${pages.length} pages : titre ≤ 60, description 140–155, un seul H1, canonique sans .html, JSON-LD valide`, bad.join(' · '));
  const has = (rel, ...k) => k.every((x) => types[rel]?.has(x));
  const arts = pages.filter((r) => /^blog\/.+\.html$/.test(r));
  ok(has('index.html', 'Organization', 'WebSite', 'FAQPage') && arts.every((r) => has(r, 'Article', 'BreadcrumbList', 'Organization'))
    && VILLES.every((v) => has(cityRel(v), 'BreadcrumbList', 'FAQPage')) && TRAJETS.every((t) => has(t.rel, 'BreadcrumbList', 'FAQPage')),
    'données structurées : Organization + WebSite (accueil), Article (articles), BreadcrumbList et FAQPage (villes, trajets)',
    arts.filter((r) => !has(r, 'Article', 'BreadcrumbList', 'Organization')).join(', '));

  // Maillage interne : ville → ses trajets + 2 articles ; article → 1 ville ou trajet + 1 outil ; ancres descriptives
  const anchors = (h) => [...h.replace(/<header[\s\S]*?<\/header>|<footer[\s\S]*?<\/footer>/g, '').matchAll(/<a\s[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map(([, href, t]) => ({ href, t: text(t) }));
  const cityArts = VILLES.filter((v) => new Set(anchors(html[cityRel(v)]).filter((a) => /^\.\.\/blog\/[a-z-]+$/.test(a.href)).map((a) => a.href)).size < 2);
  ok(!cityArts.length, `chaque page ville (${VILLES.length}) renvoie vers au moins 2 articles du blog`, cityArts.map((v) => v.slug).join(', '));
  const artBad = arts.filter((r) => { const A = anchors(html[r]); return !A.some((a) => /^\.\.\/(villes\/demenagement-[a-z-]+|demenagement\/[a-z-]+)$/.test(a.href)) || !A.some((a) => /^\.\.\/outils\/[a-z-]+$/.test(a.href)); });
  ok(!artBad.length, `chaque article (${arts.length}) renvoie vers une page ville ou trajet et vers un outil`, artBad.join(', '));
  const vague = /^(ici|cliquez ici|cliquer ici|en savoir plus|lire la suite|voir plus|lien|ce lien|par ici)$/i;
  const vagues = pages.flatMap((r) => html[r] ? anchors(html[r]).filter((a) => vague.test(a.t) || /cliquez ici/i.test(a.t)).map((a) => `${r} : « ${a.t} »`) : []);
  ok(!vagues.length && !pages.some((r) => /cliquez ici/i.test(text(html[r] || ''))), 'ancres descriptives : aucun « cliquez ici », « ici » ou « en savoir plus » seul', vagues.slice(0, 8).join(' · '));
  const routeAnch = pages.flatMap((r) => html[r] ? anchors(html[r]).filter((a) => /(^|\/)demenagement\/[a-z]+-[a-z-]+$/.test(a.href) && a.t.split(' ').length < 2).map((a) => `${r} : « ${a.t} »`) : []);
  ok(!routeAnch.length, 'liens vers les trajets : ancre qui nomme le trajet (au moins 2 mots)', routeAnch.slice(0, 8).join(' · '));

  // Pied de page : une ligne discrète, sans identité légale ; mentions légales et CGU : médiateur CM2C ; identité complète dans les mentions
  const foot = (h) => (h.match(/<footer[\s\S]*?<\/footer>/) || [''])[0];
  const footBad = pages.filter((r) => html[r] && (/SIRET|exploitée par|désignation|Médiateur/i.test(foot(html[r])) || !/© <span data-year>\d{4}<\/span> Moveocompare · <a href="[^"]*mentions-legales">Mentions légales<\/a> · <a href="[^"]*politique-confidentialite">Confidentialité<\/a> · <a href="[^"]*cgu">CGU<\/a> · <button type="button" data-cookie-settings>Gérer les cookies<\/button>/.test(foot(html[r]))));
  ok(!footBad.length, 'pied de page : « © 2026 Moveocompare · Mentions légales · Confidentialité · CGU · Gérer les cookies », sans SIRET ni médiateur', footBad.join(', '));
  const med = (h) => text(h).replace(/ ([.,)])/g, '$1').replace(/\( /g, '(').includes("Conformément aux articles L.612-1 et suivants du Code de la consommation, en cas de litige non résolu avec Moveocompare, le consommateur peut recourir gratuitement au médiateur de la consommation : CM2C (Centre de la Médiation de la Consommation de Conciliateurs de Justice), 49 rue de Ponthieu, 75008 Paris, www.cm2c.net. Le consommateur doit au préalable avoir adressé une réclamation écrite à Moveocompare (contact@moveocompare.fr).") && h.includes('href="https://www.cm2c.net"');
  const ml = html['mentions-legales.html'] || '';
  ok(med(ml) && med(html['cgu.html'] || '') && !/en cours de désignation/.test(ml + html['cgu.html']), 'mentions légales et CGU : médiateur CM2C (texte complet, lien cm2c.net), plus de « en cours de désignation »');
  ok(['MOVEOCOMPARE', 'SASU', '6 500 €', 'RCS Paris 924 869 936', '924 869 936 00022', 'FR92924869936', '67 rue Saint-Jacques, 75005 Paris'].every((x) => text(ml).includes(x)), 'mentions légales : société MOVEOCOMPARE (SASU), capital, siège, RCS, SIREN, SIRET, TVA');
  const named = pages.filter((r) => /Telilani|Abdel|\bEI\b|entrepreneur individuel/i.test(text(html[r] || '')));
  ok(!named.length, 'aucun nom ni prénom de personne, aucune mention « EI » sur le site', named.join(', '));

  // Badge partenaire : page non indexée, hors plan du site, image servie, code avec lien retour
  const bh = html['partenaires/badge.html'] || '';
  const img = await fetch(BASE + 'assets/badge/partenaire-moveocompare.svg');
  const sm = await (await fetch(BASE + 'sitemap.xml')).text();
  const code = (bh.match(/<code id="badge-code">([\s\S]*?)<\/code>/) || [])[1] || '';
  ok(bh && /<meta name="robots" content="noindex/.test(bh) && !sm.includes('/partenaires/badge') && img.status === 200 && /image\/svg/.test(img.headers.get('content-type') || '')
    && code.includes('&lt;a href=&quot;https://moveocompare.fr/&quot;') && code.includes('alt=&quot;Partenaire Moveocompare') && /data-copy="badge-code"/.test(bh),
    'badge partenaire : page /partenaires/badge non indexée, hors plan du site, image SVG, code HTML à copier avec lien retour');
}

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
  await p.goto(BASE + 'demenagement/paris-lyon', { waitUntil: 'networkidle0' });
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
