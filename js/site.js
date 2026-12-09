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
      cache[name] = fetch(url('data/' + name + '.json'))
        .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
    }
    return cache[name];
  }

  // Partenaires : défilement continu (piste dupliquée), grille fixe si mouvement réduit
  var partnersSection = document.querySelector('[data-partners]');
  if (partnersSection) {
    getJSON('partenaires').then(function (data) {
      var list = (data.partenaires || []).filter(function (p) { return p && p.afficher === true && filled(p.logo) && filled(p.nom); });
      if (!list.length) { partnersSection.hidden = true; return; }
      var item = function (p, clone) {
        return '<li class="partners__item"' + (clone ? ' data-clone aria-hidden="true"' : '') + '>' +
          '<img src="' + esc(url(p.logo)) + '" alt="' + (clone ? '' : esc(p.nom)) + '" loading="lazy" decoding="async"></li>';
      };
      // Assez d'éléments pour couvrir les écrans larges, puis une copie pour la boucle
      var base = list.slice();
      while (base.length < 8) base = base.concat(list);
      var track = partnersSection.querySelector('.partners__track');
      track.innerHTML = base.map(function (p, i) { return item(p, i >= list.length); }).join('') +
        base.map(function (p) { return item(p, true); }).join('');
    }).catch(function () { partnersSection.hidden = true; });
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

  // Avis : section et données structurées seulement à partir de 3 avis complets
  var reviewsSection = document.querySelector('[data-reviews]');
  if (reviewsSection) {
    getJSON('avis').then(function (data) {
      var list = (data.avis || []).filter(function (a) {
        var n = Number(a && a.note);
        return a && filled(a.prenom) && filled(a.texte) && n >= 1 && n <= 5;
      });
      if (list.length < 3) return;
      var avg = list.reduce(function (s, a) { return s + Number(a.note); }, 0) / list.length;
      var avgTxt = (Math.round(avg * 10) / 10).toString().replace('.', ',');
      var dateFr = function (d) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) return '';
        try { return new Date(d + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }); } catch (e) { return ''; }
      };
      reviewsSection.querySelector('[data-reviews-summary]').textContent =
        'Note moyenne ' + avgTxt + ' sur 5, sur ' + list.length + ' avis vérifiables.';
      reviewsSection.querySelector('.reviews').innerHTML = list.map(function (a) {
        var n = Math.round(Number(a.note));
        var meta = [a.ville, dateFr(a.date), filled(a.source) ? 'avis ' + a.source : ''].filter(Boolean).map(esc).join(' · ');
        var stars = '';
        for (var i = 1; i <= 5; i++) {
          stars += '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false"><path fill="' + (i <= n ? '#f59e0b' : '#cbd5e1') +
            '" d="M10 1.5l2.6 5.4 5.9.8-4.3 4.1 1 5.9L10 14.9l-5.2 2.8 1-5.9L1.5 7.7l5.9-.8z"/></svg>';
        }
        return '<figure class="review"><div class="review__stars" role="img" aria-label="Note : ' + n + ' sur 5">' + stars + '</div>' +
          '<blockquote><p>' + esc(a.texte) + '</p></blockquote>' +
          '<figcaption><strong>' + esc(a.prenom) + '</strong>' + (meta ? ' · ' + meta : '') + '</figcaption></figure>';
      }).join('');
      var more = reviewsSection.querySelector('[data-reviews-link]');
      if (more && filled(data.lienLaisserAvis)) { more.href = data.lienLaisserAvis; more.parentNode.hidden = false; }
      reviewsSection.hidden = false;
      var ld = document.createElement('script');
      ld.type = 'application/ld+json';
      ld.textContent = JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'Organization',
        '@id': 'https://moveocompare.fr/#organization',
        name: 'Moveocompare',
        url: 'https://moveocompare.fr/',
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

  // Identité légale (pied de page) et bloc « Qui est derrière Moveocompare »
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
        if (filled(m.nom)) {
          html += '<p>Médiateur de la consommation : ' + (filled(m.url) ? '<a href="' + esc(m.url) + '" target="_blank" rel="noopener noreferrer">' + esc(m.nom) + '</a>' : esc(m.nom)) + '.</p>';
        }
        if (html) { legalEl.innerHTML = html; legalEl.hidden = false; }
      }
      var f = e.fondateur || {};
      var lines = (f.texte || []).filter(filled);
      if (founderEl && filled(f.prenom) && lines.length) {
        founderEl.innerHTML =
          (filled(f.photo) ? '<img class="founder__photo" src="' + esc(url(f.photo)) + '" alt="' + esc(f.prenom) + '" width="88" height="88" loading="lazy">' : '') +
          '<div><h3>' + esc(f.prenom) + '</h3>' +
          '<p class="founder__who">' + [f.role, f.ville].filter(filled).map(esc).join(' · ') + '</p>' +
          '<div class="founder__text">' + lines.map(function (l) { return '<p>' + esc(l) + '</p>'; }).join('') + '</div></div>';
        founderEl.hidden = false;
      }
    }).catch(function () {});
  }

  /* ── 7. Exemples de prix (même moteur que le formulaire) ───────────── */
  function parsePlace(s) {
    var p = String(s || '').split('|');
    return { label: p[0], city: p[0], cp: p[3] || '', lat: parseFloat(p[1]), lon: parseFloat(p[2]) };
  }
  function initExamples() {
    var P = window.MC_PRICING;
    document.querySelectorAll('[data-example]').forEach(function (btn) {
      var dep = parsePlace(btn.getAttribute('data-dep'));
      var arr = parsePlace(btn.getAttribute('data-arr'));
      var type = btn.getAttribute('data-type');
      if (P) {
        var est = P.estimate({ dep: dep, arr: arr, type: type, volume: P.autoVolume(type, 'normal'), etage: 0, mois: 3, services: [] });
        var out = btn.querySelector('[data-example-price]');
        if (out && !est.surMesure) out.textContent = P.euros(est.bas) + ' – ' + P.euros(est.haut);
      }
      btn.addEventListener('click', function () {
        if (!window.MC_FORM) return;
        MC.track('example_click', { route: dep.city + ' - ' + arr.city });
        window.MC_FORM.prefill({ dep: dep, arr: arr, type: type });
      });
    });
  }

  /* ── 8. Apparition au défilement ───────────────────────────────────── */
  function initReveal() {
    var items = document.querySelectorAll('.reveal, .reveal-group');
    var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!('IntersectionObserver' in window) || reduce) {
      items.forEach(function (el) { el.classList.add('is-visible'); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (en) {
        if (en.isIntersecting) { en.target.classList.add('is-visible'); io.unobserve(en.target); }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    items.forEach(function (el) { io.observe(el); });
  }

  // Après les autres scripts différés (tarifs.js, lead-form.js)
  var ready = function () { initExamples(); initReveal(); };
  // (les scripts « defer » s'exécutent avant DOMContentLoaded, état « interactive »)
  if (document.readyState !== 'complete') document.addEventListener('DOMContentLoaded', ready); else ready();
})();
