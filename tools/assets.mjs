// Moveocompare : logos partenaires rognés (le logo Moveocompare est généré par tools/brand.mjs).
// Utilisation : cd tools && npm install && node assets.mjs   (Google Chrome requis)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Projet Next.js : fichiers servis dans public/, données dans content/
const out = (f) => path.join(ROOT, f.startsWith('data/') ? 'content/' + f : 'public/' + f);
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const page = await b.newPage();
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
