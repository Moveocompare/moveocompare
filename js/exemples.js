/* Moveocompare — exemples de devis (« Votre déménagement ressemble à… »)
   Données : data/exemples-devis.json. Prix : toujours calculés par js/tarifs.js.
   Le HTML de départ est déjà présent dans la page (généré par tools/build.mjs avec
   les mêmes fonctions) : la section n'est jamais vide, même sans JavaScript. */
(function (root) {
  'use strict';
  var CHECK = '<svg class="icon icon--sm" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  var CROSS = '<svg class="icon icon--sm" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 7l10 10M17 7L7 17"/></svg>';
  var nb = function (s) { return String(s).replace(/(\d) (?=\d{3})/g, '$1\u202f').replace(/ (€|h\b)/g, '\u00a0$1').replace(/à (\d)/g, 'à\u00a0$1'); };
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
  var range = function (P, est) { return est.surMesure ? 'Devis sur mesure' : P.euros(est.bas) + ' – ' + P.euros(est.haut); };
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
    var list = trips.map(function (t, i) {
      return '<button type="button" class="ex__trip" data-ex-trip="' + i + '" aria-pressed="' + (t === cur) + '">' +
        '<span class="ex__route">' + esc(t.dep.label) + ' → ' + esc(t.arr.label) + '</span>' +
        '<span class="ex__kind">' + esc(t.distance) + (t.est.surMesure ? '' : ', ' + P.num(t.est.km) + ' km') + '</span>' +
        '<span class="ex__range">' + range(P, t.est) + '</span></button>';
    }).join('');
    var names = movers(data, log.type + cur.dep.label + cur.arr.label);
    var offers = data.formules.map(function (f, i) {
      var price = cur.est.surMesure ? null : Math.round((cur.est.bas + f.position * (cur.est.haut - cur.est.bas)) / 10) * 10;
      var services = Object.keys(f.services).map(function (s) {
        var yes = f.services[s];
        return '<li class="' + (yes ? 'is-yes' : 'is-no') + '">' + (yes ? CHECK : CROSS) + '<span>' + (yes ? '' : '<span class="sr-only">Non inclus : </span>') + esc(s) + '</span></li>';
      }).join('');
      return '<article class="offer' + (f.meilleur ? ' offer--best' : '') + '">' +
        (f.meilleur ? '<p class="offer__badge">Meilleur rapport qualité-prix</p>' : '') +
        '<p class="offer__name">' + esc(names[i]) + '</p>' +
        '<p class="offer__formula">Formule ' + esc(f.nom.toLowerCase()) + '</p>' +
        '<p class="offer__price">' + (price ? P.euros(price) : 'Sur devis') + '<small>prix total TTC</small></p>' +
        '<ul class="offer__list">' + services + '</ul>' +
        '<dl class="offer__meta"><div><dt>Assurance</dt><dd>' + nb(esc(f.assurance)) + '</dd></div><div><dt>Réponse</dt><dd>' + esc(f.delai) + '</dd></div></dl>' +
        '</article>';
    }).join('');
    return '<div class="ex__side">' +
        '<div class="ex__tabs" role="tablist" aria-label="Type de logement">' + tabs + '</div>' +
        '<div class="ex__trips" role="group" aria-label="Trajets">' + list + '</div>' +
      '</div>' +
      '<div class="ex__compare" aria-live="polite">' +
        '<p class="ex__title">' + esc(cur.dep.label) + ' → ' + esc(cur.arr.label) + ', ' + esc(log.label.toLowerCase() === 't2' || log.label.toLowerCase() === 't3' ? log.label : log.label.toLowerCase()) + ' : trois devis comparés</p>' +
        '<div class="ex__offers">' + offers + '</div>' +
        '<p class="ex__go"><button type="button" class="btn btn--dark btn--lg" data-ex-go>Recevoir de vrais devis pour ce trajet</button></p>' +
      '</div>';
  }

  /* Carrousel d'offres du hero : 5 cartes, prix placés dans la fourchette du moteur
     comme dans la comparaison ci-dessus. Aucune date, aucune « activité » simulée. */
  function deck(data, P) {
    var h = data.hero, types = {};
    data.logements.forEach(function (l) { types[l.type] = l.label; });
    var cards = h.offres.map(function (o, i) {
      var f = data.formules.filter(function (x) { return x.id === o.formule; })[0];
      var t = trip(data, P, o.type, { dep: o.dep, arr: o.arr });
      var price = Math.round((t.est.bas + f.position * (t.est.haut - t.est.bas)) / 10) * 10;
      var svc = o.services.filter(function (s) { return f.services[s]; }).slice(0, 2).map(function (s) { return '<li>' + CHECK + esc(s) + '</li>'; }).join('');
      return '<article class="dcard' + (f.meilleur ? ' dcard--best' : '') + '" data-deck-card="' + i + '"' + (i ? ' aria-hidden="true"' : '') + '>' +
        (f.meilleur ? '<p class="dcard__badge">Meilleur rapport qualité-prix</p>' : '') +
        '<p class="dcard__name">' + esc(o.demenageur) + '</p>' +
        '<p class="dcard__trip">' + esc(o.dep) + ' → ' + esc(o.arr) + ' · ' + esc(types[o.type] || o.type) + ', environ ' + P.autoVolume(o.type, 'normal') + ' m³</p>' +
        '<p class="dcard__price">' + P.euros(price) + '<small>prix total TTC · formule ' + esc(f.nom.toLowerCase()) + '</small></p>' +
        '<ul class="dcard__list">' + svc + '</ul>' +
        '</article>';
    }).join('');
    var dots = h.offres.map(function (o, i) {
      return '<button type="button" class="deck__dot" data-deck-dot="' + i + '" aria-label="Exemple ' + (i + 1) + ' sur ' + h.offres.length + '"' + (i ? '' : ' aria-current="true"') + '></button>';
    }).join('');
    return '<div class="deck" data-deck role="group" aria-roledescription="carrousel" aria-label="' + esc(h.etiquette) + ' d\'offres de déménageurs">' +
      '<p class="deck__tag">' + esc(h.etiquette) + '</p>' +
      '<div class="deck__view"><div class="deck__cards">' + cards + '</div></div>' +
      '<div class="deck__nav"><span class="deck__progress" aria-hidden="true"><span></span></span>' +
      '<span class="deck__dots">' + dots + '</span></div></div>';
  }

  root.MC_EXAMPLES = { render: render, place: place, deck: deck };
  if (typeof document === 'undefined') return;

  /* Navigateur : interactions et mise à jour depuis le fichier JSON */
  var box = document.querySelector('[data-ex]');
  if (!box) return;
  var state = { type: box.getAttribute('data-ex-type') || 't2', trip: 0 };
  var data = null;
  var P = function () { return root.MC_PRICING; };
  var selfScript = document.currentScript;
  var base = selfScript ? new URL('../', selfScript.src) : new URL('./', location.href);
  function draw(focusSel) {
    if (!data || !P()) return;
    box.innerHTML = render(data, P(), state);
    var tag = document.querySelector('[data-ex-label]');
    if (tag) { tag.hidden = !data.illustratif; tag.textContent = data.etiquette; }
    if (focusSel) {
      var f = box.querySelector(focusSel); if (f) f.focus({ preventScroll: true });
      // Nouveau trajet : les prix arrivent en fondu, avec un léger glissement
      box.classList.remove('is-swap'); void box.offsetWidth; box.classList.add('is-swap');
      var pill = box.querySelector('.ex__trip[aria-pressed="true"]');
      if (pill && pill.scrollIntoView && box.querySelector('.ex__trips').scrollWidth > box.querySelector('.ex__trips').clientWidth) pill.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }
  function load() {
    return data ? Promise.resolve(data) : fetch(new URL('data/exemples-devis.json', base)).then(function (r) { return r.json(); }).then(function (d) { data = d; return d; });
  }
  function start() { load().then(function () { draw(); }).catch(function () {}); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();

  box.addEventListener('click', function (e) {
    var tab = e.target.closest('.ex__tab'), tr = e.target.closest('[data-ex-trip]'), go = e.target.closest('[data-ex-go]');
    if (!tab && !tr && !go) return;
    load().then(function () {
      if (tab) { state.type = tab.getAttribute('data-ex-type'); state.trip = 0; draw('.ex__tab[data-ex-type="' + state.type + '"]'); }
      if (tr) { state.trip = +tr.getAttribute('data-ex-trip'); draw('[data-ex-trip="' + state.trip + '"]'); }
      if (go && root.MC_FORM) {
        var log = data.logements.filter(function (l) { return l.type === state.type; })[0];
        var t = log.trajets[state.trip];
        if (root.MC && MC.track) MC.track('example_click', { route: t.dep + ' - ' + t.arr });
        root.MC_FORM.prefill({ dep: place(data, t.dep), arr: place(data, t.arr), type: state.type });
      }
    });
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
