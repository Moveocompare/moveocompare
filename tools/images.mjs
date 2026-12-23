// Moveocompare : déclinaisons des photos et des logos partenaires.
//  - photos : AVIF et WebP (navigateurs récents) + JPEG de repli, aux largeurs utilisées par srcset ;
//  - logos partenaires (bandeau) : recadrés, fond transparent, PNG en palette, 2× la hauteur affichée.
// Source : la plus grande version WebP existante de chaque photo (assets/img/*-960.webp ou -1920.webp).
// Utilisation : cd tools && npm install && node images.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
// Projet Next.js : fichiers servis dans public/, données dans content/
const out = (f) => path.join(ROOT, f.startsWith('data/') ? 'content/' + f : 'public/' + f);
const MAX = 200 * 1024; // aucune image au-dessus de 200 Ko

const PHOTOS = [
  { name: 'accueil-couple-cartons', src: 'assets/img/accueil-couple-cartons-960.webp', widths: [560, 960] },
  { name: 'appel-final-pieces-cartons', src: 'assets/img/appel-final-pieces-cartons-1920.webp', widths: [960, 1920] },
];

const sizes = [];
for (const ph of PHOTOS) {
  const buf = fs.readFileSync(out(ph.src)); // lu avant d'écrire : la source peut être réécrite plus bas
  for (const w of ph.widths) {
    const base = sharp(buf).resize({ width: w, withoutEnlargement: true });
    const files = {
      avif: await base.clone().avif({ quality: 50, effort: 7 }).toBuffer(),
      webp: await base.clone().webp({ quality: 72, effort: 6 }).toBuffer(),
      jpg: await base.clone().jpeg({ quality: 74, mozjpeg: true, progressive: true }).toBuffer(),
    };
    for (const [ext, b] of Object.entries(files)) {
      const f = `assets/img/${ph.name}-${w}.${ext}`;
      // On garde le WebP existant s'il est la source ou s'il est déjà plus léger
      if (ext === 'webp' && fs.existsSync(out(f)) && (f === ph.src || fs.statSync(out(f)).size <= b.length)) { sizes.push([f, fs.statSync(out(f)).size]); continue; }
      fs.writeFileSync(out(f), b);
      sizes.push([f, b.length]);
    }
  }
}

/* Logos partenaires : depuis le fichier d'origine (« source » dans data/partenaires.json), recadrés au plus près,
   fond transparent, PNG en palette (plus léger que WebP pour ces aplats). Hauteur : 2× l'affichage
   (52 px × « echelle »). « traitement » :
   - absent : recadrage au plus près ;
   - "fond-blanc" : le fond blanc devient transparent (JPEG) ;
   - "blanc-sur-couleur" : logo blanc sur aplat de couleur (icône d'appli) → logo foncé, fond transparent ;
   - { "zone": [x, y, largeur, hauteur] } : seule cette partie du fichier est gardée (ex. le nom seul). */
const partners = JSON.parse(fs.readFileSync(out('data/partenaires.json'), 'utf8')).partenaires || [];
async function prepare(p) {
  const t = p.traitement;
  let img = sharp(out(p.source)).ensureAlpha();
  if (t === 'blanc-sur-couleur') img = sharp(await img.resize({ width: 436, kernel: 'lanczos3' }).png().toBuffer()); // icône d'appli de 109 px : agrandie avant le détourage pour des bords nets
  if (t && t.zone) { const [left, top, width, height] = t.zone; img = sharp(await img.extract({ left, top, width, height }).png().toBuffer()); }
  if (t === 'fond-blanc' || t === 'blanc-sur-couleur') {
    const { data, info } = await img.raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) {
      const m = Math.min(data[i], data[i + 1], data[i + 2]);
      if (t === 'fond-blanc') { data[i + 3] = m > 235 ? 0 : m > 200 ? Math.min(data[i + 3], Math.round((235 - m) / 35 * 255)) : data[i + 3]; }
      else { const a = Math.max(0, Math.min(255, (data[i] - 170) * 255 / 70)); /* rouge < 170 : fond bleu et son motif, transparents */ data[i] = 40; data[i + 1] = 48; data[i + 2] = 60; data[i + 3] = Math.round(a * data[i + 3] / 255); }
    }
    img = sharp(await sharp(data, { raw: info }).png().toBuffer());
  }
  return sharp(await sharp(await img.png().toBuffer()).trim({ threshold: 20 }).png().toBuffer()); // seuil 20 : retire aussi le halo presque invisible
}
for (const p of partners) {
  if (!p.logo || !p.source || !fs.existsSync(out(p.source))) continue;
  const h = Math.round(104 * (Number(p.echelle) > 0 ? Number(p.echelle) : 1));
  const png = await (await prepare(p)).resize({ height: h, withoutEnlargement: true }).png({ compressionLevel: 9, palette: true, quality: 90 }).toBuffer();
  fs.writeFileSync(out(p.logo), png);
  sizes.push([p.logo, png.length]);
}

let bad = 0;
for (const [f, n] of sizes) { const big = n > MAX; if (big) bad++; console.log(`${big ? '✗' : ' '} ${String(Math.round(n / 1024)).padStart(4)} Ko  ${f}`); }
if (bad) { console.error(`${bad} image(s) au-dessus de 200 Ko`); process.exit(1); }
