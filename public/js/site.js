/* ==========================================================================
   Moveocompare — script commun à toutes les pages
   1. Mesure : consentement, GA4 (après accord uniquement), Google Ads
   2. Paramètres de campagne (utm_*, gclid) captés à l'arrivée
   3. En-tête et menu mobile
   4. Bandeau cookies
   5. Liens « Mon estimation » et barre d'action mobile
   6. Contenus pilotés par data/*.json (partenaires, chiffres, avis, entreprise)
   7. Exemples de prix
   ========================================================================== */
(function () {
  'use strict';

  var GA4_ID = 'G-2BC8LJBT5D';
  var ADS_ID = 'AW-18203640088';
  /* Libellé de conversion Google Ads (Outils > Conversions > Configuration du tag).
     Exemple : 'AbCdEfGhIjk'. Laisser vide pour envoyer vers l'ID seul. */
  var ADS_CONVERSION_LABEL = '';
  var CONSENT_KEY = 'cookieConsent';
  var ATTR_KEY = 'mc_attribution';
  var ATTR_TTL_DAYS = 90;

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function () { window.dataLayer.push(arguments); };
  }

  function store(type) {
    try { return window[type]; } catch (e) { return null; }
  }
  var ls = store('localStorage');
  var ss = store('sessionStorage');

  /* ── 1. Mesure ─────────────────────────────────────────────────────── */
  // Cookies déjà choisis : la barre fixe « Voir mon prix » peut s'afficher, les boutons des sections se masquent (mobile)
  var markConsent = function () { document.documentElement.classList.toggle('has-consent', !!consent()); };
  document.addEventListener('mc:consent', function () { markConsent(); });
  markConsent();
  function consent() {
    try { return ls ? ls.getItem(CONSENT_KEY) : null; } catch (e) { return null; }
  }

  /* Le script Google (GA4 + Google Ads) n'est chargé qu'après accord du visiteur.
     Mode consentement v2 : tout est refusé par défaut (balise dans <head>), puis accordé ici. */
  function loadGA() {
    if (window.__mcGaLoaded) return;
    window.__mcGaLoaded = true;
    window.gtag('js', new Date());
    window.gtag('config', GA4_ID);
    window.gtag('config', ADS_ID);
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA4_ID;
    document.head.appendChild(s);
  }

  function grant(accepted) {
    var v = accepted ? 'granted' : 'denied';
    window.gtag('consent', 'update', {
      ad_storage: v, ad_user_data: v, ad_personalization: v, analytics_storage: v
    });
    if (accepted) loadGA();
  }

  if (consent() === 'accepted') grant(true);

  var MC = window.MC = window.MC || {};

  /* Événement GA4 : envoyé uniquement si le visiteur a accepté. */
  MC.track = function (name, params) {
    if (consent() !== 'accepted') return;
    var p = params || {};
    p.send_to = GA4_ID;
    window.gtag('event', name, p);
  };

  /* Conversion Google Ads. Appelle done() une fois l'envoi terminé (ou après 1,2 s). */
  MC.conversion = function (done) {
    var called = false;
    var finish = function () { if (!called) { called = true; if (done) done(); } };
    try {
      window.gtag('event', 'conversion', {
        send_to: ADS_CONVERSION_LABEL ? ADS_ID + '/' + ADS_CONVERSION_LABEL : ADS_ID,
        value: 1.0,
        currency: 'EUR',
        event_callback: finish
      });
    } catch (e) { /* ignore */ }
    setTimeout(finish, 1200);
  };

  /* Conversion Google Ads et événement GA4 : au chargement de la page de remerciement,
     une seule fois par demande envoyée (le formulaire laisse une marque en session). */
  (function merciConversion() {
    if (!document.querySelector('[data-merci-title]')) return;
    var from = null;
    try { from = ss ? ss.getItem('mc_conv') : null; if (from) ss.removeItem('mc_conv'); } catch (e) { from = null; }
    if (!from) return;
    MC.track('lead_generated', { form_location: from, value: 1, currency: 'EUR' });
    MC.conversion();
  })();

  /* Origine de la visite (toutes les visites) : première page vue et site d'où vient le visiteur,
     gardées le temps de la session. Envoyées avec la demande de devis pour en déduire la source. */
  (function captureOrigin() {
    if (!ss) return;
    try {
      if (ss.getItem('mc_origin')) return;
      var ref = '';
      try { if (document.referrer && new URL(document.referrer).host !== location.host) ref = document.referrer.slice(0, 300); } catch (e) { ref = ''; }
      ss.setItem('mc_origin', JSON.stringify({ landing: location.pathname.slice(0, 200), referrer: ref }));
    } catch (e) { /* stockage bloqué */ }
  })();
  MC.getOrigin = function () {
    try { return JSON.parse((ss && ss.getItem('mc_origin')) || '{}'); } catch (e) { return {}; }
  };

  /* ── 2. Paramètres de campagne ─────────────────────────────────────── */
  (function captureAttribution() {
    var keys = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid'];
    var params;
    try { params = new URLSearchParams(window.location.search); } catch (e) { return; }
    var found = {};
    var any = false;
    keys.forEach(function (k) {
      var v = params.get(k);
      if (v) { found[k] = v.slice(0, 200); any = true; }
    });
    if (!any || !ls) return;
    found.landing = window.location.pathname;
    found.referrer = document.referrer ? document.referrer.slice(0, 300) : '';
    found.ts = Date.now();
    try { ls.setItem(ATTR_KEY, JSON.stringify(found)); } catch (e) { /* stockage plein ou bloqué */ }
  })();

  MC.getAttribution = function () {
    try {
      var raw = ls && ls.getItem(ATTR_KEY);
      if (!raw) return {};
      var data = JSON.parse(raw);
      if (!data.ts || Date.now() - data.ts > ATTR_TTL_DAYS * 864e5) {
        ls.removeItem(ATTR_KEY);
        return {};
      }
      return data;
    } catch (e) { return {}; }
  };

  MC.session = {
    set: function (k, v) { try { ss && ss.setItem(k, v); } catch (e) { /* ignore */ } },
    get: function (k) { try { return ss ? ss.getItem(k) : null; } catch (e) { return null; } },
    remove: function (k) { try { ss && ss.removeItem(k); } catch (e) { /* ignore */ } }
  };

  /* ── 3. En-tête et menu mobile ─────────────────────────────────────── */
  var header = document.querySelector('.site-header');
  if (header) {
    // Écrit seulement quand l'état change (rien à recalculer pendant le défilement)
    var scrolled = null, lastScroll = 0;
    var onScroll = function () { lastScroll = Date.now(); var s = window.scrollY > 4; if (s !== scrolled) { scrolled = s; header.classList.toggle('is-scrolled', s); } };
    window.MC_LAST_SCROLL = function () { return lastScroll; };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  var menuBtn = document.querySelector('[data-menu-toggle]');
  var menu = document.getElementById('mobile-menu');
  if (menuBtn && menu) {
    var panel = menu.querySelector('.mobile-menu__panel');
    var isOpen = function () { return menuBtn.getAttribute('aria-expanded') === 'true'; };
    var open = function () {
      menu.hidden = false;
      // laisse le navigateur appliquer display avant la transition
      requestAnimationFrame(function () { menu.classList.add('is-open'); });
      menuBtn.setAttribute('aria-expanded', 'true');
      menuBtn.setAttribute('aria-label', 'Fermer le menu');
      document.body.classList.add('is-locked');
      var first = menu.querySelector('a, button');
      if (first) first.focus({ preventScroll: true });
    };
    var close = function (returnFocus) {
      if (!isOpen()) return;
      menu.classList.remove('is-open');
      menuBtn.setAttribute('aria-expanded', 'false');
      menuBtn.setAttribute('aria-label', 'Ouvrir le menu');
      document.body.classList.remove('is-locked');
      setTimeout(function () { if (!isOpen()) menu.hidden = true; }, 220);
      if (returnFocus) menuBtn.focus({ preventScroll: true });
    };
    MC.closeMenu = close;

    menuBtn.addEventListener('click', function () { isOpen() ? close(true) : open(); });
    // Clic sur le fond (hors panneau)
    menu.addEventListener('click', function (e) { if (panel && !panel.contains(e.target)) close(true); });
    // Clic sur un lien du menu
    menu.querySelectorAll('a').forEach(function (a) { a.addEventListener('click', function () { close(false); }); });
    // Clic ailleurs sur la page (en-tête compris, hors bouton)
    document.addEventListener('pointerdown', function (e) {
      if (isOpen() && !menu.contains(e.target) && !menuBtn.contains(e.target)) close(false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && isOpen()) close(true);
    });
    // Passage en affichage bureau : on referme
    var mq = window.matchMedia('(min-width: 900px)');
    var onMq = function () { if (mq.matches) close(false); };
    if (mq.addEventListener) mq.addEventListener('change', onMq); else if (mq.addListener) mq.addListener(onMq);
  }

  /* ── 4. Bandeau cookies ────────────────────────────────────────────── */
  var banner = document.getElementById('cookie-banner');
  function showBanner() { if (banner) banner.hidden = false; }
  function hideBanner() { if (banner) banner.hidden = true; }
  if (banner) {
    if (!consent()) showBanner();
    banner.addEventListener('click', function (e) {
      var btn = e.target.closest('[data-consent]');
      if (!btn) return;
      var accepted = btn.getAttribute('data-consent') === 'accept';
      try { ls && ls.setItem(CONSENT_KEY, accepted ? 'accepted' : 'refused'); } catch (err) { /* ignore */ }
      grant(accepted);
      hideBanner();
      document.dispatchEvent(new CustomEvent('mc:consent'));
    });
  }
  document.querySelectorAll('[data-cookie-settings]').forEach(function (b) {
    b.addEventListener('click', function () {
      showBanner();
      var first = banner && banner.querySelector('button');
      if (first) first.focus();
    });
  });

  /* ── 5. Liens « Mon estimation » et barre d'action mobile ──────────── */
  function formTarget() { // #estimation s'il est affiché, sinon le premier formulaire visible (cartes masquées sur mobile)
    var t = document.getElementById('estimation');
    if (t && t.offsetParent) return t;
    var m = Array.prototype.filter.call(document.querySelectorAll('[data-lead-form]'), function (x) { return x.offsetParent; })[0];
    return m ? (m.closest('.pricecard, .ctaband__card') || m) : t;
  }
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* Bandeau des partenaires : défilement en pause dès qu'il sort de l'écran */
  var marquee = document.querySelector('.marquee');
  if (marquee && 'IntersectionObserver' in window) {
    new IntersectionObserver(function (en) { marquee.classList.toggle('is-off', !en[0].isIntersecting); }).observe(marquee);
  }

  document.addEventListener('click', function (e) {
    var link = e.target.closest('[data-goto-form]');
    if (!link) return;
    var target = formTarget();
    if (!target) return; // pas de formulaire sur cette page : le lien href suit son cours
    e.preventDefault();
    if (MC.closeMenu) MC.closeMenu(false);
    var st = window.MC_FORM && window.MC_FORM.state;
    if (st && st.screen > 1 && !st.sent) { window.MC_FORM.open(st.screen); return; }
    var top = target.getBoundingClientRect().top + window.scrollY - (header ? header.offsetHeight : 0) - 16;
    window.scrollTo({ top: Math.max(0, top), behavior: reduceMotion ? 'auto' : 'smooth' });
    document.dispatchEvent(new CustomEvent('mc:focus-form'));
  });

  /* Barre mobile : apparaît quand le formulaire du haut n'est plus visible (défilé au-dessus),
     disparaît dès que le formulaire final arrive à l'écran (et au-delà), pendant le parcours
     et au-dessus du pied de page. */
  var sticky = document.querySelector('[data-sticky-cta]');
  var mounts = document.querySelectorAll('[data-lead-form]');
  var hero = document.querySelector('[data-hero]');
  var firstForm = mounts[0] || hero;
  var lastForm = mounts.length > 1 ? mounts[mounts.length - 1] : null;
  if (sticky && firstForm && 'IntersectionObserver' in window) {
    var pastFirst = false, nearLast = false, flowOpen = false, footerVisible = false, exGo = false;
    var update = function () {
      // Pas avant le choix des cookies : le bandeau occupe déjà le bas de l'écran
      var show = pastFirst && !nearLast && !flowOpen && !footerVisible && !exGo && !!consent();
      sticky.classList.toggle('is-visible', show);
      sticky.setAttribute('aria-hidden', show ? 'false' : 'true');
      sticky.querySelectorAll('a, button').forEach(function (el) { el.tabIndex = show ? 0 : -1; });
    };
    new IntersectionObserver(function (en) {
      pastFirst = !en[0].isIntersecting && en[0].boundingClientRect.top < 0;
      update();
    }).observe(firstForm);
    if (lastForm) new IntersectionObserver(function (en) {
      nearLast = en[0].isIntersecting || en[0].boundingClientRect.top < 0;
      update();
    }).observe(lastForm);
    var foot = document.querySelector('[data-footer]');
    if (foot) new IntersectionObserver(function (en) { footerVisible = en[0].isIntersecting; update(); }).observe(foot);
    // « Combien ça coûte » : son bouton préremplit le formulaire avec l'exemple choisi ; tant qu'il est
    // à l'écran, la barre fixe s'efface (un seul « Voir mon prix » à la fois). Le bouton est redessiné
    // à chaque changement d'exemple : on observe le nouveau.
    var exBox = document.querySelector('[data-ex]');
    if (exBox) {
      var exIO = new IntersectionObserver(function (en) { exGo = en[en.length - 1].isIntersecting; update(); });
      var watchGo = function () { var b = exBox.querySelector('.ex__go'); exIO.disconnect(); if (b) exIO.observe(b); else { exGo = false; update(); } };
      new MutationObserver(watchGo).observe(exBox, { childList: true });
      watchGo();
    }
    document.addEventListener('mc:flow', function (e) { flowOpen = !!(e.detail && e.detail.open); update(); });
    document.addEventListener('mc:consent', update);
    document.addEventListener('mc:form-started', function () {
      var label = sticky.querySelector('[data-sticky-label]');
      if (label) label.textContent = 'Reprendre ma demande';
    });
    update();
  }

  /* Comment ça marche : 3 étapes et un téléphone. Une étape toutes les 3 s ; un clic (étape
     ou onglet 1 · 2 · 3) choisit l'étape et le cycle repart d'elle. Pause seulement quand la
     section n'est pas visible. Mouvement réduit : aucun passage automatique. */
  var story = document.querySelector('[data-story]');
  if (story) {
    var screens = story.querySelectorAll('[data-ps]'), steps = story.querySelectorAll('[data-story-step]'), tabs = story.querySelectorAll('[data-story-tab]');
    var current = 1, sTimer = null, sSeen = false;
    var setStep = function (n) {
      current = n;
      screens.forEach(function (el) { el.classList.toggle('is-active', +el.getAttribute('data-ps') === n); });
      steps.forEach(function (el) {
        var on = +el.getAttribute('data-story-step') === n;
        el.classList.toggle('is-active', on);
        var b = el.querySelector('[data-story-go]');
        if (on) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });
      tabs.forEach(function (el) { el.setAttribute('aria-selected', String(+el.getAttribute('data-story-tab') === n)); });
    };
    var cycle = function () {
      clearInterval(sTimer); sTimer = null;
      if (reduceMotion || !sSeen || document.hidden) return;
      sTimer = setInterval(function () { setStep(current % 3 + 1); }, 3000);
    };
    var pick = function (n) { setStep(n); cycle(); };
    steps.forEach(function (el) { el.addEventListener('click', function () { pick(+el.getAttribute('data-story-step')); }); });
    tabs.forEach(function (el) { el.addEventListener('click', function () { pick(+el.getAttribute('data-story-tab')); }); });
    story.addEventListener('keydown', function (e) {
      var t = e.target.closest('[data-story-tab]');
      if (!t || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      var n = (current + (e.key === 'ArrowRight' ? 0 : 1)) % 3 + 1;
      pick(n); story.querySelector('[data-story-tab="' + n + '"]').focus();
    });
    document.addEventListener('visibilitychange', cycle);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { sSeen = en[0].isIntersecting; cycle(); }, { threshold: .35 }).observe(story);
  }

  /* Hero : carrousel d'offres illustratives, en boucle, sans arrêt. Le point actif devient une
     pilule qui se remplit (4 s, 8 s en mouvement réduit) ; à la fin du remplissage, carte suivante.
     En pause seulement pendant un glissement au doigt et quand l'onglet est caché. */
  var deck = document.querySelector('[data-deck]');
  if (deck) {
    var dCards = Array.prototype.slice.call(deck.querySelectorAll('[data-deck-card]'));
    var dDots = deck.querySelectorAll('[data-deck-dot]');
    var dN = dCards.length, dCur = 0, dSwipe = false, dBusy = null;
    var dPaint = function () {
      dCards.forEach(function (c, i) { c.setAttribute('aria-hidden', i === dCur ? 'false' : 'true'); });
      dDots.forEach(function (d, i) { if (i === dCur) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
    };
    var dRun = function () {
      var bar = dDots[dCur].querySelector('.deck__fill');
      deck.querySelectorAll('.deck__fill.is-run').forEach(function (x) { x.classList.remove('is-run'); });
      // Relance de l'animation sans recalcul de mise en page : deux images plus tard
      requestAnimationFrame(function () { requestAnimationFrame(function () { bar.classList.add('is-run'); }); });
    };
    // En pause seulement pendant un glissement au doigt et quand l'onglet est caché
    var dVisible = true;
    var dPauseState = function () { deck.classList.toggle('is-paused', dSwipe || document.hidden || !dVisible); };
    // Glissement : la carte sortante part d'un côté, l'entrante arrive de l'autre (boucle sans retour visible)
    var dGo = function (to, dir) {
      to = (to + dN) % dN;
      if (to === dCur) return;
      var out = dCards[dCur], inn = dCards[to];
      dCards.forEach(function (c) { if (c !== out && c !== inn) c.className = c.className.replace(/ ?is-(out|in)-(left|right)/g, ''); });
      inn.classList.remove('is-current', 'is-out-left', 'is-out-right');
      inn.classList.add(dir > 0 ? 'is-in-right' : 'is-in-left');
      out.classList.remove('is-current');
      out.classList.add(dir > 0 ? 'is-out-left' : 'is-out-right');
      // La carte entrante part de sa position de départ à l'image suivante (pas de mise en page forcée)
      requestAnimationFrame(function () { requestAnimationFrame(function () {
        inn.classList.remove('is-in-right', 'is-in-left');
        inn.classList.add('is-current');
      }); });
      clearTimeout(dBusy);
      dBusy = setTimeout(function () { out.classList.remove('is-out-left', 'is-out-right'); }, 650);
      dCur = to; dPaint(); dRun();
    };
    dCards[0].classList.add('is-current');
    dPaint();
    // Démarre à l'approche (sur mobile, le carrousel est sous le formulaire)
    var dStart = function () { if (deck.classList.contains('is-live')) return; deck.classList.add('is-live'); dRun(); dPauseState(); };
    // Changement de carte jamais en plein défilement : on attend que le doigt s'arrête (150 ms)
    var dNext = function () { var t = window.MC_LAST_SCROLL ? Date.now() - window.MC_LAST_SCROLL() : 1e9; if (t < 150) setTimeout(dNext, 150 - t); else dGo(dCur + 1, 1); };
    deck.addEventListener('animationend', function (e) { if (e.target.classList.contains('deck__fill') && e.target.classList.contains('is-run')) dNext(); });
    // Glissement du doigt vers la gauche ou la droite (pause le temps du geste)
    var dX = null, dY = null;
    var view = deck.querySelector('.deck__cards');
    view.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse') return;
      dSwipe = true; dPauseState(); dX = e.clientX; dY = e.clientY;
    });
    var dRelease = function (e) {
      if (dX != null && e && e.type === 'pointerup') {
        var dx = e.clientX - dX, dy = e.clientY - dY;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) dGo(dCur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
      }
      dX = null;
      if (dSwipe) { dSwipe = false; dPauseState(); }
    };
    view.addEventListener('pointerup', dRelease);
    view.addEventListener('pointercancel', dRelease);
    dDots.forEach(function (d, i) { d.addEventListener('click', function () { dGo(i, i > dCur ? 1 : -1); }); });
    document.addEventListener('visibilitychange', dPauseState);
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { if (en[0].isIntersecting) dStart(); }, { rootMargin: '200px 0px' }).observe(deck);
      // En pause hors de l'écran : aucune animation ni changement de carte qu'on ne voit pas
      new IntersectionObserver(function (en) { dVisible = en[0].isIntersecting; dPauseState(); }).observe(deck);
    } else dStart();
  }

  /* Ce que vous évitez (mobile) : un téléphone, interrupteur Seul / Avec Moveocompare.
     Bascule une seule fois toute seule quand la section est visible, sauf si l'on a déjà touché l'interrupteur. */
  var vs = document.querySelector('[data-vs]');
  if (vs) {
    var vsOpts = vs.querySelectorAll('[data-vs-set]');
    var vsTouched = false;
    var vsSet = function (mode) {
      vs.setAttribute('data-mode', mode);
      vsOpts.forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-vs-set') === mode)); });
    };
    vsSet('alone');
    vsOpts.forEach(function (b) { b.addEventListener('click', function () { vsTouched = true; vsSet(b.getAttribute('data-vs-set')); }); });
    if ('IntersectionObserver' in window) {
      var vsNarrow = window.matchMedia('(max-width: 859px)');
      var vsIO = new IntersectionObserver(function (en) {
        if (!en[0].isIntersecting || !vsNarrow.matches) return;
        vsIO.disconnect();
        setTimeout(function () { if (!vsTouched) vsSet('with'); }, 2200);
      }, { threshold: .5 });
      vsIO.observe(vs);
    }
  }

  /* FAQ : un thème à la fois (onglets au clavier : flèches, Début, Fin) */
  document.querySelectorAll('[data-faq-tabs]').forEach(function (box) {
    var tabs = Array.prototype.slice.call(box.querySelectorAll('[role="tab"]'));
    var select = function (t, focus) {
      tabs.forEach(function (x) {
        var on = x === t;
        x.setAttribute('aria-selected', String(on));
        x.tabIndex = on ? 0 : -1;
        document.getElementById(x.getAttribute('aria-controls')).classList.toggle('is-active', on);
      });
      if (focus) t.focus();
    };
    tabs.forEach(function (t, i) {
      t.addEventListener('click', function () { select(t); });
      t.addEventListener('keydown', function (e) {
        var j = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
        if (j == null) return;
        e.preventDefault();
        select(tabs[(j + tabs.length) % tabs.length], true);
      });
    });
  });

  /* Année du pied de page */
  document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = String(new Date().getFullYear()); });

  /* ── 6. Contenus pilotés par les fichiers data/*.json ─────────────── */
  var selfScript = document.currentScript || document.querySelector('script[src*="js/site.js"]');
  var ROOT = selfScript ? new URL('../', selfScript.src) : new URL('./', window.location.href);
  var url = function (p) { return new URL(p, ROOT).href; };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var filled = function (s) { return typeof s === 'string' && s.trim() !== ''; };
  var cache = {};
  function getJSON(name) {
    if (!cache[name]) {
      cache[name] = fetch(url('data/' + name + '.json')).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    }
    return cache[name];
  }
  // Un avis s'affiche seulement s'il est complet : prénom, texte, note de 1 à 5, trajet (date facultative)
  var isDate = function (d) { return /^\d{4}-\d{2}-\d{2}$/.test(d || '') && !isNaN(new Date(d + 'T12:00:00')); };
  function validReviews(data) {
    return (data.avis || []).filter(function (a) {
      var n = Number(a && a.note);
      // Date facultative : affichée si elle est connue (AAAA-MM-JJ), sinon omise ; une date mal écrite écarte l'avis
      return a && filled(a.prenom) && filled(a.texte) && filled(a.trajet) && (!filled(a.date) || isDate(a.date)) && n >= 1 && n <= 5 && n === Math.round(n);
    });
  }

  // Chiffres : sous le bandeau partenaires. Une valeur vide n'est pas affichée ; moins de 2 valeurs, la ligne est masquée.
  // La note n'apparaît qu'avec son nombre d'avis et le lien vers la page publique.
  var statsEl = document.querySelector('[data-stats]');
  if (statsEl) {
    getJSON('stats').then(function (data) {
      var list = (data.stats || []).filter(function (s) {
        if (!s || !filled(s.valeur) || !filled(s.libelle)) return false;
        return s.id !== 'note' || (filled(s.nbAvis) && /^https:\/\//.test(s.lien || ''));
      });
      if (list.length < 2) return;
      statsEl.innerHTML = list.map(function (s) {
        // Libellé court sur mobile (une seule ligne), complet sur ordinateur
        var lab = (filled(s.libelleCourt) && s.libelle.indexOf(s.libelleCourt) === 0 ? esc(s.libelleCourt) + '<span class="m-hide">' + esc(s.libelle.slice(s.libelleCourt.length)) + '</span>' : esc(s.libelle)) + (s.id === 'note' ? ' sur ' + esc(s.nbAvis) + ' avis' : '');
        var link = s.id === 'note' ? '<a class="stats__link" href="' + esc(s.lien) + '" target="_blank" rel="noopener">Voir les avis</a>' : '';
        return '<li><strong>' + esc((s.valeur + (s.suffixe || '')).replace(/ /g, '\u00a0')) + '</strong><span>' + lab + '</span>' + link + '</li>';
      }).join('');
      statsEl.closest('[data-stats-wrap]').hidden = false;
    }).catch(function () {});
  }

  // Avis : 3 côte à côte (mobile : défilement), seulement à partir de 3 avis complets.
  // Pas de note globale, pas de nombre d'avis, pas de données structurées de note.
  var reviewsSection = document.querySelector('[data-reviews]');
  if (reviewsSection) {
    getJSON('avis').then(function (data) {
      var list = validReviews(data).sort(function (a, b) { return (b.date || '') > (a.date || '') ? 1 : (b.date || '') < (a.date || '') ? -1 : 0; });
      if (list.length < 3) return;
      var dateFr = function (d) { try { return new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' }); } catch (e) { return d; } };
      // On retire les guillemets déjà présents dans le texte pour ne jamais les doubler
      var bare = function (t) { return t.trim().replace(/^[«"“\s ]+/, '').replace(/[»"”\s ]+$/, ''); };
      // Typographie française, texte inchangé : espace insécable entre un nombre et son unité, et avant ! ? : ;
      var fr = function (t) { return t.replace(/(\d) (?=(?:h|€|%|km|m³|min|minutes?|ans?|devis|offres|enfants)(?![\wÀ-ÿ])|€)/g, '$1 ').replace(/ ([!?:;])/g, ' $1'); };
      var star = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/></svg>';
      reviewsSection.querySelector('[data-quotes]').innerHTML = list.map(function (a) {
        var n = Number(a.note), stars = '';
        for (var i = 1; i <= 5; i++) stars += '<span class="' + (i <= n ? 'is-on' : '') + '">' + star + '</span>';
        var route = esc(a.trajet) + (filled(a.logement) ? ', ' + esc(a.logement) : '');
        var ini = String(a.prenom).trim().split(/\s+/).map(function (w) { return w.charAt(0); }).join('').slice(0, 2).toUpperCase();
        return '<figure class="quote">' +
          '<p class="quote__stars" role="img" aria-label="Note : ' + n + ' sur 5">' + stars + '</p>' +
          '<blockquote><p>' + esc(fr(bare(a.texte))) + '</p></blockquote>' +
          '<figcaption><span class="quote__avatar" aria-hidden="true">' + esc(ini) + '</span><span class="quote__who"><strong>' + esc(a.prenom) + '</strong><span>' + route + '</span>' + (filled(a.date) ? '<time datetime="' + esc(a.date) + '">' + dateFr(a.date) + '</time>' : '') + '</span></figcaption></figure>';
      }).join('');
      var src = reviewsSection.querySelector('[data-reviews-src]');
      if (filled(data.mention)) src.textContent = data.mention;
      // Note publique renseignée (stats.json, avec son lien) : « Voir tous les avis » à la place de la mention
      getJSON('stats').then(function (st) {
        var n = (st.stats || []).filter(function (x) { return x && x.id === 'note' && filled(x.valeur) && filled(x.nbAvis) && /^https:\/\//.test(x.lien || ''); })[0];
        if (n) src.innerHTML = '<a class="text-link" href="' + esc(n.lien) + '" target="_blank" rel="noopener">Voir tous les avis</a>';
      }).catch(function () {});
      var more = reviewsSection.querySelector('[data-reviews-link]');
      if (more && filled(data.lienLaisserAvis)) { more.href = data.lienLaisserAvis; more.parentNode.hidden = false; }
      reviewsSection.hidden = false;
      // Mobile : un avis long est coupé à 7 lignes ; toucher la carte l'affiche en entier
      var qTrack = reviewsSection.querySelector('[data-quotes]');
      Array.prototype.forEach.call(qTrack.querySelectorAll('.quote'), function (q) {
        var t = q.querySelector('blockquote p');
        if (t && t.scrollHeight > t.clientHeight + 2) { q.classList.add('is-clamped'); q.setAttribute('tabindex', '0'); q.setAttribute('aria-expanded', 'false'); }
      });
      var qToggle = function (e) { var q = e.target.closest('.quote.is-clamped'); if (!q) return; if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return; if (e.type === 'keydown') e.preventDefault(); var o = q.classList.toggle('is-open'); q.setAttribute('aria-expanded', o ? 'true' : 'false'); };
      qTrack.addEventListener('click', qToggle); qTrack.addEventListener('keydown', qToggle);
      // Mobile : points de pagination sous le défilement horizontal
      var track = reviewsSection.querySelector('[data-quotes]'), dots = reviewsSection.querySelector('[data-quotes-dots]');
      if (dots) {
        dots.innerHTML = list.map(function (_, i) { return '<button type="button" aria-label="Avis ' + (i + 1) + ' sur ' + list.length + '"' + (i ? '' : ' aria-current="true"') + '></button>'; }).join('');
        var cards = track.children, btns = dots.children;
        var current = function () { var best = 0, d = Infinity, x = track.getBoundingClientRect().left; for (var i = 0; i < cards.length; i++) { var g = Math.abs(cards[i].getBoundingClientRect().left - x); if (g < d) { d = g; best = i; } } return best; };
        var sync = function () { var c = current(); for (var i = 0; i < btns.length; i++) { if (i === c) btns[i].setAttribute('aria-current', 'true'); else btns[i].removeAttribute('aria-current'); } };
        if ('IntersectionObserver' in window) {
          var seen = [];
          var qIO = new IntersectionObserver(function (en) {
            en.forEach(function (e) { seen[Array.prototype.indexOf.call(cards, e.target)] = e.intersectionRatio; });
            var best = 0; for (var k = 1; k < cards.length; k++) if ((seen[k] || 0) > (seen[best] || 0)) best = k;
            for (var j = 0; j < btns.length; j++) { if (j === best) btns[j].setAttribute('aria-current', 'true'); else btns[j].removeAttribute('aria-current'); }
          }, { root: track, threshold: [0, .25, .5, .75, 1] });
          Array.prototype.forEach.call(cards, function (c) { qIO.observe(c); });
        } else track.addEventListener('scroll', function () { window.requestAnimationFrame(sync); }, { passive: true });
        Array.prototype.forEach.call(btns, function (b, i) { b.addEventListener('click', function () { track.scrollTo({ left: cards[i].offsetLeft - track.offsetLeft - parseFloat(getComputedStyle(track).paddingLeft || 0), behavior: 'smooth' }); }); });
      }
    }).catch(function () {});
  }

  // Grilles de cartes : jamais une carte seule sur la dernière ligne (même règle que tools/build.mjs)
  // Grille à compléter (blog) : cartes toutes identiques ; on affiche « Voir mon prix » puis, si besoin, les outils pour remplir la dernière ligne
  var fillMq = window.matchMedia ? [window.matchMedia('(min-width: 1024px)'), window.matchMedia('(min-width: 640px)')] : null;
  function fillGrid(grid) {
    var items = Array.prototype.filter.call(grid.children, function (li) { return !li.hasAttribute('data-fill'); });
    var n = items.filter(function (li) { return !li.hidden; }).length;
    var c = fillMq ? (fillMq[0].matches ? 3 : fillMq[1].matches ? 2 : 1) : 3, k = 1;
    while ((n + k) % c) k++;
    Array.prototype.forEach.call(grid.querySelectorAll('[data-fill]'), function (li) { li.hidden = +li.getAttribute('data-fill') >= k; });
  }
  var fillGrids = document.querySelectorAll('[data-fill-grid]');
  Array.prototype.forEach.call(fillGrids, fillGrid);
  if (fillMq) fillMq.forEach(function (m) { if (m.addEventListener) m.addEventListener('change', function () { Array.prototype.forEach.call(fillGrids, fillGrid); }); });
  function layoutGrid(grid) {
    if (!grid) return;
    if (grid.hasAttribute('data-fill-grid')) { fillGrid(grid); return; }
    var vis = Array.prototype.filter.call(grid.children, function (li) { return !li.hidden; }), n = vis.length;
    var r = n % 3;
    grid.setAttribute('data-cols', '3');
    Array.prototype.forEach.call(grid.children, function (li) { li.classList.remove('wide-2', 'wide-3'); });
    if (n > 1 && r) { vis[0].classList.add('wide-3'); if (r === 1) vis[n - 1].classList.add('wide-3'); }
    if (n % 2 === 1 && n > 1) vis[n - 1].classList.add('wide-2');
  }

  // Pied de page : sections repliables sur mobile, toujours ouvertes sur ordinateur
  var fcols = document.querySelectorAll('[data-fcol]');
  if (fcols.length && window.matchMedia) {
    var fmq = window.matchMedia('(max-width: 1023.98px)');
    var fset = function () { Array.prototype.forEach.call(fcols, function (d) { d.open = !fmq.matches; }); };
    if (fmq.addEventListener) fmq.addEventListener('change', fset);
    Array.prototype.forEach.call(fcols, function (d) { d.querySelector('summary').addEventListener('click', function (e) { if (!fmq.matches) e.preventDefault(); }); });
  }

  // Blog : filtre par catégorie (Tous · Prix · Préparer · Villes) ; sans JS, tout reste affiché
  var blogFilter = document.querySelector('[data-blog-filter]');
  if (blogFilter) {
    var posts = document.querySelectorAll('[data-blog-posts] [data-cat]'), empty = document.querySelector('[data-blog-empty]');
    blogFilter.addEventListener('click', function (e) {
      var b = e.target.closest('button[data-cat]');
      if (!b) return;
      var cat = b.getAttribute('data-cat'), shown = 0;
      Array.prototype.forEach.call(blogFilter.querySelectorAll('button'), function (x) { x.setAttribute('aria-pressed', String(x === b)); });
      Array.prototype.forEach.call(posts, function (el) { var on = !cat || el.getAttribute('data-cat') === cat; el.hidden = !on; if (on) shown++; });
      if (empty) empty.hidden = shown > 0;
      layoutGrid(document.querySelector('[data-blog-posts] .pgrid'));
    });
  }

  // Identité légale (pied de page) et section « Qui est derrière »
  var legalEl = document.querySelector('[data-legal-identity]');
  var founderEl = document.querySelector('[data-founder]');
  if (legalEl || founderEl) {
    getJSON('entreprise').then(function (e) {
      if (legalEl && !legalEl.innerHTML.trim()) { // rempli au rendu de la page : rien à faire
        var parts = [];
        if (filled(e.raisonSociale)) parts.push('Moveocompare est un service édité par ' + esc(e.raisonSociale) + (filled(e.formeJuridique) ? ' (' + esc(e.formeJuridique) + ')' : ''));
        if (filled(e.siret)) parts.push('SIRET ' + esc(e.siret));
        if (filled(e.adresse)) parts.push(esc(e.adresse));
        var html = parts.length ? '<p>' + parts.join(' · ') + '.</p>' : '';
        var m = e.mediateur || {};
        if (filled(m.nom)) html += '<p>Médiateur de la consommation : ' + (filled(m.url) ? '<a href="' + esc(m.url) + '" target="_blank" rel="noopener noreferrer">' + esc(m.nom) + '</a>' : esc(m.nom)) + '.</p>';
        if (html) { legalEl.innerHTML = html; legalEl.hidden = false; }
      }
      var f = e.fondateur || {};
      var lines = (f.texte || []).filter(filled);
      if (founderEl && filled(f.prenom) && lines.length) {
        var photo = founderEl.querySelector('[data-founder-photo]');
        if (filled(f.photo)) { photo.innerHTML = '<img src="' + esc(url(f.photo)) + '" alt="' + esc(f.prenom) + '" width="560" height="700" loading="lazy" decoding="async">'; }
        else { photo.hidden = true; founderEl.classList.add('founder--solo'); }
        founderEl.querySelector('[data-founder-name]').textContent = f.prenom;
        founderEl.querySelector('[data-founder-role]').textContent = [f.role, f.ville].filter(filled).join(', ');
        founderEl.querySelector('[data-founder-text]').innerHTML = lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('');
        founderEl.hidden = false;
        var fb = document.querySelector('[data-founder-fallback]');
        if (fb) fb.hidden = true;
      }
      // Bloc par défaut : photo (carrée, arrondie) et prénom, chacun seulement s'il est renseigné
      var av = document.querySelector('[data-founder-avatar]'), sig = document.querySelector('[data-founder-sig]');
      if (av && filled(f.photo)) {
        av.innerHTML = '<img src="' + esc(url(f.photo)) + '" alt="' + esc(filled(f.prenom) ? f.prenom : 'Le fondateur de Moveocompare') + '" width="280" height="280" loading="lazy" decoding="async">';
        av.hidden = false;
      }
      if (sig && filled(f.prenom)) { sig.textContent = f.prenom + (filled(f.role) ? ', ' + f.role.charAt(0).toLowerCase() + f.role.slice(1) : ''); sig.hidden = false; }
    }).catch(function () {});
  }

  /* ── 7. Tableau des prix : chaque ligne préremplit le formulaire ───── */
  function parsePlace(s) {
    var p = String(s || '').split('|');
    return { label: p[0], city: p[0], cp: p[3] || '', lat: parseFloat(p[1]), lon: parseFloat(p[2]) };
  }
  function initPrices() {
    var P = window.MC_PRICING;
    document.querySelectorAll('[data-example]').forEach(function (row) {
      var dep = parsePlace(row.getAttribute('data-dep'));
      var arr = parsePlace(row.getAttribute('data-arr'));
      var type = row.getAttribute('data-type');
      if (P) {
        // Recalcul en direct : les montants suivent toujours js/tarifs.js
        var est = P.estimate({ dep: dep, arr: arr, type: type, volume: P.autoVolume(type, 'normal'), etage: 0, mois: 3, services: [] });
        var out = row.querySelector('[data-example-price]');
        if (out && !est.surMesure) out.textContent = P.num(est.bas) + '\u00a0à\u00a0' + P.euros(est.haut);
      }
      var go = function () {
        if (!window.MC_FORM) return;
        MC.track('example_click', { route: dep.city + ' - ' + arr.city });
        window.MC_FORM.prefill({ dep: dep, arr: arr, type: type });
      };
      row.querySelector('button').addEventListener('click', go);
      row.addEventListener('click', function (e) { if (!e.target.closest('button, a')) go(); });
    });
  }
  // Après les autres scripts différés (tarifs.js, lead-form.js)
  if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded', initPrices); else initPrices();
})();
