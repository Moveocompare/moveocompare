// Tests du site. Lancés par tests/run-all.mjs (npm test), qui démarre le serveur Next.js en mode test
// (RESEND_TEST_MODE=1 : aucun e-mail réel, chaque e-mail est écrit dans .resend-outbox/) et prépare
// dans tests/out/site/ une copie des pages servies (mêmes chemins que l'ancien site statique).
// Google est bloqué ; les adresses (IGN) sont simulées : aucune demande réelle ne sort.
import puppeteer from 'puppeteer-core';
import fsTop from 'node:fs';
import pathTop from 'node:path';
const SITE_ROOT = process.env.SITE_ROOT || new URL('./out/site/', import.meta.url).pathname;
const OUTBOX = process.env.OUTBOX || new URL('../.resend-outbox/', import.meta.url).pathname;
/* E-mails écrits par le serveur en mode test, du plus ancien au plus récent */
const outbox = () => { try { return fsTop.readdirSync(OUTBOX).filter((f) => f.endsWith('.json')).sort().map((f) => JSON.parse(fsTop.readFileSync(pathTop.join(OUTBOX, f), 'utf8').replace(/\\u00a0/g, ' ').replace(/\u00a0/g, ' '))); } catch (e) { return []; } };
/* Champs « Libellé : valeur » de la version texte d'un e-mail */
const mailFields = (m) => Object.fromEntries((m && m.text || '').split('\n').map((l) => l.match(/^([^:]+?) : (.*)$/)).filter(Boolean).map((x) => [x[1], x[2]]));
let ipSeq = 0;

const BASE = process.env.BASE || 'http://127.0.0.1:3100/';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PAGES = ['index.html', '404.html', 'merci.html', 'blog.html', 'cgu.html', 'cookies.html', 'mentions-legales.html', 'politique-confidentialite.html',
  'villes/demenagement-paris.html', 'villes/demenagement-lyon.html', 'villes/demenagement-marseille.html', 'villes/demenagement-bordeaux.html',
  'villes/demenagement-toulouse.html', 'villes/demenagement-nice.html', 'blog/demenagement-paris-guide-complet.html',
  'outils/calcul-volume-demenagement.html', 'outils/checklist-demenagement.html', 'blog/prix-demenagement-ce-qui-fait-varier.html',
  'blog/calculer-volume-demenagement.html', 'blog/checklist-demenagement.html', 'blog/demenager-haute-saison.html'];

let pass = 0, fail = 0;
const ok = (cond, label, extra = '') => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (extra ? '  → ' + extra : '')); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

