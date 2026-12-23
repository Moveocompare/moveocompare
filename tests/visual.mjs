// Comparaison visuelle, page par page : ancien site (statique) contre nouveau (Next.js),
// à 375, 390 et 1440 px, page entière. Animations coupées, Google et adresses bloqués.
//   OLD=http://127.0.0.1:8765/ NEW=http://127.0.0.1:3100/ node tests/visual.mjs
// Résultat : part des pixels différents par page ; images des écarts dans tests/out/visual/.
import fs from 'node:fs';
import puppeteer from 'puppeteer-core';
import sharp from 'sharp';

const OLD = process.env.OLD || 'http://127.0.0.1:8765/';
const NEW = process.env.NEW || 'http://127.0.0.1:3100/';
const OUT = new URL('./out/visual/', import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const PAGES = ['index.html', 'blog.html', 'merci.html', 'cgu.html', 'cookies.html', 'mentions-legales.html', 'politique-confidentialite.html',
  ...['paris', 'lyon', 'marseille', 'bordeaux', 'toulouse', 'nice'].map((c) => `villes/demenagement-${c}.html`),
  'outils/calcul-volume-demenagement.html', 'outils/checklist-demenagement.html',
  ...['calculer-volume-demenagement', 'checklist-demenagement', 'demenagement-paris-guide-complet', 'demenager-haute-saison', 'prix-demenagement-ce-qui-fait-varier'].map((s) => `blog/${s}.html`),
  ['404.html', 'page-inexistante-test']];
const WIDTHS = [375, 390, 1440];
const STILL = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}';

async function shot(browser, url, w) {
  const p = await browser.newPage();
  await p.setViewport({ width: w, height: w < 800 ? 844 : 900, isMobile: w < 800, hasTouch: w < 800, deviceScaleFactor: 1 });
  await p.setRequestInterception(true);
  p.on('request', (r) => (/google|doubleclick|gstatic|data\.geopf\.fr|resend|web3forms/.test(r.url()) ? r.abort() : r.continue()));
  await p.evaluateOnNewDocument(() => { try { localStorage.clear(); localStorage.setItem('cookieConsent', 'refused'); sessionStorage.clear(); } catch (e) { /* */ } });
  const res = await p.goto(url, { waitUntil: 'networkidle0' });
  await p.addStyleTag({ content: STILL });
  // défilement complet : images différées et apparitions au défilement, puis retour en haut
  await p.evaluate(async () => { for (let y = 0; y < document.body.scrollHeight; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 60)); } window.scrollTo(0, 0); });
  await p.evaluate(() => document.fonts.ready);
  await new Promise((r) => setTimeout(r, 400));
  const buf = await p.screenshot({ fullPage: true });
  await p.close();
  return { buf, status: res.status() };
}

async function diff(a, b, name) {
  const A = sharp(a), B = sharp(b);
  const [ma, mb] = await Promise.all([A.metadata(), B.metadata()]);
  const w = Math.min(ma.width, mb.width), h = Math.min(ma.height, mb.height);
  const [ra, rb] = await Promise.all([A.extract({ left: 0, top: 0, width: w, height: h }).raw().toBuffer(), sharp(b).extract({ left: 0, top: 0, width: w, height: h }).raw().toBuffer()]);
  const ch = ra.length / (w * h);
  let n = 0; const mask = Buffer.alloc(w * h * 3, 255);
  for (let i = 0, px = 0; i < ra.length; i += ch, px++) {
    if (Math.abs(ra[i] - rb[i]) > 24 || Math.abs(ra[i + 1] - rb[i + 1]) > 24 || Math.abs(ra[i + 2] - rb[i + 2]) > 24) { n++; mask[px * 3] = 255; mask[px * 3 + 1] = 0; mask[px * 3 + 2] = 255; }
  }
  const ratio = n / (w * h) + (ma.height !== mb.height ? Math.abs(ma.height - mb.height) / Math.max(ma.height, mb.height) : 0);
  if (n) await sharp(mask, { raw: { width: w, height: h, channels: 3 } }).png().toFile(`${OUT}${name}-ecarts.png`);
  return { ratio, hA: ma.height, hB: mb.height, n };
}

const rows = [];
for (const pg of PAGES) {
  const [label, path] = Array.isArray(pg) ? pg : [pg, pg];
  for (const w of WIDTHS) {
    const browser = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new', args: ['--disable-gpu', '--disable-dev-shm-usage'] });
    try {
      const a = await shot(browser, OLD + (label === '404.html' ? '404.html' : path), w);
      const b = await shot(browser, NEW + path, w);
      const name = `${label.replace(/\//g, '_').replace('.html', '')}-${w}`;
      const d = await diff(a.buf, b.buf, name);
      rows.push({ page: label, w, pct: +(d.ratio * 100).toFixed(3), hauteur: d.hA === d.hB ? d.hA : `${d.hA}→${d.hB}`, statut: b.status });
      console.log(`${d.ratio < 0.001 ? '  ✓' : '  ✗'} ${label} ${w} px : ${(d.ratio * 100).toFixed(3)} % de pixels différents${d.hA !== d.hB ? ` (hauteur ${d.hA} → ${d.hB})` : ''}`);
    } finally { await browser.close(); }
  }
}
fs.writeFileSync(`${OUT}rapport.json`, JSON.stringify(rows, null, 2));
const worst = Math.max(...rows.map((r) => r.pct));
console.log(`\n${rows.length} captures comparées · écart maximal ${worst} % · moyenne ${(rows.reduce((s, r) => s + r.pct, 0) / rows.length).toFixed(4)} %`);
process.exit(rows.every((r) => r.pct < 0.1) ? 0 : 1);
