/* ==========================================================================
   Moveocompare — script commun à toutes les pages
   1. Mesure : consentement, GA4 (après accord uniquement), Google Ads
   2. Paramètres de campagne (utm_*, gclid) captés à l'arrivée
   3. En-tête et menu mobile
   4. Bandeau cookies
   5. Liens « Mon estimation » et barre d'action mobile
   6. Contenus pilotés par data/*.json (partenaires, chiffres, avis, entreprise)
   7. Exemples de prix  8. Apparition au défilement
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
  function consent() {
    try { return ls ? ls.getItem(CONSENT_KEY) : null; } catch (e) { return null; }
  }

  function loadGA() {
    if (window.__mcGaLoaded) return;
    window.__mcGaLoaded = true;
    var s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GA4_ID;
    document.head.appendChild(s);
    window.gtag('config', GA4_ID);
  }

  function grant(accepted) {
    var v = accepted ? 'granted' : 'denied';
    window.gtag('consent', 'update', {
      ad_storage: v, ad_user_data: v, ad_personalization: v, analytics_storage: v
    });
    if (accepted) loadGA();
  }

  if (consent() === 'accepted') loadGA();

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
    var onScroll = function () { header.classList.toggle('is-scrolled', window.scrollY > 4); };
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
  function formTarget() { return document.getElementById('estimation'); }
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  document.addEventListener('click', function (e) {
    var link = e.target.closest('[data-goto-form]');
    if (!link) return;
    var target = formTarget();
    if (!target) return; // pas de formulaire sur cette page : le lien href suit son cours
    e.preventDefault();
    if (MC.closeMenu) MC.closeMenu(false);
    var st = window.MC_FORM && window.MC_FORM.state;
    if (st && st.dep.label && st.arr.label && st.screen > 0) { window.MC_FORM.open(st.screen); return; }
    var top = target.getBoundingClientRect().top + window.scrollY - (header ? header.offsetHeight : 0) - 16;
    window.scrollTo({ top: Math.max(0, top), behavior: reduceMotion ? 'auto' : 'smooth' });
    document.dispatchEvent(new CustomEvent('mc:focus-form'));
  });

  // Barre mobile : seulement après le hero, jamais quand un formulaire est à l'écran ou ouvert
  var sticky = document.querySelector('[data-sticky-cta]');
  var hero = document.querySelector('[data-hero]');
  if (sticky && hero && 'IntersectionObserver' in window) {
    var pastHero = false, formsVisible = 0, flowOpen = false, footerVisible = false;
    var update = function () {
      var show = pastHero && formsVisible === 0 && !flowOpen && !footerVisible;
      sticky.classList.toggle('is-visible', show);
      document.body.classList.toggle('has-sticky', show);
      sticky.setAttribute('aria-hidden', show ? 'false' : 'true');
      sticky.querySelectorAll('a, button').forEach(function (el) { el.tabIndex = show ? 0 : -1; });
    };
    new IntersectionObserver(function (entries) {
      var en = entries[0];
      pastHero = !en.isIntersecting && en.boundingClientRect.top < 0;
      update();
    }).observe(hero);
    var seen = new Set();
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) { if (en.isIntersecting) seen.add(en.target); else seen.delete(en.target); });
      formsVisible = seen.size;
      update();
    });
    document.querySelectorAll('[data-lead-form]').forEach(function (m) { io.observe(m); });
    var foot = document.querySelector('[data-footer]');
    if (foot) new IntersectionObserver(function (en) { footerVisible = en[0].isIntersecting; update(); }).observe(foot);
    document.addEventListener('mc:flow', function (e) { flowOpen = !!(e.detail && e.detail.open); update(); });
    document.addEventListener('mc:form-started', function () {
      var label = sticky.querySelector('[data-sticky-label]');
      if (label) label.textContent = 'Reprendre ma demande';
    });
    update();
  }

  /* Comment ça marche : l'écran du téléphone suit l'étape lue */
  var story = document.querySelector('[data-story]');
  if (story) {
    var screens = story.querySelectorAll('[data-ps]'), steps = story.querySelectorAll('[data-story-step]'), tabs = story.querySelectorAll('[data-story-tab]');
    var current = 1, timer = null, idle = null, inView = false;
    var wide = window.matchMedia('(min-width: 900px)');
    var setStep = function (n) {
      current = n;
      screens.forEach(function (el) { el.classList.toggle('is-active', +el.getAttribute('data-ps') === n); });
      steps.forEach(function (el) { el.classList.toggle('is-active', +el.getAttribute('data-story-step') === n); });
      tabs.forEach(function (el) { el.setAttribute('aria-selected', String(+el.getAttribute('data-story-tab') === n)); });
    };
    // Ordinateur : l'étape au centre de l'écran pilote le téléphone
    if ('IntersectionObserver' in window) {
      var stepIO = new IntersectionObserver(function (entries) {
        if (!wide.matches) return;
        entries.forEach(function (en) { if (en.isIntersecting) setStep(+en.target.getAttribute('data-story-step')); });
      }, { rootMargin: '-45% 0px -45% 0px' });
      steps.forEach(function (el) { stepIO.observe(el); });
      new IntersectionObserver(function (en) { inView = en[0].isIntersecting; play(); }, { threshold: .25 }).observe(story);
    }
    // Mobile : onglets 1 · 2 · 3 et défilement automatique lent, en pause au toucher
    var stop = function () { clearInterval(timer); timer = null; };
    var play = function () {
      stop();
      if (wide.matches || reduceMotion || !inView || idle) return;
      timer = setInterval(function () { setStep(current % 3 + 1); }, 4500);
    };
    var pause = function () {
      stop(); clearTimeout(idle);
      idle = setTimeout(function () { idle = null; play(); }, 8000);
    };
    tabs.forEach(function (el) { el.addEventListener('click', function () { setStep(+el.getAttribute('data-story-tab')); pause(); }); });
    story.addEventListener('pointerdown', pause);
    story.addEventListener('keydown', function (e) {
      var t = e.target.closest('[data-story-tab]');
      if (!t || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      var n = (current + (e.key === 'ArrowRight' ? 0 : 1)) % 3 + 1;
      setStep(n); pause(); story.querySelector('[data-story-tab="' + n + '"]').focus();
    });
    if (wide.addEventListener) wide.addEventListener('change', play);
  }

  /* Hero : carrousel d'offres illustratives, en boucle. La barre de progression
     (5 s, 8 s en mouvement réduit) déclenche le passage à la carte suivante : la
     mettre en pause (survol, toucher, onglet caché, hors écran) suspend tout. */
  var deck = document.querySelector('[data-deck]');
  if (deck) {
    var dCards = Array.prototype.slice.call(deck.querySelectorAll('[data-deck-card]'));
    var dDots = deck.querySelectorAll('[data-deck-dot]');
    var dBar = deck.querySelector('.deck__progress span');
    var dN = dCards.length, dCur = 0, dHover = false, dTouch = null, dSeen = true, dBusy = null;
    var dPaint = function () {
      dCards.forEach(function (c, i) { c.setAttribute('aria-hidden', i === dCur ? 'false' : 'true'); });
      dDots.forEach(function (d, i) { if (i === dCur) d.setAttribute('aria-current', 'true'); else d.removeAttribute('aria-current'); });
    };
    var dRun = function () { dBar.classList.remove('is-run'); void dBar.offsetWidth; dBar.classList.add('is-run'); };
    var dPauseState = function () { deck.classList.toggle('is-paused', dHover || !!dTouch || !dSeen || document.hidden); };
    // Glissement : la carte sortante part d'un côté, l'entrante arrive de l'autre (boucle sans retour visible)
    var dGo = function (to, dir) {
      to = (to + dN) % dN;
      if (to === dCur) return;
      var out = dCards[dCur], inn = dCards[to];
      dCards.forEach(function (c) { if (c !== out && c !== inn) c.className = c.className.replace(/ ?is-(out|in)-(left|right)/g, ''); });
      inn.classList.remove('is-current', 'is-out-left', 'is-out-right');
      inn.classList.add(dir > 0 ? 'is-in-right' : 'is-in-left');
      void inn.offsetWidth;
      inn.classList.remove('is-in-right', 'is-in-left');
      inn.classList.add('is-current');
      out.classList.remove('is-current');
      out.classList.add(dir > 0 ? 'is-out-left' : 'is-out-right');
      clearTimeout(dBusy);
      dBusy = setTimeout(function () { out.classList.remove('is-out-left', 'is-out-right'); }, 650);
      dCur = to; dPaint(); dRun();
    };
    deck.classList.add('is-live');
    dCards[0].classList.add('is-current');
    dPaint(); dRun(); dPauseState();
    dBar.addEventListener('animationend', function () { dGo(dCur + 1, 1); });
    deck.addEventListener('pointerenter', function (e) { if (e.pointerType === 'mouse') { dHover = true; dPauseState(); } });
    deck.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') { dHover = false; dPauseState(); } });
    deck.addEventListener('focusin', function () { dHover = true; dPauseState(); });
    deck.addEventListener('focusout', function () { dHover = false; dPauseState(); });
    // Toucher : pause, et glissement du doigt vers la gauche ou la droite
    var dX = null, dY = null;
    var view = deck.querySelector('.deck__cards');
    view.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse') return;
      clearTimeout(dTouch); dTouch = true; dPauseState(); dX = e.clientX; dY = e.clientY;
    });
    var dRelease = function (e) {
      if (dX != null && e && e.type === 'pointerup') {
        var dx = e.clientX - dX, dy = e.clientY - dY;
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy)) dGo(dCur + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
      }
      dX = null;
      if (dTouch) { clearTimeout(dTouch); dTouch = setTimeout(function () { dTouch = null; dPauseState(); }, 4000); }
    };
    view.addEventListener('pointerup', dRelease);
    view.addEventListener('pointercancel', dRelease);
    dDots.forEach(function (d, i) { d.addEventListener('click', function () { dGo(i, i > dCur ? 1 : -1); }); });
    document.addEventListener('visibilitychange', dPauseState);
    if ('IntersectionObserver' in window) new IntersectionObserver(function (en) { dSeen = en[0].isIntersecting; dPauseState(); }).observe(deck);
  }

  /* Listes défilantes (onglets FAQ, trajets) : fondu à droite tant qu'il reste à voir */
  var fadeEnd = function (el) { el.classList.toggle('is-end', el.scrollLeft + el.clientWidth >= el.scrollWidth - 4); };
  document.addEventListener('scroll', function (e) {
    var t = e.target;
    if (t.classList && (t.classList.contains('faqx__tabs') || t.classList.contains('ex__trips'))) fadeEnd(t);
  }, true);

  /* Seul / Avec Moveocompare : apparition unique, les croix puis les coches.
     Les lignes ne sont masquées que si le bloc est encore sous la ligne de flottaison. */
  var vs = document.querySelector('[data-vs]');
  if (vs && !reduceMotion && 'IntersectionObserver' in window && vs.getBoundingClientRect().top > window.innerHeight) {
    vs.classList.add('is-armed');
    var vsIO = new IntersectionObserver(function (en) {
      if (!en[0].isIntersecting) return;
      vs.classList.add('is-play'); vs.classList.remove('is-armed'); vsIO.disconnect();
    }, { threshold: .3 });
    vsIO.observe(vs);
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
      t.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reduceMotion ? 'auto' : 'smooth' });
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
  function validReviews(data) {
    return (data.avis || []).filter(function (a) {
      var n = Number(a && a.note);
      return a && filled(a.prenom) && filled(a.texte) && n >= 1 && n <= 5;
    });
  }
  var dec = function (n) { return (Math.round(n * 10) / 10).toString().replace('.', ','); };

  // Bande de confiance : logos (défilement si 4 ou plus, grille sinon) et note moyenne si avis
  var trust = document.querySelector('[data-trust]');
  if (trust) {
    var showTrust = function () { trust.hidden = !(trust.querySelector('[data-partners]:not([hidden])') || trust.querySelector('[data-rating]:not([hidden])')); };
    getJSON('partenaires').then(function (data) {
      var list = (data.partenaires || []).filter(function (p) { return p && p.afficher === true && filled(p.logo) && filled(p.nom); });
      var box = trust.querySelector('[data-partners]');
      if (!list.length) { box.hidden = true; showTrust(); return; }
      var item = function (p, clone) {
        return '<li class="logos__item"' + (clone ? ' data-clone aria-hidden="true"' : '') + '><img src="' + esc(url(p.logo)) + '" alt="' + (clone ? '' : esc(p.nom)) + '" decoding="async"></li>';
      };
      var track = box.querySelector('.logos__track');
      if (list.length >= 4) {
        var base = list.slice();
        while (base.length < 8) base = base.concat(list);
        track.innerHTML = base.map(function (p, i) { return item(p, i >= list.length); }).join('') + base.map(function (p) { return item(p, true); }).join('');
        box.classList.add('logos--scroll');
      } else {
        track.innerHTML = list.map(function (p) { return item(p, false); }).join('');
      }
      // Surface visuelle égale : un logo carré est affiché plus haut qu'un logo très large
      track.querySelectorAll('img').forEach(function (img) {
        var fit = function () {
          if (!img.naturalWidth) return;
          var ratio = img.naturalWidth / img.naturalHeight;
          var h = Math.max(28, Math.min(56, Math.sqrt(5200 / ratio)));
          img.style.height = Math.round(h) + 'px';
        };
        if (img.complete) fit(); else img.addEventListener('load', fit);
      });
      box.hidden = false;
      showTrust();
    }).catch(function () { showTrust(); });
    getJSON('avis').then(function (data) {
      var list = validReviews(data);
      if (list.length < 3) return;
      var avg = list.reduce(function (s, a) { return s + Number(a.note); }, 0) / list.length;
      var r = trust.querySelector('[data-rating]');
      r.innerHTML = '<strong>' + dec(avg) + '/5</strong> sur ' + list.length + ' avis clients' + (trust.querySelector('#avis') || document.getElementById('avis') ? ' · <a href="#avis">Lire les avis</a>' : '');
      r.hidden = false;
      showTrust();
    }).catch(function () {});
  }

  // Chiffres : affichés seulement s'il en reste au moins 2
  var statsEl = document.querySelector('[data-stats]');
  if (statsEl) {
    getJSON('stats').then(function (data) {
      var list = (data.stats || []).filter(function (s) { return s && filled(s.valeur) && filled(s.libelle); });
      if (list.length < 2) return;
      statsEl.innerHTML = list.map(function (s) { return '<li><strong>' + esc(s.valeur) + '</strong><span>' + esc(s.libelle) + '</span></li>'; }).join('');
      statsEl.hidden = false;
    }).catch(function () {});
  }

  // Avis : grandes citations, et données structurées, seulement à partir de 3 avis complets
  var reviewsSection = document.querySelector('[data-reviews]');
  if (reviewsSection) {
    getJSON('avis').then(function (data) {
      var list = validReviews(data);
      if (list.length < 3) return;
      var avg = list.reduce(function (s, a) { return s + Number(a.note); }, 0) / list.length;
      var dateFr = function (d) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return '';
        try { return new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); } catch (e) { return ''; }
      };
      reviewsSection.querySelector('[data-reviews-summary]').textContent = 'Note moyenne ' + dec(avg) + ' sur 5, sur ' + list.length + ' avis.';
      reviewsSection.querySelector('.quotes').innerHTML = list.map(function (a) {
        var n = Math.round(Number(a.note));
        var meta = [a.ville, dateFr(a.date), filled(a.source) ? 'avis ' + a.source : ''].filter(Boolean).map(esc).join(' · ');
        return '<figure class="quote"><blockquote><p>' + esc(a.texte) + '</p></blockquote>' +
          '<figcaption><strong>' + esc(a.prenom) + '</strong>' + (meta ? '<span>' + meta + '</span>' : '') +
          '<span class="quote__note">Note : ' + n + ' sur 5</span></figcaption></figure>';
      }).join('');
      var more = reviewsSection.querySelector('[data-reviews-link]');
      if (more && filled(data.lienLaisserAvis)) { more.href = data.lienLaisserAvis; more.parentNode.hidden = false; }
      reviewsSection.hidden = false;
      var ld = document.createElement('script');
      ld.type = 'application/ld+json';
      ld.textContent = JSON.stringify({
        '@context': 'https://schema.org', '@type': 'Organization', '@id': 'https://moveocompare.fr/#organization',
        name: 'Moveocompare', url: 'https://moveocompare.fr/',
        aggregateRating: { '@type': 'AggregateRating', ratingValue: Math.round(avg * 10) / 10, reviewCount: list.length, bestRating: 5, worstRating: 1 },
        review: list.map(function (a) {
          var r = { '@type': 'Review', author: { '@type': 'Person', name: a.prenom }, reviewBody: a.texte, reviewRating: { '@type': 'Rating', ratingValue: Number(a.note), bestRating: 5, worstRating: 1 } };
          if (/^\d{4}-\d{2}-\d{2}$/.test(a.date || '')) r.datePublished = a.date;
          return r;
        })
      });
      document.head.appendChild(ld);
    }).catch(function () {});
  }

  // Identité légale (pied de page) et section « Qui est derrière »
  var legalEl = document.querySelector('[data-legal-identity]');
  var founderEl = document.querySelector('[data-founder]');
  if (legalEl || founderEl) {
    getJSON('entreprise').then(function (e) {
      if (legalEl) {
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
        if (out && !est.surMesure) out.textContent = P.euros(est.bas) + ' – ' + P.euros(est.haut);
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
