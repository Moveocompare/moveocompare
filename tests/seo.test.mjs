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
import { TRAJETS, NOUVELLES, VILLES, HUB, cityRel, TRAJETS_NOINDEX } from '../lib/site/seo.mjs';
/* trajets indexés (les autres sont en noindex : texte trop proche d'un autre trajet, voir tools/doublons.mjs) */
const INDEXES = TRAJETS.filter((t) => !TRAJETS_NOINDEX.has(t.slug));

const BASE = process.env.BASE || 'http://127.0.0.1:3100/';
const HOME_TITLE = 'Devis déménagement gratuit, comparez les prix | Moveocompare';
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
ok(!brackets.length, `verrou de publication : aucune page ne contient « [À » (${Object.keys(html).length} pages)`, brackets.join(' | '));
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
const NEW_IDX = NEW.filter((rel) => !TRAJETS.some((t) => t.rel === rel && TRAJETS_NOINDEX.has(t.slug)));
const notIn = NEW_IDX.filter((rel) => !sm.includes(`<loc>https://moveocompare.fr${clean(rel)}</loc>`));
ok(!notIn.length, `plan du site : les ${NEW_IDX.length} nouvelles pages indexées y sont (${NEW.length - NEW_IDX.length} trajets en noindex en sont exclus)`, notIn.join(', '));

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
// 3 trajets proches : pastilles sous « Trajets proches » (ou, au départ de Paris, avant « Tous les trajets »)
const proches3 = (h) => ((h.match(/<h2[^>]*>Trajets(?:&nbsp;| )proches<\/h2>\s*<ul class="(?:city-links|chips)">([\s\S]*?)<\/ul>/) || h.match(/<ul class="chips">((?:(?!<\/ul>)[\s\S])*?Tous les trajets[\s\S]*?)<\/ul>/) || ['', ''])[1].split('href="../demenagement/').length - 1) === 3;
const routeLinks = TRAJETS.every((t) => { const h = html[t.rel]; return h.includes(`href="../${noext(cityRel(t.a))}"`) && h.includes(`href="../${noext(cityRel(t.b))}"`) && proches3(h) && /href="\.\.\/blog\/[a-z-]+"/.test(h) && h.includes('href="../outils/calcul-volume-demenagement"'); });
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
    if (t.length > 60 || (rel === 'index.html' && t !== HOME_TITLE)) bad.push(`${rel} : titre ${t.length} caractères « ${t} »`);
    if (d.length < 140 || d.length > 155) bad.push(`${rel} : description ${d.length} caractères`);
    if ((h.match(/<h1[\s>]/g) || []).length !== 1) bad.push(`${rel} : ${(h.match(/<h1[\s>]/g) || []).length} H1`);
    if (canon !== 'https://moveocompare.fr' + clean(rel)) bad.push(`${rel} : canonique ${canon}`);
    const ty = types[rel] = new Set();
    for (const [, j] of h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) {
      try { const walk = (x) => { if (Array.isArray(x)) x.forEach(walk); else if (x && typeof x === 'object') { if (x['@type']) [].concat(x['@type']).forEach((k) => ty.add(k)); Object.values(x).forEach(walk); } }; walk(JSON.parse(j)); } catch { bad.push(`${rel} : JSON-LD invalide`); }
    }
    if (/<details class="acc"/.test(h) && rel !== 'index.html' && !ty.has('FAQPage') && !rel.startsWith('blog/')) bad.push(`${rel} : FAQ sans FAQPage`);
  }
  ok(!bad.length, `${pages.length} pages : titre ≤ 60 (accueil : le titre demandé), description 140–155, un seul H1, canonique sans .html, JSON-LD valide`, bad.join(' · '));
  const has = (rel, ...k) => k.every((x) => types[rel]?.has(x));
  const arts = pages.filter((r) => /^blog\/.+\.html$/.test(r));
  ok(has('index.html', 'Organization', 'WebSite', 'FAQPage') && arts.every((r) => has(r, 'Article', 'BreadcrumbList', 'Organization'))
    && VILLES.every((v) => has(cityRel(v), 'BreadcrumbList', 'FAQPage')) && INDEXES.every((t) => has(t.rel, 'BreadcrumbList', 'FAQPage')),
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

// Contenu : prix par logement, FAQ de 4 questions
const routeContent = TRAJETS.every((t) => { const h = html[t.rel]; return ['Studio', 'T2', 'T3', 'Maison'].every((x) => new RegExp(`<td>${x} <small>`).test(h)) && (h.match(/<details class="acc"/g) || []).length === 4 && /Haute saison|Écart été/.test(h); });
ok(routeContent, 'chaque trajet : tableau studio, T2, T3, maison, haute saison, FAQ de 4 questions');
const srcOk = TRAJETS.every((t) => (t.a.slug === 'paris' ? [t.b] : [t.a, t.b]).every((v) => !v.stationnement || html[t.rel].includes(`href="${v.stationnement.source}"`)));
ok(srcOk, 'chaque règle de stationnement citée renvoie vers sa page officielle');

// Contenu dupliqué (empreintes de 5 mots, tools/doublons.mjs) : moins de 35 % de texte commun entre deux trajets indexés ;
// les trajets au-dessus sont en noindex (follow) et hors du plan du site ; la liste content/data/trajets-noindex.json est à jour
console.log('\nContenu dupliqué (empreintes de 5 mots)');
{
  const D = await import('../tools/doublons.mjs');
  const NI = JSON.parse(fs.readFileSync('content/data/trajets-noindex.json', 'utf8'));
  const noi = new Set(NI.trajets.map((x) => 'demenagement/' + x.trajet + '.html'));
  const ps = D.paires(TRAJETS.map((t) => t.rel));
  const attendu = new Set(D.pires(TRAJETS.map((t) => t.rel), ps).filter((w) => w.part >= D.SEUIL).map((w) => w.rel));
  const sync = attendu.size === noi.size && [...attendu].every((r) => noi.has(r));
  ok(sync, `content/data/trajets-noindex.json à jour (${noi.size} trajets en noindex) — sinon : node tools/doublons.mjs --ecrire`, JSON.stringify({ attendu: [...attendu].slice(0, 5), fichier: [...noi].slice(0, 5) }));
  const idx = ps.filter((x) => !noi.has(x.a) && !noi.has(x.b));
  const pire = idx[0];
  ok(idx.every((x) => x.part < D.SEUIL), `trajets indexés (${TRAJETS.length - noi.size}) : moins de 35 % de texte commun entre deux d'entre eux (pire : ${pire ? Math.round(pire.part * 100) + ' %, ' + pire.a + ' / ' + pire.b : '—'})`);
  const paris = TRAJETS.filter((t) => t.a.slug === 'paris');
  ok(paris.every((t) => !noi.has(t.rel)) && paris.length === 9, `les 9 trajets au départ de Paris : contenu calculé, indexés, sous 35 % entre eux et avec tous les autres trajets (pire : ${Math.round(Math.max(...ps.filter((x) => paris.some((t) => t.rel === x.a || t.rel === x.b)).map((x) => x.part)) * 100)} %)`);
  const sm = await (await fetch(BASE + 'sitemap.xml')).text();
  const robotsBad = [...noi].filter((r) => !/<meta name="robots" content="noindex, follow">/.test(html[r]) || sm.includes(`/${noext(r)}<`));
  const indexBad = TRAJETS.filter((t) => !noi.has(t.rel)).filter((t) => !/<meta name="robots" content="index, follow">/.test(html[t.rel]) || !sm.includes(`/${noext(t.rel)}<`)).map((t) => t.rel);
  ok(!robotsBad.length && !indexBad.length, `trajets en noindex : balise « noindex, follow » et absents du plan du site ; les autres : « index, follow » et dans le plan du site`, [...robotsBad, ...indexBad].slice(0, 6).join(' · '));
  const pv = D.paires(VILLES.map(cityRel));
  const vParis = pv.filter((x) => x.a.includes('paris') || x.b.includes('paris'));
  ok(vParis.every((x) => x.part < D.SEUIL), `page Paris : moins de 35 % de texte commun avec chaque autre page ville (pire : ${Math.round(vParis[0].part * 100)} %)`);
}

// Pages villes : titre, H1 et description du modèle demandé
console.log('\nPages villes : titre, H1, description');
{
  const bad = [];
  for (const v of VILLES) {
    const h = html[cityRel(v)], t = ((h.match(/<title>([^<]*)<\/title>/) || [])[1] || '').replace(/&nbsp;/g, ' ');
    const want = `Déménageur ${v.nom} : devis gratuits et prix immédiat`;
    if (t !== (want.length <= 60 ? want : `Déménageur ${v.nom} : devis gratuits`)) bad.push(`${v.slug} titre « ${t} »`);
    const h1 = text((h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/) || [])[1] || '').replace(/\u00a0/g, ' ');
    if (h1 !== `Déménageur ${v.a} : votre prix tout de suite`) bad.push(`${v.slug} H1 « ${h1} »`);
    const d = ((h.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '').replace(/&nbsp;/g, ' ');
    if (!['déménageurs', 'devis gratuits', v.nom, 'prix immédiat'].every((w) => d.includes(w)) || d.length < 140 || d.length > 155) bad.push(`${v.slug} description (${d.length}) « ${d} »`);
  }
  ok(!bad.length, `${VILLES.length} villes : titre « Déménageur [Ville] : devis gratuits et prix immédiat » (≤ 60), H1 « Déménageur à [Ville] : votre prix tout de suite », description avec « déménageurs », « devis gratuits », la ville et « prix immédiat »`, bad.join(' · '));
}

// Page Paris : la plus complète du site
console.log('\nPage Paris');
{
  const h = html['villes/demenagement-paris.html'];
  const PJ = JSON.parse(fs.readFileSync('content/data/paris.json', 'utf8'));
  const h2 = [...h.slice(h.indexOf('<main'), h.indexOf('</main>')).matchAll(/<h2[^>]*>([\s\S]*?)<\/h2>/g)].map((m) => text(m[1]).replace(/[\u00a0\u202f]/g, ' ').replace(/\s+,/g, ',').replace(/\s+([:?])/g, ' $1').replace(/\s+/g, ' '));
  const plan = ['Déménager à Paris, ce qui change', 'Prix d\'un déménagement à Paris', 'Quartier par quartier : les accès à vérifier', 'Stationnement du camion : la démarche', 'Circulation et zone à faibles émissions', 'Monte-meuble : quand en a-t-on besoin ?', 'Le bon calendrier', 'Trajets depuis Paris'];
  const ordre = plan.map((x) => h2.indexOf(x));
  ok(ordre.every((i, k) => i >= 0 && (k === 0 || i > ordre[k - 1])) && h2.includes('Vos questions sur Paris'), 'structure H2 dans l\'ordre : ' + plan.join(' · ') + ' · Questions fréquentes', h2.join(' | '));
  // Prix du tableau = moteur (dans Paris : départ et arrivée à Paris ; Paris → province : du trajet le plus court au plus long)
  const { MC_PRICING: P } = await import('../lib/tarifs.ts');
  const lieu = (v) => ({ lat: v.lat, lon: v.lon, cp: '', citycode: v.citycode });
  const est = (a, b, k) => P.estimate({ dep: lieu(a), arr: lieu(b), volume: P.VOLUMES.logement[k], acces: [], mois: 3 });
  const V = Object.fromEntries(VILLES.map((v) => [v.slug, v]));
  const tb = (h.match(/id="prix"[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/) || [])[1] || '';
  const lignes = [...tb.matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map((m) => [...text(m[1]).replace(/[\u00a0\u202f]/g, ' ').matchAll(/(\d[\d ]*?) à (\d[\d ]*?) €/g)].map((x) => [x[1], x[2]].map((y) => Number(y.replace(/\D/g, '')))));
  const PT = TRAJETS.filter((t) => t.a.slug === 'paris');
  const prixBad = ['studio', 't2', 't3', 'maison'].filter((k, i) => {
    const loc = est(V.paris, V.paris, k), pr = PT.map((t) => est(t.a, t.b, k));
    const L = lignes[i] || [];
    return !(L[0] && L[0][0] === loc.bas && L[0][1] === loc.haut && L[1] && L[1][0] === Math.min(...pr.map((e) => e.bas)) && L[1][1] === Math.max(...pr.map((e) => e.haut)));
  });
  ok(lignes.length === 4 && !prixBad.length, 'prix : tableau Studio, T2, T3, Maison, « Dans Paris » et « Paris → province », chaque fourchette calculée par le moteur (aucun prix tapé)', JSON.stringify({ lignes, prixBad }));
  const art = 'blog/demenagement-paris-guide-complet';
  const vers = h.includes(`href="../${art}"`), retour = (html[art + '.html'] || '').includes('href="../villes/demenagement-paris"');
  ok(vers && retour, 'lien visible de la page vers le guide pratique (article), et de l\'article vers la page');
  const trajets = PT.every((t) => h.includes(`href="../${noext(t.rel)}"`));
  ok(trajets, 'trajets depuis Paris : lien vers chacune des 9 pages Paris → X');
  // Règles locales : texte du fichier de données, source et date de vérification sous chaque section
  const fr = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d === 1 ? '1er' : d} ${['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'][m - 1]} ${y}`; };
  const t2 = text(h).replace(/\u00a0/g, ' ');
  const secBad = ['quartiers', 'stationnement', 'zfe', 'monte_meuble'].filter((k) => { const sec = PJ.sections[k]; return !sec.verifie_le || !t2.includes(`vérifié le ${fr(sec.verifie_le)}`) || !sec.sources.filter((x) => x.url).every((x) => h.includes(`href="${x.url}"`)); });
  const aot = PJ.sections.stationnement.tarifs.lignes.every((l) => l.slice(1).every((n) => t2.includes(`${n} €`)));
  ok(!secBad.length && aot, 'quartiers, stationnement, ZFE, monte-meuble : texte, source officielle et « vérifié le … » lus dans content/data/paris.json ; tarifs de l\'autorisation affichés', secBad.join(', '));
  // Verrou de publication : chaque [À COMPLÉTER] restant est listé ; la publication reste bloquée tant qu'il en reste un
  const todos = [...h.matchAll(/\[À COMPLÉTER(?:&nbsp;|\s)*:([^\]]*)\]/g)].map((m) => text(m[1]));
  ok(!todos.length, `verrou de publication : page Paris sans [À COMPLÉTER] (${todos.length} restant${todos.length > 1 ? 's' : ''})`, todos.join(' · '));
}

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

// Audit SEO (décembre 2026) : accueil, données structurées validées contre le vocabulaire schema.org, fil d'Ariane partout,
// articles (dates réelles, mise à jour, auteur), nouvelles pages, dates du plan du site
{
  console.log('\nAudit SEO : données structurées, dates, nouvelles pages');
  const dec = (x) => x.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&nbsp;|&#160;|&#8239;/g, ' ');
  const V = JSON.parse(fs.readFileSync(new URL('./fixtures/schemaorg-vocab.json', import.meta.url), 'utf8'));
  const ancestors = (t, acc = new Set()) => { if (acc.has(t)) return acc; acc.add(t); for (const p of V.types[t] || []) ancestors(p, acc); return acc; };
  const lds = (h) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
  const nodes = (o, out = []) => { if (Array.isArray(o)) o.forEach((x) => nodes(x, out)); else if (o && typeof o === 'object') { if (o['@type']) out.push(o); Object.values(o).forEach((x) => nodes(x, out)); } return out; };
  const ISO = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}:\d{2}))?$/;
  const TODAY = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const SITE = 'https://moveocompare.fr';
  // Règles par type : propriétés obligatoires (d'après la documentation de Google sur les données structurées)
  const need = {
    Organization: ['name', 'url'], WebSite: ['name', 'url'], BreadcrumbList: ['itemListElement'], ListItem: ['position', 'name'],
    Article: ['headline', 'author', 'datePublished', 'dateModified', 'image', 'publisher'], FAQPage: ['mainEntity'], Question: ['name', 'acceptedAnswer'], Answer: ['text'],
    ItemList: ['itemListElement'], WebApplication: ['name'], Blog: ['name'], WebPage: ['name', 'url'], AboutPage: ['name', 'url'], PostalAddress: ['streetAddress', 'postalCode', 'addressLocality', 'addressCountry'],
    ImageObject: ['url'], ContactPoint: ['telephone', 'contactType'], Offer: ['price', 'priceCurrency'], BlogPosting: ['headline', 'url'],
  };
  const errs = [], seenTypes = new Set(), crumbBad = [];
  const all = [...pages, '__404'];
  html['__404'] = await (await fetch(BASE + 'cette-page-n-existe-pas')).text();
  for (const rel of all) {
    const h = html[rel]; if (!h) continue;
    let docs; try { docs = lds(h); } catch { errs.push(`${rel} : JSON-LD illisible`); continue; }
    const N = nodes(docs);
    for (const n of N) {
      for (const t of [].concat(n['@type'])) {
        seenTypes.add(t);
        if (!V.types[t]) { errs.push(`${rel} : type inconnu de schema.org « ${t} »`); continue; }
        if (['AggregateRating', 'Review', 'Rating'].some((x) => ancestors(t).has(x))) errs.push(`${rel} : ${t} interdit (aucune note ni avis inventé)`);
        const anc = ancestors(t);
        for (const k of Object.keys(n)) {
          if (k.startsWith('@')) continue;
          if (!V.props[k]) errs.push(`${rel} : ${t}.${k} n'existe pas dans schema.org`);
          else if (!V.props[k].some((d) => anc.has(d))) errs.push(`${rel} : ${t}.${k} ne s'applique pas à ${t}`);
        }
        for (const k of need[t] || []) if (n[k] === undefined || n[k] === '' || (Array.isArray(n[k]) && !n[k].length)) errs.push(`${rel} : ${t} sans « ${k} »`);
        if (t === 'Article') {
          if (!ISO.test(n.datePublished) || !ISO.test(n.dateModified) || n.dateModified < n.datePublished || n.dateModified > TODAY) errs.push(`${rel} : dates de l'Article ${n.datePublished} / ${n.dateModified}`);
          if (!(n.author && n.author['@type'] === 'Organization' && n.author.name === 'Moveocompare' && n.author.url === `${SITE}/a-propos`)) errs.push(`${rel} : auteur de l'Article`);
          if (String(n.headline).length > 110) errs.push(`${rel} : headline > 110 caractères`);
        }
        if (t === 'BreadcrumbList') {
          const it = n.itemListElement || [];
          if (!it.every((x, i) => x['@type'] === 'ListItem' && x.position === i + 1 && x.name && typeof x.item === 'string' && x.item.startsWith(SITE + '/') && !/\.html/.test(x.item))) errs.push(`${rel} : fil d'Ariane structuré mal formé`);
        }
      }
    }
    if (rel === '__404') continue;
    const bc = N.filter((n) => n['@type'] === 'BreadcrumbList');
    const canon = (h.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
    const vis = [...((h.match(/<nav class="breadcrumb"[^>]*>([\s\S]*?)<\/nav>/) || [])[1] || '').matchAll(/<li>[\s\S]*?<\/li>/g)].map((m) => text(dec(m[0])));
    const names = bc[0] ? bc[0].itemListElement.map((x) => x.name) : [];
    const last = bc[0] ? bc[0].itemListElement.at(-1).item : '';
    if (bc.length !== 1 || (canon && last !== canon) || (vis.length && names.join(' › ') !== vis.join(' › ')) || (rel === 'index.html' && names.join() !== 'Accueil')) crumbBad.push(`${rel} : ${bc.length} BreadcrumbList, ${names.join(' › ')} / visible : ${vis.join(' › ')}`);
  }
  delete html['__404'];
  ok(!errs.length, `JSON-LD de ${pages.length} pages et de la 404 validé contre le vocabulaire schema.org (${Object.keys(V.types).length} types) : types et propriétés existants et applicables, propriétés obligatoires, aucun AggregateRating, Review ni Rating — types vus : ${[...seenTypes].sort().join(', ')}`, errs.slice(0, 12).join(' · '));
  ok(!crumbBad.length, `fil d'Ariane structuré (BreadcrumbList) sur chacune des ${pages.length} pages, identique au fil d'Ariane visible, dernier lien = adresse canonique ; accueil : « Accueil »`, crumbBad.slice(0, 8).join(' · '));

  // Accueil : titre et description demandés, Organization complète (logo, téléphone, adresse du siège) et WebSite
  const hh = html['index.html'];
  const ht = dec((hh.match(/<title>([^<]*)<\/title>/) || [])[1] || ''), hd = dec((hh.match(/<meta name="description" content="([^"]*)"/) || [])[1] || '');
  ok(ht === HOME_TITLE && hd.length >= 140 && hd.length <= 155 && ['devis', 'déménageurs', 'gratuit', 'prix immédiat'].every((w) => hd.toLowerCase().includes(w)),
    `accueil : titre « ${HOME_TITLE} » (${HOME_TITLE.length} car.), description de ${hd.length} caractères avec « devis », « déménageurs », « gratuit » et « prix immédiat »`, hd);
  const org = nodes(lds(hh)).find((n) => n['@type'] === 'Organization');
  ok(org && org.name === 'Moveocompare' && org.url === SITE + '/' && org.logo?.url === SITE + '/brand/icon-512.png' && org.telephone === '+33189629242'
    && org.address?.streetAddress === '67 rue Saint-Jacques' && org.address?.postalCode === '75005' && org.address?.addressLocality === 'Paris' && org.address?.addressCountry === 'FR'
    && nodes(lds(hh)).some((n) => n['@type'] === 'WebSite' && n.url === SITE + '/'), 'accueil : Organization (nom, logo, adresse du site, téléphone, adresse 67 rue Saint-Jacques 75005 Paris) et WebSite', JSON.stringify(org));

  // Articles : « Mis à jour le … » seulement si la date de modification diffère ; « Par l'équipe Moveocompare » → /a-propos ; dates = fichier .mdx
  const arts = pages.filter((r) => /^blog\/.+\.html$/.test(r));
  const artBad = [];
  for (const r of arts) {
    const src = fs.readFileSync(`content/blog/${r.slice(5, -5)}.mdx`, 'utf8'), fm = (k) => (src.match(new RegExp(`^${k}:\\s*(\\S+)`, 'm')) || [])[1];
    const h = html[r], A = nodes(lds(h)).find((n) => n['@type'] === 'Article');
    const meta = (h.match(/<div class="article-meta">([\s\S]*?)<\/div>/) || [])[1] || '';
    const upd = /Mis à jour le <time datetime="([^"]+)">/.exec(meta);
    if (A.datePublished !== fm('date') || A.dateModified !== fm('modif')) artBad.push(`${r} : dates JSON-LD ${A.datePublished}/${A.dateModified} ≠ fichier ${fm('date')}/${fm('modif')}`);
    if ((fm('modif') !== fm('date')) !== !!upd || (upd && upd[1] !== fm('modif'))) artBad.push(`${r} : « Mis à jour le » ${upd ? upd[1] : 'absent'} (date ${fm('date')}, modif ${fm('modif')})`);
    if (!/<span class="article-meta__by">Par <a href="\.\.\/a-propos">Moveocompare<\/a><\/span>/.test(meta) || /l'équipe Moveocompare/.test(h)) artBad.push(`${r} : ligne auteur`);
  }
  const withUpd = arts.filter((r) => /Mis à jour le/.test(html[r]));
  ok(!artBad.length && withUpd.length >= 1, `articles (${arts.length}) : dates réelles du fichier dans le JSON-LD, « Mis à jour le … » seulement quand la modification diffère de la publication (${withUpd.length} article), « Par Moveocompare » vers /a-propos`, artBad.join(' · '));

  // Nouvelles pages : servies (200), indexables, dans le plan du site, liées depuis le pied de page ; L111-7 ; lien depuis l'estimation
  const NP = ['comment-nous-fonctionnons.html', 'a-propos.html'];
  const smx = await (await fetch(BASE + 'sitemap.xml')).text();
  const npBad = [];
  for (const r of NP) {
    const res = await fetch(BASE + clean(r).slice(1), { redirect: 'manual' });
    if (res.status !== 200) npBad.push(`${r} : ${res.status}`);
    if (!smx.includes(`<loc>${SITE}${clean(r)}</loc>`)) npBad.push(`${r} : absente du plan du site`);
    if (!/<meta name="robots" content="index, follow">/.test(html[r] || '')) npBad.push(`${r} : non indexable`);
  }
  const footNo = pages.filter((r) => html[r] && !NP.every((n) => new RegExp(`<footer[\\s\\S]*href="[^"]*${clean(n).slice(1)}"[\\s\\S]*</footer>`).test(html[r])));
  if (footNo.length) npBad.push(`pied de page sans les 2 liens : ${footNo.slice(0, 5).join(', ')}`);
  const how = text(dec(html[NP[0]] || ''));
  if (!['L111-7', 'gratuit', 'rémunéré par les déménageurs partenaires', 'commission', 'Cette commission n\'influence pas le classement', 'Dernière révision du barème : décembre 2026', 'mis en pause', 'registre des transporteurs'].every((x) => how.includes(x))) npBad.push('comment-nous-fonctionnons : contenu L111-7 incomplet');
  // classement décrit comme dans le back-office (lib/admin/data.ts, candidates) : 30 derniers jours puis ordre de priorité ; aucune vérification automatique de la disponibilité
  if (!how.includes('reçu le moins au cours des 30 derniers jours') || !how.includes('ordre de priorité fixé par Moveocompare') || /leur disponibilité aux dates|selon ceux qui sont disponibles/.test(how)) npBad.push('comment-nous-fonctionnons : classement différent du back-office');
  if (!/id="prix"/.test(html[NP[0]] || '') || !fs.readFileSync('public/js/lead-form.js', 'utf8').includes('href="/comment-nous-fonctionnons#prix"')) npBad.push("lien depuis l'estimation (« Pourquoi ce prix ? ») absent");
  ok(!npBad.length, 'nouvelles pages /comment-nous-fonctionnons et /a-propos : 200, indexables, dans le plan du site, liées dans le pied de page de toutes les pages ; page L111-7 complète et liée depuis le détail de l\'estimation', npBad.join(' · '));

  // Plan du site : <lastmod> ISO 8601, jamais dans le futur, égal à la date du dernier changement réel (content/data/lastmod.json, articles : « modif »)
  const LM = JSON.parse(fs.readFileSync('content/data/lastmod.json', 'utf8')).pages;
  const lmBad = [];
  const ent = [...smx.matchAll(/<url>\s*<loc>([^<]+)<\/loc>\s*(?:<lastmod>([^<]*)<\/lastmod>)?/g)];
  for (const [, loc, lm] of ent) {
    const rel = loc === SITE + '/' ? 'index.html' : loc.slice(SITE.length + 1) + '.html';
    if (!lm || !ISO.test(lm)) lmBad.push(`${loc} : lastmod « ${lm || ''} »`);
    else if (lm.slice(0, 10) > TODAY) lmBad.push(`${loc} : lastmod dans le futur (${lm})`);
    else if (!LM[rel] || LM[rel].date !== lm.slice(0, 10)) lmBad.push(`${loc} : lastmod ${lm} ≠ dernier changement ${LM[rel] ? LM[rel].date : '?'}`);
  }
  const { execFileSync } = await import('node:child_process');
  let check = '';
  try { execFileSync('node', ['scripts/lastmod.mjs', '--check'], { encoding: 'utf8', env: { ...process.env, PREPARE_NO_DB: '1' } }); } catch (e) { check = (e.stdout || e.message).trim(); }
  if (check) lmBad.push(check);
  const dates = new Set(ent.map((e) => e[2]));
  ok(!lmBad.length && ent.length >= 30 && dates.size > 1, `plan du site : ${ent.length} <lastmod> au format ISO 8601, aucun dans le futur, chacun = date du dernier changement réel du contenu (${dates.size} dates différentes), empreintes à jour`, lmBad.slice(0, 8).join(' · '));
}

console.log(`\n${pass} réussis, ${fail} échoués`);
process.exit(fail ? 1 : 0);
