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
    if (rule && loc.pathname !== rule.to) wrong.push(`${u} → ${loc.pathname} (attendu ${rule.to})`);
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
const html = await (await fetch(BASE + '/blog.html')).text(), clean = await (await fetch(BASE + '/blog')).text();
ok(html === clean && !/\/_next\//.test(html), '/blog.html et /blog : même page, sans aucun script Next.js');
console.log(`\n${pass} réussis, ${fail} échoués`);
process.exit(fail ? 1 : 0);
