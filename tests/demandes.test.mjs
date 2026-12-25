// Demandes V15.1 : un test par point signalé (chacun aurait détecté le défaut).
//   BASE=http://127.0.0.1:3100/ node tests/demandes.test.mjs   (lancé par tests/run-all.mjs, --only=demandes)
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:3100/';
let pass = 0, fail = 0;
const ok = (c, msg, info = '') => { if (c) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg + (info ? '\n      ' + String(info).slice(0, 700) : '')); } };
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
const page = async (w, url, { consent = 'refused', h } = {}) => {
  const mob = w < 1024, p = await b.newPage();
  await p.setViewport({ width: w, height: h || (mob ? 812 : 900), deviceScaleFactor: 1, isMobile: mob, hasTouch: mob });
  await p.setRequestInterception(true);
  p.on('request', (r) => (/google|doubleclick|geopf/.test(r.url()) ? r.abort() : r.continue()));
  await p.evaluateOnNewDocument((c) => { try { localStorage.setItem('cookieConsent', c); } catch (e) { /* */ } }, consent);
  await p.goto(BASE + url, { waitUntil: 'networkidle0' });
  await p.evaluate(() => document.fonts.ready);
  return p;
};
console.log('\nDemandes V15.1');

// 1. Les 3 mentions (Gratuit · Sans engagement · Prix immédiat) tiennent dans leur carte, partout
for (const w of [375, 390]) for (const url of ['', 'blog/prix-demenagement-ce-qui-fait-varier.html', 'villes/demenagement-lyon.html', 'outils/checklist-demenagement.html']) {
  const p = await page(w, url);
  const r = await p.evaluate(() => [...document.querySelectorAll('.quick__ok')].filter((u) => u.offsetParent).flatMap((u) => {
    const box = u.closest('.pricecard, .ctaband__card, .final__card, .hero__form, .nf__form') || u.parentElement, br = box.getBoundingClientRect();
    return [...u.children].filter((li) => { const r = li.getBoundingClientRect(); return r.right > br.right + 0.5 || r.right > innerWidth || r.left < br.left - 0.5; }).map((li) => li.textContent.trim() + ' ' + Math.round(li.getBoundingClientRect().right) + '/' + Math.round(br.right));
  }));
  ok(!r.length, `1. ${url || 'accueil'} ${w} px : les 3 mentions tiennent dans leur carte`, r.join(' | '));
  await p.close();
}

// 2. « Combien ça coûte » mobile : départ aligné sur la marge de 20 px, rien à gauche
for (const w of [375, 390]) {
  const p = await page(w, '');
  await p.evaluate(() => document.querySelector('[data-ex]').scrollIntoView());
  await new Promise((r) => setTimeout(r, 400));
  const r = await p.evaluate(() => { const row = document.querySelector('[data-ex-offers]'), cards = [...row.children].map((c) => c.getBoundingClientRect());
    return { first: Math.round(Math.min(...cards.filter((c) => c.right > 0).map((c) => c.left))), sliver: cards.filter((c) => c.right > 0 && c.left < 19).length, best: row.querySelector('.offer--best').getBoundingClientRect().left | 0 }; });
  ok(r.first === 20 && r.sliver === 0 && r.best === 20, `2. combien ça coûte ${w} px : première carte à 20 px (la mieux placée), aucune tranche à gauche`, JSON.stringify(r));
  await p.close();
}

// 3. Logos : au chargement, le premier logo est entier, hors du fondu du bord (40 px)
for (const w of [375, 1440]) {
  const p = await page(w, '');
  const r = await p.evaluate(() => { const t = document.querySelector('.marquee__track'); t.style.animation = 'none'; const m = document.querySelector('.marquee').getBoundingClientRect(), i = document.querySelector('[data-partners] img');
    return { left: Math.round(i.getBoundingClientRect().left - m.left), ok: i.complete && i.naturalWidth > 0, alt: i.alt }; });
  ok(r.ok && r.left >= 40, `3. logos ${w} px : le premier logo (${r.alt}) démarre entier, hors du fondu`, JSON.stringify(r));
  await p.close();
}

