// Tests visuels automatiques : toutes les pages en 375, 390 et 1440 px.
// Rien ne déborde, rien n'est coupé (sauf carrousels voulus), bords alignés sur la grille
// (20 px sur mobile, conteneur de 1200 px sur ordinateur), aucun tiret long, aucun titre
// terminé par un mot seul, aucune fourchette de prix coupée sur deux lignes, aucun texte à remplir.
//   BASE=http://127.0.0.1:3100/ node tests/visual.test.mjs   (lancé par tests/run-all.mjs)
import puppeteer from 'puppeteer-core';
import { allPages } from '../lib/site/routes.mjs';

const BASE = process.env.BASE || 'http://127.0.0.1:3100/';
const ONLY = process.env.ONLY;
let pass = 0, fail = 0;
const ok = (c, msg, info = '') => { if (c) { pass++; } else { fail++; console.log('  ✗ ' + msg + (info ? '\n      ' + String(info).slice(0, 600) : '')); } };
const PAGES = [...allPages(process.cwd()), 'cette-page-n-existe-pas'].filter((r) => !ONLY || r.includes(ONLY));
const b = await puppeteer.launch({ executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', headless: 'new' });
console.log(`\nTests visuels : ${PAGES.length} pages × 375, 390, 1440 px`);
for (const rel of PAGES) for (const w of [375, 390, 1440]) {
  const mob = w < 1024;
  const p = await b.newPage();
  await p.setViewport({ width: w, height: mob ? 812 : 900, deviceScaleFactor: 1, isMobile: mob, hasTouch: mob });
  await p.setRequestInterception(true);
  p.on('request', (r) => (/google|doubleclick|geopf/.test(r.url()) ? r.abort() : r.continue()));
  await p.evaluateOnNewDocument(() => { try { localStorage.setItem('cookieConsent', 'refused'); } catch (e) { /* */ } });
  await p.goto(BASE + rel, { waitUntil: 'networkidle0' });
  await p.evaluate(() => document.fonts.ready);
  const r = await p.evaluate((mob) => {
    const out = { hyph: [], cut: [], edge: [], dash: [], widow: [], split: [], fill: [], over: document.documentElement.scrollWidth - innerWidth };
    const CAROUSEL = '.marquee, .quotes, .ex__offers, .pgrid--row, .faqx__tabs, .ex__tabs, .phone, .deck__view, .deck, .story__tabs, .sticky-cta, .vbar, .cookie, .flow, .mobile-menu';
    const BOX = '.card, .pcard, .citycard, .route-card, .pricecard, .toolcard, .callout, .table-wrap, .quote, .offer, .dcard, .room, .ctaband__card, .final__card, .status__aside, .status__recap, .vtotal, .summary, .toc--top, .acc, .ds-frame, .ds-sw, .feature, .stats, .chips, .pills, .quick, .ex__bar, .callbox, .phase, .task, .next, .vs, .founder__main, .ds-row, .ds-space, .estimate, .plan-date, .progress, .notice, .hub-jump, .breadcrumb, .article-meta, .trust__inner, .steps3, .story, .footer__grid, .faqx__aside';
    const vis = (e) => { const s = getComputedStyle(e); return e.offsetParent !== null && s.visibility !== 'hidden' && +s.opacity > 0.01; };
    const nm = (e) => e.tagName.toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/)[0] : '') + ' « ' + (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40) + ' »';
    const cont = document.querySelector('main .container') || document.querySelector('.container');
    const cs = getComputedStyle(cont), cr = cont.getBoundingClientRect();
    const L0 = Math.round(cr.left + parseFloat(cs.paddingLeft)), R0 = Math.round(cr.right - parseFloat(cs.paddingRight));
    document.querySelectorAll('main *, footer *').forEach((e) => {
      if (!vis(e) || e.closest(CAROUSEL)) return;
      const rc = e.getBoundingClientRect(); if (rc.width < 2 || rc.height < 2) return;
      if (rc.right > innerWidth + 0.5 || rc.left < -0.5) out.cut.push(nm(e) + ` ${Math.round(rc.left)}→${Math.round(rc.right)}`);
    });
    // Chaque texte, ligne par ligne, tient dans chaque boîte qui le contient (carte, fond, bordure, overflow coupé) et dans l'écran.
    // Seul un conteneur à défilement voulu (overflow auto / scroll : carrousels) arrête la remontée.
    out.box = [];
    const boxy = (a, st) => /hidden|clip/.test(st.overflowX) || (st.backgroundColor !== 'rgba(0, 0, 0, 0)' && st.backgroundColor !== 'transparent') || parseFloat(st.borderLeftWidth) > 0 || parseFloat(st.borderRightWidth) > 0;
    const tw0 = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n; (n = tw0.nextNode());) {
      const el = n.parentElement; if (!el || !n.textContent.trim() || el.closest('script, style, noscript, .marquee, [aria-hidden="true"] .marquee') || !vis(el)) continue;
      const rg = document.createRange(); rg.selectNodeContents(n);
      const rs = [...rg.getClientRects()].filter((x) => x.width > 0.5 && x.height > 0.5); if (!rs.length) continue;
      let bad = null;
      for (let a = el; a && a !== document.body && !bad; a = a.parentElement) {
        const st = getComputedStyle(a), ar = a.getBoundingClientRect();
        if (ar.width <= 2 || st.clipPath !== 'none' || st.clip !== 'auto') { bad = 'skip'; break; } // texte masqué pour l'accessibilité
        if (/auto|scroll/.test(st.overflowX)) break;
        if (st.position === 'fixed' && a !== el && !boxy(a, st)) break;
        if (!boxy(a, st)) continue;
        for (const x of rs) if (x.right > ar.right + 1 || x.left < ar.left - 1) { bad = nm(el) + ` ${Math.round(x.left)}→${Math.round(x.right)} hors de ${nm(a).split(' « ')[0]} ${Math.round(ar.left)}→${Math.round(ar.right)}`; break; }
      }
      if (!bad && !el.closest(CAROUSEL)) for (const x of rs) if (x.right > innerWidth + 0.5 || x.left < -0.5) { bad = nm(el) + ` ${Math.round(x.left)}→${Math.round(x.right)} hors écran`; break; }
      if (bad && bad !== 'skip') out.box.push(bad);
    }
    // Bords : texte hors boîte aligné sur la marge du conteneur (gauche), jamais au-delà (droite)
    document.querySelectorAll('main h1, main h2, main h3, main p, main ul, main ol, main .btn, main .kicker, main table, main figure, main .lead-mount').forEach((e) => {
      if (!vis(e) || e.closest(CAROUSEL) || e.parentElement.closest(BOX)) return;
      if (e.closest('.ptop--solo .ptop__text, .layout__body, .layout__toc, .layout__side, .tool__grid, .ptop__media, .hero__visual, .hero__form, .ctaband__grid > div:last-child, .final__grid > div:last-child, .faqx__main, .founder, .shead, .section__head, .vs__col, .story__stage, .ex__go, .vs__cta, .section__cta')) {
        // dans une colonne de gabarit : bord gauche ≥ marge, droit ≤ marge
        const rc = e.getBoundingClientRect();
        if (Math.round(rc.left) < L0 - 1 || Math.round(rc.right) > R0 + 1) out.edge.push(nm(e) + ` ${Math.round(rc.left)}/${L0}`);
        return;
      }
      const rc = e.getBoundingClientRect();
      if (getComputedStyle(e).textAlign === 'center' || e.closest('[style*="text-align:center"]')) return;
      if (Math.abs(Math.round(rc.left) - L0) > 1) out.edge.push(nm(e) + ` ${Math.round(rc.left)}/${L0}`);
    });
    // Texte visible
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const lineOf = (node, i, j) => { const rg = document.createRange(); rg.setStart(node, i); rg.setEnd(node, j); return [...rg.getClientRects()].filter((x) => x.width > 0); };
    for (let n; (n = walker.nextNode());) {
      const el = n.parentElement; if (!el || el.closest('script, style, noscript') || !vis(el)) continue;
      const t = n.textContent;
      if (/[–—]/.test(t)) out.dash.push(t.trim().slice(0, 60));
      if (/\[[A-ZÀ-Ü]|À REMPLIR|À COMPLÉTER/.test(t)) out.fill.push(t.trim().slice(0, 60));
      for (const m of t.matchAll(/\d[\d\u00a0\u202f ]*(?:\u00a0| )à(?:\u00a0| )\d[\d\u00a0\u202f ]*(?:\u00a0| )?€/g)) {
        const rs = lineOf(n, m.index, m.index + m[0].length); const tops = new Set(rs.map((x) => Math.round(x.top)));
        if (tops.size > 1 && !el.closest(CAROUSEL)) out.split.push(m[0]);
      }
    }
    // Titres : jamais un mot seul sur la dernière ligne
    document.querySelectorAll('main h1, main h2, main h3, main h4, footer h2').forEach((h) => {
      if (!vis(h)) return;
      // Jamais de retour à la ligne juste après un trait d'union (« souhaitez- / vous »)
      const twh = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
      for (let n; (n = twh.nextNode());) for (const m of n.textContent.matchAll(/[0-9A-Za-zÀ-ÿ]-(?=[0-9A-Za-zÀ-ÿ])/g)) {
        const a = lineOf(n, m.index + 1, m.index + 2), b = lineOf(n, m.index + 2, m.index + 3);
        if (a.length && b.length && Math.round(b[0].top) > Math.round(a[0].top) + 2) out.hyph.push(h.textContent.trim().replace(/\s+/g, ' ').slice(0, 70));
      }
      const words = []; const tw = document.createTreeWalker(h, NodeFilter.SHOW_TEXT);
      for (let n; (n = tw.nextNode());) { if (!vis(n.parentElement)) continue; for (const m of n.textContent.matchAll(/[^\s\u00a0]+/g)) { const rs = lineOf(n, m.index, m.index + m[0].length); if (rs.length) words.push([m[0], Math.round(rs[rs.length - 1].top)]); } }
      const lines = [...new Set(words.map((x) => x[1]))].sort((a, b) => a - b);
      if (lines.length > 1) { const last = words.filter((x) => x[1] === lines[lines.length - 1]).filter((x) => !/^[?!:;.,»)]+$/.test(x[0])); if (last.length === 1) out.widow.push(h.textContent.trim().replace(/\s+/g, ' ').slice(0, 70)); }
    });
    return out;
  }, mob);
  const tag = `${rel || 'accueil'} ${w}`;
  ok(r.over <= 0, `${tag} : rien ne déborde`, r.over);
  ok(!r.cut.length, `${tag} : aucun élément coupé`, r.cut.slice(0, 6).join(' | '));
  ok(!r.box.length, `${tag} : chaque texte tient dans sa carte et dans l'écran`, r.box.slice(0, 6).join(' | '));
  ok(!r.edge.length, `${tag} : bords alignés sur la grille`, r.edge.slice(0, 6).join(' | '));
  ok(!r.dash.length, `${tag} : aucun tiret long`, r.dash.slice(0, 4).join(' | '));
  ok(!r.hyph.length, `${tag} : aucun titre coupé juste après un trait d'union`, r.hyph.slice(0, 4).join(' | '));
  ok(!r.widow.length, `${tag} : aucun titre terminé par un mot seul`, r.widow.slice(0, 4).join(' | '));
  ok(!r.split.length, `${tag} : aucune fourchette de prix sur deux lignes`, r.split.slice(0, 4).join(' | '));
  ok(!r.fill.length, `${tag} : aucun texte à remplir`, r.fill.join(' | '));
  await p.close();
}
await b.close();
console.log(`\n${pass} ✓ · ${fail} ✗`);
process.exit(fail ? 1 : 0);
