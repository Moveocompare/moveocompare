// Photos du site : recadrage et export AVIF / WebP / JPEG à partir des originaux (tools/photos-src/,
// non versionnés : voir CREDITS.md pour la source de chacun). Une photo par page, jamais deux fois.
// Utilisation : cd tools && node photos.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SRC = path.join(ROOT, 'tools/photos-src');
// out : chemin sous assets/img ; ratio [l, h] ; fx, fy : point à garder au centre (0 à 1) ; zoom : part de la plus grande découpe possible
export const PHOTOS = [
  // Articles du blog (16:9)
  { out: 'blog/prix-demenagement-ce-qui-fait-varier', src: 'a-prix.jpg', ratio: [16, 9], fy: .42, widths: [640, 1280] },
  { out: 'blog/calculer-volume-demenagement', src: 'a-volume.jpg', ratio: [16, 9], fy: .5, widths: [640, 960] },
  { out: 'blog/checklist-demenagement', src: 'a-checklist.jpg', ratio: [16, 9], fy: .45, widths: [640, 960] },
  { out: 'blog/demenager-haute-saison', src: 'a-saison.jpg', ratio: [16, 9], fx: .6, fy: .5, widths: [640, 960] },
  { out: 'blog/demenagement-paris-guide-complet', src: 'a-paris.jpg', ratio: [16, 9], fy: .45, widths: [640, 960] },
  { out: 'blog/demenagement-longue-distance', src: 'a-longue.jpg', ratio: [16, 9], fy: .55, widths: [640, 960] },
  { out: 'blog/comparer-devis-demenagement', src: 'a-devis.jpg', ratio: [16, 9], fy: .35, widths: [640, 960] },
  { out: 'blog/stationnement-demenagement', src: 'a-stationnement.jpg', ratio: [16, 9], fy: .5, widths: [640, 960] },
  // Pages villes (4:5, en haut de page)
  { out: 'ville-paris', src: 'paris.jpg', ratio: [4, 5], fx: .5, fy: .55, widths: [560, 960], q: [40, 62, 68] }, // photo très détaillée : compressée plus fort (LCP mobile)
  { out: 'ville-paris-mobile', src: 'paris.jpg', ratio: [16, 9], fx: .5, fy: .55, widths: [720], q: [40, 62, 68] }, // mobile : la photo y est affichée en 16:9, on n'envoie que cette découpe (LCP)
  { out: 'ville-lyon', src: 'lyon.jpg', ratio: [4, 5], fx: .72, fy: .5, widths: [560, 960], q: [42, 64, 70] },
  { out: 'ville-marseille', src: 'marseille.jpg', ratio: [4, 5], fx: .33, fy: .5, widths: [560, 960] },
  { out: 'ville-bordeaux', src: 'bordeaux.jpg', ratio: [4, 5], fx: .5, fy: .5, widths: [560, 960] },
  { out: 'ville-toulouse', src: 'toulouse.jpg', ratio: [4, 5], fx: .5, fy: .5, widths: [560, 960] },
  { out: 'ville-nice', src: 'nice.jpg', ratio: [4, 5], fx: .28, fy: .55, widths: [560, 960] },
  // Nouvelles pages villes (Pexels : voir CREDITS.md)
  { out: 'ville-nantes', src: 'nantes.jpg', ratio: [4, 5], fx: .35, fy: .5, widths: [560, 960], q: [44, 66, 72] },
  { out: 'ville-lille', src: 'lille.jpg', ratio: [4, 5], fx: .5, fy: .4, widths: [560, 960], q: [44, 66, 72] },
  { out: 'ville-strasbourg', src: 'strasbourg.jpg', ratio: [4, 5], fx: .5, fy: .5, widths: [560, 960], q: [44, 66, 72] },
  { out: 'ville-rennes', src: 'rennes.jpg', ratio: [4, 5], fx: .55, fy: .5, widths: [560, 960], q: [44, 66, 72] },
  { out: 'ville-montpellier', src: 'montpellier.jpg', ratio: [4, 5], fx: .5, fy: .5, widths: [560, 960], q: [44, 66, 72] },
];
const only = process.argv[2] || '';
for (const ph of PHOTOS) {
  if (only && !ph.out.includes(only)) continue;
  const file = path.join(SRC, ph.src);
  if (!fs.existsSync(file)) { console.log('absent :', ph.src); continue; }
  const m = await sharp(file).rotate().metadata();
  const [rw, rh] = ph.ratio, z = ph.zoom || 1;
  let w = m.width, h = Math.round(w * rh / rw);
  if (h > m.height) { h = m.height; w = Math.round(h * rw / rh); }
  w = Math.round(w * z); h = Math.round(h * z);
  const left = Math.min(m.width - w, Math.max(0, Math.round((ph.fx ?? .5) * m.width - w / 2)));
  const top = Math.min(m.height - h, Math.max(0, Math.round((ph.fy ?? .5) * m.height - h / 2)));
  fs.mkdirSync(path.dirname(path.join(ROOT, 'public/assets/img', ph.out)), { recursive: true });
  for (const ow of ph.widths) {
    const base = sharp(file).rotate().extract({ left, top, width: w, height: h }).resize(ow, Math.round(ow * rh / rw));
    const o = path.join(ROOT, 'public/assets/img', `${ph.out}-${ow}`);
    const [qa, qw, qj] = ph.q || [50, 72, 76];
    await base.clone().avif({ quality: qa }).toFile(o + '.avif');
    await base.clone().webp({ quality: qw }).toFile(o + '.webp');
    await base.clone().jpeg({ quality: qj, mozjpeg: true }).toFile(o + '.jpg');
  }
  console.log(ph.out, `${w}×${h} depuis ${m.width}×${m.height}`);
}