// 4. Blog : grille strictement régulière, quel que soit le filtre ; 4 filtres sur une ligne en mobile
for (const w of [1440, 800, 375]) {
  const p = await page(w, 'blog.html');
  for (const cat of ['', 'Prix', 'Préparer', 'Villes']) {
    await p.evaluate((c) => document.querySelector(`[data-blog-filter] [data-cat="${c}"]`).click(), cat);
    const r = await p.evaluate(() => { const li = [...document.querySelectorAll('[data-blog-posts] .pgrid > li')].filter((x) => !x.hidden && x.offsetParent);
      const cols = new Set(li.map((x) => Math.round(x.getBoundingClientRect().left))).size, rows = new Set(li.map((x) => Math.round(x.getBoundingClientRect().top))).size;
      const fmt = li.map((x) => { const m = x.querySelector('img, .pcard__panel').getBoundingClientRect(), c = x.getBoundingClientRect(); return [Math.round(c.width), Math.abs(m.width / m.height - 16 / 9) < .03, Math.abs(m.top - c.top) < 1].join(); });
      return { n: li.length, cols, rows, fmt: new Set(fmt).size === 1 && fmt[0].endsWith('true,true'), cta: !!li.find((x) => x.querySelector('.pcard--cta')), feature: !!document.querySelector('.feature') }; });
    ok(r.n === r.cols * r.rows && r.fmt && r.cta && !r.feature, `4. blog ${w} px « ${cat || 'Tous'} » : ${r.cols} colonnes × ${r.rows} lignes pleines, cartes identiques (image 16:9 en haut), carte « Voir mon prix »`, JSON.stringify(r));
  }
  if (w === 375) { const r = await p.evaluate(() => { const t = [...document.querySelectorAll('[data-blog-filter] .pill')].map((x) => x.getBoundingClientRect()); return { rows: new Set(t.map((x) => Math.round(x.top))).size, right: Math.round(Math.max(...t.map((x) => x.right))) }; });
    ok(r.rows === 1 && r.right <= 355, '4. blog 375 px : les 4 filtres sur une ligne, dans la marge', JSON.stringify(r)); }
  const night = await p.evaluate(() => [...document.images].some((i) => /14091245|camion-nuit/.test(i.currentSrc)));
  ok(!night, `4. blog ${w} px : plus de photo du camion de nuit`);
  await p.close();
}

// 5. Formulaire : « ± 1 semaine » et « ± 1 mois » sur une ligne ; pas de grand vide avant le bouton
for (const w of [375, 390, 1440]) {
  const p = await page(w, '');
  await p.evaluate(() => document.querySelector('[data-quick-type="t2"]').click());
  await p.waitForFunction(() => window.MC_FORM && window.MC_FORM.isOpen());
  const gaps = [], hyph = [];
  for (let s = 0; s < 8; s++) {
    await p.evaluate((n) => MC_FORM.open(n), s); await new Promise((r) => setTimeout(r, 450));
    const r = await p.evaluate(() => { const scr = document.querySelector('.flow__screens'), cur = [...scr.children].find((x) => !x.hidden && x.offsetParent), foot = document.querySelector('.flow__foot').getBoundingClientRect(), body = document.querySelector('.flow__body');
      const last = [...cur.querySelectorAll('*')].filter((e) => e.offsetParent && e.getBoundingClientRect().height > 0).reduce((m, e) => Math.max(m, e.getBoundingClientRect().bottom), 0);
      const tiles = [...document.querySelectorAll('[name="flex"] + span')].filter((x) => x.offsetParent).map((x) => { const t = x.getBoundingClientRect(), lh = parseFloat(getComputedStyle(x).lineHeight) || parseFloat(getComputedStyle(x).fontSize) * 1.3; const tops = new Set(); const tw = document.createTreeWalker(x, NodeFilter.SHOW_TEXT); for (let n; (n = tw.nextNode());) { if (!n.textContent.trim()) continue; const rg = document.createRange(); rg.selectNodeContents(n); for (const q of rg.getClientRects()) if (q.width > 1) tops.add(Math.round(q.top + q.height / 2)); } return tops.size; });
      const t = cur.querySelector('.screen__title'); let hy = false; const twh = document.createTreeWalker(t, NodeFilter.SHOW_TEXT);
      for (let n; (n = twh.nextNode());) for (const m of n.textContent.matchAll(/[A-Za-zÀ-ÿ]-(?=[A-Za-zÀ-ÿ])/g)) { const r1 = document.createRange(); r1.setStart(n, m.index + 1); r1.setEnd(n, m.index + 2); const r2 = document.createRange(); r2.setStart(n, m.index + 2); r2.setEnd(n, m.index + 3); if (Math.round(r2.getClientRects()[0].top) > Math.round(r1.getClientRects()[0].top) + 2) hy = t.textContent; }
      return { gap: Math.round(foot.top - last), scrolls: body.scrollHeight > body.clientHeight + 1, tiles, hy }; });
    if (r.hy) hyph.push(r.hy);
    gaps.push(r.scrolls ? 0 : r.gap);
    if (s === 2) ok(r.tiles.length === 3 && r.tiles.every((n) => n === 1), `5. formulaire ${w} px étape 3 : « ± 1 semaine » et « ± 1 mois » sur une ligne`, JSON.stringify(r.tiles));
  }
  ok(!hyph.length, `5. formulaire ${w} px : aucun titre d'étape coupé après un trait d'union`, hyph.join(' | '));
  ok(gaps.every((g) => g <= 64), `5. formulaire ${w} px : le bouton suit le contenu sur les 8 étapes (vide ≤ 64 px)`, gaps.join(', '));
  await p.close();
}

