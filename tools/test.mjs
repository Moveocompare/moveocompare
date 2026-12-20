// Tests de parcours V4. Lancer le serveur local d'abord :
//   python3 -m http.server 8765 --bind 127.0.0.1   (à la racine du site)
//   node tools/test.mjs
// Google et Web3Forms sont interceptés : aucune demande réelle n'est envoyée.
import puppeteer from 'puppeteer-core';

const BASE = process.env.BASE || 'http://127.0.0.1:8765/';
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PAGES = ['index.html', '404.html', 'merci.html', 'blog.html', 'cgu.html', 'cookies.html', 'mentions-legales.html', 'politique-confidentialite.html',
  'villes/demenagement-paris.html', 'villes/demenagement-lyon.html', 'villes/demenagement-marseille.html', 'villes/demenagement-bordeaux.html',
  'villes/demenagement-toulouse.html', 'villes/demenagement-nice.html', 'blog/combien-coute-demenagement.html', 'blog/demenagement-paris-guide-complet.html'];

let pass = 0, fail = 0;
const ok = (cond, label, extra = '') => { if (cond) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ ' + label + (extra ? '  → ' + extra : '')); } };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await puppeteer.launch({ executablePath: CHROME, headless: 'new' });
const sent = [];
async function page(w = 390, mob = true) {
  const p = await browser.newPage();
  await p.setViewport({ width: w, height: mob ? 844 : 900, isMobile: mob, hasTouch: mob, deviceScaleFactor: 1 });
  await p.setRequestInterception(true);
  p.on('request', (r) => {
    const u = r.url();
    if (u.includes('web3forms')) {
      const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*', 'Access-Control-Allow-Methods': 'POST, OPTIONS' };
      if (r.method() === 'OPTIONS') return r.respond({ status: 204, headers: cors, body: '' });
      sent.push(r.postData() || '');
      return r.respond({ status: 200, headers: cors, contentType: 'application/json', body: '{"success":true}' });
    }
    if (/google|doubleclick|gstatic/.test(u)) return r.abort();
    r.continue();
  });
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  p.errors = errors;
  await p.evaluateOnNewDocument(() => { try { localStorage.clear(); localStorage.setItem('cookieConsent', 'refused'); } catch (e) {} });
  return p;
}

/* 1. Toutes les pages : pas d'erreur JS, pas de débordement, nouveau logo, une seule fois chaque bloc */
console.log('\nPages (390 et 1440 px)');
for (const url of PAGES) for (const [w, mob] of [[390, true], [1440, false]]) {
  const p = await page(w, mob);
  await p.goto(BASE + url, { waitUntil: 'networkidle0' });
  const r = await p.evaluate(() => ({
    over: document.documentElement.scrollWidth - window.innerWidth,
    headers: document.querySelectorAll('header.header, .header').length,
    footers: document.querySelectorAll('[data-footer]').length,
    logo: document.querySelectorAll('.logo .logo__o').length,
    oldLogo: document.querySelectorAll('.brand__icon, .brand__name').length,
    h1: document.querySelectorAll('h1').length,
    ids: (() => { const s = {}; let d = 0; document.querySelectorAll('[id]').forEach((e) => { if (s[e.id]) d++; s[e.id] = 1; }); return d; })(),
  }));
  ok(r.over <= 0 && r.footers === 1 && r.logo >= 2 && r.oldLogo === 0 && r.h1 === 1 && r.ids === 0 && p.errors.length === 0,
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
    const logos = [...document.querySelectorAll('.logos img, [data-partners] img')];
    return {
      sectionIds: [...document.querySelectorAll('main section[id]')].map((s) => s.id),
      faqCount: acc.length, faqOpen: acc.filter((d) => d.open).length, firstOpen: acc[0] && acc[0].open,
      faqNames: new Set(acc.map((d) => d.getAttribute('name'))).size,
      panels: [...document.querySelectorAll('.faqx__panel')].map((pn) => ({ vis: !!pn.offsetParent, n: pn.querySelectorAll('details').length, first: pn.querySelector('details').open })),
      themes: [...document.querySelectorAll('.faqx__tab')].map((t) => t.textContent.trim()),
      schemaQ: faq ? faq.mainEntity.length : 0,
      schemaMatches: faq ? faq.mainEntity.every((q) => acc.some((d) => d.querySelector('summary').textContent.replace(/\s+/g, ' ').includes(q.name.replace(/\s+/g, ' ').slice(0, 12)))) : false,
      exampleInSchema: /Orvalis|Quaicourt|Navelle|Aubriel|Tramontis|Malle|Porteurs|Ferrand/.test(flat),
      exTabs: document.querySelectorAll('.ex__tab').length, exTrips: document.querySelectorAll('.ex__trip').length,
      offers: document.querySelectorAll('.offer').length, best: document.querySelectorAll('.offer--best .offer__badge').length,
      labels: document.querySelectorAll('.ex__illus').length,
      ctaLabel: [...document.querySelectorAll('main .btn--primary, main .btn--dark')].map((b) => b.textContent.trim()),
      logos: logos.map((i) => ({ f: getComputedStyle(i).filter, h: Math.round(i.getBoundingClientRect().height), ok: i.complete && i.naturalWidth > 0 })),
      story: document.querySelectorAll('[data-ps]').length,
      btnHeights: [...document.querySelectorAll('.btn--lg')].filter((b) => b.offsetParent).map((b) => Math.round(b.getBoundingClientRect().height)),
      summaryH: acc.filter((d) => d.offsetParent).map((d) => Math.round(d.querySelector('summary').getBoundingClientRect().height)),
      titleSize: parseFloat(getComputedStyle(document.querySelector('.faqx__title')).fontSize),
      faqWidth: Math.round(document.querySelector('.faqx').getBoundingClientRect().width),
      darkCard: !!document.querySelector('.helpcard'),
      band: (() => { const b = document.querySelector('.faqx .helpband'); return b ? { txt: b.textContent.replace(/\s+/g, ' ').trim(), tel: b.querySelector('a.btn').getAttribute('href') } : null; })(),
      deck: (() => { const d = document.querySelector('[data-deck]'); return { cards: d.querySelectorAll('.dcard').length, best: d.querySelectorAll('.dcard--best .dcard__badge').length, tag: d.querySelector('.deck__tag').textContent, dots: d.querySelectorAll('[data-deck-dot]').length, text: d.textContent }; })(),
    };
  });
  const dup = r.sectionIds.filter((x, i) => r.sectionIds.indexOf(x) !== i);
  ok(dup.length === 0, 'aucune section en double', dup.join(','));
  ok(r.faqCount === 16 && r.panels.length === 4 && r.panels.every((x) => x.n === 4 && x.first) && r.panels.filter((x) => x.vis).length === 1 && r.panels[0].vis && r.faqNames === 4,
    'FAQ : 16 questions, 4 par thème, un seul thème affiché, 1re question ouverte', JSON.stringify(r.panels));
  ok(Math.round(r.titleSize) === 40 && r.faqWidth <= 760 && !r.darkCard, 'FAQ : titre 40 px, colonne ≤ 760 px, plus de carte sombre', `${r.titleSize} ${r.faqWidth}`);
  ok(r.band && r.band.txt.includes('Pas trouvé votre réponse ? Appelez-nous au 01 89 62 92 42') && r.band.tel === 'tel:+33189629242', 'FAQ : bande d\'appel avec bouton tel:', JSON.stringify(r.band));
  ok(r.deck.cards === 5 && r.deck.best === 1 && r.deck.dots === 5 && r.deck.tag.trim() === 'Exemples illustratifs', 'hero : 5 offres, 1 mise en avant, 5 points, étiquette', JSON.stringify({ ...r.deck, text: '' }));
  ok(!/il y a|reçu|minutes? ago|en ce moment|personnes/i.test(r.deck.text), 'hero : aucune fausse activité (horodatage, « reçu », compteur)');
  ok(['Paris → Lyon', 'Lille → Nantes', 'Marseille → Bordeaux', 'Toulouse → Montpellier', 'Rennes → Paris'].every((t) => r.deck.text.includes(t)), 'hero : les 5 trajets demandés');
  ok(r.themes.join('|') === 'Le prix|Le déménagement|Vos données|Après la demande', 'FAQ : 4 thèmes', r.themes.join('|'));
  ok(Math.min(...r.summaryH) >= 64, 'FAQ : cibles ≥ 64 px', r.summaryH.join(','));
  ok(r.schemaQ === 16 && r.schemaMatches, 'schéma FAQPage : 9 questions, identiques à la page');
  ok(!r.exampleInSchema, 'exemples absents du schema.org');
  ok(r.exTabs === 4 && r.exTrips === 4 && r.offers === 3 && r.best === 1, 'exemples : 4 onglets, 4 trajets, 3 offres dont 1 mise en avant', JSON.stringify({ t: r.exTabs, tr: r.exTrips, o: r.offers, b: r.best }));
  ok(r.labels === 1, 'une seule mention « Exemple illustratif », sous le titre', String(r.labels));
  ok(r.logos.length > 0 && r.logos.every((l) => l.ok && (l.f === 'none' || !/grayscale/.test(l.f))), 'logos partenaires chargés et en couleur', JSON.stringify(r.logos));
  ok(r.story === 3, 'téléphone : 3 écrans');
  ok(r.btnHeights.length > 0 && Math.min(...r.btnHeights) >= 56, 'boutons principaux ≥ 56 px', r.btnHeights.join(','));

  // Exemples : changement d'onglet, prix dans la fourchette
  for (let ti = 0; ti < 4; ti++) {
    await p.evaluate((ti) => document.querySelectorAll('.ex__tab')[ti].click(), ti); await wait(80);
    for (let i = 0; i < 4; i++) {
      await p.evaluate((i) => document.querySelectorAll('.ex__trip')[i].click(), i); await wait(40);
      const v = await p.evaluate(() => {
        const n = (s) => parseInt(s.replace(/[^\d]/g, ''), 10);
        const range = document.querySelector('.ex__trip[aria-pressed="true"]').textContent.match(/([\d\s  ]+)€\s*–\s*([\d\s  ]+)€/);
        const prices = [...document.querySelectorAll('.offer__price')].map((e) => n(e.textContent));
        return { lo: range ? n(range[1]) : 0, hi: range ? n(range[2]) : 0, prices, type: document.querySelector('.ex__tab[aria-selected="true"]').textContent };
      });
      ok(v.prices.length === 3 && v.prices.every((x) => x >= v.lo && x <= v.hi) && v.prices[0] < v.prices[1] && v.prices[1] < v.prices[2],
        `prix ${v.type} trajet ${i + 1} dans la fourchette ${v.lo}–${v.hi}`, v.prices.join(','));
    }
  }

  // Carrousel du hero : 5 s par carte, glissement gauche, boucle sans retour en arrière
  const cur = () => p.evaluate(() => document.querySelector('.dcard.is-current').getAttribute('data-deck-card'));
  const deckH = () => p.evaluate(() => Math.round(document.querySelector('.deck').getBoundingClientRect().height));
  await p.evaluate(() => window.scrollTo(0, 0));
  const hs = [await deckH()];
  await p.click('[data-deck-dot="1"]'); await p.mouse.move(5, 5); // repart de zéro, souris hors du carrousel
  const c0 = await cur(); await wait(4500); const c1 = await cur(); await wait(1000); const c2 = await cur(); hs.push(await deckH());
  ok(c0 === '1' && c1 === '1' && c2 === '2', 'hero : une carte toutes les 5 s', `${c0} ${c1} ${c2}`);
  const bar = await p.evaluate(() => { const s = getComputedStyle(document.querySelector('.deck__progress span')); return [s.animationName, s.animationDuration]; });
  ok(bar.join() === 'deck-fill,5s', 'hero : barre de progression de 5 s', bar.join());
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
  await p.hover('.deck__cards'); const h0 = await cur(); await wait(5600); const h1 = await cur();
  const paused = await p.evaluate(() => getComputedStyle(document.querySelector('.deck__progress span')).animationPlayState);
  ok(h0 === h1 && paused === 'paused', 'hero : pause au survol', `${h0} → ${h1} ${paused}`);
  await p.mouse.move(5, 5);
  const ov = await p.evaluate(() => { const a = document.querySelector('.deck').getBoundingClientRect(), b = document.querySelector('.hero__main').getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; });
  ok(!ov, 'hero : le carrousel ne chevauche pas le formulaire');
  // Avant / après : chaque ligne face à son équivalent
  const al = await p.evaluate(() => {
    const L = [...document.querySelectorAll('.vs__col--alone .vs__list li')], R = [...document.querySelectorAll('.vs__col--with .vs__list li')];
    const ph = [...document.querySelectorAll('.vs .phone')].map((x) => x.getBoundingClientRect());
    return { lines: L.map((l, i) => Math.abs(l.getBoundingClientRect().top - R[i].getBoundingClientRect().top)), phones: ph.length === 2 ? [Math.abs(ph[0].top - ph[1].top), Math.abs(ph[0].height - ph[1].height)] : null,
      log: document.querySelector('.cl').textContent.replace(/[\s\u00a0\u202f]+/g, ' '), notif: document.querySelector('.lk__notif').textContent.replace(/[\s\u00a0\u202f]+/g, ' ') };
  });
  ok(al.lines.length === 3 && Math.max(...al.lines) <= 1 && al.phones && Math.max(...al.phones) <= 1, 'avant/après : téléphones et lignes alignés face à face', JSON.stringify({ ...al, log: '', notif: '' }));
  ok(['Appel manqué', 'Messagerie', 'Rappeler demain ?', 'Devis : sur place uniquement'].every((t) => al.log.includes(t)) && !/\d{1,2}[:h]\d{2}/.test(al.log), 'avant/après : journal d\'appels illustratif, sans heure ni nom');
  ok(/Votre estimation est prête.*930 € à 1 070 €.*3 déménageurs vont vous rappeler/.test(al.notif), 'avant/après : notification « Votre estimation est prête »', al.notif);
  // Combien ça coûte : tient dans un écran 1440 × 900 (sous l'en-tête fixe), 2 colonnes 35 / 65
  const fit = await p.evaluate(() => { const h = (s) => document.querySelector(s).getBoundingClientRect(); return { prix: Math.round(h('#prix').height), header: Math.round(h('.site-header').height), side: Math.round(h('.ex__side').width), main: Math.round(h('.ex__compare').width), goIn: h('.ex__go').left >= h('.ex__compare').left }; });
  ok(fit.prix + fit.header <= 900 && fit.side / (fit.side + fit.main) > .3 && fit.side / (fit.side + fit.main) < .4 && fit.goIn, 'prix : section entière dans 1440 × 900, colonnes 35 / 65, bouton à droite', JSON.stringify(fit));
  await p.evaluate(() => document.querySelector('#prix').scrollIntoView());
  await p.click('.ex__trip[data-ex-trip="2"]'); await wait(60);
  const anim = await p.evaluate(() => getComputedStyle(document.querySelector('.offer')).animationName);
  ok(anim === 'ex-in', 'prix : changement de trajet animé (fondu et glissement)', anim);
  const vsBtn = await p.evaluate(() => { const b = document.querySelector('.vs__cta .btn'); return b && b.classList.contains('btn--primary') && b.textContent.trim().startsWith('Estimer mon déménagement'); });
  ok(vsBtn, 'avant/après : bouton orange « Estimer mon déménagement »');
  // FAQ au clavier : flèches, Fin, Début
  await p.focus('#faq-tab-1'); await p.keyboard.press('ArrowRight');
  const k1 = await p.evaluate(() => [document.activeElement.id, document.querySelector('#faq-panel-2').offsetParent !== null, document.querySelector('#faq-panel-1').offsetParent === null]);
  await p.keyboard.press('End'); const k2 = await p.evaluate(() => document.activeElement.id);
  await p.keyboard.press('ArrowRight'); const k3 = await p.evaluate(() => document.activeElement.id);
  ok(k1.join() === 'faq-tab-2,true,true' && k2 === 'faq-tab-4' && k3 === 'faq-tab-1', 'FAQ : onglets au clavier', `${k1} ${k2} ${k3}`);

  // Scrollytelling ordinateur : l'écran du téléphone suit l'étape au centre
  const seen = [];
  for (const n of [1, 2, 3]) {
    await p.evaluate((n) => { const el = document.querySelector(`[data-story-step="${n}"]`); const r = el.getBoundingClientRect(); window.scrollTo(0, window.scrollY + r.top + r.height / 2 - innerHeight / 2); }, n);
    await wait(500);
    seen.push(await p.evaluate(() => { const a = document.querySelector('[data-ps].is-active'); return a ? +a.getAttribute('data-ps') : 0; }));
  }
  ok(seen.join() === '1,2,3', 'ordinateur : le téléphone change d\'écran au défilement', seen.join());
  const sticky = await p.evaluate(() => getComputedStyle(document.querySelector('.story__stage')).position);
  ok(sticky === 'sticky', 'ordinateur : téléphone fixe (sticky)', sticky);
  await p.close();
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
  await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await wait(400);
  ok(!(await vis()), 'barre fixe cachée au-dessus du pied de page');
  await p.evaluate(() => document.querySelector('#faq').scrollIntoView());
  await p.tap('#faq-tab-3'); await wait(150);
  const tp = await p.evaluate(() => [document.querySelector('#faq-tab-3').getAttribute('aria-selected'), !!document.querySelector('#faq-panel-3').offsetParent, getComputedStyle(document.querySelector('.faqx__tabs')).overflowX]);
  ok(tp.join() === 'true,true,auto', 'mobile : onglets FAQ au toucher, défilants', tp.join());
  const mo = await p.evaluate(() => { const a = document.querySelector('.vs__col--alone').getBoundingClientRect().top, w = document.querySelector('.vs__col--with').getBoundingClientRect().top; const d = document.querySelector('.deck').getBoundingClientRect(), f = document.querySelector('[data-lead-form]').getBoundingClientRect(); return [w > a, d.top >= f.bottom]; });
  ok(mo[0], 'mobile : « Avec Moveocompare » en second');
  ok(mo[1], 'mobile : carrousel sous le formulaire');
  const pills = await p.evaluate(() => { const t = document.querySelector('.ex__trips'); return [getComputedStyle(t).overflowX, t.scrollWidth > t.clientWidth, Math.round(t.getBoundingClientRect().height)]; });
  ok(pills[0] === 'auto' && pills[1] && pills[2] < 140, 'mobile : trajets en pastilles défilantes', pills.join());
  const fade = await p.evaluate(() => { const t = document.querySelector('.faqx__tabs'); t.scrollLeft = 0; t.dispatchEvent(new Event('scroll')); const a = getComputedStyle(t).maskImage || getComputedStyle(t).webkitMaskImage; t.scrollLeft = t.scrollWidth; t.dispatchEvent(new Event('scroll')); const b = getComputedStyle(t).maskImage || getComputedStyle(t).webkitMaskImage; return [a, b]; });
  ok(/gradient/.test(fade[0]) && fade[1] === 'none', 'mobile : fondu à droite des onglets FAQ, retiré en fin de défilement', fade.join(' | '));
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
    vsVisible: [...document.querySelectorAll('.vs li')].every((li) => getComputedStyle(li).opacity === '1'),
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
  for (const c of ['paris', 'lyon', 'marseille', 'bordeaux', 'toulouse', 'nice']) {
    await q.goto(`${BASE}villes/demenagement-${c}.html`, { waitUntil: 'networkidle0' });
    const f = await q.evaluate(() => {
      const ld = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent)).flatMap((x) => x['@graph'] || [x]).find((x) => x['@type'] === 'FAQPage');
      const d = [...document.querySelectorAll('.faqx--plain details')];
      return { n: d.length, open: d.filter((x) => x.open).length, first: d[0] && d[0].open, tabs: document.querySelectorAll('.faqx--plain [role=tab]').length, band: !!document.querySelector('.faqx--plain .helpband'), schema: ld ? ld.mainEntity.length : 0, old: document.querySelectorAll('.faq-col').length };
    });
    ok(f.n >= 3 && f.n < 5 && f.open === 1 && f.first && f.tabs === 0 && f.band && f.schema === f.n && f.old === 0, `ville ${c} : FAQ en cartes, sans onglets, bande d'appel`, JSON.stringify(f));
  }
  await q.close();
}

