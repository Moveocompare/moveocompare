// Toutes les adresses de l'ancien site (fichiers, URL propres, anciennes redirections Netlify, sitemap)
// répondent 200, ou 301 vers une page qui répond 200. Lancé par tests/run-all.mjs.
import fs from 'node:fs';

const BASE = (process.env.BASE || 'http://127.0.0.1:3100/').replace(/\/$/, '');
let pass = 0, fail = 0;
const ok = (c, label, extra = '') => { if (c) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (extra ? '  → ' + extra : '')); } };

const rd = fs.readFileSync(new URL('./fixtures/ancien-_redirects', import.meta.url), 'utf8');
const sm = fs.readFileSync(new URL('./fixtures/ancien-sitemap.xml', import.meta.url), 'utf8');
const rules = rd.split('\n').map((l) => l.trim().match(/^(\/\S*)\s+(\S+)\s+(\d+)$/)).filter(Boolean).map((m) => ({ from: m[1], to: m[2], code: +m[3] }));
const urls = new Set([
  '/', '/index.html', '/404.html', '/robots.txt', '/sitemap.xml', '/site.webmanifest', '/favicon.svg', '/favicon-32.png', '/favicon-16.png', '/apple-touch-icon.png',
  '/css/site.min.css', '/js/site.js', '/js/tarifs.js', '/js/lead-form.js', '/js/exemples.js', '/js/volume.js', '/js/checklist.js', '/assets/logo/og-image.png',
  ...rules.map((r) => r.from), ...rules.filter((r) => r.code === 200).map((r) => r.to),
  ...[...sm.matchAll(/<loc>https:\/\/moveocompare\.fr(\/[^<]*)<\/loc>/g)].map((m) => m[1]),
]);
urls.delete('/404.html'); // l'ancienne page 404 n'était pas une adresse publique (servie pour toute adresse inconnue)

