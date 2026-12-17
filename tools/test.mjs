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
    const acc = [...document.querySelectorAll('.faq2 details')];
    const logos = [...document.querySelectorAll('.logos img, [data-partners] img')];
    return {
      sectionIds: [...document.querySelectorAll('main section[id]')].map((s) => s.id),
      faqCount: acc.length, faqOpen: acc.filter((d) => d.open).length, firstOpen: acc[0] && acc[0].open,
      faqNames: new Set(acc.map((d) => d.getAttribute('name'))).size,
      themes: [...document.querySelectorAll('.faq2__theme')].map((t) => t.textContent.trim()),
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
      summaryH: acc.map((d) => Math.round(d.querySelector('summary').getBoundingClientRect().height)),
    };
  });
  const dup = r.sectionIds.filter((x, i) => r.sectionIds.indexOf(x) !== i);
  ok(dup.length === 0, 'aucune section en double', dup.join(','));
  ok(r.faqCount === 9 && r.faqNames === 1 && r.faqOpen === 1 && r.firstOpen, 'FAQ : 9 questions, exclusives, la 1re ouverte', JSON.stringify(r));
  ok(r.themes.join('|') === 'Le prix|Vos données|Après la demande', 'FAQ : 3 thèmes', r.themes.join('|'));
  ok(Math.min(...r.summaryH) >= 64, 'FAQ : cibles ≥ 64 px', r.summaryH.join(','));
  ok(r.schemaQ === 9 && r.schemaMatches, 'schéma FAQPage : 9 questions, identiques à la page');
  ok(!r.exampleInSchema, 'exemples absents du schema.org');
  ok(r.exTabs === 4 && r.exTrips === 4 && r.offers === 3 && r.best === 1, 'exemples : 4 onglets, 4 trajets, 3 offres dont 1 mise en avant', JSON.stringify({ t: r.exTabs, tr: r.exTrips, o: r.offers, b: r.best }));
  ok(r.labels >= 2, 'mention « Exemple illustratif » sur la section et la comparaison');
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
  const order = await p.evaluate(() => { const l = document.querySelector('.faq2__list').getBoundingClientRect().top, c = document.querySelector('.helpcard').getBoundingClientRect().top; return c > l; });
  ok(order, 'mobile : carte d\'appel sous les questions');
  await p.close();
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