/* 4. Parcours complet : exemple → formulaire prérempli → envoi → merci */
console.log('\nParcours complet');
{
  const p = await page(390, true);
  await p.goto(BASE, { waitUntil: 'networkidle0' });
  await p.click('.ex__tab[data-ex-type="t3"]'); await wait(80);
  await p.click('.ex__trip[data-ex-trip="2"]'); await wait(80);
  const route = await p.$eval('.ex__trip[aria-pressed="true"] .ex__route', (e) => e.textContent);
  await p.click('[data-ex-go]');
  await p.waitForFunction(() => window.MC_FORM && window.MC_FORM.isOpen(), { timeout: 5000 });
  const st = await p.evaluate(() => ({ dep: MC_FORM.state.dep && MC_FORM.state.dep.label, arr: MC_FORM.state.arr && MC_FORM.state.arr.label, type: MC_FORM.state.type }));
  ok(route.includes(st.dep) && route.includes(st.arr) && st.type === 't3', 'formulaire prérempli avec le trajet et le logement', `${route} / ${JSON.stringify(st)}`);
  const next = () => p.evaluate(() => document.querySelector('[data-flow-next]').click());
  const cur = () => p.evaluate(() => document.querySelector('.flow__panel').getAttribute('data-current'));
  const d = new Date(Date.now() + 40 * 864e5).toISOString().slice(0, 10);
  await p.evaluate((d) => { const i = document.querySelector('#flow input[name="date"]'); i.value = d; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); }, d);
  const counts = [];
  for (let k = 0; k < 8; k++) {
    const c = await cur();
    counts.push(c + ': ' + await p.$eval('[data-flow-count]', (e) => e.textContent));
    if (c === 'contact') break;
    await next();
    await p.waitForFunction((c) => document.querySelector('.flow__panel').getAttribute('data-current') !== c, { timeout: 6000 }).catch(() => {});
  }
  console.log('    ' + counts.join('\n    '));
  ok(counts.some((c) => c.startsWith('estimation') && c.includes('Encore 1 minute')), '« Encore 1 minute » à l\'avant-dernière étape');
  ok(counts.filter((c) => c.includes('Encore')).length === 1, '« Encore 1 minute » une seule fois');
  const flowSticky = await p.evaluate(() => document.querySelector('[data-sticky-cta]').classList.contains('is-visible'));
  ok(!flowSticky, 'barre fixe cachée pendant le formulaire');
  await p.type('#flow input[name="prenom"]', 'Test');
  await p.type('#flow input[name="telephone"]', '0612345678');
  await p.type('#flow input[name="email"]', 'test@exemple.fr');
  await p.click('#mf-consent');
  await Promise.all([p.waitForNavigation({ timeout: 10000 }).catch(() => {}), next()]);
  if (!p.url().includes('merci')) console.log('    contact :', await p.evaluate(() => [...document.querySelectorAll('#flow .field__error, [data-submit-error]')].map((e) => e.textContent).filter(Boolean).join(' | ')));
  ok(p.url().includes('merci.html'), 'arrivée sur merci.html', p.url());
  const body = sent.join('\n');
  ok(sent.length === 1 && /T3|t3/.test(body) && body.includes(st.dep), 'demande interceptée (non envoyée) avec le bon contenu', body.slice(0, 200));
  ok(p.errors.length === 0, 'aucune erreur JavaScript', p.errors.join('; '));
  await p.close();
}

await browser.close();
console.log(`\n${pass} réussis, ${fail} échoués`);
process.exit(fail ? 1 : 0);
