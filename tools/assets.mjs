// Moveocompare : génère les fichiers du logo (A2, carton kraft) et les logos partenaires rognés.
// Utilisation : cd tools && npm install && node assets.mjs   (Google Chrome requis)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Projet Next.js : fichiers servis dans public/, données dans content/
const out = (f) => path.join(ROOT, f.startsWith('data/') ? 'content/' + f : 'public/' + f);
const NAVY = '#0b1b3a', BLUE = '#2563eb', SKY = '#8db8ff', WHITE = '#ffffff';
/* Logo A2 : carton kraft, contour un ton plus foncé, scotch bleu. Identique à tools/build.mjs. */
const KRAFT = '#C8935A', KRAFT_EDGE = '#A0703C';
const BOX = () => `<rect x="9.25" y="13.25" width="45.5" height="41.5" rx="7.75" fill="${KRAFT}"/><rect x="27" y="12" width="10" height="20" fill="${BLUE}"/><path d="M10.5 26h43" stroke="${KRAFT_EDGE}" stroke-width="2.5"/><rect x="9.25" y="13.25" width="45.5" height="41.5" rx="7.75" fill="none" stroke="${KRAFT_EDGE}" stroke-width="2.5"/>`;
const font = (w) => `@font-face{font-family:"Plus Jakarta Sans";font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(out(`assets/fonts/jakarta-${w}.woff2`)).toString('base64')}) format("woff2")}`;

/* Symbole seul : le carton kraft se lit sur un onglet clair comme sombre. */
const SYM_VIEW = '6 8 52 52';
const symbol = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${SYM_VIEW}">${BOX()}</svg>\n`;
fs.writeFileSync(out('assets/logo/logo-icon.svg'), symbol);
/* Favicon : même carton redessiné sur une grille de 16 × 16 pixels (contours, scotch et pli
   tombent sur des pixels entiers), net à 16 et 32 px. */
const PIX = `<rect x="1.5" y="2.5" width="13" height="12" rx="2" fill="${KRAFT}"/><rect x="7" y="2" width="2" height="5" fill="${BLUE}"/><path d="M2 6.5h12" stroke="${KRAFT_EDGE}"/><rect x="1.5" y="2.5" width="13" height="12" rx="2" fill="none" stroke="${KRAFT_EDGE}"/>`;
fs.writeFileSync(out('favicon.svg'), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16">${PIX}</svg>\n`);
const pixImg = (size) => `<svg width="${size}" height="${size}" viewBox="0 0 16 16" style="display:block">${PIX}</svg>`;

/* Logo horizontal : « move » + carton + « compare » (polices intégrées) */
function wordmark(dark) {
  const c = dark ? WHITE : NAVY, a = dark ? SKY : BLUE;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 48" width="330" height="48"><style>${font(800)}${font(700)}text{font-family:"Plus Jakarta Sans",sans-serif;letter-spacing:-1.3px}</style>` +
    `<text x="0" y="37" font-size="38" font-weight="800" fill="${c}">move</text>` +
    `<svg x="105" y="16" width="28" height="25.7" viewBox="8 12 48 44">${BOX()}</svg>` +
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
const boxImg = (size) => `<svg width="${size}" height="${size}" viewBox="${SYM_VIEW}" style="display:block">${BOX()}</svg>`;
const tile = (size, bg, pad) => `<div style="width:${size}px;height:${size}px;background:${bg};display:grid;place-items:center">${boxImg(Math.round(size * (1 - pad * 2)))}</div>`;

// Favicons : carton seul, fond transparent (16, 32, 192, 512) ; fond blanc pour l'icône iPhone (180) et l'icône « maskable »
await shot('favicon-16.png', 16, 16, pixImg(16), true);
await shot('favicon-32.png', 32, 32, pixImg(32), true);
await shot('apple-touch-icon.png', 180, 180, tile(180, WHITE, .16));
await shot('assets/logo/icon-192.png', 192, 192, boxImg(192), true);
await shot('assets/logo/icon-512.png', 512, 512, boxImg(512), true);
await shot('assets/logo/icon-maskable-512.png', 512, 512, tile(512, WHITE, .24));

const wordHtml = (px, dark) => `<span style="display:inline-flex;align-items:baseline;font-family:'Plus Jakarta Sans';font-weight:800;font-size:${px}px;letter-spacing:-.035em;color:${dark ? WHITE : NAVY};line-height:1">move<svg viewBox="8 12 48 44" style="width:.74em;height:.68em;margin:0 .05em 0 .06em">${BOX()}</svg><span style="font-weight:700;color:${dark ? SKY : BLUE}">compare</span></span>`;
// Image de partage (réseaux sociaux, messageries), 1200 × 630
await shot('assets/logo/og-image.png', 1200, 630, `<div style="box-sizing:border-box;width:1200px;height:630px;padding:84px 96px;background:#f7f3ed;display:flex;flex-direction:column;justify-content:space-between;font-family:'Plus Jakarta Sans'">
  ${wordHtml(56, false)}
  <div style="font-weight:800;font-size:72px;line-height:1.04;letter-spacing:-.035em;color:${NAVY};max-width:960px">Votre déménagement au bon prix<span style="margin-left:-.07em">,</span> sans passer vos soirées au téléphone<span style="margin-left:-.07em">.</span></div>
  <div style="display:flex;align-items:center;gap:20px;font-weight:700;font-size:30px;color:${NAVY}"><span style="background:#ea580c;color:#fff;font-weight:800;padding:16px 28px;border-radius:16px">Voir mon prix →</span><span style="color:#3a475c;font-weight:700">Gratuit<span style="margin-left:-.07em">,</span> sans engagement</span></div></div>`);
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
