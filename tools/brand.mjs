// Moveocompare : génère toute l'identité visuelle dans public/brand/ à partir des références
// (public/brand/sources/). Carton isométrique kraft + « moveocompare » en un mot.
// Texte converti en tracés : Plus Jakarta Sans 700 (police des titres du site), interlettrage -0,035 em,
// crénage de la police (tools/brand/glyphs-700.json, produit par tools/brand/glyphs.py).
// Utilisation : node tools/brand.mjs   (Google Chrome requis)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public/brand');
const out = (f) => path.join(OUT, f);
fs.mkdirSync(OUT, { recursive: true });

/* ── Couleurs (références) ── */
const NAVY = '#0B1B3A', BLUE = '#2563EB', SKY = '#8DB8FF', BLUE_LIGHT = '#60A5FA', WHITE = '#FFFFFF';
const KRAFT = { top: '#E2B57A', left: '#B07C42', right: '#C8935A' };
// Petites tailles (≤ 32 px) : faces un peu plus contrastées pour rester lisibles.
const KRAFT_SMALL = { top: '#EBC48E', left: '#9A672F', right: '#C8935A' };

/* ── Carton isométrique, grille de la référence : 64 × 72 ── */
const box = (k = KRAFT, tape = BLUE) => [
  `<polygon points="32,0 64,16 32,32 0,16" fill="${k.top}"/>`,
  `<polygon points="0,16 32,32 32,72 0,56" fill="${k.left}"/>`,
  `<polygon points="32,32 64,16 64,56 32,72" fill="${k.right}"/>`,
  `<polygon points="12,10 20,6 52,22 44,26" fill="${tape}"/>`,
].join('');

/* ── Mot « moveocompare » : tracés de la police, ramenés à un corps de 44 (comme la référence) ── */
const G = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/brand/glyphs-700.json'), 'utf8'));
const SIZE = 44, k = SIZE / G.upem;
function scalePath(d, s, dx, dy) {
  // Chemins absolus (M, L, H, V, Q, C, Z) produits par fontTools
  return d.replace(/([MLHVQCZ])([^MLHVQCZ]*)/g, (m, cmd, args) => {
    const n = (args.match(/-?\d*\.?\d+(?:e-?\d+)?/g) || []).map(Number);
    const r = (v) => +v.toFixed(2);
    if (cmd === 'H') return 'H' + n.map((v) => r(v * s + dx)).join(' ');
    if (cmd === 'V') return 'V' + n.map((v) => r(v * s + dy)).join(' ');
    if (cmd === 'Z') return 'Z';
    const pts = [];
    for (let i = 0; i < n.length; i += 2) pts.push(`${r(n[i] * s + dx)} ${r(n[i + 1] * s + dy)}`);
    return cmd + pts.join(' ');
  });
}

/* Mise en page (unités de la référence) : les angles bas des faces latérales du carton reposent sur
   la ligne de base du texte (y = 56) ; la pointe avant descend sous la ligne, comme un « o ».
   Espace carton–texte : 0,36 em. */
const BASE = 56, TEXT_X = 64 + Math.round(0.36 * SIZE);
const moveoD = scalePath(G.moveo, k, TEXT_X, BASE);
const compareD = scalePath(G.compare, k, TEXT_X, BASE);

