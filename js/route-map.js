/* ==========================================================================
   Moveocompare — carte du trajet (hero)
   Avant toute saisie : un trajet d'exemple, étiqueté « Exemple », tourne en boucle.
   Dès que les deux adresses sont choisies : le vrai trajet se dessine,
   un camion le suit et une bulle affiche la distance.
   Projection simple : x = x0 + (lon − lon0) × cos(46,5°) × k ; y = y0 + (lat0 − lat) × k
   ========================================================================== */
(function () {
  'use strict';

  var card = document.querySelector('[data-route-map]');
  if (!card) return;
  var svg = card.querySelector('svg');
  var P = window.MC_PRICING;
  var NS = 'http://www.w3.org/2000/svg';
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var proj = (svg.getAttribute('data-proj') || '23,29,-5.4,51.35,0.6884,40').split(',').map(Number);
  var VB = svg.viewBox.baseVal;

  function xy(p) {
    return { x: proj[0] + (p.lon - proj[2]) * proj[4] * proj[5], y: proj[1] + (proj[3] - p.lat) * proj[5] };
  }
  function el(name, attrs, parent) {
    var n = document.createElementNS(NS, name);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }

  /* ── Éléments ────────────────────────────────────────────────────────── */
  var layer = el('g', { 'class': 'map-routes' }, svg);
  var track = el('path', { 'class': 'map-track' }, layer);
  var route = el('path', { 'class': 'map-route' }, layer);
  var pulse = el('circle', { 'class': 'map-pulse', r: 9 }, layer);
  var pinDep = el('circle', { 'class': 'map-pin-dep', r: 7 }, layer);
  var pinArr = el('circle', { 'class': 'map-pin-arr', r: 8 }, layer);
  var labDep = el('text', { 'class': 'map-label', 'text-anchor': 'middle' }, layer);
  var labArr = el('text', { 'class': 'map-label', 'text-anchor': 'middle' }, layer);
  var truck = el('g', { 'class': 'map-truck' }, layer);
  var truckBody = el('g', {}, truck);
  // Camion vu de profil, centré sur (0,0), cabine à droite
  truckBody.innerHTML =
    '<rect x="-15" y="-11" width="19" height="14" rx="2.5" fill="#2563eb"/>' +
    '<path d="M5 -7h5.5l4.5 5v5h-10z" fill="#0b1b3a"/>' +
    '<path d="M7 -5h3l2.6 3H7z" fill="#cfe0ff"/>' +
    '<circle cx="-9" cy="4.5" r="3" fill="#0b1b3a" stroke="#fff" stroke-width="1.5"/>' +
    '<circle cx="9" cy="4.5" r="3" fill="#0b1b3a" stroke="#fff" stroke-width="1.5"/>';
  var bubble = card.querySelector('[data-map-bubble]');
  var tag = card.querySelector('[data-map-tag]');

  function hideAll() {
    [track, route, pulse, pinDep, pinArr, labDep, labArr, truck].forEach(function (n) { n.style.display = 'none'; });
    bubble.classList.remove('is-visible');
  }
  function show(n) { n.style.display = ''; }

  function place(n, p) { n.setAttribute('cx', p.x.toFixed(1)); n.setAttribute('cy', p.y.toFixed(1)); }
  function label(n, p, text, below) {
    n.textContent = text;
    var x = Math.min(Math.max(p.x, 40), VB.width - 40);
    n.setAttribute('x', x.toFixed(1));
    n.setAttribute('y', (below ? p.y + 24 : p.y - 14).toFixed(1));
    show(n);
  }
  function curve(a, b) {
    var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
    var dx = b.x - a.x, dy = b.y - a.y;
    var len = Math.sqrt(dx * dx + dy * dy) || 1;
    var bend = Math.min(60, len * 0.22);
    // Courbe toujours bombée vers le haut de la carte
    var nx = -dy / len, ny = dx / len;
    if (ny > 0) { nx = -nx; ny = -ny; }
    return 'M' + a.x.toFixed(1) + ' ' + a.y.toFixed(1) + ' Q' + (mx + nx * bend).toFixed(1) + ' ' + (my + ny * bend).toFixed(1) + ' ' + b.x.toFixed(1) + ' ' + b.y.toFixed(1);
  }
  function setBubble(p, html) {
    bubble.innerHTML = html;
    bubble.style.left = (p.x / VB.width * 100).toFixed(2) + '%';
    bubble.style.top = (p.y / VB.height * 100).toFixed(2) + '%';
    bubble.classList.add('is-visible');
  }
  var kmText = function (km) { return km < (P ? P.TARIFS.courteDistanceKm : 15) ? 'Trajet court' : 'Trajet de ' + (P ? P.num(km) : km) + ' km'; };
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };

  /* ── Dessin d'un trajet ──────────────────────────────────────────────── */
  var raf = null, token = 0;
  function draw(dep, arr, opts, done) {
    var my = ++token;
    cancelAnimationFrame(raf);
    hideAll();
    var a = xy(dep), b = xy(arr);
    var d = curve(a, b);
    track.setAttribute('d', d);
    route.setAttribute('d', d);
    place(pinDep, a); place(pinArr, b); place(pulse, a);
    [track, route, pinDep, pulse].forEach(show);
    label(labDep, a, dep.name, a.y > b.y);
    var len = route.getTotalLength();
    var km = P ? P.roadKm(dep, arr) : null;
    var mid = route.getPointAtLength(len / 2);
    var bubbleHtml = (km != null ? kmText(km) : '') + (opts.sub ? '<small>' + esc(opts.sub) + '</small>' : '');
    var finish = function () {
      route.style.strokeDasharray = 'none';
      route.style.strokeDashoffset = '0';
      show(pinArr);
      label(labArr, b, arr.name, b.y >= a.y);
      truck.setAttribute('transform', 'translate(' + b.x.toFixed(1) + ' ' + (b.y - 16).toFixed(1) + ')');
      show(truck);
      if (bubbleHtml) setBubble(mid, bubbleHtml);
      if (done) done(my);
    };
    if (reduce) { finish(); return; }
    route.style.strokeDasharray = len + ' ' + len;
    route.style.strokeDashoffset = String(len);
    show(truck);
    var dur = Math.min(2200, 900 + len * 3.2), start = null;
    var step = function (t) {
      if (my !== token) return;
      if (start === null) start = t;
      var k = Math.min(1, (t - start) / dur);
      var e = k < .5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      route.style.strokeDashoffset = String(len * (1 - e));
      var pt = route.getPointAtLength(len * e);
      var ahead = route.getPointAtLength(Math.min(len, len * e + 1));
      var flip = ahead.x < pt.x - .01 ? ' scale(-1 1)' : '';
      truck.setAttribute('transform', 'translate(' + pt.x.toFixed(1) + ' ' + (pt.y - 10).toFixed(1) + ')' + flip);
      if (k < 1) raf = requestAnimationFrame(step); else finish();
    };
    raf = requestAnimationFrame(step);
  }

  /* ── Boucle d'exemples ───────────────────────────────────────────────── */
  var EXAMPLES = [
    [{ name: 'Lille', lat: 50.6292, lon: 3.0573 }, { name: 'Marseille', lat: 43.2965, lon: 5.3698 }],
    [{ name: 'Rennes', lat: 48.1173, lon: -1.6778 }, { name: 'Lyon', lat: 45.764, lon: 4.8357 }],
    [{ name: 'Bordeaux', lat: 44.8378, lon: -0.5792 }, { name: 'Strasbourg', lat: 48.5734, lon: 7.7521 }],
    [{ name: 'Paris', lat: 48.8566, lon: 2.3522 }, { name: 'Nice', lat: 43.7102, lon: 7.262 }]
  ];
  var mode = 'example', exIndex = 0, exTimer = null, visible = true;
  function playExample() {
    clearTimeout(exTimer);
    if (mode !== 'example') return;
    tag.hidden = false;
    var ex = EXAMPLES[exIndex % EXAMPLES.length];
    draw(ex[0], ex[1], { sub: ex[0].name + ' → ' + ex[1].name }, function (t) {
      if (reduce) return; // une seule image fixe
      exTimer = setTimeout(function () {
        if (t !== token || mode !== 'example') return;
        exIndex++;
        if (visible && !document.hidden) playExample(); else exTimer = null;
      }, 2600);
    });
  }

  /* ── Trajet réel ─────────────────────────────────────────────────────── */
  var has = function (p) { return !!p && typeof p.lat === 'number' && typeof p.lon === 'number' && !isNaN(p.lat); };
  var inMetro = function (p) { return p.lat > 41.2 && p.lat < 51.3 && p.lon > -5.4 && p.lon < 9.8; };
  var nameOf = function (p) { return (p.city || p.label || '').split(',')[0]; };
  var resumeTimer = null;

  document.addEventListener('mc:places', function (e) {
    var d = e.detail || {}, dep = d.dep, arr = d.arr;
    clearTimeout(resumeTimer);
    if (has(dep) && has(arr) && inMetro(dep) && inMetro(arr)) {
      mode = 'real';
      clearTimeout(exTimer);
      tag.hidden = true;
      draw({ name: nameOf(dep), lat: dep.lat, lon: dep.lon }, { name: nameOf(arr), lat: arr.lat, lon: arr.lon }, { sub: nameOf(dep) + ' → ' + nameOf(arr) });
    } else if (has(dep) && inMetro(dep)) {
      mode = 'partial';
      clearTimeout(exTimer);
      token++;
      cancelAnimationFrame(raf);
      tag.hidden = true;
      hideAll();
      var a = xy(dep);
      place(pinDep, a); place(pulse, a);
      show(pinDep); show(pulse);
      label(labDep, a, nameOf(dep), false);
    } else if (mode !== 'example') {
      // Adresses effacées : on reprend l'exemple après un court instant
      resumeTimer = setTimeout(function () { mode = 'example'; playExample(); }, 1200);
    }
  });

  /* Pause quand la carte n'est pas visible (économie de batterie) */
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible && mode === 'example' && !exTimer) playExample();
    }).observe(card);
  }
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden && visible && mode === 'example' && !exTimer) playExample();
  });

  hideAll();
  playExample();
  // Adresses déjà connues (ville préremplie, demande reprise) : on les affiche tout de suite
  var st = window.MC_FORM && window.MC_FORM.state;
  if (st && (has(st.dep) || has(st.arr))) {
    document.dispatchEvent(new CustomEvent('mc:places', { detail: { dep: st.dep, arr: st.arr } }));
  }
})();
