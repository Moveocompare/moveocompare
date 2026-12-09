/* ==========================================================================
   Moveocompare — script commun à toutes les pages
   1. Mesure : consentement, GA4 (après accord uniquement), Google Ads
   2. Paramètres de campagne (utm_*, gclid) captés à l'arrivée
   3. En-tête et menu mobile
   4. Bandeau cookies
   5. Liens « Mon estimation » et barre d'action mobile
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

  /* ── 5. Liens « Mon estimation » et barre mobile ───────────────────── */
  function formTarget() { return document.getElementById('estimation'); }

  document.addEventListener('click', function (e) {
    var link = e.target.closest('[data-goto-form]');
    if (!link) return;
    var target = formTarget();
    if (!target) return; // pas de formulaire sur cette page : le lien href suit son cours
    e.preventDefault();
    if (MC.closeMenu) MC.closeMenu(false);
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var top = target.getBoundingClientRect().top + window.scrollY - (header ? header.offsetHeight : 0) - 12;
    window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
    document.dispatchEvent(new CustomEvent('mc:focus-form'));
  });

  var sticky = document.querySelector('[data-sticky-cta]');
  var hero = document.querySelector('[data-hero]');
  var formEl = formTarget();
  if (sticky && hero && 'IntersectionObserver' in window) {
    var pastHero = false;
    var formVisible = false;
    var editing = false;
    var update = function () {
      var show = pastHero && !formVisible && !editing;
      sticky.classList.toggle('is-visible', show);
      sticky.setAttribute('aria-hidden', show ? 'false' : 'true');
      sticky.querySelectorAll('a, button').forEach(function (el) { el.tabIndex = show ? 0 : -1; });
    };
    new IntersectionObserver(function (entries) {
      pastHero = !entries[0].isIntersecting;
      update();
    }).observe(hero);
    if (formEl) {
      new IntersectionObserver(function (entries) {
        formVisible = entries[0].isIntersecting;
        update();
      }, { threshold: 0.15 }).observe(formEl);
      formEl.addEventListener('focusin', function () { editing = true; update(); });
      formEl.addEventListener('focusout', function () {
        setTimeout(function () { editing = formEl.contains(document.activeElement); update(); }, 50);
      });
    }
    document.addEventListener('mc:form-started', function () {
      var label = sticky.querySelector('[data-sticky-label]');
      if (label) label.textContent = 'Reprendre ma demande';
    });
    update();
  }

  /* Année du pied de page */
  document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = String(new Date().getFullYear()); });
})();