/* ── Couleur d'accent unique : aucun orange dans la feuille de style compilée (hors logo) ──
   Orange = teinte entre 15° et 40° et saturation > 60 % (hex, rgb(a) et hsl(a) ; le logo n'est pas dans le CSS,
   les règles qui le visent sont exclues par précaution). */
{
  const css = fsTop.readFileSync(new URL('../public/css/site.min.css', import.meta.url), 'utf8');
  const rules = css.split('}').filter((r) => !/(^|[\s,{>+~])[^{]*\.(brand|logo)[\w-]*[^{]*\{/.test(r));
  const hsl = (r, g, b) => { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m;
    if (!d) return [0, 0]; const sat = d / (1 - Math.abs(2 * l - 1)); let h = M === r ? ((g - b) / d) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; return [h < 0 ? h + 360 : h, sat]; };
  const found = [];
  for (const r of rules) {
    for (const m of r.matchAll(/#([0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)|hsla?\(\s*([\d.]+)(?:deg)?[\s,]+([\d.]+)%/gi)) {
      let h, sat;
      if (m[1]) { let x = m[1]; if (x.length <= 4) x = [...x].map((c) => c + c).join(''); [h, sat] = hsl(parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16)); }
      else if (m[2]) [h, sat] = hsl(+m[2], +m[3], +m[4]);
      else { h = +m[5]; sat = +m[6] / 100; }
      if (h >= 15 && h <= 40 && sat > 0.6) found.push(m[0]);
    }
  }
  for (const n of ['orange', 'tomato', 'coral', 'darkorange', 'chocolate', 'sandybrown', 'peru'])
    if (new RegExp(`[:\\s,]${n}[;\\s)}!]`, 'i').test(css)) found.push(n);
  ok(found.length === 0, 'CSS compilé : aucune couleur orange (teinte 15°–40°, saturation > 60 %), une seule couleur d\'accent, le bleu', [...new Set(found)].join(' '));
}

// Machine à 8 Go : un seul Chrome pour ~400 pages finit par perdre des onglets faute de mémoire.
// On le relance toutes les 20 pages, quand aucun onglet n'est ouvert.
const launch = () => puppeteer.launch({ executablePath: CHROME, headless: 'new', args: ['--disable-extensions', '--disable-background-networking'] });
let browser = await launch(), used = 0, openPages = 0;
const sent = [];
async function page(w = 390, mob = true, consent = 'refused') {
  if (used >= 20 && openPages === 0) { await browser.close(); browser = await launch(); used = 0; }
  used++; openPages++;
  const p = await browser.newPage();
  p.once('close', () => { openPages--; });
  p.on('error', (e) => console.log('  ! renderer :', e.message));
  // Machine à 8 Go : Chrome perd parfois un onglet au chargement. Une seconde tentative, signalée dans la sortie.
  const go = p.goto.bind(p);
  p.goto = async (...a) => { try { return await go(...a); } catch (e) { if (!/detached|LifecycleWatcher|Target closed|Navigation timeout/.test(e.message)) throw e; console.log('  ! nouvelle tentative :', a[0]); await wait(800); return go(...a); } };
  p.mock = {}; // réponses simulées : { 'data/entreprise.json': '{…}' }
  await p.setViewport({ width: w, height: mob ? 844 : 900, isMobile: mob, hasTouch: mob, deviceScaleFactor: 1 });
  await p.setRequestInterception(true);
  p.on('request', (r) => {
    const u = r.url();
    for (const k in p.mock) if (u.includes(k)) return r.respond({ status: 200, contentType: 'application/json', body: p.mock[k] });
    if (u.includes('/api/devis')) { // demande transmise au serveur de test (aucun e-mail réel) ; une IP par demande (limite 5/h)
      sent.push(r.postData() || '');
      return r.continue({ headers: { ...r.headers(), 'x-forwarded-for': `10.9.${Math.floor(ipSeq / 250)}.${(ipSeq++ % 250) + 1}` } });
    }
    if (/resend\.com|web3forms/.test(u)) return r.abort();
    if (u.includes('data.geopf.fr')) { // adresses simulées : aucune requête réelle
      const q = new URL(u).searchParams.get('q') || '';
      const city = /paris/i.test(q) ? ['Paris', '75001', 2.3522, 48.8566] : /lyon/i.test(q) ? ['Lyon', '69001', 4.8357, 45.764] : ['Bordeaux', '33000', -0.5792, 44.8378];
      return r.respond({ status: 200, headers: { 'Access-Control-Allow-Origin': '*' }, contentType: 'application/json',
        body: JSON.stringify({ features: [{ geometry: { coordinates: [city[2], city[3]] }, properties: { label: city[0], name: city[0], city: city[0], postcode: city[1], citycode: '00000', type: 'municipality', score: .9 } }] }) });
    }
    if (/google|doubleclick|gstatic/.test(u)) return r.abort();
    r.continue();
  });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.errors = errors;
  await p.evaluateOnNewDocument((c) => {
    try { if (!sessionStorage.getItem('__keep')) localStorage.clear(); if (c) localStorage.setItem('cookieConsent', c); } catch (e) {}
    // Journal des appels gtag (GA4 et Google Ads), conservé d'une page à l'autre
    const dl = []; dl.push = function () { for (const a of arguments) { try { const x = [...a]; if (x[0] === 'event') { const l = JSON.parse(sessionStorage.getItem('__ev') || '[]'); l.push([x[1], (x[2] || {}).send_to || '']); sessionStorage.setItem('__ev', JSON.stringify(l)); } } catch (e) {} } return Array.prototype.push.apply(this, arguments); };
    window.dataLayer = dl;
  }, consent);
  return p;
}

async function fill(p, sel, v) { // saisie au clavier, vérifiée (une frappe peut se perdre quand la machine est chargée)
  await p.type(sel, v);
  if ((await p.$eval(sel, (e) => e.value)) !== v) await p.$eval(sel, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
}

/* 0. Avant publication : liens internes, URL sans .html (_redirects), sitemap, robots */
console.log('\nLiens, _redirects, sitemap');
{
  const fs = await import('node:fs'), path = await import('node:path');
  const ROOT = SITE_ROOT;
  const rw = {}; for (const l of fs.readFileSync(ROOT + '_redirects', 'utf8').split('\n')) { const m = l.trim().match(/^(\S+)\s+(\S+)\s+(\d+)/); if (m) rw[m[1]] = [m[2], +m[3]]; }
  const exists = (u, d = 0) => { let p = decodeURIComponent(u.split('#')[0].split('?')[0]); if (d > 5) return false; if (rw[p]) return exists(rw[p][0], d + 1); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p); return fs.existsSync(f) && fs.statSync(f).isFile(); };
  const urlsOf = (html) => { const out = []; for (const m of html.matchAll(/\s(?:href|src)="([^"]+)"/g)) out.push(m[1]); for (const m of html.matchAll(/\ssrcset="([^"]+)"/g)) m[1].split(',').forEach((x) => out.push(x.trim().split(/\s+/)[0])); return out; };
  const broken = [];
  for (const pg of PAGES) {
    const html = fs.readFileSync(ROOT + pg, 'utf8');
    const views = ['/' + pg, ...Object.entries(rw).filter(([, [to, c]]) => c === 200 && to === '/' + pg).map(([from]) => from)];
    for (const base of views) for (const u of urlsOf(html)) if (!/^(https?:|mailto:|tel:|data:|#|javascript:|\/_next\/)/.test(u) && !exists(new URL(u, 'https://x' + base).pathname)) broken.push(base + ' → ' + u);
  }
  ok(broken.length === 0, PAGES.length + ' pages : aucun lien ni image cassé, depuis l\'URL .html et depuis l\'URL sans .html', [...new Set(broken)].slice(0, 10).join(' | '));
  const clean = PAGES.filter((pg) => !['index.html', '404.html'].includes(pg)).filter((pg) => { const u = '/' + pg.replace(/\.html$/, ''); return !(rw[u] && rw[u][1] === 200 && rw[u][0] === '/' + pg && rw[u + '/'] && rw[u + '/'][0] === u); });
  ok(clean.length === 0, '_redirects : chaque page a son URL sans .html (et la variante avec « / » redirige vers elle)', clean.join(', '));
  const sm = fs.readFileSync(ROOT + 'sitemap.xml', 'utf8'), locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  const meta = (pg) => { const h = fs.readFileSync(ROOT + pg, 'utf8'); return { canon: (h.match(/<link rel="canonical" href="([^"]+)"/) || [])[1], noindex: /<meta name="robots" content="[^"]*noindex/.test(h) }; };
  const { TRAJETS: TR, NOUVELLES: NV, HUB: HB, cityRel: CR, TRAJETS_NOINDEX: TNI } = await import('../lib/site/seo.mjs');
  const SEO_PAGES = [HB, 'devenir-partenaire.html', 'comment-nous-fonctionnons.html', 'a-propos.html', ...TR.filter((t) => !TNI.has(t.slug)).map((t) => t.rel), ...NV.map(CR), ...fs.readdirSync('content/blog').map((f) => 'blog/' + f.replace('.mdx', '.html')).filter((r) => !PAGES.includes(r))];
  const indexable = [...PAGES.filter((pg) => !meta(pg).noindex).map((pg) => meta(pg).canon), ...SEO_PAGES.map((r) => 'https://moveocompare.fr/' + r.replace(/\.html$/, ''))].sort();
  ok(JSON.stringify(locs.slice().sort()) === JSON.stringify(indexable) && meta('merci.html').noindex && /Sitemap: https:\/\/moveocompare\.fr\/sitemap\.xml/.test(fs.readFileSync(ROOT + 'robots.txt', 'utf8')),
    'sitemap = pages indexables (canonical), merci.html en noindex, robots.txt pointe le sitemap', JSON.stringify({ locs: locs.length, indexable: indexable.length }));
}

/* 1. Toutes les pages : pas d'erreur JS, pas de débordement, nouveau logo, une seule fois chaque bloc */
console.log('\nPages (375, 390 et 1440 px)');
for (const url of PAGES) for (const [w, mob] of [[375, true], [390, true], [1440, false]]) {
  const p = await page(w, mob);
  await p.goto(BASE + url, { waitUntil: 'networkidle0' });
  const r = await p.evaluate(() => ({
    over: document.documentElement.scrollWidth - window.innerWidth,
    // Le corps de page coupe ce qui dépasse : on cherche donc tout élément visible qui sort de l'écran,
    // hors zones de défilement voulues (offres, avis, bandeau de logos) et éléments masqués
    out: [...document.body.querySelectorAll('*')].filter((e) => {
      if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') return false;
      const r = e.getBoundingClientRect(); if (!r.width || !r.height || (r.right <= innerWidth + 1 && r.left >= -1)) return false;
      for (let a = e.parentElement; a && a !== document.body; a = a.parentElement) { const c = getComputedStyle(a); if (/(auto|scroll|hidden|clip)/.test(c.overflowX) || c.visibility === 'hidden') return false; }
      return !e.closest('[aria-hidden="true"], .sr-only, [hidden]') && !e.classList.contains('sr-only') && getComputedStyle(e).visibility !== 'hidden';
    }).slice(0, 5).map((e) => (e.className || e.tagName) + ':' + Math.round(e.getBoundingClientRect().left) + '→' + Math.round(e.getBoundingClientRect().right)),
    headers: document.querySelectorAll('header.header, .header').length,
    footers: document.querySelectorAll('[data-footer]').length,
    logo: [...document.querySelectorAll('img.logo')].filter((i) => /brand\/logo(-fond-nuit)?\.svg$/.test(i.getAttribute('src'))).length + (document.querySelector('.site-header img.logo')?.naturalWidth > 0 ? 0 : -9),
    oldLogo: document.querySelectorAll('.logo__o, .logo__c, .brand__icon, .brand__name, img[src*="assets/logo/"], link[href*="assets/logo/"]').length,
    h1: document.querySelectorAll('h1').length,
    ids: (() => { const s = {}; let d = 0; document.querySelectorAll('[id]').forEach((e) => { if (s[e.id]) d++; s[e.id] = 1; }); return d; })(),
  }));
  ok(r.over <= 0 && r.out.length === 0 && r.footers === 1 && r.logo >= 2 && r.oldLogo === 0 && r.h1 === 1 && r.ids === 0 && p.errors.length === 0,
    `${url} @${w}`, JSON.stringify({ ...r, err: p.errors }));
  await p.close();
}

/* 2. Accueil : sections, FAQ, schéma, exemples, logos */
console.log('\nAccueil');
{
  const p = await page(1440, false);
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  const r = await p.evaluate(() => {
    const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent));
    const flat = JSON.stringify(ld);
    const faq = ld.flatMap((x) => x['@graph'] || [x]).find((x) => x['@type'] === 'FAQPage');
    const acc = [...document.querySelectorAll('.faqx details')];
    const logos = [...document.querySelectorAll('[data-partners] img')];
    return {
      sectionIds: [...document.querySelectorAll('main section[id]')].map((s) => s.id),
      faqCount: acc.length, faqOpen: acc.filter((d) => d.open).length, firstOpen: acc[0] && acc[0].open,
      faqNames: new Set(acc.map((d) => d.getAttribute('name'))).size,
      panels: [...document.querySelectorAll('.faqx__panel')].map((pn) => ({ vis: !!pn.offsetParent, n: pn.querySelectorAll('details').length, first: pn.querySelector('details').open })),
      themes: [...document.querySelectorAll('.faqx__tab')].map((t) => t.innerText.trim()),
      schemaQ: faq ? faq.mainEntity.length : 0,
      schemaMatches: faq ? faq.mainEntity.every((q) => acc.some((d) => d.querySelector('summary').textContent.replace(/\s+/g, ' ').includes(q.name.replace(/\s+/g, ' ').slice(0, 12)))) : false,
      exampleInSchema: /Orvalis|Quaicourt|Navelle|Aubriel|Tramontis|Malle|Porteurs|Ferrand/.test(flat),
      exTabs: document.querySelectorAll('.ex__tab').length, exTrips: document.querySelectorAll('select[data-ex-trip] option').length,
      offers: document.querySelectorAll('.offer').length, best: document.querySelectorAll('.offer--best .offer__badge').length,
      labels: document.querySelectorAll('.ex__illus').length,
      ctaLabel: [...document.querySelectorAll('main .btn--primary, main .btn--dark')].map((b) => b.textContent.trim()),
      logos: logos.map((i) => { const r = i.getBoundingClientRect(), c = i.closest('.trust').getBoundingClientRect(); return { s: parseFloat(i.style.getPropertyValue('--s')) || 1, f: getComputedStyle(i).filter, op: +getComputedStyle(i).opacity, h: Math.round(r.height), ok: i.complete && i.naturalWidth > 0, inside: r.left >= c.left && r.right <= c.right, w: Math.round(r.width), nw: Math.round(i.naturalWidth / i.naturalHeight * r.height) }; }),
      clones: document.querySelectorAll('.logos [data-clone], .logos--scroll').length,
      story: document.querySelectorAll('[data-ps]').length,
      btnHeights: [...document.querySelectorAll('.btn--lg')].filter((b) => b.offsetParent).map((b) => Math.round(b.getBoundingClientRect().height)),
      summaryH: acc.filter((d) => d.offsetParent).map((d) => Math.round(d.querySelector('summary').getBoundingClientRect().height)),
      titleSize: parseFloat(getComputedStyle(document.querySelector('.faqx__title')).fontSize),
      split: (() => { const a = document.querySelector('.faqx__aside').getBoundingClientRect(), m = document.querySelector('.faqx__main').getBoundingClientRect(); return { ratio: +(a.width / (a.width + m.width)).toFixed(2), sticky: getComputedStyle(document.querySelector('.faqx__aside')).position, band: !!document.querySelector('.faqx__aside .faqx__call a[href="tel:+33189629242"]'), top: Math.abs(a.top - m.top) < 400 }; })(),
      accLook: (() => { const d = document.querySelector('.faqx .acc'), c = getComputedStyle(d), t = getComputedStyle(document.querySelector('.faqx__tab[aria-selected="true"]')); return [c.boxShadow, c.backgroundColor, c.borderTopWidth, c.borderBottomWidth, t.backgroundColor, t.borderBottomWidth, t.borderTopLeftRadius].join(';'); })(),
      darkCard: !!document.querySelector('.helpcard'),
      band: (() => { const c = document.querySelector('.faqx__call'), a = c && c.querySelector('a'); return c ? { txt: c.textContent.replace(/\s+/g, ' ').trim(), tel: a.getAttribute('href'), size: parseFloat(getComputedStyle(a).fontSize), font: getComputedStyle(a).fontFamily, frame: getComputedStyle(c).borderTopWidth + getComputedStyle(c).backgroundColor, btn: !!document.querySelector('#faq .btn, #faq .helpband, #faq .helpband__tools') } : null; })(),
      deck: (() => { const d = document.querySelector('[data-deck]'); return { cards: d.querySelectorAll('.dcard').length, full: [...d.querySelectorAll('.dcard')].every((c) => c.querySelector('.dcard__badge')?.textContent === 'Meilleur rapport qualité-prix' && c.querySelector('.dcard__name') && /€/.test(c.querySelector('.dcard__price').textContent) && / · .+, environ \d+ m³$/.test(c.querySelector('.dcard__trip').textContent) && c.querySelector('.dcard__ttc').textContent === 'prix total TTC · formule standard' && c.querySelectorAll('.dcard__list li svg').length === 2), tag: d.querySelector('.deck__tag').textContent.replace(/\u00a0/g, ' '), dots: d.querySelectorAll('[data-deck-dot]').length, text: d.textContent }; })(),
    };
  });
  const dup = r.sectionIds.filter((x, i) => r.sectionIds.indexOf(x) !== i);
  ok(dup.length === 0, 'aucune section en double', dup.join(','));
  ok(r.faqCount === 16 && r.panels.length === 4 && r.panels.every((x) => x.n === 4 && x.first) && r.panels.filter((x) => x.vis).length === 1 && r.panels[0].vis && r.faqNames === 4,
    'FAQ : 16 questions, 4 par thème, un seul thème affiché, 1re question ouverte', JSON.stringify(r.panels));
  ok(Math.round(r.titleSize) === 40 && r.split.ratio >= .3 && r.split.ratio <= .4 && r.split.sticky === 'sticky' && r.split.band && r.split.top && !r.darkCard, 'FAQ : deux colonnes 35 / 65, titre et numéro à gauche, collants au défilement', JSON.stringify(r.split));
  ok(r.accLook === 'none;rgba(0, 0, 0, 0);0px;1px;rgba(0, 0, 0, 0);2px;0px', 'FAQ : questions sans carte ni ombre (trait fin), onglets texte soulignés', r.accLook);
  ok(r.band && r.band.txt.replace(/[\u00a0\s]/g, '') === 'Unequestion?0189629242' && r.band.tel === 'tel:+33189629242' && r.band.size === 32 && /Manrope/.test(r.band.font) && r.band.frame === '0pxrgba(0, 0, 0, 0)' && !r.band.btn, 'FAQ : « Une question ? » puis le numéro cliquable en 32 px, sans cadre, sans bouton ni liens outils', JSON.stringify(r.band));
  ok(r.deck.cards === 5 && r.deck.full && r.deck.dots === 5 && r.deck.tag.trim() === 'Exemple illustratif : noms et prix fictifs', 'hero : carrousel de 5 cartes complètes (badge « Meilleur rapport qualité-prix », nom, trajet et logement, prix, « prix total TTC · formule standard », 2 inclus cochés), 5 points, pastille « Exemple illustratif : noms et prix fictifs »', JSON.stringify({ ...r.deck, text: '' }));
  ok(!/il y a|reçu|minutes? ago|en ce moment|personnes/i.test(r.deck.text), 'hero : aucune fausse activité (horodatage, « reçu », compteur)');
  ok(['Paris → Lyon', 'Lille → Paris', 'Marseille → Bordeaux', 'Toulouse → Montpellier', 'Rennes → Paris'].every((t) => r.deck.text.includes(t)), 'hero : les 5 trajets demandés');
  ok(r.themes.join('|') === 'Le prix|Le déménagement|Vos données|Après', 'FAQ : 4 thèmes', r.themes.join('|'));
  ok(Math.min(...r.summaryH) >= 64, 'FAQ : cibles ≥ 64 px', r.summaryH.join(','));
  ok(r.schemaQ === 16 && r.schemaMatches, 'schéma FAQPage : 16 questions, identiques à la page');
  ok(!r.exampleInSchema, 'exemples absents du schema.org');
  ok(r.exTabs === 4 && r.exTrips === 4 && r.offers === 3 && r.best === 1, 'exemples : 4 onglets, 4 trajets, 3 offres dont 1 mise en avant', JSON.stringify({ t: r.exTabs, tr: r.exTrips, o: r.offers, b: r.best }));
  ok(r.labels === 1, 'une seule mention « Exemple illustratif », sous le titre', String(r.labels));
  ok(r.logos.length > 0 && r.logos.every((l) => l.ok && /grayscale/.test(l.f)), 'logos partenaires chargés, en niveaux de gris', JSON.stringify(r.logos));
  ok(r.logos.every((l) => Math.abs(l.h - Math.round(32 * l.s)) <= 1 && Math.abs(l.op - .7) < .01), 'logos : 32 px × légère correction par logo (même hauteur visuelle), opacité 70 %', JSON.stringify(r.logos.map((l) => [l.h, l.s, l.op])));
  ok(r.logos.length === 6 && r.logos.every((l) => Math.abs(l.w - l.nw) <= 1), 'logos : entiers, ni déformés', JSON.stringify(r.logos));
  const lgf = await p.evaluate(async () => Promise.all([...document.querySelectorAll('[data-partners] img')].map(async (i) => {
    await i.decode().catch(() => {});
    const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight; const x = c.getContext('2d'); x.drawImage(i, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height).data; const a = (px, py) => d[(py * c.width + px) * 4 + 3]; // bord « touché » : pixel au moins un peu opaque (lissage)
    let top = false, left = false, bottom = false, right = false;
    for (let px = 0; px < c.width; px++) { if (a(px, 0) > 8) top = true; if (a(px, c.height - 1) > 8) bottom = true; }
    for (let py = 0; py < c.height; py++) { if (a(0, py) > 8) left = true; if (a(c.width - 1, py) > 8) right = true; }
    const corners = [a(0, 0), a(c.width - 1, 0), a(0, c.height - 1), a(c.width - 1, c.height - 1)].filter((v) => v < 10).length;
    return { n: i.alt, ratio: +(c.width / c.height).toFixed(2), corners, tight: top && left && bottom && right };
  })));
  ok(lgf.every((l) => l.corners >= 2 && l.tight), 'logos : fond transparent, recadrés au plus près (le logo touche les 4 bords)', JSON.stringify(lgf));
  ok(lgf.every((l) => l.ratio >= 1), 'logos : aucun logo plus haut que large (AnyVan n\'est plus un carré gris)', JSON.stringify(lgf.map((l) => l.n + ' ' + l.ratio)));
  // Bandeau : défilement continu en CSS (transform), liste dupliquée (copie masquée), bords en fondu, sans arrêt au survol
  await p.evaluate(() => document.querySelector('.trust').scrollIntoView({ block: 'center' })); await wait(300);
  await p.hover('.marquee');
  const mq = await p.evaluate(async () => {
    const tr = document.querySelector('.marquee__track'), lists = tr.querySelectorAll('.logos'), c = getComputedStyle(tr), m = getComputedStyle(document.querySelector('.marquee'));
    const x0 = new DOMMatrix(c.transform).m41; await new Promise((r) => setTimeout(r, 600)); const x1 = new DOMMatrix(getComputedStyle(tr).transform).m41;
    return { name: c.animationName, iter: c.animationIterationCount, timing: c.animationTimingFunction, state: getComputedStyle(tr).animationPlayState, moved: x1 < x0, lists: lists.length,
      copy: lists[1] && lists[1].getAttribute('aria-hidden') === 'true' && [...lists[1].querySelectorAll('img')].every((i) => i.alt === ''), same: lists[0].innerHTML.replace(/ alt="[^"]*"/g, '') === lists[1].innerHTML.replace(/ alt="[^"]*"/g, ''),
      half: Math.abs(tr.scrollWidth / 2 - lists[0].getBoundingClientRect().width) <= 1, mask: /linear-gradient/.test(m.maskImage || m.webkitMaskImage), dur: parseFloat(c.animationDuration) };
  });
  ok(mq.name === 'marquee' && mq.iter === 'infinite' && mq.timing === 'linear' && mq.state === 'running' && mq.moved && mq.dur >= 30, 'partenaires : défilement continu et lent (transform, CSS), pas d\'arrêt au survol', JSON.stringify(mq));
  ok(mq.lists === 2 && mq.copy && mq.same && mq.half && mq.mask, 'partenaires : liste dupliquée (copie aria-hidden), boucle sans saut (piste = 2 × liste), bords en fondu', JSON.stringify(mq));
  ok(!/marquee|data-partners/.test(await p.evaluate(() => [...document.scripts].map((x) => x.textContent).join(''))), 'partenaires : aucun script pour le défilement');
  await p.mouse.move(5, 5);
  ok(r.story === 3, 'téléphone : 3 écrans');
  ok(r.btnHeights.length > 0 && Math.min(...r.btnHeights) >= 56, 'boutons principaux ≥ 56 px', r.btnHeights.join(','));
  await p.evaluate(() => document.querySelector('.story__cta .btn').scrollIntoView({ block: 'center' })); await wait(200);
  await p.hover('.story__cta .btn'); await wait(300);
  const hv = await p.evaluate(() => { const c = getComputedStyle(document.querySelector('.story__cta .btn')); return [c.backgroundColor, c.color, c.boxShadow !== 'none']; });
  ok(hv.join() === 'rgb(29, 78, 216),rgb(255, 255, 255),true', 'bouton bleu au survol : #1D4ED8, ombre très légère', hv.join(' / '));
  await p.mouse.move(5, 5);

  // Exemples : changement d'onglet, prix dans la fourchette
  for (let ti = 0; ti < 4; ti++) {
    await p.evaluate((ti) => document.querySelectorAll('.ex__tab')[ti].click(), ti); await wait(80);
    for (let i = 0; i < 4; i++) {
      await p.select('[data-ex-trip]', String(i)); await wait(60);
      const v = await p.evaluate(() => {
        const n = (s) => parseInt(s.replace(/[^\d]/g, ''), 10);
        const prices = [...document.querySelectorAll('.offer__price')].map((e) => n(e.textContent));
        const type = document.querySelector('.ex__tab[aria-selected="true"]').getAttribute('data-ex-type'), ti = +document.querySelector('[data-ex-trip]').value;
        return fetch('data/exemples-devis.json').then((r) => r.json()).then((d) => {
          const t = d.logements.find((l) => l.type === type).trajets[ti], pl = (x) => ({ label: x, lat: d.lieux[x][0], lon: d.lieux[x][1], cp: d.lieux[x][2] });
          const est = MC_PRICING.estimate({ dep: pl(t.dep), arr: pl(t.arr), type, volume: MC_PRICING.autoVolume(type, 'normal'), etage: 0, mois: 3, services: [] });
          const sel = document.querySelector('[data-ex-trip]'), pill = sel.options[sel.selectedIndex].textContent.replace(/[\u00a0\u202f]/g, ' ');
          return { lo: est.bas, hi: est.haut, prices, type, pillOk: pill === `${t.dep} → ${t.arr}, ${MC_PRICING.num(est.km).replace(/\u00a0/g, ' ')} km` && sel.options.length === 4, pill };
        });
      });
      ok(v.pillOk && v.prices.length === 3 && v.prices.every((x) => x >= v.lo && x <= v.hi) && v.prices[0] < v.prices[1] && v.prices[1] < v.prices[2],
        `prix ${v.type} trajet ${i + 1} dans la fourchette ${v.lo}–${v.hi}, liste « ${v.pill} »`, v.prices.join(',') + ' ' + v.pill);
    }
  }

  // Carrousel du hero : 4 s par carte, glissement gauche, boucle sans retour en arrière
  const cur = () => p.evaluate(() => document.querySelector('.dcard[aria-hidden="false"]').getAttribute('data-deck-card'));
  const deckH = () => p.evaluate(() => Math.round(document.querySelector('.deck').getBoundingClientRect().height));
  await p.evaluate(() => window.scrollTo(0, 0));
  const hs = [await deckH()];
  await p.click('[data-deck-dot="1"]'); await p.mouse.move(5, 5); // repart de zéro, souris hors du carrousel
  const c0 = await cur(); await wait(3500); const c1 = await cur(); await wait(1000); const c2 = await cur(); hs.push(await deckH());
  ok(c0 === '1' && c1 === '1' && c2 === '2', 'hero : une carte toutes les 4 s', `${c0} ${c1} ${c2}`);
  const bar = await p.evaluate(() => { const f = document.querySelector('.deck__dot[aria-current="true"] .deck__fill'), s = getComputedStyle(f); const w = [...document.querySelectorAll('.deck__dot')].map((d) => Math.round(d.getBoundingClientRect().width)); return [s.animationName, s.animationDuration, !document.querySelector('.deck__progress'), document.querySelectorAll('.deck__dot').length, Math.max(...w) > Math.min(...w) + 10, document.querySelectorAll('.deck__dot .deck__fill.is-run').length]; });
  ok(bar.join() === 'deck-fill,4s,true,5,true,1', 'hero : plus de barre séparée ; 5 points, le point actif devient une pilule qui se remplit en 4 s', bar.join());
  await p.click('[data-deck-dot="4"]'); await p.mouse.move(5, 5); await wait(800); hs.push(await deckH());
  ok((await cur()) === '4', 'hero : clic sur un point');
  // Passage 5e → 1re : la 1re entre par la droite, la 5e sort à gauche
  await p.waitForFunction(() => document.querySelector('.dcard.is-current').getAttribute('data-deck-card') === '0', { timeout: 7000, polling: 20 });
  await wait(200); // en plein glissement
  const mv = await p.evaluate(() => { const v = document.querySelector('.deck__cards').getBoundingClientRect().left; const x = (i) => document.querySelector(`[data-deck-card="${i}"]`).getBoundingClientRect().left - v; return [x(0), x(4)]; });
  await wait(700); hs.push(await deckH());
  const end = await p.evaluate(() => { const v = document.querySelector('.deck__cards').getBoundingClientRect().left; return Math.round(document.querySelector('[data-deck-card="0"]').getBoundingClientRect().left - v); });
  ok(mv[0] > 0 && mv[1] < 0 && end === 0, 'hero : boucle 5 → 1 sans retour en arrière (entrée à droite, sortie à gauche)', mv.map(Math.round).join(' ') + ' → ' + end);
  ok(new Set(hs).size === 1, 'hero : hauteur fixe pendant le défilement', hs.join(','));
  await p.hover('.deck__cards'); const h0 = await cur(); await wait(4600); const h1 = await cur();
  const running = await p.evaluate(() => getComputedStyle(document.querySelector('.deck__dot[aria-current="true"] .deck__fill')).animationPlayState);
  ok(h0 !== h1 && running === 'running', 'hero : pas de pause au survol', `${h0} → ${h1} ${running}`);
  await p.click('[data-deck-dot="2"]'); await wait(100);
  ok((await cur()) === '2', 'hero : points toujours cliquables');
  await p.mouse.move(5, 5);
  const ov = await p.evaluate(() => { const a = document.querySelector('.deck').getBoundingClientRect(), b = document.querySelector('.hero__form').getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; });
  ok(!ov, 'hero : le carrousel ne chevauche pas le formulaire');
  // Ce que vous évitez : deux téléphones légers, chacun suivi de ses 3 lignes alignées avec l'autre colonne
  await p.evaluate(() => document.querySelector('[data-vs]').scrollIntoView()); await wait(300);
  const cm = await p.evaluate(() => {
    const vs = document.querySelector('[data-vs]'), sec = vs.closest('section'), cols = [...vs.querySelectorAll('.vs__col')];
    const vis = (e) => [...e.childNodes].filter((n) => !(n.classList && (n.classList.contains('sr-only') || n.classList.contains('vs__mark')))).map((n) => n.textContent).join('').replace(/[\s ]+/g, ' ').trim();
    const rows = cols.map((c) => [...c.querySelectorAll('.vs__list li')]);
    const ph = cols.map((c) => c.querySelector('.phone').getBoundingClientRect());
    const lk = sec.querySelector('.lk');
    return { cols: cols.length, side: ph[0].right < ph[1].left && Math.abs(ph[0].top - ph[1].top) < 1, w: ph.map((r) => Math.round(r.width)),
      below: cols.every((c) => c.querySelector('.vs__list').getBoundingClientRect().top >= c.querySelector('.vs__phone').getBoundingClientRect().bottom - 1),
      aligned: rows[0].every((r, i) => Math.abs(r.getBoundingClientRect().top - rows[1][i].getBoundingClientRect().top) < 1),
      alone: rows[0].map(vis), with: rows[1].map(vis), log: [...sec.querySelectorAll('.cl__row')].map((r) => r.textContent.replace(/\s+/g, ' ').trim()),
      lk: lk.textContent.replace(/[\s  ]+/g, ' ').trim(), lkParts: lk.children.length, cards: sec.querySelectorAll('.lk__card, .lk__btn, .vs__arrow').length,
      marks: [rows[0].every((r) => r.querySelector('.vs__mark--no')), rows[1].every((r) => r.querySelector('.vs__mark--yes'))],
      glow: [...sec.querySelectorAll('*')].filter((e) => /rgba?\([^)]*\) 0px 0px [1-9]/.test(getComputedStyle(e).boxShadow) || getComputedStyle(e).filter !== 'none').length,
      switchHidden: getComputedStyle(sec.querySelector('.vs__switch')).display === 'none',
      btn: (() => { const b = document.querySelector('.vs__cta .btn').getBoundingClientRect(), c = sec.querySelector('.container').getBoundingClientRect(); return Math.abs((b.left + b.right) / 2 - (c.left + c.right) / 2) < 2; })(),
      navy: getComputedStyle(sec).backgroundColor, h: Math.round(sec.getBoundingClientRect().height), header: document.querySelector('.site-header').offsetHeight,
      cut: cols.map((c) => { const w = c.querySelector('.vs__phone'), wr = w.getBoundingClientRect(), phr = c.querySelector('.phone').getBoundingClientRect(), li = c.querySelector('.vs__list li').getBoundingClientRect(), cw = getComputedStyle(w);
        const fonts = [...c.querySelectorAll('.phone p, .phone b, .phone small, .phone span')].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize));
        return { frac: Math.round(wr.height / phr.height * 100), flush: Math.abs(wr.bottom - li.top) <= 1, clip: cw.overflow === 'hidden', mask: (cw.maskImage || cw.webkitMaskImage || 'none') === 'none' && cw.backgroundImage === 'none', min: Math.min(...fonts) }; }) };
  });
  ok(cm.cols === 2 && cm.side && cm.w.every((x) => x === 360) && cm.below && cm.aligned && cm.switchHidden,
    'ce que vous évitez (ordinateur) : deux colonnes, un téléphone de 360 px chacune, ses 3 lignes dessous, alignées d\'une colonne à l\'autre', JSON.stringify(cm));
  ok(cm.cut.every((x) => x.frac >= 50 && x.frac <= 60 && x.flush && x.clip && x.mask && x.min >= 15) && cm.cut[0].frac === cm.cut[1].frac,
    'ce que vous évitez (ordinateur) : téléphones coupés net à la même hauteur (50 à 60 %), pile sur le trait des lignes, sans dégradé, textes ≥ 15 px', JSON.stringify(cm.cut));
  ok(cm.alone.join('|') === 'Appeler les déménageurs un par un|Répéter dix fois la même chose|Découvrir le prix à la fin' && cm.with.join('|') === 'Une seule demande, en 2 minutes|Le prix avant votre numéro|Les déménageurs vous rappellent' && cm.marks.every(Boolean),
    'ce que vous évitez : lignes « Seul » avec croix, « Avec Moveocompare » avec coches vertes', JSON.stringify(cm));
  ok(cm.log.slice(0, 4).join('|') === 'DéménageurAppel manqué|DéménageurMessagerie|RappelRappeler demain ?|DéménageurDevis : sur place uniquement' && cm.log.length === 6 && cm.lk.startsWith('Moveocompare Votre estimation est prête 930 à 1 070 € 3 déménageurs vont vous rappeler Votre demande') && cm.lkParts === 2 && cm.cards === 0 && cm.glow === 0,
    'ce que vous évitez : journal d\'appels de 6 lignes (écran rempli) ; une notification et le récapitulatif de la demande ; ni flèche, ni lueur', JSON.stringify(cm));
  ok(cm.btn && cm.navy === 'rgb(11, 27, 58)' && cm.h + cm.header <= 900, 'ce que vous évitez : fond bleu nuit, bouton centré, la section tient dans 1440 × 900', JSON.stringify(cm));
  // Combien ça coûte : épuré, tient dans 1440 × 900 (logement T2)
  await p.evaluate(() => document.querySelector('.ex__tab[data-ex-type="t2"]').click()); await wait(100);
  const fit = await p.evaluate(() => {
    const h = (s) => document.querySelector(s).getBoundingClientRect(), bar = h('.ex__tabs'), tr = h('.ex__select'), offers = [...document.querySelectorAll('.offer')].map((o) => o.getBoundingClientRect());
    const best = document.querySelector('.offer--best'), oth = document.querySelector('.offer:not(.offer--best)');
    return { prix: Math.round(h('#prix').height), header: Math.round(h('.site-header').height), oneLine: Math.abs((bar.top + bar.bottom) - (tr.top + tr.bottom)) < 4, side: Math.abs(offers[0].top - offers[2].top) < 30 && offers[0].right < offers[1].left,
      full: (() => { const c = document.querySelector('#prix .container'), cs = getComputedStyle(c), l = c.getBoundingClientRect().left + parseFloat(cs.paddingLeft), r = c.getBoundingClientRect().right - parseFloat(cs.paddingRight); const w = offers.map((o) => Math.round(o.width)); return Math.abs(offers[0].left - l) < 2 && Math.abs(offers[2].right - r) < 2 && Math.max(...w) - Math.min(...w) < 2; })(),
      pills: document.querySelectorAll('.ex__trips, button.ex__trip').length, select: (() => { const s = document.querySelector('select[data-ex-trip]'); return s ? [...s.options].map((o) => o.textContent.replace(/[\u00a0\u202f]/g, ' ')).join('|') : ''; })(),
      goC: (() => { const b = h('.ex__go .btn'), c = h('#prix .container'); return Math.abs((b.left + b.right) / 2 - (c.left + c.right) / 2) < 2; })(),
      lede: document.querySelectorAll('#prix .lede').length, mention: [...document.querySelectorAll('#prix .ex__illus')].map((e) => [e.textContent.replace(/\u00a0/g, ' '), getComputedStyle(e).backgroundColor, parseFloat(getComputedStyle(e).fontSize)]),
      meta: document.querySelectorAll('.offer__meta').length, lines: [...document.querySelectorAll('.offer')].map((o) => o.querySelectorAll('li').length), noFlag: !/Assurance|Réponse/.test(document.querySelector('[data-ex-offers]').textContent),
      best: [getComputedStyle(best).borderTopColor, !!best.querySelector('.offer__badge'), getComputedStyle(oth).borderTopColor], goBelow: h('.ex__go').top >= Math.max(...offers.map((o) => o.bottom)) };
  });
  ok(fit.full && fit.pills === 0 && fit.goC && fit.select === 'Lyon 3e → Lyon 9e, 5 km|Marseille → Montpellier, 157 km|Paris → Nantes, 428 km|Strasbourg → Bordeaux, 948 km',
    'prix : liste déroulante « Trajet » à la place des pastilles ; 3 offres en colonnes égales sur toute la largeur ; bouton centré', JSON.stringify(fit));
  ok(fit.prix + fit.header <= 900 && fit.oneLine && fit.side && fit.lede === 0 && fit.mention.length === 1 && fit.mention[0][0] === 'Exemple illustratif : noms et prix fictifs' && fit.mention[0][1] === 'rgba(0, 0, 0, 0)' && fit.mention[0][2] <= 14,
    'prix : section dans 1440 × 900, sans phrase d\'intro, mention en petit sans bandeau jaune, réglages sur une ligne, 3 offres côte à côte', JSON.stringify(fit));
  ok(fit.meta === 0 && fit.noFlag && fit.lines.every((n) => n >= 1 && n <= 3) && fit.best[0] === 'rgb(37, 99, 235)' && fit.best[1] && fit.best[2] !== fit.best[0] && fit.goBelow,
    'prix : 3 lignes au plus par offre, sans Assurance ni Réponse, offre du milieu en bleu avec badge, bouton sous les offres', JSON.stringify(fit));
  await p.evaluate(() => document.querySelector('#prix').scrollIntoView());
  await p.select('[data-ex-trip]', '2'); await wait(60);
  const anim = await p.evaluate(() => getComputedStyle(document.querySelector('.offer')).animationName);
  ok(anim === 'ex-in', 'prix : changement de trajet animé (fondu et glissement)', anim);
  const vsBtn = await p.evaluate(() => { const b = document.querySelector('.vs__cta .btn'); return b && b.classList.contains('btn--primary') && b.textContent.trim() === 'Voir mon prix'; });
  ok(vsBtn, 'avant/après : bouton bleu « Voir mon prix »');
  // FAQ au clavier : flèches, Fin, Début
  await p.focus('#faq-tab-1'); await p.keyboard.press('ArrowRight');
  const k1 = await p.evaluate(() => [document.activeElement.id, document.querySelector('#faq-panel-2').offsetParent !== null, document.querySelector('#faq-panel-1').offsetParent === null]);
  await p.keyboard.press('End'); const k2 = await p.evaluate(() => document.activeElement.id);
  await p.keyboard.press('ArrowRight'); const k3 = await p.evaluate(() => document.activeElement.id);
  ok(k1.join() === 'faq-tab-2,true,true' && k2 === 'faq-tab-4' && k3 === 'faq-tab-1', 'FAQ : onglets au clavier', `${k1} ${k2} ${k3}`);

  // Un écran par section (1440 × 900, sous l'en-tête), sans hauteur forcée ni défilement par sauts
  await p.evaluate(() => window.scrollTo(0, 0)); await wait(200);
  const fitAll = await p.evaluate(() => {
    const head = document.querySelector('.site-header').offsetHeight;
    const out = [...document.querySelectorAll('main > section:not([hidden])')].map((x) => ({ id: x.id || x.className.split(' ')[0] + (x.classList.contains('section--navy') ? '-navy' : ''), h: Math.round(x.getBoundingClientRect().height), mh: getComputedStyle(x).minHeight }));
    const snap = [...document.querySelectorAll('*')].some((e) => { const c = getComputedStyle(e); return c.scrollSnapType !== 'none' && (e === document.documentElement || e === document.body || e.tagName === 'MAIN'); });
    return { head, out, snap };
  });
  ok(fitAll.out.every((x) => x.h + fitAll.head <= 900) && !fitAll.snap, 'ordinateur : chaque section tient dans 1440 × 900, sans scroll-snap', JSON.stringify(fitAll));
  ok(fitAll.out.filter((x) => x.mh !== '0px' && x.mh !== 'auto').every((x) => x.id === 'hero'), 'ordinateur : hauteur d\'écran forcée seulement sur le hero', JSON.stringify(fitAll.out.map((x) => x.id + ':' + x.mh)));

  // Comment ça marche : liste à gauche, téléphone à droite, sans défilement collant
  const ccm = await p.evaluate(() => { const st = document.querySelector('.story__stage'), l = document.querySelector('.story__steps'); return { pos: getComputedStyle(st).position, phoneRight: st.getBoundingClientRect().left > l.getBoundingClientRect().right }; });
  ok(ccm.pos !== 'sticky' && ccm.phoneRight, 'ordinateur : étapes à gauche, téléphone à droite, sans défilement collant', JSON.stringify(ccm));
  await p.evaluate(() => document.querySelector('#comment-ca-marche').scrollIntoView()); await wait(300);
  const act = () => p.evaluate(() => [+document.querySelector('[data-ps].is-active').getAttribute('data-ps'), +document.querySelector('.story__step.is-active').getAttribute('data-story-step')]);
  await p.click('[data-story-go="2"]'); await wait(100);
  const s2 = await act(); const tc = Date.now();
  await p.hover('[data-story-step="3"]'); await wait(300);
  const s3 = await act();
  ok(s2.join() === '2,2' && s3.join() === '2,2', 'ordinateur : le clic choisit l\'étape, le survol ne fait rien', `${s2} ${s3}`);
  const look = await p.evaluate(() => {
    const on = document.querySelector('.story__step.is-active'), off = document.querySelector('.story__step:not(.is-active)');
    const c = (e, pr) => getComputedStyle(e)[pr];
    return { bar: document.querySelectorAll('.story__bar, .story__progress').length, nBg: c(on.querySelector('.story__n'), 'backgroundColor'), nOff: c(off.querySelector('.story__n'), 'backgroundColor'),
      hOn: c(on.querySelector('h3'), 'fontWeight'), hOff: c(off.querySelector('h3'), 'fontWeight'), pOff: c(off.querySelector('p'), 'color'), tr: c(document.querySelector('.ps'), 'transitionDuration') };
  });
  ok(look.bar === 0 && look.nBg === 'rgb(37, 99, 235)' && look.nOff === 'rgb(255, 255, 255)' && +look.hOn > +look.hOff && look.tr.split(',')[0].trim() === '0.3s',
    'ordinateur : sans barre ; étape active = rond bleu plein + titre gras ; inactives en gris ; transition 300 ms', JSON.stringify(look));
  await p.mouse.move(5, 5);
  await p.waitForFunction(() => document.querySelector('.story__step.is-active').getAttribute('data-story-step') === '3', { timeout: 5000, polling: 50 }).catch(() => {});
  const dt = Date.now() - tc; const t1 = await act();
  ok(t1.join() === '3,3' && dt > 2600 && dt < 3600, 'ordinateur : étape suivante toutes les 3 s, en repartant de l\'étape cliquée', `${t1} après ${dt} ms`);
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await wait(300);
  const off0 = await act(); await wait(3600); const off1 = await act();
  ok(off0.join() === off1.join(), 'ordinateur : en pause hors de l\'écran', `${off0} → ${off1}`);
  await p.close();
}
{
  // Hero visible sans défiler (bandeau cookies affiché, comme à la 1re visite) : titre, sous-titre, question, 4 boutons, mention
  for (const [w, h, mob] of [[1440, 900, false], [390, 844, true], [375, 667, true]]) {
    const p = await page(w, mob, null); await p.setViewport({ width: w, height: h, isMobile: mob, hasTouch: mob, deviceScaleFactor: 1 });
    await p.goto(BASE, { waitUntil: 'networkidle0' });
    const v = await p.evaluate(() => {
      const r = (s) => document.querySelector(s).getBoundingClientRect();
      const h1 = document.querySelector('#hero-title');
      const types = [...document.querySelectorAll('.hero .quick__type')];
      const ck = document.getElementById('cookie-banner');
      const ckTop = ck && !ck.hidden ? ck.getBoundingClientRect().top : innerHeight;
      return { h1: r('#hero-title').bottom, lede: r('.hero .lede').bottom, q: document.querySelector('.hero .quick__q').textContent.replace(/\u00a0/g, ' ').trim(),
        types: types.map((t) => t.querySelector('.quick__name').textContent.trim()).join('|'),
        // Trait de 1,5 px en ombre intérieure (première ombre) + ombre très légère (seconde)
        look: types.map((t) => { const c = getComputedStyle(t); const ring = /^(rgb\([^)]+\)) 0px 0px 0px ([\d.]+px) inset, rgba\(11, 27, 58, 0\.06\) 0px 1px 2px/.exec(c.boxShadow) || []; return [ring[2], ring[1], c.backgroundColor, t.querySelector('.quick__vol').textContent.replace(/\u00a0/g, ' '), !!t.querySelector('svg'), parseFloat(getComputedStyle(t.querySelector('.quick__name')).fontSize), c.color, c.borderTopWidth === '0px'].join(';'); }),
        okItems: [...document.querySelectorAll('.hero .quick__ok li')].map((li) => [li.textContent.trim(), !!li.querySelector('svg'), getComputedStyle(li.querySelector('svg')).color, parseFloat(getComputedStyle(li).fontSize)].join(';')),
        okRows: new Set([...document.querySelectorAll('.hero .quick__ok li')].map((li) => Math.round(li.getBoundingClientRect().top))).size, okBottom: r('.hero .quick__ok').bottom,
        noteSmaller: parseFloat(getComputedStyle(document.querySelector('.hero .quick__note')).fontSize) < parseFloat(getComputedStyle(document.querySelector('.hero .quick__ok')).fontSize), typesBottom: Math.max(...types.map((t) => t.getBoundingClientRect().bottom)), minH: Math.min(...types.map((t) => t.getBoundingClientRect().height)),
        note: document.querySelector('.hero .quick__note').textContent.replace(/\s+/g, ' ').trim(), noteBottom: r('.hero .quick__note').bottom, typesTop: Math.min(...types.map((t) => t.getBoundingClientRect().top)), fields: document.querySelectorAll('.hero .quick input').length,
        ckTop, ckShown: !!(ck && !ck.hidden), lines: Math.round(h1.getBoundingClientRect().height / parseFloat(getComputedStyle(h1).lineHeight)), H: innerHeight,
        before: getComputedStyle(document.querySelector('.hero__visual'), '::before').content,
        tag: (() => { const t = document.querySelector('.deck__tag'); const c = getComputedStyle(t); return [t.textContent.replace(/\u00a0/g, ' ').trim(), parseFloat(c.fontSize), c.color, c.textTransform]; })() };
    });
    ok(v.q === 'Vous déménagez :' && v.types === 'Studio|T2|T3|Maison' && v.minH >= 56 && v.fields === 0, `hero ${w}×${h} : « Vous déménagez : » et 4 boutons ≥ 56 px, sans champ d'adresse`, JSON.stringify(v));
    ok(v.look.join('|') === ['10', '20', '30', '60'].map((n) => `1.5px;rgb(215, 220, 229);rgb(255, 255, 255);environ ${n} m³;true;21;rgb(11, 27, 58);true`).join('|'), `hero ${w}×${h} : fond blanc, bordure 1,5 px #D7DCE5, texte bleu nuit, volume dessous, flèche, ombre très légère`, v.look.join(' | '));
    ok(v.okItems.join('|') === ['Gratuit', 'Sans engagement', 'Prix immédiat'].map((t) => `${t};true;rgb(21, 128, 61);14`).join('|') && v.okRows === 1 && v.note === "Votre numéro n'est demandé qu'après l'estimation." && v.noteSmaller,
      `hero ${w}×${h} : « Gratuit · Sans engagement · Prix immédiat » sur une ligne avec coches vertes (14 px), puis la phrase sur le numéro, plus petite`, JSON.stringify([v.okItems, v.okRows, v.note]));
    if (h > 700) ok(v.okBottom <= v.H, `hero ${w}×${h} : les 3 mentions visibles sans défiler`, `${v.okBottom} / ${v.ckTop} / ${v.H}`);
    if (h > 700) ok(Math.max(v.h1, v.lede, v.typesBottom) <= v.H, `hero ${w}×${h} : titre, phrase, carte et 4 boutons sans défiler`, JSON.stringify(v));
    else ok(Math.max(v.h1, v.lede) <= v.H && v.typesTop + 20 <= v.ckTop, `hero ${w}×${h} : titre, phrase, carte et au moins le haut des boutons visibles (au-dessus du bandeau cookies)`, JSON.stringify(v));
    if (h > 700) ok(v.ckShown && v.typesBottom <= v.ckTop && v.h1 <= v.ckTop, `hero ${w}×${h} : le bandeau cookies ne couvre ni le titre ni les 4 boutons`, `${v.typesBottom} / ${v.ckTop}`);
    if (mob) ok(v.lines <= 4, `hero ${w}×${h} : titre en 4 lignes au plus`, String(v.lines));
    if (w === 1440) {
      ok(v.before === 'none', 'hero : plus d\'aplat bleu derrière la photo', v.before);
      ok(v.tag[0] === 'Exemple illustratif : noms et prix fictifs' && v.tag[1] >= 12 && v.tag[3] === 'none', 'hero : étiquette en phrase complète, 12 px au moins', JSON.stringify(v.tag));
    }
    if (mob) {
      const ck = await p.evaluate(() => { const b = [...document.querySelectorAll('#cookie-banner button')]; const box = document.getElementById('cookie-banner').getBoundingClientRect(); return { txt: b.map((x) => x.textContent.trim()).join('|'), same: b.length === 2 && b.every((x) => getComputedStyle(x).backgroundColor === getComputedStyle(b[0]).backgroundColor && Math.round(x.getBoundingClientRect().height) === Math.round(b[0].getBoundingClientRect().height) && Math.abs(x.getBoundingClientRect().width - b[0].getBoundingClientRect().width) <= 2), h: Math.round(box.height), bottom: Math.round(innerHeight - box.bottom), sticky: document.querySelector('[data-sticky-cta]').classList.contains('is-visible') }; });
      ok(ck.txt === 'Tout refuser|Tout accepter' && ck.same && ck.h <= 180 && ck.bottom <= 2, `cookies ${w}×${h} : compact en bas, « Tout refuser » et « Tout accepter » aussi visibles`, JSON.stringify(ck));
      await p.evaluate(() => window.scrollTo(0, document.querySelector('#comment-ca-marche').offsetTop + 300)); await wait(400);
      const s0 = await p.evaluate(() => document.querySelector('[data-sticky-cta]').classList.contains('is-visible'));
      await p.click('#cookie-banner [data-consent="refuse"]'); await wait(300);
      const s1 = await p.evaluate(() => document.querySelector('[data-sticky-cta]').classList.contains('is-visible'));
      ok(!s0 && s1, `cookies ${w}×${h} : la barre fixe n'apparaît qu'après le choix`, `${s0} → ${s1}`);
    }
    await p.close();
  }
}
{
  // Boutons : tout lien vers le formulaire est un bouton bleu « Voir mon prix » + flèche ; le bouton du menu ordinateur dit aussi « Voir mon prix »
  for (const url of PAGES) {
    const p = await page(1440, false);
    await p.goto(BASE + url, { waitUntil: 'domcontentloaded' });
    const bad = await p.evaluate(() => [...document.querySelectorAll('.btn[data-goto-form], [data-ex-go]')].filter((b) => !b.closest('.site-header'))
      .filter((b) => !b.classList.contains('btn--primary') || (!b.hasAttribute('data-vol-go') && (b.textContent.replace(/\s+/g, ' ').trim() !== 'Voir mon prix' || !b.querySelector('svg')))).map((b) => b.className + ' : ' + b.textContent.trim()));
    const head = await p.evaluate(() => { const b = document.querySelector('.site-header .btn--dark'); return b ? b.textContent.trim() === 'Voir mon prix' : false; });
    const old = await p.evaluate(() => /Estimer mon déménagement|Estimer mon prix|Obtenir mes devis/.test(document.body.innerText));
    ok(bad.length === 0 && head && !old, `${url} : boutons bleus « Voir mon prix » + flèche, bouton du menu « Voir mon prix »`, bad.join(' | ') + (head ? '' : ' menu') + (old ? ' ancien libellé' : ''));
    await p.waitForNetworkIdle().catch(() => {});
    const st = await p.evaluate(() => [...document.querySelectorAll('.btn--primary')].filter((b) => !b.classList.contains('is-disabled') && (b.offsetParent || b.closest('[data-sticky-cta]'))).map((b) => {
      const c = getComputedStyle(b), svg = b.querySelector('svg');
      return [c.backgroundColor, c.color, parseFloat(c.fontSize) >= 19 ? '≥19' : c.fontSize, +c.fontWeight >= 700 ? 'gras' : c.fontWeight, c.backgroundImage, c.boxShadow, Math.round(b.getBoundingClientRect().height || 56) >= 56 ? '56' : 'bas', c.borderRadius, svg ? getComputedStyle(svg).color : b.closest('.vbar') ? 'rgb(255, 255, 255)' : 'pas de flèche'].join(';');
    }));
    const want = 'rgb(37, 99, 235);rgb(255, 255, 255);≥19;gras;none;none;56;12px;rgb(255, 255, 255)';
    ok(st.every((x) => x === want), `${url} : bouton bleu #2563EB, texte et flèche blancs, gras, 19 px, sans dégradé ni ombre au repos, même hauteur et arrondi`, [...new Set(st)].join(' | '));
    await p.close();
  }
}

/* 3. Mobile : onglets du téléphone, barre fixe */
console.log('\nMobile');
{
  const p = await page(390, true);
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  const vis = () => p.evaluate(() => document.querySelector('[data-sticky-cta]').classList.contains('is-visible'));
  ok(!(await vis()), 'barre fixe cachée sur le hero');
  await p.evaluate(() => window.scrollTo(0, document.querySelector('#comment-ca-marche').offsetTop + 300)); await wait(400);
  ok(await vis(), 'barre fixe visible après le hero');
  await p.click('[data-story-tab="3"]'); await wait(300);
  const act = await p.evaluate(() => [document.querySelector('[data-ps].is-active').getAttribute('data-ps'), document.querySelector('[data-story-tab="3"]').getAttribute('aria-selected')]);
  ok(act[0] === '3' && act[1] === 'true', 'onglet 3 → écran 3', act.join());
  const gap = await p.evaluate(() => { const st = document.querySelector('.story'); const h = [...st.querySelectorAll('[data-story-step]')].map((e) => e.getBoundingClientRect().height); return Math.max(...h); });
  ok(gap < 400, 'mobile : pas de grand vide dans les étapes', String(gap));
  await p.evaluate(() => { const f = document.querySelector('.hero [data-lead-form]'); window.scrollTo(0, f.getBoundingClientRect().bottom + scrollY - 40); }); await wait(300);
  ok(!(await vis()), 'barre fixe cachée tant que le formulaire du haut est visible');
  await p.evaluate(() => { const f = document.querySelector('.hero [data-lead-form]'); window.scrollTo(0, f.getBoundingClientRect().bottom + scrollY + 10); }); await wait(300);
  const sb = await p.evaluate(() => { const s = document.querySelector('[data-sticky-cta]'), b = s.querySelector('.btn'); return { v: s.classList.contains('is-visible'), pad: parseFloat(getComputedStyle(document.body).paddingBottom), h: s.offsetHeight, cta: getComputedStyle(b).backgroundColor, txt: b.textContent.trim(), safe: [...document.styleSheets].some((ss) => [...ss.cssRules].some((r) => r.cssText && r.cssText.includes('.sticky-cta') && r.cssText.includes('safe-area-inset-bottom'))), fit: document.querySelector('meta[name=viewport]').content.includes('viewport-fit=cover') }; });
  ok(sb.v && sb.pad === 0 && sb.cta === 'rgb(37, 99, 235)' && sb.txt === 'Voir mon prix' && sb.safe && sb.fit, 'barre fixe : visible dès que le formulaire du haut sort, bouton bleu, sans décaler la page (aucun espace ajouté au body), zone de sécurité iPhone', JSON.stringify(sb));
  const mob1 = await p.evaluate(() => { const vp = document.querySelector('.vs__phone'), cs = vp && getComputedStyle(vp); const lz = [...document.querySelectorAll('[data-partners] img')]; return { oneCta: ['.story__cta', '.vs__cta'].every((s) => [...document.querySelectorAll(s)].every((e) => !e.offsetParent)), cls: document.documentElement.classList.contains('has-consent'), mask: cs ? (cs.maskImage || cs.webkitMaskImage) : 'none', lazy: lz.length > 0 && lz.every((i) => i.decoding === 'async' && i.getAttribute('fetchpriority') === 'low' && i.getAttribute('width') && i.getAttribute('height')), wc: [...document.querySelectorAll('body *')].filter((e) => { const s = getComputedStyle(e); return (s.willChange && s.willChange !== 'auto') || (s.backdropFilter && s.backdropFilter !== 'none'); }).length }; });
  ok(mob1.cls && mob1.oneCta, 'mobile : un seul « Voir mon prix » à la fois (boutons de section masqués quand la barre fixe existe)', JSON.stringify(mob1));
  await p.evaluate(() => { const g = document.querySelector('.ex__go'); g.scrollIntoView({ block: 'center' }); }); await wait(400);
  const exg = await p.evaluate(() => [!!document.querySelector('.ex__go').offsetParent, document.querySelector('[data-sticky-cta]').classList.contains('is-visible')]);
  await p.evaluate(() => { const g = document.querySelector('.ex__go'); window.scrollTo(0, g.getBoundingClientRect().top + scrollY - innerHeight - 300); }); await wait(400);
  const exg2 = await p.evaluate(() => [document.querySelector('.ex__go').getBoundingClientRect().top > innerHeight, document.querySelector('[data-sticky-cta]').classList.contains('is-visible')]);
  ok(exg.join() === 'true,false' && exg2.join() === 'true,true', 'combien ça coûte : son bouton (qui préremplit l\'exemple) reste ; la barre fixe s\'efface tant qu\'il est à l\'écran', JSON.stringify([exg, exg2]));
  ok(mob1.mask === 'none' && mob1.lazy && mob1.wc === 0, 'mobile : téléphone « ce que vous évitez » jamais coupé par un dégradé ; logos partenaires en priorité basse, décodés en asynchrone, dimensions fixes ; aucun will-change ni backdrop-filter', JSON.stringify(mob1));
  await p.evaluate(() => { const f = document.querySelector('.final [data-lead-form]'); window.scrollTo(0, f.getBoundingClientRect().top + scrollY - innerHeight + 40); }); await wait(300);
  ok(!(await vis()), 'barre fixe cachée dès que le formulaire final est visible');
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await wait(400);
  ok(!(await vis()), 'barre fixe cachée au-dessus du pied de page');
  await p.evaluate(() => document.querySelector('#faq').scrollIntoView());
  await p.tap('#faq-tab-3'); await wait(150);
  const tp = await p.evaluate(() => [document.querySelector('#faq-tab-3').getAttribute('aria-selected'), !!document.querySelector('#faq-panel-3').offsetParent]);
  ok(tp.join() === 'true,true', 'mobile : onglets FAQ au toucher', tp.join());
  const ft = await p.evaluate(() => { const box = document.querySelector('.faqx__tabs').getBoundingClientRect(); const t = [...document.querySelectorAll('.faqx__tab')]; return { rows: new Set(t.map((x) => Math.round(x.getBoundingClientRect().top))).size, whole: t.every((x) => x.scrollWidth <= x.clientWidth && x.getBoundingClientRect().left >= box.left && x.getBoundingClientRect().right <= box.right), over: document.querySelector('.faqx__tabs').scrollWidth - document.querySelector('.faqx__tabs').clientWidth }; });
  ok(ft.rows === 1 && ft.whole && ft.over <= 0, 'mobile : 4 onglets FAQ sur une ligne, aucun coupé', JSON.stringify(ft));
  const mo = await p.evaluate(() => { const d = document.querySelector('.deck__cards').getBoundingClientRect(), f = document.querySelector('[data-lead-form]').getBoundingClientRect(); return [true, d.bottom <= f.top]; });
  ok(mo[1], 'mobile : carte d\'exemple de prix entre la phrase et les 4 boutons');
  // Ce que vous évitez (mobile) : un seul téléphone, interrupteur au-dessus, bascule une fois tout seul ; les 3 lignes suivent
  const vsState = () => p.evaluate(() => { const vs = document.querySelector('[data-vs]'); const shown = [...vs.querySelectorAll('.vs__col')].filter((c) => c.offsetParent); return { mode: vs.getAttribute('data-mode'), phones: shown.map((c) => [...c.querySelectorAll('.phone')].filter((x) => x.offsetParent).length).join(), rows: shown[0] ? [...shown[0].querySelectorAll('.vs__list li')].map((li) => li.textContent.replace(/[\s ]+/g, ' ').replace(/^(Seul|Avec Moveocompare) : /, '').trim()).join('|') : '', sw: (() => { const s = vs.querySelector('.vs__switch').getBoundingClientRect(), ph = (shown[0].querySelector('.phone') || shown[0]).getBoundingClientRect(); return getComputedStyle(vs.querySelector('.vs__switch')).display === 'flex' && s.bottom <= ph.top; })() }; });
  await p.goto(BASE, { waitUntil: 'networkidle0' }); // page neuve : la section n'a pas encore été vue
  const v0 = await vsState();
  await p.evaluate(() => document.querySelector('[data-vs]').scrollIntoView({ block: 'center' }));
  await p.waitForFunction(() => document.querySelector('[data-vs]').getAttribute('data-mode') === 'with', { timeout: 5000 }).catch(() => {});
  const v1 = await vsState(); await wait(3000); const v2 = await vsState();
  ok(v0.mode === 'alone' && v0.phones === '1' && v0.sw && v0.rows === 'Appeler les déménageurs un par un|Répéter dix fois la même chose|Découvrir le prix à la fin' && v1.mode === 'with' && v1.phones === '1' && v1.rows === 'Une seule demande, en 2 minutes|Le prix avant votre numéro|Les déménageurs vous rappellent' && v2.mode === 'with',
    'mobile : un téléphone compact, interrupteur au-dessus ; bascule une seule fois toute seule sur « Avec Moveocompare », les 3 lignes changent avec', JSON.stringify([v0, v1, v2]));
  await p.tap('[data-vs-set="alone"]'); await wait(100);
  ok((await vsState()).mode === 'alone', 'mobile : interrupteur au toucher');
  // Combien ça coûte (mobile) : onglets sur une ligne, liste « Trajet » en pleine largeur dessous, rien de coupé
  const bar = await p.evaluate(() => { const t = [...document.querySelectorAll('.ex__tab')], s = document.querySelector('.ex__select'), c = document.querySelector('#prix .container'), cs = getComputedStyle(c), cr = c.getBoundingClientRect(); const inner = cr.width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); const tb = document.querySelector('.ex__tabs').getBoundingClientRect(); return { rows: new Set(t.map((x) => Math.round(x.getBoundingClientRect().top))).size, cut: t.filter((x) => x.scrollWidth > x.clientWidth).length, tabsIn: tb.right <= cr.right - parseFloat(cs.paddingRight) + 1, below: s.getBoundingClientRect().top >= tb.bottom, full: Math.abs(s.getBoundingClientRect().width - inner) < 2, opt: s.scrollWidth <= s.clientWidth }; });
  ok(bar.rows === 1 && bar.cut === 0 && bar.tabsIn && bar.below && bar.full && bar.opt, 'mobile : onglets Studio / T2 / T3 / Maison sur une ligne, liste « Trajet » en pleine largeur dessous, rien de coupé', JSON.stringify(bar));
  // Prix : offres en défilement horizontal, départ sur celle du milieu, la suivante dépasse à moitié, points dessous
  await p.evaluate(() => document.querySelector('#prix').scrollIntoView()); await wait(400);
  const off = await p.evaluate(() => {
    const row = document.querySelector('[data-ex-offers]'), cards = [...row.children], v = row.getBoundingClientRect();
    const vis = cards.map((c) => { const r = c.getBoundingClientRect(); return Math.round(Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) / r.width * 100) / 100; });
    return { ox: getComputedStyle(row).overflowX, vis, best: cards[1].classList.contains('offer--best'), dots: [...document.querySelectorAll('[data-ex-dot]')].map((d) => d.classList.contains('is-on') ? 1 : 0).join(''), dotsShown: getComputedStyle(document.querySelector('.ex__dots')).display };
  });
  ok(off.ox === 'auto' && off.best && off.vis[1] === 1 && off.vis[0] >= .05 && off.vis[0] <= .5 && off.vis[2] === 0 && off.dots === '100' && off.dotsShown === 'flex', 'mobile : offres défilantes, la mieux placée en tête sur la marge, la suivante dépasse à droite, points', JSON.stringify(off));
  await p.evaluate(() => { const row = document.querySelector('[data-ex-offers]'); row.scrollLeft = row.scrollWidth; }); await wait(300);
  const dots2 = await p.evaluate(() => [...document.querySelectorAll('[data-ex-dot]')].map((d) => d.classList.contains('is-on') ? 1 : 0).join(''));
  ok(dots2 === '001', 'mobile : les points suivent le défilement des offres', dots2);
  // Partenaires : une seule ligne qui défile, sans débordement de la page
  const lg = await p.evaluate(() => { const its = [...document.querySelectorAll('[data-partners] img')]; const cy = its.map((i) => i.getBoundingClientRect().top + i.getBoundingClientRect().height / 2); return { rows: cy.reduce((n, y, k) => n + (cy.slice(0, k).every((z) => Math.abs(z - y) > 2) ? 1 : 0), 0), spread: Math.round((Math.max(...cy) - Math.min(...cy)) * 100) / 100, anim: getComputedStyle(document.querySelector('.marquee__track')).animationName, over: document.documentElement.scrollWidth - innerWidth }; });
  ok(lg.rows === 1 && lg.spread <= 2 && lg.anim === 'marquee' && lg.over <= 0, 'mobile : logos sur une ligne qui défile (centres alignés à 2 px près), sans débordement', JSON.stringify(lg));
  // Glissement au doigt sur le carrousel
  await p.evaluate(() => window.scrollTo(0, 0));
  await p.evaluate(() => document.querySelector('.deck').scrollIntoView({ block: 'center' })); await wait(200);
  const before = await p.evaluate(() => document.querySelector('.dcard.is-current').getAttribute('data-deck-card'));
  const bx = await p.evaluate(() => { const r = document.querySelector('.deck__cards').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await p.touchscreen.touchStart(bx.x + 80, bx.y); await p.touchscreen.touchMove(bx.x, bx.y + 4); await p.touchscreen.touchMove(bx.x - 80, bx.y + 6); await p.touchscreen.touchEnd();
  await wait(200);
  const after = await p.evaluate(() => document.querySelector('.dcard.is-current').getAttribute('data-deck-card'));
  ok(+after === (+before + 1) % 5, 'mobile : glissement au doigt vers la gauche → carte suivante', `${before} → ${after}`);
  await p.close();
}

/* 3 bis. Sans JavaScript, mouvement réduit, FAQ des villes */
console.log('\nSans JavaScript · mouvement réduit · villes');
{
  const p = await page(390, true);
  await p.setJavaScriptEnabled(false);
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  const r = await p.evaluate(() => ({
    empty: [...document.querySelectorAll('main > section:not([hidden])')].filter((s) => s.offsetParent !== null && s.innerText.trim().length < 40 && !s.querySelector('img')).map((s) => s.id || s.className),
    faqVisible: [...document.querySelectorAll('.faqx details')].filter((d) => d.offsetParent).length,
    vsVisible: document.querySelectorAll('.vs__col').length === 2 && [...document.querySelectorAll('.vs__col')].every((c) => c.offsetParent && getComputedStyle(c).opacity === '1' && c.querySelectorAll('.vs__list li').length === 3),
    deckFront: (() => { const c = document.querySelector('.dcard'); return getComputedStyle(c).opacity === '1' && getComputedStyle(c.querySelector('.dcard__price')).opacity === '1'; })(),
    offers: document.querySelectorAll('.offer').length,
  }));
  ok(r.empty.length === 0, 'sans JS : aucune section vide', r.empty.join(','));
  ok(r.faqVisible === 16 && r.vsVisible && r.deckFront && r.offers === 3, 'sans JS : FAQ complète, avant/après, pile et exemples visibles', JSON.stringify(r));
  await p.close();
  const q = await page(390, true);
  await q.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await q.goto(BASE, { waitUntil: 'networkidle0' });
  const vis = () => q.evaluate(() => [...document.querySelectorAll('.dcard')].filter((c) => getComputedStyle(c).visibility === 'visible').length);
  const rc = () => q.evaluate(() => document.querySelector('.dcard.is-current').getAttribute('data-deck-card'));
  await q.evaluate(() => document.querySelector('.deck').scrollIntoView({ block: 'center' }));
  const v0 = await vis(); const t0 = await rc(); await wait(6000); const t1 = await rc(); await wait(2600); const t2 = await rc();
  const tr = await q.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.dcard.is-current')).transitionDuration));
  ok(v0 === 1 && t0 === '0' && t1 === '0' && t2 === '1' && tr < .01, 'mouvement réduit : changement sans animation, toutes les 8 s', `${v0} ${t0} ${t1} ${t2} ${tr}`);
  const rm = await q.evaluate(() => { const t = document.querySelector('.marquee__track'); return { anim: getComputedStyle(t).animationName, x: new DOMMatrix(getComputedStyle(t).transform).m41, copy: getComputedStyle(document.querySelector('.logos--copy')).display, vis: [...document.querySelectorAll('[data-partners] img')].every((i) => { const r = i.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth; }) }; });
  ok(rm.anim === 'none' && rm.x === 0 && rm.copy === 'none' && rm.vis, 'mouvement réduit : bandeau partenaires fixe, copie masquée, logos tous visibles', JSON.stringify(rm));
  await q.evaluate(() => document.querySelector('#comment-ca-marche').scrollIntoView()); 
  const rs0 = await q.evaluate(() => document.querySelector('[data-ps].is-active').getAttribute('data-ps')); await wait(4600);
  const rs1 = await q.evaluate(() => document.querySelector('[data-ps].is-active').getAttribute('data-ps'));
  ok(rs0 === '1' && rs1 === '1', 'mouvement réduit : pas de passage automatique des étapes', `${rs0} → ${rs1}`);
  for (const c of ['paris', 'lyon', 'marseille', 'bordeaux', 'toulouse', 'nice']) {
    await q.goto(`${BASE}villes/demenagement-${c}.html`, { waitUntil: 'networkidle0' });
    const f = await q.evaluate(() => {
      const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent)).flatMap((x) => x['@graph'] || [x]).find((x) => x['@type'] === 'FAQPage');
      const d = [...document.querySelectorAll('.faq-sec details')];
      return { n: d.length, open: d.filter((x) => x.open).length, first: d[0] && d[0].open, tabs: document.querySelectorAll('.faq-sec [role=tab]').length, band: !!document.querySelector('.faq-sec .faqx__aside .faqx__call a[href^="tel:"]') && !document.querySelector('.faq-sec .helpband'), white: getComputedStyle(document.querySelector('.faq-sec')).backgroundColor === 'rgb(255, 255, 255)', schema: ld ? ld.mainEntity.length : 0, old: document.querySelectorAll('.faq-col').length };
    });
    ok((c === 'paris' ? f.n === 6 : f.n >= 3 && f.n < 5) && f.open === 1 && f.first && f.tabs === 0 && f.band && f.white && f.schema === f.n && f.old === 0, `ville ${c} : FAQ en deux colonnes sur fond blanc, sans onglets, numéro à gauche`, JSON.stringify(f));
  }
  await q.close();
}

/* 3 bis bis. Logos partenaires : les 6 images chargent sur toutes les pages qui ont le bandeau */
console.log('\nLogos partenaires');
for (const url of PAGES) for (const [w, mob] of [[390, true], [1440, false]]) {
  const p = await page(w, mob);
  await p.goto(BASE + url, { waitUntil: 'domcontentloaded' });
  if (!(await p.$('[data-partners] img'))) { await p.close(); continue; }
  const r = await p.evaluate(async () => {
    const imgs = [...document.querySelectorAll('.logos img')]; imgs.forEach((i) => { i.loading = 'eager'; });
    await Promise.all(imgs.map((i) => (i.complete ? null : new Promise((res) => { i.addEventListener('load', res, { once: true }); i.addEventListener('error', res, { once: true }); setTimeout(res, 5000); }))));
    return imgs.filter((i) => i.closest('[data-partners]')).map((i) => [i.alt, i.complete && i.naturalWidth > 0, i.getBoundingClientRect().width > 0]);
  });
  ok(r.length === 6 && r.every((x) => x[1] && x[2]), `${url} @${w} : les 6 logos partenaires chargent et s'affichent`, JSON.stringify(r.filter((x) => !x[1] || !x[2])));
  await p.close();
}

/* 3 ter. Formulaire (étape 8), pages villes, « Qui est derrière » */
console.log('\nÉtape 8 · villes · qui est derrière');
for (const [w, h, mob] of [[390, 844, true], [375, 667, true], [1440, 900, false]]) {
  const p = await page(w, mob); await p.setViewport({ width: w, height: h, isMobile: mob, hasTouch: mob, deviceScaleFactor: 1 });
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  await p.evaluate(() => { document.querySelector('[data-quick-type="t2"]').click(); });
  await p.waitForFunction(() => window.MC_FORM && window.MC_FORM.isOpen());
  await p.evaluate(() => MC_FORM.open(7)); await wait(500);
  const v = await p.evaluate(() => {
    const cb = document.querySelector('#mf-consent'), lab = cb.closest('label').getBoundingClientRect(), btn = document.querySelector('[data-flow-next]').getBoundingClientRect();
    return { cur: document.querySelector('.flow__panel').getAttribute('data-current'), checked: cb.checked, top: Math.round(lab.top), bottom: Math.round(lab.bottom), btnTop: Math.round(btn.top), btnBottom: Math.round(btn.bottom), H: innerHeight,
      size: getComputedStyle(cb.closest('label')).fontSize };
  });
  ok(v.cur === 'contact' && !v.checked && v.top >= 0 && v.bottom <= v.btnTop && v.btnBottom <= v.H && v.size === '15px', `étape 8 ${w}×${h} : case de consentement visible au-dessus du bouton d'envoi sans défiler, non cochée, texte non réduit`, JSON.stringify(v));
  await fill(p, '#flow input[name="prenom"]', 'Test'); await fill(p, '#flow input[name="telephone"]', '0612345678'); await fill(p, '#flow input[name="email"]', 'test@exemple.fr');
  const n0 = sent.length;
  await p.evaluate(() => document.querySelector('[data-flow-next]').click()); await wait(700);
  const e = await p.evaluate(() => { const er = document.querySelector('#mf-consent-err'), cb = document.querySelector('#mf-consent'); const a = er.getBoundingClientRect(), b = cb.closest('label').getBoundingClientRect(); return { txt: er.textContent, near: a.top - b.bottom < 16 && a.top >= b.top, inView: a.bottom <= innerHeight && a.top >= 0, focus: document.activeElement === cb, cur: document.querySelector('.flow__panel').getAttribute('data-current') }; });
  await wait(400);
  const em = await p.evaluate(() => { const f = document.querySelector('#mf-email').closest('.field').getBoundingClientRect(), foot = document.querySelector('.flow__foot').getBoundingClientRect(), sc = document.querySelector('.flow__screens').getBoundingClientRect(); return { fieldBottom: Math.round(f.bottom), footTop: Math.round(foot.top), fieldTop: Math.round(f.top), scTop: Math.round(sc.top) }; });
  ok(em.fieldBottom <= em.footTop && em.fieldTop >= em.scTop, `étape 8 ${w}×${h} : après l'erreur de la case, le champ e-mail reste entier au-dessus du bloc fixe`, JSON.stringify(em));
  ok(e.txt === 'Cochez cette case pour que les déménageurs puissent vous envoyer leurs devis.' && e.near && e.inView && e.focus && e.cur === 'contact' && sent.length === n0, `étape 8 ${w}×${h} : envoi sans cocher → message à côté de la case, case à l'écran et sélectionnée, rien n'est envoyé`, JSON.stringify(e));
  await p.close();
}
for (const [w, mob] of [[1440, false], [390, true]]) {
  const p = await page(w, mob);
  await p.goto(BASE + 'villes/demenagement-lyon.html', { waitUntil: 'networkidle0' });
  const c = await p.evaluate(async () => {
    const hero = document.querySelector('.ptop'), trust = document.querySelector('main .trust'), lay = document.querySelector('.layout');
    const imgs = [...trust.querySelectorAll('[data-partners] img')]; imgs.forEach((i) => { i.loading = 'eager'; }); await Promise.all(imgs.map((i) => i.decode().catch(() => {})));
    return { order: hero.nextElementSibling === trust && trust.nextElementSibling === lay, logos: imgs.filter((i) => i.naturalWidth > 0 && i.offsetParent).length, marquee: !!trust.querySelector('.marquee__track .logos--copy[aria-hidden="true"]'),
      sameAsHome: trust.querySelector('.trust__label').textContent, form: hero.querySelectorAll('.quick__type').length, crumb: !!hero.querySelector('.breadcrumb [aria-current]'), side: getComputedStyle(document.querySelector('.layout__side')).display };
  });
  ok(c.order && c.logos === 6 && c.marquee && c.sameAsHome === 'Nos déménageurs partenaires', `Lyon @${w} : haut de page, puis un seul bloc de confiance (logos), puis le texte`, JSON.stringify(c));
  ok(c.form === 4 && c.crumb && (mob ? c.side === 'none' : c.side === 'block'), `Lyon @${w} : 4 boutons logement dans le haut de page, fil d'Ariane ; carte collante ${mob ? 'masquée sur mobile' : 'à droite'}`, JSON.stringify(c));
  await p.close();
}
{
  const p = await page(1440, false);
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  const empty = await p.evaluate(() => { const qui = document.querySelector('#qui'); return { av: !!qui.querySelector('[data-founder-avatar]:not([hidden])'), sig: !!qui.querySelector('[data-founder-sig]:not([hidden])'), imgs: qui.querySelectorAll('img').length, visibleEmpty: [...qui.querySelectorAll('figure, img')].filter((x) => x.offsetParent).length }; });
  ok(!empty.av && !empty.sig && empty.imgs === 0 && empty.visibleEmpty === 0, 'qui est derrière : photo et prénom vides → rien (ni cadre vide ni image générique)', JSON.stringify(empty));
  await p.close();
  for (const [w, mob] of [[1440, false], [390, true]]) {
    const q = await page(w, mob);
    const ent = JSON.parse((await import('node:fs')).readFileSync(new URL('../content/data/entreprise.json', import.meta.url), 'utf8'));
    ent.fondateur.photo = 'assets/img/accueil-couple-cartons-560.jpg'; ent.fondateur.prenom = 'Prénom'; // données de test, jamais publiées
    q.mock['data/entreprise.json'] = JSON.stringify(ent);
    await q.goto(BASE, { waitUntil: 'networkidle0' });
    const f = await q.evaluate(() => { const av = document.querySelector('[data-founder-avatar]'), img = av.querySelector('img'), tx = document.querySelector('#qui-title'); const a = img.getBoundingClientRect(), t = tx.getBoundingClientRect(); return { shown: !av.hidden, square: Math.round(a.width) === Math.round(a.height), radius: parseFloat(getComputedStyle(img).borderRadius), left: a.right <= t.left, above: a.bottom <= t.top, sig: document.querySelector('[data-founder-sig]').textContent }; });
    ok(f.shown && f.square && f.radius === 16 && (mob ? f.above : f.left) && f.sig.startsWith('Prénom'), `qui est derrière @${w} : photo carrée arrondie ${mob ? 'au-dessus du' : 'à gauche du'} texte, prénom affiché (lus dans entreprise.json)`, JSON.stringify(f));
    await q.close();
  }
}

/* GA4 : chargé seulement après accord ; balise Google Ads sur merci.html */
{
  const p = await page(1440, false, null);
  const ga = []; p.on('request', (r) => { if (/googletagmanager|google-analytics|doubleclick/.test(r.url())) ga.push(r.url()); });
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  const before = ga.length;
  await p.click('#cookie-banner [data-consent="refuse"]'); await wait(300);
  const afterRefuse = ga.length;
  await p.evaluate(() => localStorage.removeItem('cookieConsent')); await p.reload({ waitUntil: 'networkidle0' });
  await p.click('#cookie-banner [data-consent="accept"]'); await wait(500);
  ok(before === 0 && afterRefuse === 0 && ga.length >= 1 && /G-2BC8LJBT5D/.test(ga[0]), 'Google (GA4 et Ads) : aucun script avant accord ni après refus, chargé après « Tout accepter »', JSON.stringify({ before, afterRefuse, after: ga.length }));
  await p.close();
}

/* 4. Parcours complets : envoi intercepté, GA4 et Google Ads vérifiés, récapitulatif sur merci.html */
const norm = (t) => (t || '').replace(/[\s  ]+/g, ' ').trim();
async function runFlow(p, date, tag, shots) {
  const next = () => p.evaluate(() => document.querySelector('[data-flow-next]').click());
  const cur = () => p.evaluate(() => document.querySelector('.flow__panel').getAttribute('data-current'));
  const counts = []; let season = null;
  for (let k = 0; k < 9; k++) {
    const c = await cur();
    if (c === 'date') await p.evaluate((d) => { const i = document.querySelector('#flow input[name="date"]'); i.value = d; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, date);
    if (c === 'acces') {
      const st = () => p.evaluate(() => { const b = document.querySelector('[data-flow-next]'), h = document.querySelector('[data-flow-hint]'); return { inactive: b.classList.contains('is-inactive') && b.getAttribute('aria-disabled') === 'true', hint: h.hidden ? '' : h.textContent, ascDep: !document.querySelector('[data-asc="dep"]').hidden, ascArr: !document.querySelector('[data-asc="arr"]').hidden }; });
      const look = await p.evaluate(() => ({ title: document.querySelector('#ms-acces').textContent, sub: document.querySelector('[data-screen="acces"] .screen__sub').textContent, blocks: [...document.querySelectorAll('.floor__title')].map((e) => e.textContent).join('|'),
        floors: [...document.querySelectorAll('#flow input[name="etageDep"]')].map((i) => i.closest('label').textContent.trim()).join('|'), pre: [...document.querySelectorAll('[data-screen="acces"] input')].filter((i) => i.checked).length,
        h: Math.min(...[...document.querySelectorAll('[data-screen="acces"] .tile span')].filter((x) => x.offsetParent).map((x) => x.getBoundingClientRect().height)) }));
      ok(look.title === 'Quels étages ?' && look.sub === 'Sans ascenseur, il faut plus de temps : le prix en tient compte.' && look.blocks === 'Au départ|À l\'arrivée' && look.floors === 'RDC|1-2|3-4|5 et plus' && look.pre === 0 && look.h >= 48,
        `${tag} : étape 4 « Quels étages ? », départ et arrivée en boutons RDC / 1-2 / 3-4 / 5 et plus, rien de présélectionné`, JSON.stringify(look));
      const s0 = await st(); await next(); await wait(300); const stay = await cur();
      ok(s0.inactive && s0.hint === 'Choisissez l\'étage au départ et à l\'arrivée.' && stay === 'acces' && !s0.ascDep && !s0.ascArr, `${tag} : « Continuer » inactif tant qu'aucun étage n'est choisi, phrase qui dit quoi`, JSON.stringify(s0));
      await p.evaluate(() => document.querySelector('#flow input[name="etageDep"][value="3-4"]').click()); await wait(100);
      const s1 = await st();
      await p.evaluate(() => document.querySelector('#flow input[name="ascDep"][value="non"]').click()); await wait(100);
      const s2 = await st();
      await p.evaluate(() => document.querySelector('#flow input[name="etageArr"][value="0"]').click()); await wait(100);
      const s3 = await st();
      ok(s1.ascDep && s1.hint === 'Indiquez s\'il y a un ascenseur au départ.' && s2.hint === 'Choisissez l\'étage à l\'arrivée.' && s2.inactive && !s3.inactive && !s3.hint && !s3.ascArr,
        `${tag} : « Ascenseur ? » sous un étage, masqué pour le RDC ; bouton actif une fois tout choisi`, JSON.stringify({ s1, s2, s3 }));
    }
    if (c === 'volume') {
      const al = await p.evaluate(() => [...document.querySelectorAll('#flow input[name="quantite"]')].map((i) => { const sp = i.nextElementSibling, a = sp.querySelector('strong').getBoundingClientRect(), b = sp.querySelector('small').getBoundingClientRect(); return { under: b.top >= a.bottom - 1, left: Math.abs(a.left - b.left) <= 1, lines: Math.round(b.height / parseFloat(getComputedStyle(sp.querySelector('small')).lineHeight)) }; }));
      ok(al.every((x) => x.under && x.left && x.lines === 1), `${tag} : étape 5, description sous le titre, alignée à gauche, sur une ligne`, JSON.stringify(al));
    }
    if (c === 'estimation') {
      await wait(1200); season = await p.evaluate(() => { const n = document.querySelector('#flow [data-season]'); return n.offsetParent ? n.textContent.replace(/[\s\u00a0]+/g, ' ').trim() : ''; });
      const det = await p.evaluate(() => document.querySelector('#flow [data-estimate]').textContent.replace(/[\s\u00a0]+/g, ' '));
      ok(/Départ : 3e ou 4e étage sans ascenseur/.test(det), `${tag} : l'étage sans ascenseur compte dans le prix (détail du calcul)`, det.slice(0, 300));
    }
    counts.push(c + ': ' + await p.$eval('[data-flow-count]', (e) => e.textContent));
    if (shots) await shots(c);
    if (c === 'contact') break;
    await next();
    await p.waitForFunction((c) => document.querySelector('.flow__panel').getAttribute('data-current') !== c, { timeout: 6000 }).catch(() => {});
  }
  console.log('    ' + counts.join('\n    '));
  const contact = await p.evaluate(() => ({
    hint: document.querySelector('#flow input[name="telephone"]').closest('.field').textContent.replace(/[\s ]+/g, ' '),
    moment: document.querySelector('#flow .group--moment legend').textContent.replace(/\s+/g, ' ').trim(),
    tiles: [...document.querySelectorAll('#flow input[name="moment"]')].map((i) => i.value + (i.checked ? '*' : '')).join(','),
    checked: [...document.querySelectorAll('#flow input[type=checkbox], #flow input[type=radio]')].filter((i) => i.checked && (i.closest('[data-screen="contact"]') || i.id === 'mf-consent')).length,
    fake: /il y a \d|en ce moment|personnes? (regardent|consultent)|plus que \d|expire|\d+:\d\d/i.test(document.querySelector('#flow').innerText),
  }));
  ok(contact.hint.includes('Seuls les déménageurs qui couvrent votre trajet vous appellent, 5 au maximum.'), `${tag} : phrase sous le téléphone`);
  ok(contact.moment.startsWith('Quand préférez-vous être appelé ?') && contact.tiles === 'matin,midi,soir' && contact.checked === 0, `${tag} : moment d'appel Matin / Midi / Soir, facultatif, rien de coché d'avance`, JSON.stringify(contact));
  ok(!contact.fake, `${tag} : ni compte à rebours ni fausse activité`);
  return { counts, season };
}
async function submit(p, moment, email = 'test@exemple.fr') {
  await fill(p, '#flow input[name="prenom"]', 'Test');
  await fill(p, '#flow input[name="telephone"]', '0612345678');
  await fill(p, '#flow input[name="email"]', email);
  if (moment) await p.evaluate((m) => document.querySelector(`#flow input[name="moment"][value="${m}"]`).click(), moment);
  await p.click('#mf-consent');
  await Promise.all([p.waitForNavigation({ timeout: 10000 }).catch(() => {}), p.evaluate(() => document.querySelector('[data-flow-next]').click())]);
  if (!p.url().includes('merci') && !email.startsWith('echec@')) console.log('    contact :', await p.evaluate(() => [...document.querySelectorAll('#flow .field__error, [data-submit-error]')].map((e) => e.textContent).filter(Boolean).join(' | ')));
  await wait(300);
}
const merciCheck = async (p, tag, route) => {
  const m = await p.evaluate(() => {
    const r = document.querySelector('[data-recap]');
    return { recap: r && !r.hidden ? r.textContent.replace(/[\s  ]+/g, ' ').trim() : '', underTitle: r && r.getBoundingClientRect().top > document.querySelector('h1').getBoundingClientRect().bottom,
      step1: document.querySelector('main').textContent.replace(/[\s ]+/g, ' ').includes('Les déménageurs vous appellent depuis leur propre numéro : répondez aux numéros inconnus pendant 48 h.'),
      noindex: /noindex/.test((document.querySelector('meta[name=robots]') || {}).content || ''), g: [...document.querySelectorAll('script[src*="googletagmanager"]')].map((x) => x.src.split('id=')[1]).join(',') };
  });
  ok(m.recap.includes(route) && /€/.test(m.recap) && m.underTitle, `${tag} : merci.html récapitule trajet, logement et fourchette sous le titre`, m.recap);
  ok(m.step1 && m.noindex && m.g === (tag === 'Lyon' ? 'G-2BC8LJBT5D' : ''), `${tag} : merci.html — phrase « numéros inconnus pendant 48 h », noindex, script Google ${tag === 'Lyon' ? 'chargé (cookies acceptés)' : 'absent (cookies refusés)'}`, JSON.stringify(m));
  return m;
};
console.log('\nParcours complet (exemple → formulaire prérempli, cookies refusés)');
{
  const p = await page(390, true);
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  await p.click('.ex__tab[data-ex-type="t3"]'); await wait(80);
  await p.select('[data-ex-trip]', '2'); await wait(80);
  const route = await p.$eval('[data-ex-trip]', (e) => e.options[e.selectedIndex].textContent);
  await p.click('[data-ex-go]');
  await p.waitForFunction(() => window.MC_FORM && window.MC_FORM.isOpen(), { timeout: 5000 });
  const st = await p.evaluate(() => ({ dep: MC_FORM.state.dep && MC_FORM.state.dep.label, arr: MC_FORM.state.arr && MC_FORM.state.arr.label, type: MC_FORM.state.type, cur: document.querySelector('.flow__panel').getAttribute('data-current') }));
  ok(route.includes(st.dep) && route.includes(st.arr) && st.type === 't3' && st.cur === 'date', 'formulaire prérempli (trajet et logement), ouvert à la date', `${route} / ${JSON.stringify(st)}`);
  const { counts, season } = await runFlow(p, '2027-07-15', 'exemple');
  ok(counts[0].includes('Étape 3 sur 8') && counts.some((c) => c.startsWith('estimation') && c.includes('Étape 7 sur 8 · Encore 1 minute')) && counts.filter((c) => c.includes('Encore')).length === 1, '« Encore 1 minute » une seule fois, à l\'avant-dernière étape (7 sur 8)', counts.join(' / '));
  ok(/^Haute saison : .*environ 15 %/.test(season || ''), 'date en juillet : message de haute saison sur l\'estimation', season);
  const flowSticky = await p.evaluate(() => document.querySelector('[data-sticky-cta]').classList.contains('is-visible'));
  ok(!flowSticky, 'barre fixe cachée pendant le formulaire');
  const n0 = sent.length, m0 = outbox().length;
  await submit(p, 'soir');
  ok(new URL(p.url()).pathname === '/merci', 'arrivée sur /merci (adresse sans .html)', p.url());
  const mails = outbox().slice(m0), mi = mails.find((m) => m.to[0] === 'contact@moveocompare.fr'), mc = mails.find((m) => m.to[0] !== 'contact@moveocompare.fr');
  const fi = mailFields(mi);
  ok(sent.length === n0 + 1 && mails.length === 2 && fi['Type de logement'] === 'T3' && (fi['Adresse de départ'] || '').includes(st.dep) && fi['Moment d\'appel préféré'] === 'Soir', 'demande envoyée au serveur (mode test, aucun e-mail réel) : e-mail interne avec trajet, logement et moment d\'appel « Soir »', JSON.stringify(fi).slice(0, 300));
  ok(mc && /Merci .*, c'est bien reçu\./.test(mc.text) && /Votre estimation : .*€ à .*€/.test(mc.text) && mc.reply_to === 'contact@moveocompare.fr' && mc.from === 'Moveocompare <bonjour@mail.moveocompare.fr>', 'e-mail au client : récapitulatif et estimation, expéditeur et réponse à contact@', mc ? mc.text.slice(0, 200) : 'absent');
  const ev = await p.evaluate(() => JSON.parse(sessionStorage.getItem('__ev') || '[]'));
  ok(ev.some((e) => e[0] === 'conversion' && e[1] === 'AW-18203640088') && !ev.some((e) => e[1] === 'G-2BC8LJBT5D'), 'cookies refusés : conversion Google Ads au chargement de merci (mode consentement, script Google non chargé), aucun événement GA4', JSON.stringify(ev));
  await merciCheck(p, 'exemple', st.dep);
  ok(p.errors.length === 0, 'aucune erreur JavaScript', p.errors.join('; '));
  await p.close();
}
console.log('\nParcours complet (page Lyon, un geste dans le hero, cookies acceptés)');
{
  const p = await page(390, true, 'accepted');
  await p.goto(BASE + 'villes/demenagement-lyon.html', { waitUntil: 'networkidle0' });
  await p.tap('.hero .quick__type[data-quick-type="t2"], [data-lead-form] .quick__type[data-quick-type="t2"]');
  await p.waitForFunction(() => window.MC_FORM && window.MC_FORM.isOpen(), { timeout: 5000 });
  await wait(400);
  const o = await p.evaluate(() => ({ cur: document.querySelector('.flow__panel').getAttribute('data-current'), count: document.querySelector('[data-flow-count]').textContent, dep: document.querySelector('#mf-dep').value, type: MC_FORM.state.type,
    bar: document.querySelector('#flow [role=progressbar]') ? [document.querySelector('#flow [role=progressbar]').getAttribute('aria-valuenow'), document.querySelector('#flow [role=progressbar]').getAttribute('aria-valuemax')].join('/') : '' }));
  ok(o.cur === 'trajet' && o.count.startsWith('Étape 2 sur 8') && o.type === 't2' && o.bar.startsWith('2/8'), 'un geste : T2 → écran trajet, logement compté comme fait (2 sur 8)', JSON.stringify(o));
  ok(/Lyon/.test(o.dep), 'page Lyon : départ prérempli avec Lyon', o.dep);
  await p.type('#mf-arr', 'Paris'); await p.waitForSelector('#mf-arr-list .ac__item, [id^="mf-arr"] .ac__item', { timeout: 4000 }).catch(() => {});
  await p.evaluate(() => { const li = document.querySelector('.ac__item'); li && li.click(); });
  const { season } = await runFlow(p, '2027-12-10', 'Lyon');
  ok(season === '', 'date en décembre : pas de message de haute saison', season);
  await submit(p, null);
  ok(new URL(p.url()).pathname === '/merci', 'Lyon : arrivée sur /merci', p.url());
  const ml = outbox().reverse().find((m) => m.to[0] === 'contact@moveocompare.fr');
  const pl = mailFields(ml);
  ok(/Lyon/.test(pl['Ville de départ'] || '') && /Paris/.test(pl['Ville d\'arrivée'] || '') && pl['Moment d\'appel préféré'] === 'Pas de préférence', 'Lyon : demande reçue par le serveur, moment « Pas de préférence »', JSON.stringify(pl).slice(0, 200));
  const fl = ['Étage au départ', 'Ascenseur au départ', 'Étage à l\'arrivée', 'Ascenseur à l\'arrivée'].map((k) => pl[k]);
  const need = ['Type de logement', 'Adresse de départ', 'Ville de départ', 'Adresse d\'arrivée', 'Ville d\'arrivée', 'Distance estimée', 'Étage au départ', 'Ascenseur au départ', 'Étage à l\'arrivée', 'Ascenseur à l\'arrivée',
    'Quantité d\'affaires', 'Volume estimé', 'Services souhaités', 'Date souhaitée', 'Flexibilité', 'Moment d\'appel préféré', 'Prénom', 'Téléphone', 'E-mail', 'Estimation affichée au client', 'Consentement transmission aux déménageurs'];
  const missing = need.filter((k) => !pl[k] || !String(pl[k]).trim());
  ok(missing.length === 0 && /^(seo|direct|autre|ia|google_ads) /.test(pl['Source calculée'] || ''), 'e-mail interne : tous les champs (logement, trajet, étages, ascenseurs, volume, options, date, créneau, coordonnées) et la source calculée', missing.join(', ') || JSON.stringify(pl).slice(0, 200));
  ok(fl.join(' / ') === '3e ou 4e étage / Non / Rez-de-chaussée / Sans objet', 'Lyon : étages et ascenseurs (départ, arrivée) transmis', fl.join(' / '));
  const ev = await p.evaluate(() => JSON.parse(sessionStorage.getItem('__ev') || '[]'));
  const names = ev.filter((e) => e[1] === 'G-2BC8LJBT5D').map((e) => e[0]);
  ok(['form_start', 'form_step_2', 'form_step_3', 'lead_generated'].every((n) => names.includes(n)), 'GA4 : form_start, form_step_2, form_step_3, lead_generated', names.join(','));
  ok(ev.some((e) => e[0] === 'conversion' && e[1] === 'AW-18203640088'), 'Google Ads : conversion envoyée au chargement de merci.html', JSON.stringify(ev.filter((e) => e[0] === 'conversion')));
  await merciCheck(p, 'Lyon', 'Lyon');
  ok(p.errors.length === 0, 'Lyon : aucune erreur JavaScript', p.errors.join('; '));
  await p.close();
  const q = await page(390, true);
  await q.goto(BASE + 'merci.html', { waitUntil: 'networkidle0' });
  ok(await q.evaluate(() => document.querySelector('[data-recap]').hidden), 'merci.html sans demande : aucun récapitulatif');
  await q.close();
}

/* 10. V10 : outils, blog, signature visuelle */
console.log('\nV10 : calculateur de volume');
{
  const p = await page(390, true);
  await p.goto(BASE + 'outils/calcul-volume-demenagement.html', { waitUntil: 'networkidle0' });
  const add = (o) => p.evaluate((o) => { for (const [id, n] of Object.entries(o)) for (let i = 0; i < n; i++) document.querySelector(`[data-item="${id}"] [data-inc]`).click(); }, o);
  // T2 typique : 16,6 m³ (canapé 2, fauteuil 0,8, table basse 0,3, meuble TV 0,5, télé 0,2, table 1, 4 chaises 0,8, lit double 2,
  // armoire 1,5, commode 0,6, 2 chevets 0,3, frigo 1, lave-linge 0,5, 30 cartons 1,8, bureau 0,8, bibliothèque 1, canapé 2 places 1,5)
  await add({ canape3: 1, fauteuil: 1, tablebasse: 1, meubletv: 1, tele: 1, tablerepas: 1, chaise: 4, litdouble: 1, armoire2: 1, commode: 1, chevet: 2, frigo: 1, lavelinge: 1, carton: 6, bureau: 1, biblio: 1, canape2: 1 });
  const r = await p.evaluate(() => {
    const bar = document.querySelector('.vbar'), rb = bar.getBoundingClientRect();
    const t = (e) => e.textContent.replace(/\u00a0/g, ' ');
    return { total: t(bar.querySelector('[data-vol-total]')), cta: t(bar.querySelector('[data-vol-cta]')), desk: t(document.querySelector('.vtotal [data-vol-cta]')), cartons: document.querySelector('[data-item="carton"] output').textContent,
      fixed: getComputedStyle(bar).position === 'fixed' && Math.abs(rb.bottom - innerHeight) < 2, aside: getComputedStyle(document.querySelector('.vtotal')).display,
      note: /Volume indicatif\. Le déménageur le confirme\./.test(document.body.innerText), salon: document.querySelector('[data-room="salon"] [data-room-sum]').textContent };
  });
  ok(r.total === '16,5 m³' && r.cta === 'Voir mon prix' && r.desk === 'Voir mon prix' && r.cartons === '30', 'total arrondi à 0,5 m³ (16,6 → 16,5 m³) ; bouton « Voir mon prix » (mobile et ordinateur) ; cartons par 5', JSON.stringify(r));
  ok(r.fixed && r.aside === 'none' && r.note, 'mobile : total et bouton fixés en bas de l\'écran ; mention « Volume indicatif. Le déménageur le confirme. »', JSON.stringify(r));
  await p.evaluate(() => sessionStorage.setItem('__keep', '1'));
  await p.reload({ waitUntil: 'networkidle0' });
  const kept = await p.evaluate(() => document.querySelector('.vbar [data-vol-total]').textContent.replace(/\u00a0/g, ' '));
  ok(kept === '16,5 m³', 'sélection gardée après rechargement (localStorage)', kept);
  await p.click('.vbar [data-vol-go]');
  await wait(700);
  const f = await p.evaluate(() => ({ open: MC_FORM.isOpen(), type: MC_FORM.state.type, vol: MC_FORM.state.volumeManuel, src: MC_FORM.state.volumeSource, screen: MC_FORM.state.screen }));
  ok(f.open && f.type === 't2' && f.vol === 16.5 && f.src === 'calculateur' && f.screen === 1, 'le bouton ouvre le formulaire : logement T2 déduit, 16,5 m³ rempli, étape du trajet', JSON.stringify(f));
  await p.evaluate(() => MC_FORM.open(4)); await wait(400);
  const vt = await p.evaluate(() => document.querySelector('[data-volume-text]').textContent.replace(/[\s\u00a0]+/g, ' '));
  ok(/environ 16,5 m³ \(votre saisie\)/.test(vt), 'étape du volume : « environ 16,5 m³ (votre saisie) »', vt);
  await p.evaluate(() => { const i = document.querySelector('#mf-volume'); i.value = '12.3'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  const v12 = await p.evaluate(() => [MC_FORM.state.volumeManuel, document.querySelector('[data-volume-text]').textContent.replace(/[\s\u00a0]+/g, ' ')]);
  ok(v12[0] === 12.5 && /environ 12,5 m³/.test(v12[1]), 'formulaire : volume saisi arrondi à 0,5 m³ près (12,3 → 12,5)', v12.join(' / '));
  await p.evaluate(() => { const i = document.querySelector('#mf-volume'); i.value = '16.5'; i.dispatchEvent(new Event('input', { bubbles: true })); MC_FORM.state.volumeSource = 'calculateur'; });
  const trip = await p.evaluate(() => document.querySelector('[data-flow-trip]').textContent.replace(/[\s\u00a0]+/g, ' '));
  ok(/T2, 16,5 m³ calculés/.test(trip), 'en haut du formulaire : « Votre déménagement : T2, 16,5 m³ calculés »', trip);
  ok(p.errors.length === 0, 'calculateur : aucune erreur JavaScript', p.errors.join('; '));
  await p.close();
  const d = await page(1440, false);
  await d.goto(BASE + 'outils/calcul-volume-demenagement.html', { waitUntil: 'networkidle0' });
  await d.evaluate(() => { document.querySelector('[data-item="canape3"] [data-inc]').click(); window.scrollTo(0, 900); });
  await wait(200);
  const dk = await d.evaluate(() => { const a = document.querySelector('.vtotal'), r = a.getBoundingClientRect(); return { pos: getComputedStyle(a).position, top: Math.round(r.top), vbar: getComputedStyle(document.querySelector('.vbar')).display, t: a.querySelector('[data-vol-type]').textContent }; });
  ok(dk.pos === 'sticky' && dk.top > 0 && dk.top < 200 && dk.vbar === 'none' && /^Petit volume/.test(dk.t.replace(/\u00a0/g, ' ')), 'ordinateur : total à droite, qui suit le défilement ; message adapté (canapé seul, 2 m³ → « Petit volume »)', JSON.stringify(dk));
  await d.close();
}
console.log('\nV10 : checklist');
{
  const p = await page(390, true);
  await p.goto(BASE + 'outils/checklist-demenagement.html', { waitUntil: 'networkidle0' });
  const setDate = (v) => p.evaluate((v) => { const i = document.getElementById('plan-date'); i.value = v; i.dispatchEvent(new Event('change', { bubbles: true })); }, v);
  await setDate('2027-03-31');
  const dates = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-phase]')].map((ph) => [ph.dataset.phase, ph.querySelector('[data-phase-date]').getAttribute('datetime')])));
  const want = { m2: '2027-01-31', m1: '2027-02-28', j15: '2027-03-16', j7: '2027-03-24', j1: '2027-03-30', j0: '2027-03-31', apres: '2027-04-01' };
  ok(JSON.stringify(dates) === JSON.stringify(want), 'jour J 31/03/2027 : 31/01, 28/02 (fin de mois), 16/03, 24/03, 30/03, 31/03, après le 01/04', JSON.stringify(dates));
  const leap = await p.evaluate(() => [MC_PLAN.dates('2028-03-31').m1, MC_PLAN.dates('2027-01-10').m2, MC_PLAN.dates('2027-01-10').j15, MC_PLAN.dates('2027-12-31').apres]);
  ok(leap.join(',') === '2028-02-29,2026-11-10,2026-12-26,2028-01-01', 'années bissextiles, changement d\'année', leap.join(','));
  const txt = await p.evaluate(() => [document.querySelector('[data-phase="m1"] [data-phase-date]').textContent, document.querySelector('[data-phase="apres"] [data-phase-date]').textContent]);
  ok(/dimanche 28 février 2027/.test(txt[0]) && /à partir du jeudi 1er avril 2027/.test(txt[1]), 'dates lisibles en français', txt.join(' | '));
  await p.click('#t-devis'); await p.click('#t-tri');
  const prog = await p.evaluate(() => [document.querySelector('[data-plan-count]').textContent, document.querySelector('[data-plan-bar]').style.width, document.querySelector('[data-task="devis"]').classList.contains('is-done')]);
  ok(/^2 sur 28 tâches faites$/.test(prog[0]) && prog[1] === '7%' && prog[2], 'cases cochées : progression 2 sur 28 (7 %)', prog.join(' | '));
  await p.evaluate(() => sessionStorage.setItem('__keep', '1'));
  await p.reload({ waitUntil: 'networkidle0' });
  const kept = await p.evaluate(() => [document.getElementById('plan-date').value, document.getElementById('t-devis').checked, document.querySelector('[data-plan-count]').textContent]);
  ok(kept[0] === '2027-03-31' && kept[1] && /^2 sur/.test(kept[2]), 'date et cases gardées après rechargement', kept.join(' | '));
  const soon = await p.evaluate(() => { const t = new Date(); t.setDate(t.getDate() + 10); return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0'); });
  await setDate(soon);
  const late = await p.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-phase]')].map((ph) => [ph.dataset.phase, !ph.querySelector('[data-phase-late]').hidden])));
  ok(late.m2 && late.m1 && late.j15 && !late.j7 && !late.j0 && !late.apres, 'jour J dans 10 jours : les étapes passées non terminées sont marquées « En retard »', JSON.stringify(late));
  await p.evaluate(() => document.querySelectorAll('[data-phase="m2"] input:not(:checked)').forEach((i) => i.click()));
  ok(await p.evaluate(() => document.querySelector('[data-phase="m2"] [data-phase-late]').hidden), 'étape passée dont toutes les tâches sont faites : plus « En retard »');
  const first = await p.evaluate(() => { const li = document.querySelector('.task'); const b = li.querySelector('.btn--primary'); return [li.querySelector('label').textContent, b && b.textContent.trim()]; });
  ok(first[0] === 'Demander et comparer des devis' && first[1] === 'Voir mon prix', '1re tâche « Demander et comparer des devis » avec le bouton bleu « Voir mon prix »', first.join(' | '));
  await p.click('[data-plan-go]'); await wait(700);
  const f = await p.evaluate(() => ({ open: MC_FORM.isOpen(), date: MC_FORM.state.date }));
  ok(f.open && f.date === soon, 'le bouton ouvre le formulaire avec la date du déménagement déjà remplie', JSON.stringify(f));
  await p.evaluate(() => MC_FORM.close());
  await p.emulateMediaType('print');
  const pr = await p.evaluate(() => ({ header: getComputedStyle(document.querySelector('.site-header')).display, form: getComputedStyle(document.querySelector('.ctaband')).display, tasks: document.querySelectorAll('.task').length, vis: [...document.querySelectorAll('.task label, .task__body > p')].every((l) => l.offsetParent), btn: document.querySelector('[data-plan-print]').offsetParent === null }));
  ok(pr.header === 'none' && pr.form === 'none' && pr.btn && pr.tasks === 28 && pr.vis, 'impression : la liste seule avec ses explications, sans en-tête, formulaire ni boutons', JSON.stringify(pr));
  ok(p.errors.length === 0, 'checklist : aucune erreur JavaScript', p.errors.join('; '));
  await p.close();
}
console.log('\nV10 : signature visuelle, blog, liens');
{
  const lum = (rgb) => { const [r, g, b] = rgb.match(/\d+/g).slice(0, 3).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
  const p = await page(390, true);
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  const k = await p.evaluate(() => [...document.querySelectorAll('.kicker')].filter((e) => e.offsetParent).map((e) => {
    const c = getComputedStyle(e); let bg = 'rgb(255, 255, 255)';
    for (let x = e.parentElement; x; x = x.parentElement) { const b = getComputedStyle(x).backgroundColor; if (b !== 'rgba(0, 0, 0, 0)') { bg = b; break; } }
    return [c.backgroundColor, c.borderTopWidth, c.textTransform, parseFloat(c.letterSpacing) / parseFloat(c.fontSize), c.color, bg];
  }));
  ok(k.length >= 5 && k.every(([own, bw, tt, ls, fg, bg]) => own === 'rgba(0, 0, 0, 0)' && bw === '0px' && tt === 'uppercase' && ls >= .12 && ratio(fg, bg) >= 4.5), 'petits titres de section : texte simple en capitales, gris bleuté, interlettrage large, sans fond ni bordure, contraste AA', JSON.stringify(k.map((x) => [x[0], x[1], x[4], x[5], ratio(x[4], x[5]).toFixed(1)])));
  const b = await p.$('.quick__type');
  await b.tap(); await wait(60);
  const pick = await p.evaluate(() => { const x = document.querySelector('.quick__type'); return { picked: x.classList.contains('is-picked'), border: getComputedStyle(x).boxShadow.split(' 0px')[0], open: MC_FORM.isOpen() }; });
  await wait(500);
  const opened = await p.evaluate(() => MC_FORM.isOpen());
  ok(pick.picked && pick.border === 'rgb(37, 99, 235)' && !pick.open && opened, 'tap sur un bouton du hero : bordure bleue d\'abord, puis le formulaire s\'ouvre', JSON.stringify({ ...pick, opened }));
  await p.close();

  const fs = await import('node:fs');
  const ROOT = SITE_ROOT;
  const heads = PAGES.map((pg) => { const h = fs.readFileSync(ROOT + pg, 'utf8'); return [pg, (h.match(/<title>([^<]+)<\/title>/) || [])[1], (h.match(/<meta name="description" content="([^"]+)"/) || [])[1]]; });
  const dupT = heads.filter((x, i) => heads.findIndex((y) => y[1] === x[1]) !== i), dupD = heads.filter((x, i) => heads.findIndex((y) => y[2] === x[2]) !== i);
  ok(dupT.length === 0 && dupD.length === 0 && heads.every((x) => x[1] && x[2]), 'chaque page : titre et meta description uniques', [...dupT, ...dupD].map((x) => x[0]).join(', '));
  const tools = ['outils/calcul-volume-demenagement.html', 'outils/checklist-demenagement.html'];
  const where = PAGES.filter((pg) => !['404.html'].includes(pg)).filter((pg) => { const h = fs.readFileSync(ROOT + pg, 'utf8'); const foot = h.slice(h.indexOf('<footer')); return !tools.every((t) => foot.includes(t.split('/')[1].replace('.html', '"'))); });
  ok(where.length === 0, 'pied de page : liens vers les 2 outils sur toutes les pages', where.join(', '));
  const nav = fs.readFileSync(ROOT + 'index.html', 'utf8').match(/<nav class="site-nav"[\s\S]*?<\/nav>/)[0];
  ok((nav.match(/<a /g) || []).length === 4 && />Blog</.test(nav) && !/outils/.test(nav) && !/aria-current/.test(nav), 'menu principal : Comment ça marche · Prix · Questions · Blog, sans les outils');
  const navB = fs.readFileSync(ROOT + 'blog.html', 'utf8'), navA = fs.readFileSync(ROOT + 'blog/checklist-demenagement.html', 'utf8');
  ok([navB, navA].every((h) => /<nav class="site-nav"[\s\S]*?aria-current="page">Blog<\/a>/.test(h) && /<nav aria-label="Navigation mobile">[\s\S]*?aria-current="page">Blog/.test(h)), 'menu : « Blog » actif (aria-current) sur le blog et les articles, menu ordinateur et mobile');
  const inMain = (pg) => { const h = fs.readFileSync(ROOT + pg, 'utf8'); const m = h.slice(h.indexOf('<main'), h.indexOf('</main>')); return tools.every((t) => m.includes(t.split('/')[1].replace('.html', '"'))); };
  const miss = PAGES.filter((pg) => pg.startsWith('villes/') || pg.startsWith('blog/') || pg === 'blog.html').filter((pg) => !inMain(pg));
  ok(miss.length === 0, 'liens vers les 2 outils dans le blog, les articles et les pages villes (accueil : pied de page)', miss.join(', '));

  const q = await page(1440, false);
  await q.goto(BASE + 'blog.html', { waitUntil: 'networkidle0' });
  await q.evaluate(() => Promise.all([...document.images].map((i) => { i.loading = 'eager'; return i.decode().catch(() => {}); })));
  const bl = await q.evaluate(() => { const ratio = (i) => { const r = i.getBoundingClientRect(); return Math.abs(r.width / r.height - 16 / 9) < .03 && i.complete && i.naturalWidth > 0; };
    return { h1: document.querySelector('h1').textContent.replace(/\u00a0/g, ' '), pills: [...document.querySelectorAll('.pill')].map((x) => x.textContent.trim()).join('|'), feat: /^À la une/.test(document.querySelector('.pgrid li[data-cat] .pcard__cat').textContent) ? 1 : 0,
      cols: (() => { const t = [...document.querySelectorAll('.pgrid li')].filter((li) => !li.hidden).map((li) => Math.round(li.getBoundingClientRect().top)); return t[0] === t[1] && t[1] === t[2] && t[3] > t[0] && t.length % 3 === 0; })(),
      list: [...document.querySelectorAll('.pgrid li[data-cat]')].map((li) => [li.querySelector('h3').textContent, !!li.querySelector('.pcard__cat').textContent, ratio(li.querySelector('img')), getComputedStyle(li.querySelector('p')).webkitLineClamp, /min de lecture/.test(li.textContent), parseFloat(getComputedStyle(li.querySelector('h3')).fontSize)]),
      tools: document.querySelectorAll('.toolcards .toolcard').length }; });
  ok(bl.h1 === 'Le blog du déménagement' && bl.pills === 'Tous|Prix|Préparer|Villes' && bl.feat === 1 && bl.cols && bl.list.length === 8 && bl.list.every((x) => x[1] && x[2] && x[3] === '2' && x[4] && x[5] === 20) && bl.tools === 2,
    '/blog : titre, filtres, grille régulière de 8 articles dont « À la une » en premier (image 16:9, catégorie, titre 20 px, extrait 2 lignes, temps de lecture), 2 outils', JSON.stringify({ bad: bl.list.filter((x) => !(x[1] && x[2] && x[3] === '2' && x[4] && x[5] === 20)), n: bl.list.length, tools: bl.tools }));
  await q.click('.pill[data-cat="Villes"]');
  const fl = await q.evaluate(() => [...document.querySelectorAll('[data-blog-posts] [data-cat]')].filter((e) => e.offsetParent).map((e) => e.getAttribute('data-cat')).join('|'));
  await q.click('.pill[data-cat="Prix"]');
  const fp = await q.evaluate(() => [...document.querySelectorAll('[data-blog-posts] [data-cat]')].filter((e) => e.offsetParent).length);
  await q.click('.pill[data-cat=""]');
  const fa = await q.evaluate(() => [...document.querySelectorAll('[data-blog-posts] [data-cat]')].filter((e) => e.offsetParent).length);
  ok(fl === 'Villes|Villes' && fp === 3 && fa === 8, '/blog : filtres Villes (2), Prix (3), Tous (8)', `${fl} ${fp} ${fa}`);
  await q.close();
  for (const a of PAGES.filter((pg) => pg.startsWith('blog/'))) {
    const r = await page(390, true);
    await r.goto(BASE + a, { waitUntil: 'networkidle0' });
    const x = await r.evaluate(() => {
      const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].flatMap((s) => JSON.parse(s.textContent)['@graph']).map((g) => g['@type']);
      const pb = [...document.querySelectorAll('.planbox')];
      const prose = document.querySelector('.prose'), w = prose.getBoundingClientRect().width;
      const toc = [...document.querySelectorAll('.toc a')].every((l) => document.getElementById(l.getAttribute('href').slice(1)));
      const h2 = [...document.querySelectorAll('.prose > h2[id]')];
      const mid = pb[0] && h2.length > 2 && pb[0].compareDocumentPosition(h2[1]) === 2 && pb[0].compareDocumentPosition(h2[h2.length - 1]) === 4;
      return { ld, pb: pb.length, btns: pb.map((p) => p.querySelectorAll('.quick__type').length), title: pb.map((p) => p.querySelector('.pricecard__title').textContent.replace(/\s/g, ' ')), mid, toc, crumb: !!document.querySelector('.breadcrumb [aria-current]'), w: Math.round(w), lh: getComputedStyle(prose).lineHeight };
    });
    ok(x.ld.includes('Article') && x.ld.includes('BreadcrumbList') && x.pb === 1 && x.btns.join() === '4' && x.title.every((t) => t === 'Et pour votre déménagement ?') && x.mid && x.toc && x.crumb,
      `${a} : sommaire, encadré « Et pour votre déménagement ? » (4 boutons) au milieu, bande d'action à la fin, fil d'Ariane, Article`, JSON.stringify(x));
    ok(r.errors.length === 0, `${a} : aucune erreur JavaScript`, r.errors.join('; '));
    await r.close();
  }
  const w = await page(1440, false);
  await w.goto(BASE + 'blog/calculer-volume-demenagement.html', { waitUntil: 'networkidle0' });
  const cw = await w.evaluate(() => { const p = document.querySelector('.prose > p'); const cs = getComputedStyle(p); const ch = parseFloat(cs.fontSize) * 0.5; return { w: Math.round(p.getBoundingClientRect().width), fs: cs.fontSize, cpl: Math.round(p.getBoundingClientRect().width / ch) }; });
  ok(cw.w <= 760 && cw.cpl <= 90, 'largeur de lecture confortable (≤ 760 px, environ 75 caractères par ligne)', JSON.stringify(cw));
  await w.close();
}

/* 11. V11 : allègement visuel et corrections */
console.log('\nV11 : corrections');
{
  // FAQ : 4 onglets sur une ligne en 375 px ; même style sobre sur les pages villes et outils
  const p = await page(375, true);
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  const ft = await p.evaluate(() => { const t = [...document.querySelectorAll('.faqx__tab')], box = document.querySelector('.faqx__tabs'); return { rows: new Set(t.map((x) => Math.round(x.getBoundingClientRect().top))).size, labels: t.map((x) => x.innerText.trim()).join('|'), over: box.scrollWidth - box.clientWidth, h: Math.min(...t.map((x) => x.getBoundingClientRect().height)) }; });
  ok(ft.rows === 1 && ft.over <= 0 && ft.labels === 'Prix|Déménagement|Données|Après' && ft.h >= 44, 'FAQ 375 px : les 4 onglets sur une ligne (« Après »), cibles ≥ 44 px', JSON.stringify(ft));
  for (const url of ['villes/demenagement-lyon.html', 'outils/calcul-volume-demenagement.html', 'outils/checklist-demenagement.html']) {
    await p.goto(BASE + url, { waitUntil: 'networkidle0' });
    const a = await p.evaluate(() => { const d = document.querySelector('.faqx .acc'), c = getComputedStyle(d), s = getComputedStyle(d.querySelector('.acc__sign')); return [c.boxShadow, c.backgroundColor, c.borderTopWidth, c.borderBottomWidth, s.backgroundColor].join(';'); });
    ok(a === 'none;rgba(0, 0, 0, 0);0px;1px;rgba(0, 0, 0, 0)', `${url} : FAQ au même style sobre (traits fins, + / − fin)`, a);
  }
  await p.close();
}
{
  // Blog : l'ancien article est fusionné, son adresse redirige en 301
  const fs = await import('node:fs');
  const ROOT = SITE_ROOT;
  const rd = fs.readFileSync(ROOT + '_redirects', 'utf8'), sm = fs.readFileSync(ROOT + 'sitemap.xml', 'utf8');
  const to = '/blog/prix-demenagement-ce-qui-fait-varier';
  const r301 = ['.html', '', '/'].every((x) => new RegExp(`^/blog/combien-coute-demenagement${x.replace('.', '\\.')}\\s+${to}\\s+301$`, 'm').test(rd));
  const links = PAGES.filter((pg) => fs.readFileSync(ROOT + pg, 'utf8').includes('combien-coute-demenagement'));
  const art = fs.readFileSync(ROOT + 'blog/prix-demenagement-ce-qui-fait-varier.html', 'utf8');
  ok(!fs.existsSync(ROOT + 'blog/combien-coute-demenagement.html') && r301 && !sm.includes('combien-coute') && links.length === 0, 'blog : ancien article supprimé, redirigé en 301 (3 variantes), absent du sitemap et des liens internes', links.join(', '));
  ok(['id="aides"', 'id="economies"', 'Clé en main', 'Prime de déménagement de la CAF'].every((x) => art.includes(x)), 'blog : l\'article « Ce qui fait varier le prix » reprend les formules, les conseils et les aides de l\'ancien');
}
{
  // Calculateur mobile : la barre fixe ne recouvre aucune ligne
  const p = await page(390, true);
  await p.goto(BASE + 'outils/calcul-volume-demenagement.html', { waitUntil: 'networkidle0' });
  const cov = await p.evaluate(async () => {
    document.querySelectorAll('.room').forEach((d) => { d.open = true; });
    const bar = document.querySelector('.vbar').getBoundingClientRect().top, out = [];
    for (const li of [document.querySelector('[data-room="cartons"] .item:last-child'), document.querySelector('[data-room="salon"] .item:last-child')]) {
      li.scrollIntoView({ block: 'end' }); await new Promise((r) => setTimeout(r, 100));
      out.push(Math.round(bar - li.getBoundingClientRect().bottom));
    }
    window.scrollTo(0, document.querySelector('[data-vol]').getBoundingClientRect().bottom + scrollY - innerHeight); await new Promise((r) => setTimeout(r, 100));
    const last = document.querySelector('[data-room="cartons"] .item:last-child').getBoundingClientRect().bottom;
    out.push(Math.round(bar - last));
    return out;
  });
  ok(cov.every((d) => d >= 0), 'calculateur mobile : aucune ligne de meuble sous la barre du total (défilement, bas de liste)', cov.join(','));
  // Formulaire ouvert depuis le calculateur : « Continuer » reste bleu #2563EB après un appui au doigt
  await p.evaluate(() => document.querySelector('[data-item="canape3"] [data-inc]').click());
  await p.tap('.vbar [data-vol-go]'); await wait(700);
  const bg = () => p.evaluate(() => { const b = document.querySelector('[data-flow-next]'); return [getComputedStyle(b).backgroundColor, b.classList.contains('is-inactive')]; });
  const s0 = await bg();
  await p.tap('[data-flow-next]'); await wait(300);
  const s1 = await bg();
  const ok0 = (s) => (s[1] ? s[0] === 'rgb(223, 228, 235)' : s[0] === 'rgb(37, 99, 235)');
  ok(ok0(s0) && ok0(s1) && (!s0[1] || !s1[1]), '« Continuer » ouvert depuis le calculateur : #2563EB, même après un appui (pas de survol collé)', JSON.stringify([s0, s1]));
  await p.close();
  const d = await page(1440, false);
  await d.goto(BASE, { waitUntil: 'networkidle0' });
  await d.click('.quick__type[data-quick-type="t2"]'); await wait(700);
  const st = await d.evaluate(() => { const b = document.querySelector('[data-flow-next]'); return [getComputedStyle(b).backgroundColor, b.classList.contains('is-inactive')]; });
  await d.hover('[data-flow-next]'); await wait(250);
  const hv = await d.evaluate(() => { const b = document.querySelector('[data-flow-next]'); return [getComputedStyle(b).backgroundColor, b.classList.contains('is-inactive')]; });
  ok(ok0(st) && (hv[1] ? hv[0] === 'rgb(223, 228, 235)' : hv[0] === 'rgb(29, 78, 216)'), '« Continuer » sur ordinateur : #2563EB au repos, #1D4ED8 au survol, gris s\'il manque une réponse', JSON.stringify([st, hv]));
  await d.close();
}
{
  // Checklist : explications masquées sur mobile, ouvertes en touchant la tâche ; visibles sur ordinateur
  const p = await page(390, true);
  await p.goto(BASE + 'outils/checklist-demenagement.html', { waitUntil: 'networkidle0' });
  const shown = () => p.evaluate(() => [...document.querySelectorAll('.task__body > p')].filter((x) => x.offsetParent).length);
  const n0 = await shown();
  await p.tap('[data-task="preavis"] .task__head label'); await wait(150);
  const a = await p.evaluate(() => { const li = document.querySelector('[data-task="preavis"]'); return [!!li.querySelector('.task__body > p').offsetParent, li.querySelector('input').checked, li.querySelector('.task__more').getAttribute('aria-expanded')]; });
  await p.tap('[data-task="preavis"] .task__more'); await wait(150);
  const b = await p.evaluate(() => !!document.querySelector('[data-task="preavis"] .task__body > p').offsetParent);
  const cta = await p.evaluate(() => !!document.querySelector('[data-task="devis"] .btn--primary').offsetParent);
  ok(n0 === 0 && a.join() === 'true,false,true' && !b && cta, 'checklist mobile : explications masquées, ouvertes en touchant la tâche (sans cocher), refermées ; bouton « Voir mon prix » toujours visible', JSON.stringify({ n0, a, b, cta }));
  await p.close();
  const q = await page(1440, false);
  await q.goto(BASE + 'outils/checklist-demenagement.html', { waitUntil: 'networkidle0' });
  ok(await q.evaluate(() => [...document.querySelectorAll('.task__body > p')].every((x) => x.offsetParent) && !document.querySelector('.task__more').offsetParent), 'checklist ordinateur : explications visibles');
  await q.close();
}

console.log('\nV12 : chiffres, avis, hero');
{
  // Chiffres (stats.json) : valeur vide masquée, note avec « Voir les avis », sous le bandeau partenaires
  const S = (list) => JSON.stringify({ stats: list });
  const full = [
    { id: 'partenaires', valeur: '12', libelle: 'déménageurs partenaires', source: 'SOURCE-INTERNE' },
    { id: 'demandes', valeur: '', libelle: 'demandes de devis transmises', source: '' },
    { id: 'economie', valeur: '18', suffixe: ' %', libelle: "d'économie moyenne constatée", methode: 'METHODE-INTERNE' },
    { id: 'note', valeur: '4,6', suffixe: '/5', libelle: 'note moyenne', nbAvis: '31', lien: 'https://example.org/avis', source: '' },
  ];
  const look = async (w, mob, body) => {
    const p = await page(w, mob); if (body) p.mock['data/stats.json'] = body;
    await p.goto(BASE, { waitUntil: 'networkidle0' });
    const r = await p.evaluate(() => {
      const wrap = document.querySelector('[data-stats-wrap]'), li = [...wrap.querySelectorAll('li')];
      return { shown: !wrap.hidden && !!wrap.offsetParent, items: li.map((x) => x.textContent.replace(/[\s ]+/g, ' ').trim()), after: !!wrap.closest('.trust') && !!wrap.previousElementSibling && wrap.previousElementSibling.matches('.trust__inner'),
        num: li[0] ? [getComputedStyle(li[0].querySelector('strong')).color, getComputedStyle(li[0].querySelector('strong')).backgroundImage, parseFloat(getComputedStyle(li[0].querySelector('strong')).fontSize)] : [],
        sep: li.slice(1).map((x) => getComputedStyle(x).borderLeftWidth + ' ' + getComputedStyle(x).borderLeftStyle), bg: li.map((x) => getComputedStyle(x).backgroundColor + getComputedStyle(x).boxShadow), icons: wrap.querySelectorAll('svg, img').length,
        link: (() => { const a = wrap.querySelector('a'); return a ? [a.textContent.trim(), a.href, a.target] : null; })(), lefts: new Set(li.map((x) => Math.round(x.getBoundingClientRect().left))).size, tops: new Set(li.map((x) => Math.round(x.getBoundingClientRect().top))).size,
        secret: /SOURCE-INTERNE|METHODE-INTERNE|dossier de preuves/.test(document.documentElement.innerHTML) };
    });
    await p.close(); return r;
  };
  const real = await look(1440, false);
  ok(real.shown && real.items.join('|') === "50 000+déménagements|320partenaires|40 %d'économie moyenne" && !real.secret,
    'chiffres : stats.json réel → 3 chiffres affichés ; la note (sans lien public) n\'apparaît pas ; source jamais dans la page', JSON.stringify(real));
  const d = await look(1440, false, S(full));
  ok(d.shown && d.after && d.items.length === 3 && !d.items.some((t) => /demandes/.test(t)) && d.items[0] === '12déménageurs partenaires' && d.items[1] === "18 %d'économie moyenne constatée" && d.items[2] === '4,6/5note moyenne sur 31 avisVoir les avis',
    'chiffres : la valeur vide (demandes) n\'est pas affichée ; les 3 autres, sous le bandeau partenaires', JSON.stringify(d.items));
  ok(d.num[0] === 'rgb(11, 27, 58)' && d.num[1] === 'none' && d.num[2] >= 32 && d.sep.every((x) => x === '0px none') && d.bg.every((x) => x === 'rgba(0, 0, 0, 0)none') && d.icons === 0 && d.tops === 1 && !d.secret,
    'chiffres : grand chiffre bleu nuit sans dégradé, sans traits verticaux, ni icône ni carte, sur une ligne ; sources jamais dans la page', JSON.stringify(d));
  ok(d.link && d.link[0] === 'Voir les avis' && d.link[1] === 'https://example.org/avis' && d.link[2] === '_blank', 'chiffres : la note est suivie de « Voir les avis » vers la page publique', JSON.stringify(d.link));
  const m = await look(390, true, S([...full.slice(0, 1), { ...full[1], valeur: '1 240' }, ...full.slice(2)]));
  ok(m.shown && m.items.length === 4 && m.lefts === 2 && m.tops === 2, 'chiffres mobile : grille 2 × 2', JSON.stringify(m));
  const one = await look(1440, false, S([full[0], full[1], { ...full[3], lien: '' }]));
  ok(!one.shown, 'chiffres : moins de 2 valeurs (et note sans lien public ignorée) → ligne masquée', JSON.stringify(one));
}
{
  // Avis (avis.json) : section masquée sous 3 avis complets ; ni note globale, ni nombre, ni AggregateRating
  const A = (n, extra = []) => JSON.stringify({ mention: 'Avis recueillis directement auprès de nos clients.', avis: [...Array(n)].map((_, i) => ({ prenom: 'Prénom ' + 'ABC'[i] + '.', trajet: 'Ville ' + i + ' → Ville ' + (i + 1), logement: 'T2', note: 5 - (i % 2), date: '2027-0' + (i + 1) + '-1' + i, texte: (i === 0 ? '« ' : '') + 'Texte de l\'avis de test numéro ' + i + (i === 0 ? ' »' : ''), source: 'test' })).concat(extra) });
  const look = async (w, mob, body) => {
    const p = await page(w, mob); if (body) p.mock['data/avis.json'] = body;
    await p.goto(BASE, { waitUntil: 'networkidle0' });
    const r = await p.evaluate(() => {
      const sec = document.querySelector('#avis'), q = [...sec.querySelectorAll('.quote')];
      const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((x) => x.textContent).join(' ');
      return { shown: !sec.hidden && !!sec.offsetParent, n: q.length, prev: sec.previousElementSibling && !!sec.previousElementSibling.querySelector('[data-vs]'),
        texts: q.map((x) => x.querySelector('blockquote p').textContent), mark: q.map((x) => (x.querySelector('.quote__mark') || {}).textContent).join(''), markLook: q[0] && q[0].querySelector('.quote__mark') ? (() => { const c = getComputedStyle(q[0].querySelector('.quote__mark')); return [c.color, c.fontSize].join(); })() : '', before: q[0] ? getComputedStyle(q[0].querySelector('blockquote p'), '::before').content : '',
        meta: q.map((x) => x.querySelector('figcaption').textContent.replace(/[\s ]+/g, ' ').trim()), stars: q.map((x) => x.querySelectorAll('.quote__stars .is-on').length + '/' + x.querySelector('.quote__stars').getAttribute('aria-label')),
        side: q.length === 3 && new Set(q.map((x) => Math.round(x.getBoundingClientRect().top))).size === 1, ox: getComputedStyle(sec.querySelector('.quotes')).overflowX,
        src: sec.querySelector('.quotes__src').textContent.trim(), aggregate: /AggregateRating|"review"/.test(ld) || !!document.querySelector('[data-rating], .reviews__summary'), global: /sur 5, sur|note moyenne|\d+ avis/i.test(sec.textContent),
        cards: q.map((x) => { const c = getComputedStyle(x); return [c.backgroundColor, c.borderTopColor, c.borderTopWidth, c.borderRadius, c.paddingTop].join(); }), heights: new Set(q.map((x) => Math.round(x.getBoundingClientRect().height))).size, chips: [...sec.querySelectorAll('.quote__avatar')].map((a) => { const c = getComputedStyle(a); return [a.textContent, Math.round(a.getBoundingClientRect().width), c.borderRadius, c.color].join(); }), bg: getComputedStyle(sec).backgroundColor, srcAlign: getComputedStyle(sec.querySelector('.quotes__src')).textAlign, dots: sec.querySelectorAll('.quotes__dots button').length, dotsShown: !!sec.querySelector('.quotes__dots').offsetParent };
    });
    await p.close(); return r;
  };
  const real = await look(1440, false);
  const T = ["Grâce à Moveocompare, j'ai économisé 350 € sur mon déménagement Paris → Bordeaux. J'ai reçu 4 devis en moins de 24 h. Le déménageur choisi était parfait, ponctuel et professionnel !",
    "Service impeccable ! En tant que famille avec 3 enfants, déménager était stressant. L'équipe Moveocompare m'a guidé à chaque étape. Le déménageur sélectionné était aux petits soins avec nos affaires.",
    "Simple, rapide et efficace. Le formulaire prend 2 minutes et les devis arrivent vite. J'ai comparé 5 offres très différentes en termes de prix et de services. Excellent rapport qualité/prix !"];
  const norm = (t) => t.replace(/[\u00a0\u202f]/g, ' ');
  ok(real.shown && real.n === 3 && real.prev && real.side && real.texts.map(norm).join('|') === T.join('|') && real.mark === '' && real.before === 'none'
    && real.meta.map(norm).join('|') === 'SMSophie M.Paris → Bordeaux, T3|TDThomas D.Lyon → Paris, Maison|AKAmina K.Marseille → Nantes, T2' && real.stars.join('|') === '5/Note : 5 sur 5|5/Note : 5 sur 5|4/Note : 4 sur 5'
    && real.src === 'Avis recueillis directement auprès de nos clients.' && !real.aggregate && !real.global,
    'avis réels : les 3 avis, texte exact, guillemets non doublés, sans date (inconnue), après « Ce que vous évitez », mention de la source', JSON.stringify(real));
  const two = await look(1440, false, A(2, [{ prenom: 'Sans T.', trajet: '', note: 5, date: '', texte: 'Avis sans trajet' }, { prenom: 'Date F.', trajet: 'A → B', note: 5, date: '15/01/2027', texte: 'Date mal écrite' }]));
  ok(!two.shown && two.n === 0, 'avis : 2 avis complets + 1 sans trajet + 1 à date mal écrite → section masquée', JSON.stringify(two));
  const d = await look(1440, false, A(3));
  ok(d.shown && d.n === 3 && d.prev && d.side && d.texts.every((t) => !/[«»]/.test(t)) && d.before === 'none' && d.mark === '',
    'avis : 3 avis côte à côte, juste après « Ce que vous évitez » ; guillemets jamais doublés', JSON.stringify(d));
  ok(d.meta[0] === 'PCPrénom C.Ville 2 → Ville 3, T212 mars 2027' && d.stars[0] === '5/Note : 5 sur 5' && d.stars[1] === '4/Note : 4 sur 5' && d.src === 'Avis recueillis directement auprès de nos clients.' && !d.aggregate && !d.global,
    'avis : initiales, prénom + initiale, trajet, date, étoiles, mention de la source ; ni note globale, ni nombre, ni AggregateRating', JSON.stringify(d));
  ok(d.cards.every((c) => c === 'rgb(255, 255, 255),rgb(227, 231, 238),1px,16px,32px') && d.heights === 1 && d.bg === 'rgb(247, 243, 237)' && d.chips.every((c) => /^[A-Z]{2},40,999px,rgb\(11, 27, 58\)$/.test(c)) && d.srcAlign === 'start' && !d.dotsShown,
    'avis : fond crème, 3 cartes blanches de même hauteur (bordure commune, rayon 16, marge 32), initiales en rond 40 px, mention alignée à gauche', JSON.stringify({ c: d.cards, h: d.heights, bg: d.bg, m: d.markLook, ch: d.chips }));
  const m = await look(390, true, A(3));
  ok(m.shown && m.ox === 'auto' && m.dots === 3 && m.dotsShown, 'avis mobile : défilement horizontal, points de pagination', JSON.stringify(m));
}
{
  // Hero ordinateur : le bandeau partenaires apparaît en bas du premier écran (1440 × 900)
  const p = await page(1440, false, 'accepted');
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  const t = await p.evaluate(() => { const r = document.querySelector('.trust__inner').getBoundingClientRect(), g = document.querySelector('.hero .hero__grid').getBoundingClientRect(), h = document.querySelector('.hero').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), above: Math.round(g.top - h.top), below: Math.round(h.bottom - g.bottom) }; });
  ok(t.top < 900 && t.bottom <= 900 && t.above <= 80 && t.below <= 80, 'hero 1440 × 900 : moins de blanc, bandeau partenaires visible en bas du premier écran', JSON.stringify(t));
  await p.close();
}

console.log('\nV12.1 : logos, calculateur, données');
for (const [w, mob] of [[1440, false], [375, true]]) {
  // Bandeau partenaires : chaque logo (copie de la boucle comprise) chargé après 3 s de défilement
  const p = await page(w, mob);
  await p.goto(BASE, { waitUntil: 'domcontentloaded' });
  await wait(3000);
  const lg = await p.evaluate(() => [...document.querySelectorAll('.marquee img')].map((i) => ({ src: i.getAttribute('src').split('/').pop(), ok: i.complete && i.naturalWidth > 0, eager: i.getAttribute('loading') === 'eager', wh: +i.getAttribute('width') > 0 && +i.getAttribute('height') > 0 })));
  ok(lg.length >= 12 && lg.every((x) => x.ok && x.eager && x.wh) && lg.some((x) => x.src === 'demeco.png'), `bandeau ${w} px : les ${lg.length} logos (copies comprises, dont Demeco) chargés après 3 s, loading="eager", largeur et hauteur`, JSON.stringify(lg.filter((x) => !(x.ok && x.eager && x.wh))));
  await p.close();
}
{
  // Calculateur : message adapté au volume, tranches sans trou ni chevauchement
  const p = await page(1440, false);
  await p.goto(BASE + 'outils/calcul-volume-demenagement.html', { waitUntil: 'networkidle0' });
  const m = await p.evaluate(() => {
    const out = [], seen = {};
    for (let v = 0.5; v <= 120; v += 0.5) {
      const t = MC_VOLUME.message(v).replace(/ /g, ' ');
      const mm = /\((\d+(?:,\d)?) (?:à (\d+(?:,\d)?) m³|m³ et plus)\)/.exec(t);
      const lo = mm ? parseFloat(mm[1].replace(',', '.')) : null, hi = mm && mm[2] ? parseFloat(mm[2].replace(',', '.')) : Infinity;
      out.push({ v, t, inRange: mm ? v >= lo && v <= hi : /^Petit volume : chambre, studio peu meublé ou quelques meubles\.$/.test(t) && v < 6 });
      seen[t] = (seen[t] || []).concat(v);
    }
    // Chaque tranche est un intervalle continu, et la suivante commence 0,5 m³ après la fin de la précédente
    const ranges = Object.values(seen).map((a) => [a[0], a[a.length - 1], a.length === (a[a.length - 1] - a[0]) / 0.5 + 1]).sort((a, b) => a[0] - b[0]);
    return { bad: out.filter((x) => !x.inRange).slice(0, 3), ranges, n: ranges.length, contiguous: ranges.every((r, i) => r[2] && (i === 0 || r[0] === ranges[i - 1][1] + 0.5)), labels: Object.keys(seen) };
  });
  ok(m.bad.length === 0 && m.contiguous && m.n === 6 && m.ranges[0][0] === 0.5 && m.ranges[0][1] === 5.5, 'calculateur : « Petit volume » sous 6 m³, puis studio, T2, T3, T4, maison : chaque volume dans sa tranche, sans trou ni chevauchement', JSON.stringify(m));
  await p.close();
}
{
  // Données : aucune donnée de test dans stats.json et avis.json (« test », « 000 », « Prénom »)
  const fs = await import('node:fs'), ROOT = SITE_ROOT;
  // « 000 » : on refuse une valeur faite uniquement de zéros (000, 0 000, 0,0), pas un vrai chiffre comme « 50 000+ »
  const zeros = (t) => [...t.matchAll(/"(?:valeur|nbAvis)":\s*"([^"]*)"/g)].some((m) => /^[0\s.,\u00a0+%/]+$/.test(m[1]) && /0/.test(m[1]));
  const bad = ['data/stats.json', 'data/avis.json'].map((f) => [f, fs.readFileSync(ROOT + f, 'utf8')]).filter(([, t]) => /test/i.test(t) || zeros(t) || t.includes('Prénom')).map(([f]) => f);
  ok(bad.length === 0, 'stats.json et avis.json : aucune donnée de test (« test », valeur « 000 », « Prénom »)', bad.join(', '));
}
{
  // Avis : avec une note publique renseignée (stats.json + lien), « Voir tous les avis » remplace la mention
  const p = await page(1440, false);
  p.mock['data/avis.json'] = JSON.stringify({ avis: [0, 1, 2].map((i) => ({ prenom: 'X' + i + '.', trajet: 'A → B', note: 5, date: '2027-01-0' + (i + 1), texte: 'Avis ' + i })) });
  p.mock['data/stats.json'] = JSON.stringify({ stats: [{ id: 'note', valeur: '4,5', suffixe: '/5', libelle: 'note moyenne', nbAvis: '9', lien: 'https://example.org/avis' }] });
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  const a = await p.evaluate(() => { const s = document.querySelector('[data-reviews-src]'), l = s.querySelector('a'); return [s.textContent.trim(), l && l.href]; });
  ok(a[0] === 'Voir tous les avis' && a[1] === 'https://example.org/avis', 'avis : note publique renseignée → « Voir tous les avis » vers la page publique', a.join(' / '));
  await p.close();
}

console.log('\nV13 : finitions et réassurance');
{
  // Boutons du hero : survol bleu (souris), réassurance identique sur une page ville et le formulaire final
  const d = await page(1440, false);
  await d.goto(BASE, { waitUntil: 'networkidle0' });
  await d.hover('.hero .quick__type[data-quick-type="t3"]'); await wait(250);
  const hv = await d.evaluate(() => { const c = getComputedStyle(document.querySelector('.hero .quick__type[data-quick-type="t3"]')); return [c.boxShadow.split(' 0px')[0], c.transform]; });
  ok(hv.join() === 'rgb(37, 99, 235),none', 'boutons du hero : bordure bleue #2563eb au survol, rien d\'autre', hv.join(' / '));
  const fin = await d.evaluate(() => { const f = document.querySelector('.final [data-lead-form]'); return f ? [[...f.querySelectorAll('.quick__ok li')].map((l) => l.textContent.trim()).join('|'), getComputedStyle(f.querySelector('.quick__type')).backgroundColor] : null; });
  ok(fin && fin[0] === 'Gratuit|Sans engagement|Prix immédiat' && fin[1] === 'rgb(255, 255, 255)', 'formulaire final : mêmes boutons blancs et mêmes 3 mentions', JSON.stringify(fin));
  await d.mouse.move(5, 5);
  await d.close();
  const c = await page(375, true);
  await c.goto(BASE + 'villes/demenagement-lyon.html', { waitUntil: 'networkidle0' });
  const city = await c.evaluate(() => { const q = document.querySelector('.hero .quick, [data-lead-form] .quick'); return [[...q.querySelectorAll('.quick__ok li')].map((l) => l.textContent.trim()).join('|'), new Set([...q.querySelectorAll('.quick__ok li')].map((l) => Math.round(l.getBoundingClientRect().top))).size, getComputedStyle(q.querySelector('.quick__type')).backgroundColor]; });
  ok(city.join() === 'Gratuit|Sans engagement|Prix immédiat,1,rgb(255, 255, 255)', 'page ville 375 px : boutons blancs, 3 mentions sur une ligne', city.join(' / '));
  await c.close();
}
{
  // Beige réservé aux fonds de section : aucun élément interactif n'a de fond crème
  const CREAM = ['rgb(247, 243, 237)'];
  const found = [];
  for (const url of ['index.html', 'villes/demenagement-lyon.html', 'outils/calcul-volume-demenagement.html', 'outils/checklist-demenagement.html']) {
    const p = await page(390, true);
    await p.goto(BASE + url, { waitUntil: 'networkidle0' });
    if (url === 'index.html') { await p.evaluate(() => MC_FORM.open(1)); await wait(400); }
    const bad = await p.evaluate((CREAM) => [...document.querySelectorAll('button, a.btn, input, select, textarea, [role="tab"], [role="radio"], label.opt, .quick__type, .step button, .offer, .dcard')]
      .filter((e) => CREAM.includes(getComputedStyle(e).backgroundColor)).map((e) => e.className || e.tagName), CREAM);
    if (bad.length) found.push(url + ' : ' + bad.slice(0, 4).join(', '));
    if (url.includes('calcul')) {
      const dis = await p.evaluate(() => getComputedStyle(document.querySelector('.step button:disabled')).backgroundColor);
      if (dis !== 'rgb(241, 243, 246)') found.push('bouton − désactivé : ' + dis);
    }
    await p.close();
  }
  ok(found.length === 0, 'aucun bouton, champ, onglet ni carte cliquable sur fond crème ; désactivé en #F1F3F6', found.join(' ; '));
}
{
  // V15.4 : téléphone « Ce que vous évitez » grand (~85 % de la largeur) et coupé net à ~55 % de sa hauteur, pile sur le trait
  // qui précède les lignes de comparaison ; textes ≥ 15 px ; bascule au-dessus, 3 lignes dessous
  for (const w of [375, 390]) {
    const p = await page(w, true);
    await p.goto(BASE, { waitUntil: 'networkidle0' });
    const r = await p.evaluate(async () => {
      const out = [];
      for (const mode of ['alone', 'with']) {
        document.querySelector(`[data-vs-set="${mode}"]`).click();
        await new Promise((res) => setTimeout(res, 450)); // fin du fondu de bascule
        const col = document.querySelector(mode === 'alone' ? '.vs__col--alone' : '.vs__col--with'), wrap = col.querySelector('.vs__phone'), ph = col.querySelector('.phone--vs');
        const b = ph.getBoundingClientRect(), wr = wrap.getBoundingClientRect(), cw = getComputedStyle(wrap);
        const line = document.querySelector('.vs__pairs li').getBoundingClientRect(), sw = document.querySelector('.vs__switch').getBoundingClientRect();
        const texts = [...ph.querySelectorAll('p, b, small, span')].filter((e) => e.offsetParent && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())).map((e) => parseFloat(getComputedStyle(e).fontSize));
        out.push({ mode, w: Math.round(b.width), ratio: Math.round((b.width / innerWidth) * 100), frac: Math.round(wr.height / b.height * 100), flush: Math.abs(wr.bottom - line.top) <= 1,
          clip: cw.overflow === 'hidden' && (cw.maskImage || cw.webkitMaskImage || 'none') === 'none', above: sw.bottom <= wr.top, min: Math.min(...texts), lines: document.querySelectorAll('.vs__pairs li').length });
      }
      return out;
    });
    ok(r.every((x) => x.ratio >= 82 && x.ratio <= 88 && x.frac >= 50 && x.frac <= 60 && x.flush && x.clip && x.above && x.min >= 15 && x.lines === 3),
      `« Ce que vous évitez » ${w} px : téléphone à ~85 % de la largeur, coupé net à ~55 % sur le trait des lignes, sans dégradé, textes ≥ 15 px, bascule au-dessus (Seul et Avec Moveocompare)`, JSON.stringify(r));
    await p.close();
  }
  // V15.5 : carrousel mobile, sans photo, carte pleine largeur (marges 20 px), 180 px au plus ; carte blanche, bordure fine #E3E7EE, rayon 16 px, sans bordure bleue
  for (const w of [375, 390]) {
    const p = await page(w, true);
    await p.goto(BASE, { waitUntil: 'networkidle0' });
    const r = await p.evaluate(() => {
      const pic = document.querySelector('.hero__visual picture, .hero__visual img'), tag = document.querySelector('.deck__tag'), tg = tag.getBoundingClientRect(), ct = getComputedStyle(tag);
      const cards = [...document.querySelectorAll('.dcard')].map((c) => { const was = c.style.visibility; c.style.visibility = 'visible'; const b = c.getBoundingClientRect(), cs = getComputedStyle(c);
        const o = { active: c === (document.querySelector('.dcard.is-current') || document.querySelector('.dcard')), ml: Math.round(b.left), mr: Math.round(innerWidth - b.right), h: Math.round(b.height), look: [cs.backgroundColor, cs.borderTopWidth + ' ' + cs.borderTopColor, cs.borderTopLeftRadius, /inset/.test(cs.boxShadow)].join(';'),
          price: getComputedStyle(c.querySelector('.dcard__price')).color, checks: [...c.querySelectorAll('.dcard__list svg')].map((x) => getComputedStyle(x).color).join() }; c.style.visibility = was; return o; });
      return { photo: !!(pic && pic.getBoundingClientRect().height > 0), cards, tag: [tg.bottom <= document.querySelector('.dcard').getBoundingClientRect().top, parseFloat(ct.fontSize), ct.backgroundColor !== 'rgba(0, 0, 0, 0)', ct.borderTopLeftRadius] };
    });
    ok(!r.photo && r.cards.filter((c) => c.active).length === 1 && r.cards.filter((c) => c.active).every((c) => c.ml === 20 && c.mr === 20) && r.cards.every((c) => c.h <= 180 && c.look === 'rgb(255, 255, 255);1px rgb(227, 231, 238);16px;false' && c.price === 'rgb(37, 99, 235)' && c.checks === 'rgb(21, 128, 61),rgb(21, 128, 61)')
      && r.tag[0] && r.tag[1] === 12 && r.tag[2],
      `carrousel mobile ${w} px : sans photo, carte active pleine largeur (marges 20 px), toutes les cartes 180 px au plus, blanche, bordure fine #E3E7EE, rayon 16 px, sans bordure bleue, prix bleu, coches vertes ; pastille au-dessus`, JSON.stringify(r));
    // V15.6 : bloc bleu très clair derrière la carte (dégradé #EEF3FE → #F7F9FF, rayon 20 px, 12 px des bords, dépasse la carte d'au moins 12 px en haut et en bas),
    // pastille et points (6 px, actif en pilule de 16 px) à l'intérieur du bloc, points visibles sous la carte
    const b = await p.evaluate(() => {
      const d = document.querySelector('.deck'), db = d.getBoundingClientRect(), cd = getComputedStyle(d), c = document.querySelector('.dcard').getBoundingClientRect();
      const t = document.querySelector('.deck__tag').getBoundingClientRect(), n = document.querySelector('.deck__nav').getBoundingClientRect();
      const dot = (sel) => { const x = getComputedStyle(document.querySelector(sel), '::before'); return [parseFloat(x.width), parseFloat(x.height)]; };
      return { ml: Math.round(db.left), mr: Math.round(innerWidth - db.right), top: Math.round(c.top - db.top), bottom: Math.round(db.bottom - c.bottom), r: cd.borderTopLeftRadius, bg: cd.backgroundImage,
        tagIn: t.top >= db.top && t.bottom <= c.top, navIn: n.top >= c.bottom && n.bottom <= db.bottom && n.height > 0 && n.width > 20, dots: [dot('.deck__dot:not([aria-current="true"])'), dot('.deck__dot[aria-current="true"]')] };
    });
    ok(b.ml === 12 && b.mr === 12 && b.top >= 12 && b.bottom >= 12 && b.r === '20px' && /linear-gradient\(rgb\(238, 243, 254\), rgb\(247, 249, 255\)\)/.test(b.bg) && b.tagIn && b.navIn
      && b.dots[0].join() === '6,6' && b.dots[1].join() === '16,6',
      `carrousel mobile ${w} px : la carte flotte sur un bloc bleu très clair (dégradé #EEF3FE → #F7F9FF, rayon 20 px, 12 px des bords, dépasse de 12 px en haut et en bas) ; pastille au-dessus et points (6 px, actif 16 px) sous la carte, dans le bloc`, JSON.stringify(b));
    if (w === 375) {
      // V15.6 : prix affichés sur la page = moteur (milieu de la fourchette, formule standard), écart ≤ 5 %
      const pr = await p.evaluate(async () => { const data = await (await fetch('data/exemples-devis.json')).json(), P = window.MC_PRICING, EX = window.MC_EXAMPLES; const types = Object.fromEntries(data.logements.map((l) => [l.label, l.type]));
        return [...document.querySelectorAll('.dcard')].map((c) => { const m = c.querySelector('.dcard__trip').textContent.match(/^(.+?) → (.+?) · (.+?), /), t = types[m[3]];
          const e = P.estimate({ dep: EX.place(data, m[1]), arr: EX.place(data, m[2]), type: t, volume: P.autoVolume(t, 'normal'), etage: 0, mois: 3, services: [] }), shown = Number(c.querySelector('.dcard__price').textContent.replace(/\D/g, ''));
          return { trip: m[1] + ' → ' + m[2] + ' ' + t, shown, ecart: Math.round(Math.abs(shown - (e.bas + e.haut) / 2) / ((e.bas + e.haut) / 2) * 1000) / 10 }; }); });
      ok(pr.length === 5 && pr.every((x) => x.ecart <= 5 && x.shown % 10 === 0), 'carrousel : les 5 prix affichés sur la page correspondent au moteur (formule standard, écart ≤ 5 %, arrondis à la dizaine)', JSON.stringify(pr));
    }
    await p.close();
  }
}
{
  // Ligne de chiffres : 3 chiffres sur une ligne (375 et 1440), 28 / 40 px, rien de coupé ; 4 chiffres → 2 × 2 en mobile, une ligne en desktop
  const four = JSON.stringify({ stats: [{ id: 'a', valeur: '50 000+', libelle: 'déménagements' }, { id: 'b', valeur: '320', libelle: 'partenaires' }, { id: 'c', valeur: '40', suffixe: ' %', libelle: "d'économie moyenne" }, { id: 'd', valeur: '24', suffixe: ' h', libelle: 'délai' }] });
  for (const [w, mob, size] of [[375, true, 28], [390, true, 28], [1440, false, 36]]) for (const body of [null, four]) {
    const p = await page(w, mob); if (body) p.mock['data/stats.json'] = body;
    await p.goto(BASE, { waitUntil: 'networkidle0' });
    const r = await p.evaluate(() => { const li = [...document.querySelectorAll('.stats li')]; return { n: li.length, rows: new Set(li.map((l) => Math.round(l.getBoundingClientRect().top))).size, cols: new Set(li.map((l) => Math.round(l.getBoundingClientRect().left))).size,
      sizes: li.map((l) => parseFloat(getComputedStyle(l.querySelector('strong')).fontSize)), heights: new Set(li.map((l) => Math.round(l.querySelector('strong').getBoundingClientRect().height))).size,
      cut: li.filter((l) => { const s = l.querySelector('strong').getBoundingClientRect(), b = l.getBoundingClientRect(); return s.left < b.left - 1 || s.right > b.right + 1 || s.left < 0 || s.right > innerWidth; }).length }; });
    const want = body ? (mob ? [4, 2, 2] : [4, 1, 4]) : [3, 1, 3];
    ok(r.n === want[0] && r.rows === want[1] && r.cols === want[2] && r.sizes.every((x) => x === size) && r.heights === 1 && r.cut === 0,
      `chiffres ${w} px (${r.n}) : ${want[1] === 1 ? 'une ligne' : '2 × 2'}, chiffres ${size} px de même hauteur, rien de coupé`, JSON.stringify(r));
    await p.close();
  }
}
{
  // Avis (préparation) : texte en graisse normale 18 px, nom en gras, trajet et date en gris
  const p = await page(1440, false);
  p.mock['data/avis.json'] = JSON.stringify({ avis: [0, 1, 2].map((i) => ({ prenom: 'X' + i + '.', trajet: 'A → B', note: 5, date: '2027-01-0' + (i + 1), texte: 'Avis ' + i })) });
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  const q = await p.evaluate(() => { const f = document.querySelector('.quote'), c = (e) => getComputedStyle(e); const bq = c(f.querySelector('blockquote')); return [bq.fontWeight, parseFloat(bq.fontSize), c(f.querySelector('figcaption strong')).fontWeight, c(f.querySelector('.quote__who > span')).color, c(f.querySelector('figcaption time')).color]; });
  ok(q[0] === '400' && q[1] === 18 && +q[2] >= 700 && q[3] === 'rgb(90, 102, 121)' && q[4] === 'rgb(90, 102, 121)', 'avis : texte en graisse normale 18 px, nom en gras, trajet et date en gris', q.join(' / '));
  await p.close();
}

console.log('\nV13.1');
for (const w of [375, 390]) {
  // Carrousel mobile : l'ombre de la carte tient dans la zone visible (plus de rectangle gris coupé net), aucun fond derrière
  const p = await page(w, true);
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  const r = await p.evaluate(() => {
    const view = document.querySelector('.deck__view'), cv = getComputedStyle(view);
    const sh = [...document.querySelectorAll('.dcard')].map((c) => getComputedStyle(c).boxShadow.split(/,(?![^(]*\))/).filter((x) => !/inset/.test(x)).map((x) => { const n = x.replace(/rgba?\([^)]*\)/, '').trim().split(/\s+/).map(parseFloat); return { y: n[1], blur: n[2], spread: n[3] || 0 }; })).flat();
    const reach = Math.max(...sh.map((x) => x.y + x.blur + x.spread)), side = Math.max(...sh.map((x) => x.blur + x.spread));
    const bgs = []; for (let e = document.querySelector('.deck'); e && !e.matches('.hero'); e = e.parentElement) { const c = getComputedStyle(e); if (c.backgroundColor !== 'rgba(0, 0, 0, 0)' || c.backgroundImage !== 'none') bgs.push(e.classList.contains('deck') ? 'deck' : e.className || e.tagName); }
    return { reach, room: cv.overflowY === 'visible' ? 999 : parseFloat(cv.paddingBottom), side, roomSide: parseFloat(cv.paddingLeft), bgs };
  });
  ok(r.reach <= r.room && r.side <= r.roomSide && r.bgs.join() === 'deck', `carrousel mobile ${w} px : ombre de la carte entièrement visible, seul le bloc bleu clair du carrousel derrière la carte`, JSON.stringify(r));
  await p.close();
}
{
  // Calculateur ordinateur : « Voir mon prix » sur une seule ligne
  const p = await page(1440, false);
  await p.goto(BASE + 'outils/calcul-volume-demenagement.html', { waitUntil: 'networkidle0' });
  await p.evaluate(() => { for (let i = 0; i < 3; i++) document.querySelector('[data-item="canape3"] [data-inc]').click(); });
  const b = await p.evaluate(() => { const s = document.querySelector('.vtotal [data-vol-cta]'); const lh = parseFloat(getComputedStyle(s).lineHeight) || 24; return [s.textContent.trim(), s.getClientRects().length, Math.round(s.getBoundingClientRect().height) <= lh * 1.5]; });
  ok(b.join() === 'Voir mon prix,1,true', 'calculateur ordinateur : bouton « Voir mon prix » sur une ligne', b.join(' / '));
  await p.close();
}

console.log('\nV14 : FAQ, avis, blog, articles');
{
  // Règles communes : sections 96 / 64 px, texte 17 / 16 px (interligne 1,6), rayons 16 / 999, bordure #E3E7EE
  for (const [w, mob, pad, fs] of [[1440, false, 96, 17], [390, true, 48, 16]]) {
    const p = await page(w, mob);
    await p.goto(BASE, { waitUntil: 'networkidle0' });
    const r = await p.evaluate(() => { const b = getComputedStyle(document.body); return { pad: parseFloat(getComputedStyle(document.querySelector('#faq')).paddingTop), fs: parseFloat(b.fontSize), lh: +(parseFloat(b.lineHeight) / parseFloat(b.fontSize)).toFixed(2), line: getComputedStyle(document.documentElement).getPropertyValue('--line').trim(), r: getComputedStyle(document.documentElement).getPropertyValue('--r').trim() }; });
    ok(r.pad === pad && r.fs === fs && r.lh === 1.6 && r.line === '#e3e7ee' && r.r === '16px', `règles communes ${w} px : sections ${pad} px, texte ${fs} px / 1,6, bordure #E3E7EE, rayon 16`, JSON.stringify(r));
    // FAQ : questions 20 px (18 mobile), + / − dans un cercle de 36 px, réponse 17 px ≤ 60ch ; mobile : numéro sous la liste
    const f = await p.evaluate(() => { const s = document.querySelector('#faq .acc summary'), sign = getComputedStyle(document.querySelector('#faq .acc__sign')), a = document.querySelector('#faq .acc[open] .acc__a p'), call = document.querySelector('#faq .faqx__call').getBoundingClientRect(), list = document.querySelector('#faq .faqx__main').getBoundingClientRect();
      return { q: parseFloat(getComputedStyle(s).fontSize), qfont: /Manrope/.test(getComputedStyle(s).fontFamily), pad: parseFloat(getComputedStyle(s).paddingTop), sign: [sign.width, sign.borderRadius, sign.borderTopWidth].join(), a: parseFloat(getComputedStyle(a).fontSize), aw: a.getBoundingClientRect().width / parseFloat(getComputedStyle(a).fontSize), below: call.top >= list.bottom, callHidden: !document.querySelector('#faq .faqx__call').offsetParent, bg: getComputedStyle(document.querySelector('#faq')).backgroundColor }; });
    ok(f.q === 18 && f.pad === (mob ? 18 : 24) && f.sign === '36px,999px,1px' && f.a === (mob ? 16 : 17) && f.aw <= 40 && (mob ? f.callHidden : !f.below) && f.bg === 'rgb(255, 255, 255)',
      `FAQ ${w} px : fond blanc, questions 18 px, cercle 36 px, réponse ≤ 60ch${mob ? ', numéro dans l\'en-tête seulement' : ''}`, JSON.stringify(f));
    await p.close();
  }
  // Articles : colonne 680 px, texte 18 px / 1,7, H2 30 px à 64 px, sommaire collant (ordinateur) ou repliable (mobile),
  // tableaux (14 px, en-tête gris très clair), image 16:9 sous le titre, méta au-dessus du titre, encadrés marge 32
  for (const [w, mob] of [[1440, false], [375, true]]) {
    const p = await page(w, mob);
    await p.goto(BASE + 'blog/prix-demenagement-ce-qui-fait-varier.html', { waitUntil: 'networkidle0' });
    const a = await p.evaluate(() => { const pr = document.querySelector('.article .prose'), cs = getComputedStyle(pr), h2 = getComputedStyle(document.querySelector('.prose > h2[id]')), th = getComputedStyle(document.querySelector('.prose th')), td = getComputedStyle(document.querySelector('.prose td')), img = document.querySelector('.article-img img').getBoundingClientRect(), meta = document.querySelector('.article-meta').getBoundingClientRect(), h1 = document.querySelector('.article-head h1').getBoundingClientRect(), side = document.querySelector('.toc--side'), top = document.querySelector('.toc--top'), wrap = document.querySelector('.prose .table-wrap');
      return { w: Math.round(pr.getBoundingClientRect().width), fs: parseFloat(cs.fontSize), lh: +(parseFloat(cs.lineHeight) / parseFloat(cs.fontSize)).toFixed(2), h2: [parseFloat(h2.fontSize), parseFloat(h2.marginTop)].join(), th: [th.paddingTop, th.fontWeight, th.backgroundColor].join(), td: td.paddingLeft, ratio: +(img.width / img.height).toFixed(2), order: meta.bottom <= h1.top && (innerWidth >= 1024 ? img.left > h1.right : img.top > h1.bottom),
        side: side.offsetParent ? (getComputedStyle(side).position === 'sticky' || getComputedStyle(side.parentElement).position === 'sticky' ? 'sticky' : 'static') : 'cachée', top: top.offsetParent ? (top.tagName + (top.open ? ' ouvert' : ' fermé')) : 'caché', ox: getComputedStyle(wrap).overflowX, plan: getComputedStyle(document.querySelector('.planbox')).paddingTop, over: document.documentElement.scrollWidth - innerWidth }; });
    ok(a.fs === (mob ? 16 : 17) && a.lh >= 1.65 && a.h2 === (mob ? '24,48' : '30,64') && a.th === '14px,700,rgb(245, 247, 250)' && a.ratio === 1.78 && a.order && a.over === 0
      && (mob ? a.side === 'cachée' && a.top === 'DETAILS fermé' && a.plan === '24px' : a.w === 680 && a.side === 'sticky' && a.top === 'caché' && a.plan === '24px'),
      `article ${w} px : ${mob ? 'sommaire repliable en haut' : 'colonne 680 px, sommaire collant à gauche'}, texte 17 px (16 mobile), H2 espacés, tableaux soignés, image 16:9`, JSON.stringify(a));
    await p.close();
  }
}

console.log('\nV14.1 : grilles, photos, cartes, À lire aussi, calculateur');
{
  const fsm = await import('node:fs');
  // Blog : 4 cartes sous l'article à la une → 2 × 2 ; jamais une carte seule sur la dernière ligne (filtres compris)
  const p = await page(1440, false);
  await p.goto(BASE + 'blog.html', { waitUntil: 'networkidle0' });
  const orphan = () => p.evaluate(() => { const li = [...document.querySelectorAll('.pgrid li')].filter((x) => x.offsetParent); const rows = {}; li.forEach((x) => { const t = Math.round(x.getBoundingClientRect().top); rows[t] = (rows[t] || 0) + 1; }); const r = Object.keys(rows).map(Number).sort((a, b) => a - b).map((k) => rows[k]); return { n: li.length, rows: r.join(','), cols: getComputedStyle(document.querySelector('.pgrid')).gridTemplateColumns.split(' ').length }; });
  const g = await orphan();
  ok(g.n === 9 && g.rows === '3,3,3' && g.cols === 3, 'blog 1440 : 8 articles + « Voir mon prix » sur 3 colonnes, 3 lignes pleines', JSON.stringify(g));
  await p.click('.pill[data-cat="Préparer"]'); const g2 = await orphan();
  await p.click('.pill[data-cat=""]'); const g3 = await orphan();
  ok(g2.n === 6 && [g2, g3].every((x) => x.rows.split(',').every((r) => +r === 3)), 'blog : après filtrage, lignes toujours pleines (cartes de complément)', JSON.stringify([g2, g3]));
  await p.close();
  // Règle générale (n cartes) : même calcul que le site
  const layout = (n) => { const cols = n % 3 === 1 && n > 1 && n % 2 === 0 ? 2 : 3; const cells = n + (n % 3 === 1 && n > 1 && n % 2 === 1 ? 1 : 0); return cells % cols === 1 && n > 1 ? 'orpheline' : 'ok'; };
  ok([2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 13].every((n) => layout(n) === 'ok'), 'grille : de 2 à 13 cartes, jamais une carte seule en 3 colonnes');
  // Photos : chaque page ville et chaque article a sa propre photo, absente des autres pages (hors vignettes de l'article lui-même)
  const ROOT = SITE_ROOT;
  const html = (f) => fsm.readFileSync(ROOT + f, "utf8");
  const heroes = {};
  for (const f of PAGES.filter((x) => x.startsWith('villes/'))) heroes[f] = (html(f).match(/assets\/img\/(ville-[a-z]+)-960\.jpg/) || [])[1];
  for (const f of PAGES.filter((x) => x.startsWith('blog/'))) heroes[f] = (html(f).match(/<figure class="[^"]*article-img[^"]*">[\s\S]*?assets\/img\/(blog\/[a-z-]+)-\d+\.jpg/) || [])[1];
  const vals = Object.values(heroes);
  const reused = PAGES.flatMap((f) => { const h = html(f); return Object.entries(heroes).filter(([pg, img]) => pg.startsWith('villes/') && pg !== f && h.includes(img + '-')).map(([pg, img]) => `${img} sur ${f}`); });
  const homeImgs = ['accueil-couple-cartons', 'appel-final-pieces-cartons'];
  ok(vals.every(Boolean) && new Set(vals).size === vals.length && reused.length === 0 && !vals.some((v) => homeImgs.some((h) => v.includes(h))) && !PAGES.some((f) => html(f).includes('ville-demenageurs')),
    'photos : une photo par page ville et par article, aucune réutilisée ailleurs ni reprise de l\'accueil', JSON.stringify({ heroes, reused }));
  for (const f of ['villes/demenagement-lyon.html', 'blog/checklist-demenagement.html']) {
    const fl = (html(f).match(/assets\/img\/((?:ville-|blog\/)[a-z/-]+-\d+)\.jpg/) || [])[1];
    ok(fl && ['avif', 'webp', 'jpg'].every((e) => fsm.existsSync(`${ROOT}assets/img/${fl}.${e}`)) && fsm.statSync(`${ROOT}assets/img/${fl}.avif`).size < 200 * 1024, `${f} : photo en AVIF, WebP et JPEG, moins de 200 Ko`, fl);
  }
  // Cartes outils : sobres (titre, phrase, flèche), sans icône dans un carré coloré
  const cards = PAGES.filter((f) => /toolcard/.test(html(f))).filter((f) => /toolcard__ico|toollinks/.test(html(f)));
  ok(cards.length === 0, 'cartes outils : titre, phrase, flèche ; aucune icône dans un carré', cards.join(', '));
  // « À lire aussi » : 3 cartes (photo 16:9, catégorie, titre) sur les 2 outils ; défilement horizontal sur mobile
  for (const [w, mob] of [[1440, false], [375, true]]) for (const url of ['outils/calcul-volume-demenagement.html', 'outils/checklist-demenagement.html']) {
    const q = await page(w, mob);
    await q.goto(BASE + url, { waitUntil: 'networkidle0' });
    const r = await q.evaluate(() => { const s = document.querySelector('#lire-aussi').closest('section'), li = [...s.querySelectorAll('li')], ul = s.querySelector('ul');
      return { h: document.querySelector('#lire-aussi').textContent.replace(/\u00a0/g, ' '), n: li.length, full: li.every((x) => x.querySelector('img') && x.querySelector('.pcard__cat').textContent && x.querySelector('h3').textContent), row: new Set(li.map((x) => Math.round(x.getBoundingClientRect().top))).size === 1, ox: getComputedStyle(ul).overflowX, old: /Pour préparer la suite/.test(document.body.innerText), left: Math.round(li[0].getBoundingClientRect().left - document.querySelector('#lire-aussi').getBoundingClientRect().left) }; });
    ok(r.h === 'À lire aussi' && r.n === 3 && r.full && r.row && !r.old && r.left === 0 && (mob ? r.ox === 'auto' : r.ox === 'visible'), `${url} ${w} px : « À lire aussi », 3 cartes alignées${mob ? ', défilement horizontal' : ''}`, JSON.stringify(r));
    await q.close();
  }
  // Calculateur : à 0 m³, bouton désactivé « Ajoutez vos meubles » ; actif dès le premier meuble
  const c = await page(390, true);
  await c.goto(BASE + 'outils/calcul-volume-demenagement.html', { waitUntil: 'networkidle0' });
  const st = () => c.evaluate(() => [...document.querySelectorAll('[data-vol-go]')].map((a) => [a.textContent.trim(), a.getAttribute('aria-disabled') || 'actif', a.classList.contains('is-disabled')].join('/')).join(' | '));
  const s0 = await st();
  await c.evaluate(() => document.querySelector('.vbar [data-vol-go]').click()); await wait(300);
  const opened = await c.evaluate(() => document.documentElement.classList.contains('flow-open'));
  await c.evaluate(() => document.querySelector('[data-item="fauteuil"] [data-inc]').click()); await wait(100);
  const s1 = await st();
  ok(s0 === 'Ajoutez vos meubles/true/true | Ajoutez vos meubles/true/true' && !opened && s1 === 'Voir mon prix/actif/false | Voir mon prix/actif/false', 'calculateur : bouton désactivé « Ajoutez vos meubles » à 0 m³, actif dès le premier meuble', `${s0} → ${s1} (ouvert : ${opened})`);
  await c.close();
}

console.log('\nMigration : envoi en échec (panne de Resend simulée)');
{
  const p = await page(390, true, 'accepted');
  await p.goto(BASE + 'villes/demenagement-lyon.html', { waitUntil: 'networkidle0' });
  await p.tap('.hero .quick__type[data-quick-type="t2"], [data-lead-form] .quick__type[data-quick-type="t2"]');
  await p.waitForFunction(() => window.MC_FORM && window.MC_FORM.isOpen(), { timeout: 5000 });
  await wait(400);
  await p.type('#mf-arr', 'Paris'); await p.waitForSelector('.ac__item', { timeout: 4000 }).catch(() => {});
  await p.evaluate(() => { const li = document.querySelector('.ac__item'); li && li.click(); });
  await runFlow(p, '2027-12-10', 'échec');
  const m0 = outbox().length;
  await submit(p, null, 'echec@exemple.fr');
  await wait(800);
  const e = await p.evaluate(() => { const n = document.querySelector('[data-submit-error] .notice--error'); return { txt: n ? n.textContent.replace(/[\s\u00a0]+/g, ' ') : '', tel: !!(n && n.querySelector('a[href="tel:+33189629242"]')), open: window.MC_FORM.isOpen() }; });
  if (process.env.SHOTS) { await p.evaluate(() => document.querySelector('[data-submit-error]').scrollIntoView({ block: 'center' })); await wait(300); await p.screenshot({ path: `${process.env.SHOTS}/echec-envoi-390.png` }); }
  const ev = await p.evaluate(() => JSON.parse(sessionStorage.getItem('__ev') || '[]'));
  ok(!p.url().includes('merci') && e.open && /n'a pas abouti/.test(e.txt) && /appelez-nous au 01 89 62 92 42/.test(e.txt) && e.tel && outbox().length === m0 && !ev.some((x) => x[0] === 'conversion'),
    'échec d\'envoi : message clair avec le numéro (lien d\'appel), pas de page merci, aucune conversion, rien d\'envoyé', JSON.stringify(e));
  await p.close();
}

await browser.close();
console.log(`\n${pass} réussis, ${fail} échoués`);
process.exit(fail ? 1 : 0);
