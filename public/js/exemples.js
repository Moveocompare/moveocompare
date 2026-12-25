/* Moveocompare — exemples de devis (« Votre déménagement ressemble à… »)
   Données : data/exemples-devis.json. Prix : toujours calculés par js/tarifs.js.
   Le HTML de départ est déjà présent dans la page (généré par tools/build.mjs avec
   les mêmes fonctions) : la section n'est jamais vide, même sans JavaScript. */
(function (root) {
  'use strict';
  var CHECK = '<svg class="icon icon--sm" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var ARROW = '<svg class="icon " viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12h14"/><path d="M13 6l6 6-6 6"/></svg>';
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  function place(data, name) {
    var l = data.lieux[name] || [];
    return { label: name, city: name, lat: l[0], lon: l[1], cp: l[2] || '' };
  }
  function trip(data, P, type, t) {
    var dep = place(data, t.dep), arr = place(data, t.arr);
    var est = P.estimate({ dep: dep, arr: arr, type: type, volume: P.autoVolume(type, 'normal'), etage: 0, mois: 3, services: [] });
    return { dep: dep, arr: arr, est: est, distance: t.distance };
  }
  var range = function (P, est) { return est.surMesure ? 'Devis sur mesure' : P.num(est.bas) + '\u00a0à\u00a0' + P.euros(est.haut); };
  // Trois déménageurs différents par trajet, toujours les mêmes pour un trajet donné
  function movers(data, key) {
    var h = 0, n = data.demenageurs.length, out = [];
    for (var i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) % 9973;
    for (var j = 0; out.length < 3 && j < n * 2; j++) { var m = data.demenageurs[(h + j * 3) % n]; if (out.indexOf(m) < 0) out.push(m); }
    return out;
  }

  function render(data, P, state) {
    var log = data.logements.filter(function (l) { return l.type === state.type; })[0] || data.logements[0];
    var trips = log.trajets.map(function (t) { return trip(data, P, log.type, t); });
    var cur = trips[state.trip] || trips[0];
    var tabs = data.logements.map(function (l) {
      var on = l.type === log.type;
      return '<button type="button" role="tab" class="ex__tab" data-ex-type="' + l.type + '" aria-selected="' + on + '"' + (on ? '' : ' tabindex="-1"') + '>' + esc(l.label) + '</button>';
    }).join('');
    // Trajets : liste déroulante native « Lyon 3e → Lyon 9e, 5 km »
    var list = trips.map(function (t, i) {
      return '<option value="' + i + '"' + (t === cur ? ' selected' : '') + '>' +
        esc(t.dep.label) + ' → ' + esc(t.arr.label) + (t.est.surMesure ? '' : ', ' + P.num(t.est.km) + '\u00a0km') + '</option>';
    }).join('');
    var names = movers(data, log.type + cur.dep.label + cur.arr.label);
    // Offres compactes : nom, formule, prix, puis 3 lignes au plus (ce qui est inclus, le plus distinctif d'abord)
    // Mobile : l'offre la mieux placée en premier, calée sur la marge (rien de coupé à gauche)
    var order = data.formules.map(function (f, i) { return i; });
    var offers = order.map(function (i) { var f = data.formules[i];
      var price = cur.est.surMesure ? null : Math.round((cur.est.bas + f.position * (cur.est.haut - cur.est.bas)) / 10) * 10;
      var incl = Object.keys(f.services).filter(function (s) { return f.services[s]; }).reverse().slice(0, 3)
        .map(function (s) { return '<li>' + CHECK + '<span>' + esc(s) + '</span></li>'; }).join('');
      return '<article class="offer' + (f.meilleur ? ' offer--best' : '') + '">' +
        (f.meilleur ? '<p class="offer__badge">Meilleur rapport qualité-prix</p>' : '') +
        '<p class="offer__name">' + esc(names[i]) + '</p>' +
        '<p class="offer__formula">Formule ' + esc(f.nom.toLowerCase()) + '</p>' +
        '<p class="offer__price">' + (price ? P.euros(price) : 'Sur devis') + '<small>prix total TTC</small></p>' +
        '<ul class="offer__list">' + incl + '</ul>' +
        '</article>';
    }).join('');
    var lab = log.label.toLowerCase() === 't2' || log.label.toLowerCase() === 't3' ? log.label : log.label.toLowerCase();
    return '<div class="ex__bar">' +
        '<div class="ex__tabs" role="tablist" aria-label="Type de logement">' + tabs + '</div>' +
        '<label class="ex__trip"><span class="ex__trip-k">Trajet</span><select class="select ex__select" data-ex-trip>' + list + '</select></label>' +
      '</div>' +
      '<div class="ex__compare" aria-live="polite">' +
        '<p class="sr-only">' + esc(cur.dep.label) + ' → ' + esc(cur.arr.label) + ', ' + esc(lab) + ' : trois devis comparés</p>' +
        '<div class="ex__offers" data-ex-offers>' + offers + '</div>' +
        '<div class="ex__dots" aria-hidden="true">' + order.map(function (i, k) { var f = data.formules[i]; return '<span class="ex__dot' + (f.meilleur ? ' is-on' : '') + '" data-ex-dot="' + k + '"></span>'; }).join('') + '</div>' +
        '<p class="ex__go"><button type="button" class="btn btn--primary btn--lg" data-ex-go>Voir mon prix ' + ARROW + '</button></p>' +
      '</div>';
  }

  /* Carrousel d'offres du hero (5 trajets) : une carte complète qui glisse vers la suivante.
     Chaque carte : badge « Meilleur rapport qualité-prix », nom, trajet et logement, prix (formule standard,
     placé dans la fourchette du moteur js/tarifs.js), puis 2 prestations incluses. Noms et prix fictifs. */
  function deck(data, P) {
    var h = data.hero, types = {};
    data.logements.forEach(function (l) { types[l.type] = l.label; });
    var f = data.formules.filter(function (x) { return x.meilleur; })[0] || data.formules[1];
    var incl = Object.keys(f.services).filter(function (k) { return f.services[k]; });
    var cards = h.offres.map(function (o, i) {
      var t = trip(data, P, o.type, { dep: o.dep, arr: o.arr });
      var price = Math.round((t.est.bas + f.position * (t.est.haut - t.est.bas)) / 10) * 10;
      // 2 prestations incluses : celles de l'offre d'abord, complétées par la formule
      var svc = o.services.filter(function (k) { return f.services[k]; });
      incl.slice().reverse().forEach(function (k) { if (svc.length < 2 && svc.indexOf(k) < 0) svc.push(k); });
      return '<article class="dcard" data-deck-card="' + i + '"' + (i ? ' aria-hidden="true"' : '') + '>' +
        '<p class="dcard__badge">Meilleur rapport qualité-prix</p>' +
        '<div class="dcard__head"><p class="dcard__name">' + esc(o.demenageur) + '</p>' +
        '<p class="dcard__price">' + P.euros(price) + '</p></div>' +
        '<p class="dcard__trip">' + esc(o.dep) + ' → ' + esc(o.arr) + ' · ' + esc(types[o.type] || o.type) + ', environ ' + P.autoVolume(o.type, 'normal') + ' m³</p>' +
        '<p class="dcard__ttc">prix total TTC · formule ' + esc(f.nom.toLowerCase()) + '</p>' +
        '<ul class="dcard__list">' + svc.slice(0, 2).map(function (k) { return '<li>' + CHECK + '<span>' + esc(k) + '</span></li>'; }).join('') + '</ul>' +
        '</article>';
    }).join('');
    var dots = h.offres.map(function (o, i) {
      return '<button type="button" class="deck__dot" data-deck-dot="' + i + '" aria-label="Exemple ' + (i + 1) + ' sur ' + h.offres.length + '"' + (i ? '' : ' aria-current="true"') + '><span class="deck__fill"></span></button>';
    }).join('');
    return '<div class="deck" data-deck role="group" aria-roledescription="carrousel" aria-label="Offres de déménageurs (' + esc(h.etiquette.toLowerCase()) + ')">' +
      '<p class="deck__tag">' + esc(h.etiquette) + '</p>' +
      '<div class="deck__view"><div class="deck__cards">' + cards + '</div></div>' +
      '<div class="deck__nav">' + dots + '</div></div>';
  }

  root.MC_EXAMPLES = { render: render, place: place, deck: deck };
  if (typeof document === 'undefined') return;

  /* Navigateur. Le HTML de départ est déjà dans la page : rien n'est recalculé au chargement.
     À l'approche de la section : données préchargées et, sur mobile, défilement des offres placé
     sur la carte du milieu (la mieux placée). */
  var box = document.querySelector('[data-ex]');
  if (!box) return;
  var state = { type: box.getAttribute('data-ex-type') || 't2', trip: 0 };
  var data = null;
  var P = function () { return root.MC_PRICING; };
  var selfScript = document.currentScript;
  var base = selfScript ? new URL('../', selfScript.src) : new URL('./', location.href);
  // Offres en défilement horizontal (mobile) : départ sur l'offre du milieu, points synchronisés
  function scroller() {
    var row = box.querySelector('[data-ex-offers]');
    if (!row || row.scrollWidth <= row.clientWidth + 4) return;
    var cards = row.children, dots = box.querySelectorAll('[data-ex-dot]');
    row.scrollLeft = 0; // départ aligné sur la marge de 20 px, rien à gauche ; l'offre la mieux placée est en tête (CSS order) et la suivante dépasse à droite
    var raf = null;
    var step = Math.abs(cards[1].offsetLeft - cards[0].offsetLeft); // mesuré une fois : aucun calcul de mise en page au défilement
    var sync = function () {
      raf = null;
      var i = Math.max(0, Math.min(cards.length - 1, Math.round(row.scrollLeft / step)));
      dots.forEach(function (d, k) { d.classList.toggle('is-on', k === i); });
    };
    row.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(sync); }, { passive: true });
    sync();
  }
  function draw(focusSel) {
    if (!data || !P()) return;
    box.innerHTML = render(data, P(), state);
    var tag = document.querySelector('[data-ex-label]');
    if (tag) tag.hidden = !data.illustratif;
    scroller();
    if (focusSel) {
      var f = box.querySelector(focusSel); if (f) f.focus({ preventScroll: true });
      // Nouveau trajet : les prix arrivent en fondu, avec un léger glissement
      box.classList.remove('is-swap'); void box.offsetWidth; box.classList.add('is-swap');
    }
  }
  function load() {
    return data ? Promise.resolve(data) : fetch(new URL('data/exemples-devis.json', base)).then(function (r) { return r.json(); }).then(function (d) { data = d; return d; });
  }
  var started = false;
  function start() { if (started) return; started = true; scroller(); load().catch(function () {}); }
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (en) { if (en[0].isIntersecting) { io.disconnect(); start(); } }, { rootMargin: '600px 0px' });
    io.observe(box);
  } else start();

  box.addEventListener('click', function (e) {
    var tab = e.target.closest('.ex__tab'), go = e.target.closest('[data-ex-go]');
    if (!tab && !go) return;
    load().then(function () {
      if (tab) { state.type = tab.getAttribute('data-ex-type'); state.trip = 0; draw('.ex__tab[data-ex-type="' + state.type + '"]'); }
      if (go && root.MC_FORM) {
        var log = data.logements.filter(function (l) { return l.type === state.type; })[0];
        var t = log.trajets[state.trip];
        if (root.MC && MC.track) MC.track('example_click', { route: t.dep + ' - ' + t.arr });
        root.MC_FORM.prefill({ dep: place(data, t.dep), arr: place(data, t.arr), type: state.type });
      }
    });
  });
  // Trajet : liste déroulante native
  box.addEventListener('change', function (e) {
    var sel = e.target.closest('[data-ex-trip]');
    if (!sel) return;
    var v = +sel.value;
    load().then(function () { state.trip = v; draw('[data-ex-trip]'); });
  });
  // Onglets au clavier : flèches gauche / droite
  box.addEventListener('keydown', function (e) {
    var tab = e.target.closest('.ex__tab');
    if (!tab || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
    var tabs = Array.prototype.slice.call(box.querySelectorAll('.ex__tab'));
    var i = (tabs.indexOf(tab) + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length;
    tabs[i].click();
  });
})(typeof window !== 'undefined' ? window : globalThis);
