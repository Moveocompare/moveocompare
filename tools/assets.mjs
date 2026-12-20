// Moveocompare : génère les fichiers du logo (piste A) et les logos partenaires rognés.
// Utilisation : cd tools && npm install && node assets.mjs   (Google Chrome requis)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = (f) => path.join(ROOT, f);
const NAVY = '#0b1b3a', BLUE = '#2563eb', SKY = '#8db8ff', WHITE = '#ffffff';
const BOX = (c, a, k) => `<rect x="8" y="12" width="48" height="44" rx="9" fill="${c}"/><rect x="27" y="12" width="10" height="20" fill="${a}"/><path d="M8 26h48" stroke="${k}" stroke-width="4"/>`;
const font = (w) => `@font-face{font-family:"Plus Jakarta Sans";font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(out(`assets/fonts/jakarta-${w}.woff2`)).toString('base64')}) format("woff2")}`;

/* Symbole seul (favicon) : s'adapte au thème sombre du navigateur.
   Liseré blanc autour du carton : invisible sur fond clair, il détache le carton sur un onglet sombre. */
const RING = '<rect class="r" x="5.5" y="9.5" width="53" height="49" rx="11.5" fill="#fff"/>';
const symbol = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 6 56 56"><style>.b{fill:${NAVY}}.t{fill:${BLUE}}.s{stroke:#fff}@media (prefers-color-scheme:dark){.r{fill:none}.b{fill:#fff}.t{fill:${SKY}}.s{stroke:${NAVY}}}</style>${RING}<rect class="b" x="8" y="12" width="48" height="44" rx="9"/><rect class="t" x="27" y="12" width="10" height="20"/><path class="s" d="M8 26h48" stroke-width="4"/></svg>\n`;
fs.writeFileSync(out('favicon.svg'), symbol);
fs.writeFileSync(out('assets/logo/logo-icon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 6 56 56">${BOX(NAVY, BLUE, WHITE)}</svg>\n`);

/* Logo horizontal : « move » + carton + « compare » (polices intégrées) */
function wordmark(dark) {
  const c = dark ? WHITE : NAVY, a = dark ? SKY : BLUE, k = dark ? NAVY : WHITE;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 48" width="330" height="48"><style>${font(800)}${font(700)}text{font-family:"Plus Jakarta Sans",sans-serif;letter-spacing:-1.3px}</style>` +
    `<text x="0" y="37" font-size="38" font-weight="800" fill="${c}">move</text>` +
    `<svg x="105" y="16" width="28" height="25.7" viewBox="8 12 48 44">${BOX(c, a, k)}</svg>` +
    `<text x="137" y="37" font-size="38" font-weight="700" fill="${a}">compare</text></svg>\n`;
}
fs.writeFileSync(out('assets/logo/logo.svg'), wordmark(false));
fs.writeFileSync(out('assets/logo/logo-light.svg'), wordmark(true));

const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const page = await b.newPage();
async function shot(file, w, h, html, transparent = false) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await page.setContent(`<!DOCTYPE html><html><head><style>${font(800)}${font(700)}html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;${transparent ? 'background:transparent' : ''}}</style></head><body>${html}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: out(file), omitBackground: transparent });
}
const boxImg = (size, c, a, k) => `<svg width="${size}" height="${size}" viewBox="4 6 56 56" style="display:block">${BOX(c, a, k)}</svg>`;
const tile = (size, radius, pad) => `<div style="width:${size}px;height:${size}px;background:${NAVY};border-radius:${radius}px;display:grid;place-items:center">${boxImg(Math.round(size * (1 - pad * 2)), WHITE, SKY, NAVY)}</div>`;

await shot('favicon-32.png', 32, 32, `<svg width="32" height="32" viewBox="4 6 56 56" style="display:block">${RING}${BOX(NAVY, BLUE, WHITE)}</svg>`, true);
await shot('apple-touch-icon.png', 180, 180, tile(180, 0, .2));
await shot('assets/logo/icon-192.png', 192, 192, tile(192, 42, .2), true);
await shot('assets/logo/icon-512.png', 512, 512, tile(512, 112, .2), true);
await shot('assets/logo/icon-maskable-512.png', 512, 512, tile(512, 0, .27));

const wordHtml = (px, dark) => `<span style="display:inline-flex;align-items:baseline;font-family:'Plus Jakarta Sans';font-weight:800;font-size:${px}px;letter-spacing:-.035em;color:${dark ? WHITE : NAVY};line-height:1">move<svg viewBox="8 12 48 44" style="width:.74em;height:.68em;margin:0 .05em 0 .06em">${dark ? BOX(WHITE, SKY, NAVY) : BOX(NAVY, BLUE, WHITE)}</svg><span style="font-weight:700;color:${dark ? SKY : BLUE}">compare</span></span>`;
// Image de partage (réseaux sociaux, messageries)
await shot('assets/logo/og-image.png', 1200, 630, `<div style="box-sizing:border-box;width:1200px;height:630px;padding:84px 96px;background:#f7f3ed;display:flex;flex-direction:column;justify-content:space-between;font-family:'Plus Jakarta Sans'">
  ${wordHtml(56, false)}
  <div style="font-weight:800;font-size:72px;line-height:1.04;letter-spacing:-.035em;color:${NAVY};max-width:960px">Votre déménagement au bon prix, sans passer vos soirées au téléphone.</div>
  <div style="display:flex;align-items:center;gap:20px;font-weight:700;font-size:30px;color:${NAVY}"><span style="background:#f97316;padding:16px 28px;border-radius:16px">Estimer mon déménagement</span><span style="color:#3a475c;font-weight:700">Gratuit, sans engagement</span></div></div>`);
// Logo pour les e-mails (fond blanc, 2×)
await shot('assets/logo/logo-email.png', 560, 96, `<div style="width:560px;height:96px;display:flex;align-items:center;padding-left:8px;background:#fff">${wordHtml(64, false)}</div>`);

/* Logos partenaires : marges blanches rognées, puis réduits, pour un affichage homogène */
const partners = JSON.parse(fs.readFileSync(out('data/partenaires.json'), 'utf8'));
fs.mkdirSync(out('assets/partenaires/bandeau'), { recursive: true });
for (const pt of partners.partenaires) {
  const src = pt.logo.replace('assets/partenaires/bandeau/', 'assets/partenaires/').replace(/\.png$/, '').replace(/\.jpe?g$/, '');
  const orig = ['.png', '.jpeg', '.jpg'].map((e) => src + e).find((f) => fs.existsSync(out(f)));
  if (!orig) continue;
  const data = `data:image/${orig.endsWith('png') ? 'png' : 'jpeg'};base64,${fs.readFileSync(out(orig)).toString('base64')}`;
  const url = await page.evaluate(async (d) => {
    const img = new Image(); img.src = d; await img.decode();
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight;
    const x = c.getContext('2d'); x.drawImage(img, 0, 0);
    const px = x.getImageData(0, 0, c.width, c.height).data;
    let t = c.height, l = c.width, r = 0, bo = 0;
    for (let y = 0; y < c.height; y++) for (let i = 0; i < c.width; i++) {
      const k = (y * c.width + i) * 4;
      if (px[k + 3] > 20 && (px[k] < 235 || px[k + 1] < 235 || px[k + 2] < 235)) { if (y < t) t = y; if (y > bo) bo = y; if (i < l) l = i; if (i > r) r = i; }
    }
    if (r <= l || bo <= t) return null;
    const m = 2, w = r - l + 1 + m * 2, h = bo - t + 1 + m * 2;
    // Réduit à 2× la taille affichée (56 px de haut, 150 px de large au plus) : léger et net
    const k = Math.min(1, 112 / h, 300 / w);
    const o = document.createElement('canvas'); o.width = Math.round(w * k); o.height = Math.round(h * k);
    const g = o.getContext('2d'); g.imageSmoothingQuality = 'high';
    g.drawImage(c, l - m, t - m, w, h, 0, 0, o.width, o.height);
    return o.toDataURL('image/png');
  }, data);
  if (!url) continue;
  const dest = `assets/partenaires/bandeau/${path.basename(src)}.png`;
  fs.writeFileSync(out(dest), Buffer.from(url.split(',')[1], 'base64'));
  pt.logo = dest;
}
fs.writeFileSync(out('data/partenaires.json'), JSON.stringify(partners, null, 2).replace(/\{\n\s+"nom": (.*),\n\s+"logo": (.*),\n\s+"afficher": (.*)\n\s+\}/g, '{ "nom": $1, "logo": $2, "afficher": $3 }') + '\n');
await b.close();
console.log('logo et logos partenaires générés');