// Largeur exacte mesurée dans Chrome (boîte englobante des tracés)
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const page = await b.newPage();
await page.setContent(`<svg xmlns="http://www.w3.org/2000/svg"><path id="w" d="${moveoD}${compareD}"/></svg>`);
const bb = await page.evaluate(() => { const r = document.getElementById('w').getBBox(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
const W = Math.ceil(bb.x + bb.w), H = 72;

const wordmark = ({ text = NAVY, accent = BLUE, tape = BLUE, title = 'Moveocompare' } = {}) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${title}"><title>${title}</title>` +
  `${box(KRAFT, tape)}<path fill="${text}" d="${moveoD}"/><path fill="${accent}" d="${compareD}"/></svg>\n`;
const icon = (k2 = KRAFT, tape = BLUE) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 72" width="64" height="72">${box(k2, tape)}</svg>\n`;
// Icône carrée (favicons) : carton centré, marge en pourcentage de la taille
const squareIcon = (k2 = KRAFT, pad = 0, bg = '') => {
  const s = 72 + pad * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${-4 - pad} ${-pad} ${s} ${s}">${bg ? `<rect x="${-4 - pad}" y="${-pad}" width="${s}" height="${s}" fill="${bg}"/>` : ''}${box(k2)}</svg>\n`;
};

const LIGHT = wordmark();
const DARK = wordmark({ text: WHITE, accent: SKY, tape: BLUE_LIGHT });
fs.writeFileSync(out('logo.svg'), LIGHT);
fs.writeFileSync(out('logo-fond-nuit.svg'), DARK);
fs.writeFileSync(out('icone.svg'), icon());
fs.writeFileSync(out('favicon.svg'), squareIcon(KRAFT_SMALL));

/* ── PNG ── */
async function png(file, w, h, svg, { bg = 'transparent', scale = 1 } = {}) {
  await page.setViewport({ width: w, height: h, deviceScaleFactor: scale });
  await page.setContent(`<!DOCTYPE html><html><head><style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:${bg}}svg{display:block;width:${w}px;height:${h}px}</style></head><body>${svg}</body></html>`);
  await page.screenshot({ path: out(file), omitBackground: bg === 'transparent' });
}
const fit = (svg) => svg.replace(/ width="\d+" height="\d+"/, '');
// Logos complets en 2x : affichés à 320 px de large
const LW = 320, LH = Math.round(LW * H / W);
await png('logo@2x.png', LW, LH, fit(LIGHT), { scale: 2 });
await png('logo-fond-nuit@2x.png', LW, LH, fit(DARK), { scale: 2 });
// Icône seule
await png('icone.png', 512, 512, squareIcon(KRAFT, 4));
// Favicons et icônes d'application
await png('favicon-16.png', 16, 16, squareIcon(KRAFT_SMALL));
await png('favicon-32.png', 32, 32, squareIcon(KRAFT_SMALL));
await png('apple-touch-icon.png', 180, 180, squareIcon(KRAFT, 12, WHITE));
await png('icon-192.png', 192, 192, squareIcon(KRAFT, 4));
await png('icon-512.png', 512, 512, squareIcon(KRAFT, 4));
await png('icon-maskable-512.png', 512, 512, squareIcon(KRAFT, 22, WHITE));
// En-tête des e-mails : 160 px affichés, fond opaque (blanc ; carte sombre pour le mode sombre)
const EW = 160, EH = Math.round(EW * H / W);
await png('logo-email@2x.png', EW, EH, fit(LIGHT), { bg: WHITE, scale: 2 });
await png('logo-email-sombre@2x.png', EW, EH, fit(DARK), { bg: '#182033', scale: 2 });

/* ── Image de partage 1200 × 630 ── */
const font = (w) => `@font-face{font-family:"Plus Jakarta Sans";font-weight:${w};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, `public/assets/fonts/jakarta-${w}.woff2`)).toString('base64')}) format("woff2")}`;
await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
await page.setContent(`<!DOCTYPE html><html><head><style>${font(800)}${font(700)}html,body{margin:0}</style></head><body>
<div style="box-sizing:border-box;width:1200px;height:630px;padding:80px 96px;background:#f7f3ed;display:flex;flex-direction:column;justify-content:space-between;font-family:'Plus Jakarta Sans'">
  <div style="width:${Math.round(84 * W / H)}px;height:84px">${fit(LIGHT).replace('<svg ', '<svg style="width:100%;height:100%;display:block" ')}</div>
  <div style="font-weight:800;font-size:72px;line-height:1.04;letter-spacing:-.035em;color:${NAVY};max-width:960px">Votre déménagement au bon prix<span style="margin-left:-.07em">,</span> sans passer vos soirées au téléphone<span style="margin-left:-.07em">.</span></div>
  <div style="display:flex;align-items:center;gap:20px;font-weight:700;font-size:30px;color:${NAVY}"><span style="background:#ea580c;color:#fff;font-weight:800;padding:16px 28px;border-radius:16px">Voir mon prix →</span><span style="color:#3a475c;font-weight:700">Gratuit<span style="margin-left:-.07em">,</span> sans engagement</span></div>
</div></body></html>`);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: out('og-image.png') });

/* ── Manifeste ── */
fs.writeFileSync(path.join(ROOT, 'public/site.webmanifest'), JSON.stringify({
  name: 'Moveocompare', short_name: 'Moveocompare', description: 'Comparateur de devis de déménagement',
  start_url: '/', display: 'browser', background_color: '#FFFFFF', theme_color: '#0b1b3a',
  icons: [
    { src: '/brand/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/brand/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/brand/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    { src: '/brand/favicon.svg', sizes: 'any', type: 'image/svg+xml' },
  ],
}, null, 2) + '\n');

await b.close();
fs.writeFileSync(path.join(ROOT, 'tools/brand/dimensions.json'), JSON.stringify({ logo: { w: W, h: H }, email: { w: EW, h: EH } }) + '\n');
console.log(`logo ${W} × ${H} ; e-mail ${EW} × ${EH} ; fichiers dans public/brand/`);