const bad = [], wrong = [];
for (const u of urls) {
  const r = await fetch(BASE + u, { redirect: 'manual' });
  if (r.status === 200) continue;
  if (r.status === 301) {
    const loc = new URL(r.headers.get('location'), BASE + u);
    const end = await fetch(loc, { redirect: 'manual' });
    if (end.status !== 200) bad.push(`${u} → 301 → ${loc.pathname} (${end.status})`);
    const rule = rules.find((x) => x.from === u && x.code === 301);
    if (rule && loc.pathname !== rule.to.replace(/\.html$/, '')) wrong.push(`${u} → ${loc.pathname} (attendu ${rule.to})`);
    continue;
  }
  bad.push(`${u} → ${r.status}`);
}
ok(bad.length === 0, `${urls.size} anciennes adresses : chacune répond 200, ou 301 vers une page en 200`, bad.slice(0, 8).join(' | '));
ok(wrong.length === 0, 'chaque 301 mène à la même destination que sur l\'ancien site (Netlify)', wrong.slice(0, 8).join(' | '));
const lab = await fetch(BASE + '/logo-lab.html', { redirect: 'manual' });
ok(lab.status === 404, 'logo-lab.html supprimée (404) ; les adresses de l\'ancien logo redirigent vers public/brand/', String(lab.status));
const nf = await fetch(BASE + '/une-adresse-inconnue');
ok(nf.status === 404 && /Cette page n'existe pas|Page introuvable/.test(await nf.text()), 'adresse inconnue : code 404 et page 404 du site');
const blogHtml = await fetch(BASE + '/blog.html', { redirect: 'manual' }), clean = await (await fetch(BASE + '/blog')).text();
ok(blogHtml.status === 301 && new URL(blogHtml.headers.get('location'), BASE).pathname === '/blog' && !/\/_next\//.test(clean), '/blog.html → 301 vers /blog ; /blog sans aucun script Next.js', String(blogHtml.status));

// Redirections : chaque page a une seule adresse finale (sans .html, sans « / » final). Les autres formes
// (.html, « / » final, .html/) répondent 301 PERMANENT (ni 302, ni 307/308) vers cette adresse, en un seul saut.
console.log('\nRedirections 301 (un seul saut)');
{
  const { allPages, clean, WWW_RULES } = await import('../lib/site/routes.mjs');
  const bad = [];
  const exemples = ['/villes/demenagement-paris.html', '/villes/demenagement-marseille.html', '/outils/calcul-volume-demenagement.html', '/demenagement/marseille-bordeaux.html'];
  let n = 0;
  for (const rel of allPages()) {
    if (rel === 'index.html') continue;
    for (const form of ['/' + rel, clean(rel) + '/', '/' + rel + '/']) {
      n++;
      const r = await fetch(BASE + form, { redirect: 'manual' });
      const loc = r.headers.get('location') ? new URL(r.headers.get('location'), BASE + form) : null;
      if (r.status !== 301) { bad.push(`${form} → ${r.status}`); continue; }
      if (!loc || loc.pathname !== clean(rel)) { bad.push(`${form} → ${loc && loc.pathname} (attendu ${clean(rel)})`); continue; }
      const end = await fetch(loc, { redirect: 'manual' });
      if (end.status !== 200) bad.push(`${form} → ${loc.pathname} → ${end.status} (2e saut ou erreur)`);
    }
  }
  const idx = await fetch(BASE + '/index.html', { redirect: 'manual' });
  if (idx.status !== 301 || new URL(idx.headers.get('location'), BASE).pathname !== '/') bad.push(`/index.html → ${idx.status}`);
  ok(!bad.length, `${n + 1} anciennes formes d'adresse (.html, « / » final, .html/) : 301 permanent, destination = adresse finale, qui répond 200 (un seul saut)`, bad.slice(0, 8).join(' | '));
  const ex = [];
  for (const u of exemples) { const r = await fetch(BASE + u, { redirect: 'manual' }); ex.push(`${u} → ${r.status} ${r.headers.get('location')}`); if (r.status !== 301 || r.headers.get('location') !== u.replace(/\.html$/, '')) bad.push(u); }
  ok(ex.every((x) => / 301 /.test(x)), 'exemples demandés : ' + ex.join(' · '));
  // Formes inconnues : la règle générique ne redirige jamais /api ni /_next
  const api = await fetch(BASE + '/api/x.html/', { redirect: 'manual' });
  ok(api.status !== 301, '/api/… n\'est jamais redirigé (règles génériques)', String(api.status));
  // www : une seule règle par protocole dans netlify.toml (301 forcée vers https://moveocompare.fr/:splat)
  const toml = fs.readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
  const lus = [...toml.matchAll(/\[\[redirects\]\]\s*from = "([^"]+)"\s*to = "([^"]+)"\s*status = (\d+)\s*force = (\w+)/g)].map((m) => ({ from: m[1], to: m[2], status: +m[3], force: m[4] }));
  ok(lus.length === WWW_RULES.length && WWW_RULES.every((r) => lus.some((x) => x.from === r.from && x.to === r.to && x.status === 301 && x.force === 'true')),
    `netlify.toml : ${lus.length} règles seulement, www (https et http) → https://moveocompare.fr/:splat en 301 forcée`, JSON.stringify(lus));
}

// Plan du site : chaque adresse est l'adresse canonique finale (sans .html, sans redirection, identique à la balise
// canonical), et aucun lien interne des pages ne pointe vers une adresse en .html.
console.log('\nPlan du site');
{
  const xml = await (await fetch(BASE + '/sitemap.xml')).text();
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const html = [], redir = [], canon = [], links = [];
  for (const loc of locs) {
    const u = new URL(loc);
    if (/\.html$/.test(u.pathname) || u.origin !== 'https://moveocompare.fr') html.push(loc);
    const r = await fetch(BASE + u.pathname, { redirect: 'manual' });
    if (r.status !== 200) { redir.push(`${u.pathname} → ${r.status}${r.headers.get('location') ? ' ' + r.headers.get('location') : ''}`); continue; }
    const page = await r.text();
    const c = (page.match(/<link rel="canonical" href="([^"]+)"/) || [])[1];
    if (c !== loc) canon.push(`${u.pathname} : canonical ${c}`);
    for (const m of page.matchAll(/\s(?:href|action)="([^"]+)"/g)) {
      const t = new URL(m[1], loc);
      if (t.origin === 'https://moveocompare.fr' && /\.html$/.test(t.pathname)) links.push(`${u.pathname} → ${m[1]}`);
    }
    for (const m of page.matchAll(/https:\/\/moveocompare\.fr\/[^"'\s<]*\.html/g)) links.push(`${u.pathname} → ${m[0]}`);
  }
  ok(locs.length > 30 && html.length === 0, `plan du site : ${locs.length} adresses, aucune en .html`, html.slice(0, 5).join(' | '));
  ok(redir.length === 0, 'plan du site : chaque adresse répond 200, sans redirection', redir.slice(0, 5).join(' | '));
  ok(canon.length === 0, 'plan du site : chaque adresse = balise canonical de sa page', canon.slice(0, 5).join(' | '));
  ok(links.length === 0, 'liens internes et données structurées : aucune adresse en .html', links.slice(0, 5).join(' | '));
}
console.log(`\n${pass} réussis, ${fail} échoués`);
process.exit(fail ? 1 : 0);