// 6. Merci : 2 cartes « Préparez la suite » (checklist, calculateur) juste avant le pied de page
for (const w of [375, 1440]) {
  const p = await page(w, 'merci.html');
  const r = await p.evaluate(() => { const last = [...document.querySelectorAll('main > section')].pop(); return { h: ((last.querySelector('h2') || {}).textContent || '').replace(/\u00a0/g, ' '), links: [...last.querySelectorAll('.pcard')].map((a) => a.getAttribute('href').replace(/^.*\//, '')) }; });
  ok(r.h === 'Préparez la suite' && r.links.join() === 'checklist-demenagement,calcul-volume-demenagement', `6. merci ${w} px : termine par « Préparez la suite » (checklist, calculateur)`, JSON.stringify(r));
  await p.close();
}

// 7. 404 : titre, une phrase, les 4 boutons logement, puis « Revenir à l'accueil »
for (const w of [375, 1440]) {
  const p = await page(w, 'cette-page-n-existe-pas');
  const r = await p.evaluate(() => { const m = document.querySelector('main'), btn = [...m.querySelectorAll('[data-quick-type]')].filter((x) => x.offsetParent), home = [...m.querySelectorAll('a')].find((a) => /Revenir à l'accueil/.test(a.textContent));
    return { h1: m.querySelector('h1').textContent, ledes: m.querySelectorAll('.lede').length, btns: btn.map((x) => x.getAttribute('data-quick-type')).join(), after: !!home && btn.length > 0 && home.getBoundingClientRect().top > btn[btn.length - 1].getBoundingClientRect().bottom }; });
  ok(/^Cette\spage\sn.existe\spas/.test(r.h1) && r.ledes === 1 && r.btns === 'studio,t2,t3,maison' && r.after, `7. 404 ${w} px : titre, une phrase, 4 boutons logement, puis « Revenir à l'accueil »`, JSON.stringify(r));
  await p.close();
}

// Brief §3 : chaque section de l'accueil tient dans un écran (ordinateur 1440 × 900, téléphones 375 × 812 et 390 × 844)
for (const [w, h] of [[1440, 900], [375, 812], [390, 844]]) {
  const p = await page(w, '', { h });
  const r = await p.evaluate(() => { const head = innerWidth < 1024 ? 56 : 72; return [...document.querySelectorAll('main > section')].filter((s) => s.offsetParent && !(innerWidth < 1024 && s.querySelector('.vs'))).map((s) => [s.id || s.className.split(' ').pop(), Math.round(s.getBoundingClientRect().height)]).filter((x) => x[1] > innerHeight - head && !(innerWidth < 1024 && /section--fit|vs/.test(x[0]) && x[1] <= innerHeight + 120)); });
  ok(!r.length, `§3 accueil ${w} × ${h} : chaque section tient dans un écran (sauf « Ce que vous évitez » sur mobile : grand téléphone, V15.3)`, JSON.stringify(r));
  await p.close();
}

await b.close();
console.log(`\n${pass} ✓ · ${fail} ✗`);
process.exit(fail ? 1 : 0);
