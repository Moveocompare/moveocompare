/* ==========================================================================
   Moveocompare — demande de devis (V8, premier geste en un tap)

   <div data-lead-form>        première question posée dans la page : « Vous déménagez : »
                               Studio / T2 / T3 / Maison. Un tap ouvre le parcours à l'étape
                               du trajet, le logement déjà compté comme fait.
                               Attributs facultatifs : data-depart-label, data-depart-lat,
                               data-depart-lon (pages villes : départ prérempli), data-arrivee-label,
                               data-arrivee-lat, data-arrivee-lon (pages trajets), data-note
                               (ligne de réassurance), data-theme="dark" (sur fond sombre).
   Le reste des questions s'ouvre dans un panneau : plein écran sur mobile,
   panneau latéral sur ordinateur. Une question par écran.
   Le calcul du prix est dans js/tarifs.js (chargé avant ce fichier).
   ========================================================================== */
var LEAD_CONFIG = {
  submitUrl: '/api/devis',          // route du serveur : vérifie la demande et envoie les e-mails (Resend)
  geocodeUrl: 'https://data.geopf.fr/geocodage/search',
  geocodeTimeout: 4000,
  submitTimeout: 15000,
  sessionKey: 'mc_form_v3'
};

(function () {
  'use strict';

  var P = window.MC_PRICING;
  var MC = window.MC || {
    track: function () {}, conversion: function (cb) { if (cb) cb(); },
    getAttribution: function () { return {}; }, getOrigin: function () { return {}; },
    session: { set: function () {}, get: function () { return null; }, remove: function () {} }
  };
  if (!P) return;

  var scriptEl = document.currentScript || document.querySelector('script[src*="lead-form.js"]');
  var ROOT_URL = scriptEl ? new URL('../', scriptEl.src) : new URL('./', window.location.href);
  var link = function (p) { return new URL(p, ROOT_URL).href; };
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ── Outils ─────────────────────────────────────────────────────────── */
  var ICONS = {
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><path d="M12 16.5h.01"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>'
  };
  var icon = function (n, cls) {
    return '<svg class="icon ' + (cls || '') + '" viewBox="0 0 24 24" aria-hidden="true" focusable="false">' + ICONS[n] + '</svg>';
  };
  var esc = function (s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };
  var today = new Date();
  var iso = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
  var maxDate = new Date(today.getFullYear() + 2, today.getMonth(), today.getDate());
  var TYPE_LABEL = { studio: 'studio', t2: 'T2', t3: 'T3', t4: 'T4 et +', maison: 'maison' };
  var typeLabel = function (t) { return TYPE_LABEL[t] || t; };
  var placeName = function (p) { return (p && (p.city || (p.label || '').split(',')[0])) || ''; };

  /* ── État partagé ───────────────────────────────────────────────────── */
  var state = {
    dep: { label: '' }, arr: { label: '' },
    date: '', flex: 'fixe', type: '', etageDep: '', ascDep: '', etageArr: '', ascArr: '', quantite: 'normal',
    volumeManuel: null, services: [], prenom: '', tel: '', email: '', moment: '',
    screen: -1, tracked: {}, sent: false
  };
  var quicks = [];

  /* ======================================================================
     Autocomplétion d'adresse (Géoplateforme IGN)
     ====================================================================== */
  function addressField(pfx, key, label, placeholder, ico, ac) {
    var id = pfx + '-' + key;
    return '' +
      '<div class="field ac" data-ac="' + key + '">' +
        '<label class="field__label" for="' + id + '">' + label + '</label>' +
        '<div class="input-wrap">' + icon(ico, 'input-ico') +
          '<input id="' + id + '" class="input input--icon" type="text" name="' + (key === 'dep' ? 'adresse-depart' : 'adresse-arrivee') + '" ' +
            'autocomplete="' + ac + '" autocapitalize="off" spellcheck="false" enterkeyhint="next" ' +
            'role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="' + id + '-list" ' +
            'aria-describedby="' + id + '-status ' + id + '-err" placeholder="' + placeholder + '">' +
          icon('check', 'input-ok') +
          '<ul class="ac__list" id="' + id + '-list" role="listbox" aria-label="Suggestions d\'adresses" hidden></ul>' +
        '</div>' +
        '<p class="ac__status" id="' + id + '-status" aria-live="polite"></p>' +
        '<p class="field__error" id="' + id + '-err" role="alert"></p>' +
      '</div>';
  }

  function setupAutocomplete(root, pfx, key, onChoose) {
    var input = root.querySelector('#' + pfx + '-' + key);
    var list = root.querySelector('#' + pfx + '-' + key + '-list');
    var status = root.querySelector('#' + pfx + '-' + key + '-status');
    var err = root.querySelector('#' + pfx + '-' + key + '-err');
    var wrap = input.closest('.ac');
    var timer = null, ctrl = null, items = [], active = -1, tried = false;
    var place = { label: '' };

    function open() { list.hidden = false; input.setAttribute('aria-expanded', 'true'); }
    function close() { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; }
    function markValid() { input.closest('.input-wrap').classList.toggle('is-valid', P.hasCoords(place) && !input.getAttribute('aria-invalid')); }
    function validate() {
      tried = true;
      var v = input.value.trim(), msg = '';
      if (!v) msg = key === 'dep' ? 'Indiquez d\'où vous partez. Une ville suffit.' : 'Indiquez où vous emménagez. Une ville suffit.';
      else if (v.length < 2) msg = 'Cette adresse semble incomplète.';
      err.textContent = msg;
      if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
      markValid();
      return !msg;
    }
    function toPlace(f) {
      var p = f.properties || {}, c = (f.geometry && f.geometry.coordinates) || [];
      return { label: p.label || '', name: p.name || p.label || '', cp: p.postcode || '', city: p.city || '', citycode: p.citycode || '', type: p.type || '',
        lon: typeof c[0] === 'number' ? c[0] : null, lat: typeof c[1] === 'number' ? c[1] : null };
    }
    function render() {
      if (!items.length) {
        list.innerHTML = '<li class="ac__empty" role="option" aria-disabled="true">Aucune adresse trouvée. Vous pouvez continuer avec votre saisie.</li>';
        open();
        return;
      }
      list.innerHTML = items.map(function (it, i) {
        var main = it.type === 'municipality' ? it.city : it.name;
        var sub = [it.cp, it.type === 'municipality' ? '' : it.city].filter(Boolean).join(' ');
        return '<li class="ac__item" role="option" id="' + pfx + '-' + key + '-opt-' + i + '" data-i="' + i + '" aria-selected="false">' +
          icon('pin') + '<span>' + esc(main) + (sub ? '<small>' + esc(sub) + '</small>' : '') + '</span></li>';
      }).join('');
      open();
    }
    function highlight(i) {
      var opts = list.querySelectorAll('.ac__item');
      if (!opts.length) return;
      active = (i + opts.length) % opts.length;
      opts.forEach(function (o, j) { o.setAttribute('aria-selected', j === active ? 'true' : 'false'); });
      input.setAttribute('aria-activedescendant', opts[active].id);
      opts[active].scrollIntoView({ block: 'nearest' });
    }
    function choose(i) {
      var chosen = items[i];
      if (!chosen) return;
      input.value = chosen.label;
      place = chosen;
      err.textContent = '';
      input.removeAttribute('aria-invalid');
      status.textContent = '';
      close();
      markValid();
      if (onChoose) onChoose(key, place);
      document.dispatchEvent(new CustomEvent('mc:form-started'));
      var other = root.querySelector('#' + pfx + '-arr');
      if (key === 'dep' && other && !other.value.trim()) other.focus();
    }
    function search(q) {
      var my = ('AbortController' in window) ? new AbortController() : null;
      ctrl = my || {};
      var mine = ctrl;
      var t = setTimeout(function () { if (my) my.abort(); }, LEAD_CONFIG.geocodeTimeout);
      fetch(LEAD_CONFIG.geocodeUrl + '?q=' + encodeURIComponent(q) + '&limit=5&autocomplete=1&index=address', my ? { signal: my.signal } : {})
        .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
        .then(function (data) {
          if (mine !== ctrl) return;
          items = (data.features || []).map(toPlace).filter(function (p) { return p.label; }).slice(0, 5);
          status.textContent = '';
          if (document.activeElement === input) render();
        })
        .catch(function () {
          if (mine !== ctrl) return;
          items = [];
          close();
          status.textContent = 'Suggestions indisponibles pour le moment. Saisissez votre adresse librement, puis continuez.';
        })
        .then(function () { clearTimeout(t); });
    }

    input.addEventListener('input', function () {
      place = { label: input.value.trim() };
      if (onChoose) onChoose(key, place, true);
      if (tried) validate(); else markValid();
      clearTimeout(timer);
      if (ctrl && ctrl.abort) ctrl.abort();
      ctrl = null;
      var q = input.value.trim();
      if (q.length < 3) { items = []; close(); status.textContent = ''; return; }
      timer = setTimeout(function () { search(q); }, 300);
    });
    input.addEventListener('keydown', function (e) {
      var opened = !list.hidden && list.querySelector('.ac__item');
      if (e.key === 'ArrowDown') { if (opened) { e.preventDefault(); highlight(active + 1); } }
      else if (e.key === 'ArrowUp') { if (opened) { e.preventDefault(); highlight(active - 1); } }
      else if (e.key === 'Enter') {
        if (opened && active >= 0) { e.preventDefault(); choose(active); }
        else if (!list.hidden) { e.preventDefault(); close(); }
      } else if (e.key === 'Escape') {
        if (!list.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
      } else if (e.key === 'Tab') { close(); }
    });
    list.addEventListener('mousedown', function (e) { e.preventDefault(); });
    list.addEventListener('click', function (e) {
      var li = e.target.closest('.ac__item');
      if (li) choose(parseInt(li.getAttribute('data-i'), 10));
    });
    document.addEventListener('pointerdown', function (e) { if (!list.hidden && !wrap.contains(e.target)) close(); });

    return {
      validate: validate,
      get: function () { return place; },
      set: function (p) {
        place = p && p.label ? p : { label: '' };
        input.value = place.label || '';
        err.textContent = '';
        input.removeAttribute('aria-invalid');
        markValid();
      },
      input: input
    };
  }

  /* ======================================================================
     Première question, posée dans la page : le logement, en un tap
     ====================================================================== */
  var QUICK_TYPES = [['studio', 'Studio'], ['t2', 'T2'], ['t3', 'T3'], ['maison', 'Maison']];
  function createQuick(mount, index) {
    var pfx = index === 0 ? 'mc' : 'mc' + (index + 1);
    var note = mount.getAttribute('data-note') || 'Votre numéro n\'est demandé qu\'après l\'estimation.';
    mount.innerHTML = '<div class="quick' + (mount.getAttribute('data-theme') === 'dark' ? ' quick--dark' : '') + '">' +
      '<p class="quick__q" id="' + pfx + '-q">Vous déménagez\u00a0:</p>' +
      '<div class="quick__types" role="group" aria-labelledby="' + pfx + '-q">' +
        QUICK_TYPES.map(function (t) {
          // Volume indicatif : celui du moteur de prix (quantité d'affaires « normale »)
          var v = P.VOLUMES.logement[t[0]];
          return '<button type="button" class="quick__type" data-quick-type="' + t[0] + '"><span class="quick__name">' + t[1] + '</span>' +
            '<small class="quick__vol">environ ' + v + '\u00a0m³</small>' + icon('arrow', 'icon--sm') + '</button>';
        }).join('') +
      '</div>' +
      '<button type="button" class="quick__resume" data-quick-resume hidden>Reprendre ma demande' + icon('arrow', 'icon--sm') + '</button>' +
      // Réassurance : 3 mentions avec coche verte, puis la précision sur le numéro, plus petite
      '<ul class="quick__ok">' + ['Gratuit', 'Sans engagement', 'Prix immédiat'].map(function (t) { return '<li>' + icon('check', 'icon--sm') + t + '</li>'; }).join('') + '</ul>' +
      '<p class="quick__note">' + esc(note) + '</p>' +
      '</div>';
    var q = { el: mount.firstChild };
    var ds = mount.dataset;
    if (ds.departLabel) q.dep = { label: ds.departLabel, city: ds.departLabel, cp: '', lat: ds.departLat ? parseFloat(ds.departLat) : null, lon: ds.departLon ? parseFloat(ds.departLon) : null, prefilled: true };
    // Pages trajets : arrivée préremplie aussi (data-arrivee-label, -lat, -lon, -citycode)
    if (ds.arriveeLabel) q.arr = { label: ds.arriveeLabel, city: ds.arriveeLabel, cp: '', citycode: ds.arriveeCitycode || '', lat: ds.arriveeLat ? parseFloat(ds.arriveeLat) : null, lon: ds.arriveeLon ? parseFloat(ds.arriveeLon) : null, prefilled: true };
    if (q.dep && ds.departCitycode) q.dep.citycode = ds.departCitycode;
    mount.addEventListener('click', function (e) {
      var b = e.target.closest('[data-quick-type]');
      if (b) {
        // Retour immédiat : la bordure passe en orange, puis le formulaire s'ouvre
        quicks.forEach(function (x) { Array.prototype.forEach.call(x.el.querySelectorAll('.is-picked'), function (y) { y.classList.remove('is-picked'); }); });
        b.classList.add('is-picked');
        setTimeout(function () { b.classList.remove('is-picked'); }, 900);
        state.type = b.getAttribute('data-quick-type');
        if (q.dep && !(state.dep && state.dep.label)) state.dep = q.dep;
        if (q.arr && !(state.arr && state.arr.label)) state.arr = q.arr;
        MC.track('form_start', { form_location: location.pathname, logement: state.type });
        flow.writeForm();
        setTimeout(function () { flow.open(flow.index('trajet')); }, 180); // le temps de voir la bordure orange
        return;
      }
      if (e.target.closest('[data-quick-resume]')) flow.open(state.screen > 0 ? state.screen : flow.index('trajet'));
    });
    return q;
  }
  // « Reprendre ma demande » : visible dès qu'une demande est commencée au-delà du trajet
  function syncResume() {
    var on = state.screen > 1 && !state.sent;
    quicks.forEach(function (q) { var r = q.el.querySelector('[data-quick-resume]'); if (r) r.hidden = !on; });
    if (on) document.dispatchEvent(new CustomEvent('mc:form-started'));
  }

  /* ======================================================================
     Parcours (panneau)
     ====================================================================== */
  var flow = (function () {
    // Étages en tranches, un tap ; l'étage retenu pour le prix est dans tarifs.js (TARIFS.etages)
    var FLOORS = [{ value: '0', label: 'RDC' }, { value: '1-2', label: '1-2' }, { value: '3-4', label: '3-4' }, { value: '5+', label: '5 et plus' }];
    function floorBlock(side, title) {
      var E = side === 'dep' ? 'etageDep' : 'etageArr', A = side === 'dep' ? 'ascDep' : 'ascArr';
      return '<fieldset class="group floor" data-floor="' + side + '"><legend class="floor__title">' + title + '</legend>' +
        (side === 'dep' ? '<p class="floor__house" data-floor-house hidden>Maison : pas d\'étage à préciser.</p>' : '') +
        '<div class="floor__pick"' + (side === 'dep' ? ' data-floor-pick' : '') + '><p class="floor__label" id="mf-' + E + '-l">Étage</p>' +
        tiles(E, 'radio', FLOORS, 'tiles--4').replace('<div class="tiles tiles--4">', '<div class="tiles tiles--4" role="radiogroup" aria-labelledby="mf-' + E + '-l">') +
        '<div class="floor__asc" data-asc="' + side + '" hidden><p class="floor__label" id="mf-' + A + '-l">Ascenseur ?</p>' +
        tiles(A, 'radio', [{ value: 'oui', label: 'Oui' }, { value: 'non', label: 'Non' }], 'tiles--2').replace('<div class="tiles tiles--2">', '<div class="tiles tiles--2" role="radiogroup" aria-labelledby="mf-' + A + '-l">') +
        '</div></div></fieldset>';
    }

    function tiles(name, type, options, cls) {
      return '<div class="tiles ' + (cls || '') + '">' + options.map(function (o) {
        return '<label class="tile' + (type === 'checkbox' ? ' tile--check' : '') + '">' +
          '<input type="' + type + '" name="' + name + '" value="' + o.value + '"' + (o.checked ? ' checked' : '') + '>' +
          '<span><strong>' + o.label + '</strong>' + (o.small ? '<small>' + o.small + '</small>' : '') + '</span></label>';
      }).join('') + '</div>';
    }
    function textField(key, label, attrs, help) {
      var id = 'mf-' + key;
      return '<div class="field"><label class="field__label" for="' + id + '">' + label + '</label>' +
        '<div class="input-wrap"><input id="' + id + '" class="input" ' + attrs + ' aria-describedby="' + (help ? id + '-help ' : '') + id + '-err">' + icon('check', 'input-ok') + '</div>' +
        (help ? '<p class="field__hint" id="' + id + '-help">' + help + '</p>' : '') +
        '<p class="field__error" id="' + id + '-err" role="alert"></p></div>';
    }
    function screen(key, title, sub, body) {
      return '<section class="screen" data-screen="' + key + '" aria-labelledby="ms-' + key + '" hidden>' +
        '<h2 class="screen__title" id="ms-' + key + '" tabindex="-1">' + title.replace(/([0-9A-Za-zÀ-ÿ'’]+(?:-[0-9A-Za-zÀ-ÿ'’]+)+)/g, '<span class="nw">$1</span>') + '</h2>' + // jamais de coupure après un trait d'union
        (sub ? '<p class="screen__sub">' + sub + '</p>' : '') + body + '</section>';
    }

    var SCREENS = ['logement', 'trajet', 'date', 'acces', 'volume', 'services', 'estimation', 'contact'];

    var root = document.createElement('div');
    root.className = 'flow';
    root.id = 'flow';
    root.hidden = true;
    root.innerHTML = '' +
      '<div class="flow__backdrop" data-flow-close></div>' +
      '<div class="flow__panel" role="dialog" aria-modal="true" aria-label="Votre demande de devis">' +
        '<div class="flow__top">' +
          '<div class="flow__nav">' +
            '<button type="button" class="flow__back" data-flow-back>' + icon('back') + '<span>Retour</span></button>' +
            '<span class="flow__count" data-flow-count></span>' +
            '<button type="button" class="flow__close" data-flow-close aria-label="Fermer et revenir à la page">' + icon('close') + '</button>' +
          '</div>' +
          '<div class="flow__progress" role="progressbar" aria-label="Progression" aria-valuemin="1" aria-valuemax="8" aria-valuenow="1"><span></span></div>' +
          '<p class="flow__trip" data-flow-trip></p>' +
        '</div>' +
        '<form class="flow__body" novalidate>' +
          '<div class="flow__screens">' +
          screen('logement', 'Vous quittez quel type de logement ?', '',
            '<fieldset class="group" aria-describedby="mf-type-err"><legend class="sr-only">Type de logement</legend>' +
            tiles('type', 'radio', [
              { value: 'studio', label: 'Studio', small: 'environ 10 m³' }, { value: 't2', label: 'T2', small: 'environ 20 m³' },
              { value: 't3', label: 'T3', small: 'environ 30 m³' }, { value: 't4', label: 'T4 et plus', small: 'environ 45 m³' },
              { value: 'maison', label: 'Maison', small: 'environ 60 m³' }
            ], 'tiles--stack') + '<p class="field__error" id="mf-type-err" role="alert"></p></fieldset>') +
          screen('trajet', 'D\'où partez-vous, et où allez-vous ?', 'Une ville suffit. L\'adresse exacte affine l\'estimation.',
            addressField('mf', 'dep', 'Vous partez de', 'Ville ou adresse de départ', 'pin', 'address-line1') +
            addressField('mf', 'arr', 'Vous arrivez à', 'Ville ou adresse d\'arrivée', 'flag', 'off')) +
          screen('date', 'Quand souhaitez-vous déménager ?', 'Une date approximative suffit. Les prix varient selon la saison.',
            textField('date', 'Date souhaitée', 'type="date" name="date" min="' + iso(today) + '" max="' + iso(maxDate) + '"') +
            '<fieldset class="group"><legend class="field__label">Vos dates sont-elles flexibles ?</legend>' +
            tiles('flex', 'radio', [{ value: 'fixe', label: 'Date fixe', checked: true }, { value: 'semaine', label: '±\u00a01\u00a0semaine' }, { value: 'mois', label: '±\u00a01\u00a0mois' }], 'tiles--3') + '</fieldset>') +
          screen('acces', 'Quels étages ?', 'Sans ascenseur, il faut plus de temps : le prix en tient compte.',
            floorBlock('dep', 'Au départ') + floorBlock('arr', 'À l\'arrivée')) +
          screen('volume', 'Vous avez beaucoup d\'affaires ?', 'Nous en déduisons le volume. Vous pouvez le corriger si vous le connaissez.',
            '<fieldset class="group"><legend class="sr-only">Quantité d\'affaires</legend>' +
            tiles('quantite', 'radio', [
              { value: 'peu', label: 'Peu', small: 'logement peu meublé' },
              { value: 'normal', label: 'Normalement', small: 'meublé classique', checked: true },
              { value: 'beaucoup', label: 'Beaucoup', small: 'très meublé, cave ou grenier' }
            ], 'tiles--stack') + '</fieldset>' +
            '<div class="volume-line"><span data-volume-text></span><button type="button" class="btn--link" data-volume-edit>Modifier</button></div>' +
            '<div class="field" data-volume-box hidden><label class="field__label" for="mf-volume">Volume à déménager (m³)</label>' +
              '<div class="volume-edit"><input id="mf-volume" class="input" type="number" inputmode="decimal" min="0.5" max="300" step="0.5" name="volume" aria-describedby="mf-volume-hint mf-volume-warn"><span>m³</span></div>' +
              '<p class="field__hint" id="mf-volume-hint">Le volume de vos meubles et cartons, en mètres cubes. Pas la surface du logement.</p>' +
              '<div id="mf-volume-warn" aria-live="polite"></div></div>') +
          screen('services', 'Besoin d\'un coup de main en plus ?', 'Facultatif. Sans rien cocher, les déménageurs chiffrent le chargement, le transport et le déchargement.',
            tiles('services', 'checkbox', [
              { value: 'emballage', label: 'Emballage des cartons', small: 'les déménageurs emballent pour vous' },
              { value: 'montage', label: 'Démontage et remontage', small: 'lits, armoires, cuisine' },
              { value: 'gardeMeuble', label: 'Garde-meuble', small: 'si vos dates ne coïncident pas' }
            ], 'tiles--stack')) +
          screen('estimation', 'Votre estimation', '', '<div class="estimate" data-estimate tabindex="-1" aria-live="polite"></div><div data-season></div>') +
          screen('contact', 'Où les déménageurs peuvent-ils vous joindre ?', 'Chacun vous contacte une seule fois, pour établir son devis.',
            textField('prenom', 'Prénom', 'type="text" name="prenom" autocomplete="given-name" autocapitalize="words" enterkeyhint="next" maxlength="60"') +
            textField('tel', 'Téléphone', 'type="tel" name="telephone" autocomplete="tel" inputmode="tel" enterkeyhint="next" placeholder="06 12 34 56 78"', 'Seuls les déménageurs qui couvrent votre trajet vous appellent, 5 au maximum.') +
            '<fieldset class="group group--moment"><legend class="field__label">Quand préférez-vous être appelé ? <span class="field__opt">Facultatif</span></legend>' +
            tiles('moment', 'radio', [{ value: 'matin', label: 'Matin' }, { value: 'midi', label: 'Midi' }, { value: 'soir', label: 'Soir' }], 'tiles--3') + '</fieldset>' +
            textField('email', 'E-mail', 'type="email" name="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="vous@exemple.fr"', 'Pour recevoir les devis par écrit.') +
            '<div class="hp" aria-hidden="true"><label for="mf-website">Ne pas remplir ce champ</label><input id="mf-website" type="text" name="website" tabindex="-1" autocomplete="off"></div>' +
            '<div data-submit-error></div>' +
            '<p class="legal-line">Gratuit, sans engagement. En envoyant votre demande, vous acceptez les <a href="' + link('cgu') + '" target="_blank" rel="noopener">conditions d\'utilisation</a>.</p>') +
          '</div>' +
          '<div class="flow__foot">' +
            '<div class="flow__consent" data-consent-wrap hidden><label class="consent"><input type="checkbox" name="consentement" id="mf-consent" aria-describedby="mf-consent-err">' +
            '<span>J\'accepte que ma demande soit transmise aux déménageurs partenaires concernés, pour recevoir leurs devis. <a href="' + link('politique-confidentialite') + '" target="_blank" rel="noopener">Confidentialité</a></span></label>' +
            '<p class="field__error" id="mf-consent-err" role="alert"></p></div>' +
            '<p class="flow__hint" id="mf-flow-hint" data-flow-hint aria-live="polite" hidden></p>' +
            '<button type="submit" class="btn btn--primary btn--lg btn--block" data-flow-next><span data-flow-next-label>Continuer</span>' + icon('arrow') + '</button></div>' +
        '</form>' +
      '</div>';
    document.body.appendChild(root);

    var panel = root.querySelector('.flow__panel');
    var form = root.querySelector('form');
    var scroller = root.querySelector('.flow__body');
    var $ = function (s) { return root.querySelector(s); };
    var $$ = function (s) { return Array.prototype.slice.call(root.querySelectorAll(s)); };
    var checked = function (n) { var el = form.querySelector('input[name="' + n + '"]:checked'); return el ? el.value : ''; };
    var setRadio = function (n, v) { var el = v && form.querySelector('input[name="' + n + '"][value="' + v + '"]'); if (el) el.checked = true; };
    var current = 0, isOpen = false, lastFocus = null, pushed = false;
    var onPlace = function (key, place) { state[key] = place; save(); };
    var ac = { dep: setupAutocomplete(form, 'mf', 'dep', onPlace), arr: setupAutocomplete(form, 'mf', 'arr', onPlace) };

    /* Lecture et écriture des réponses */
    function readForm() {
      state.date = $('#mf-date').value;
      state.flex = checked('flex') || 'fixe';
      state.type = checked('type');
      state.etageDep = checked('etageDep'); state.ascDep = checked('ascDep');
      state.etageArr = checked('etageArr'); state.ascArr = checked('ascArr');
      state.quantite = checked('quantite') || 'normal';
      state.services = $$('input[name="services"]:checked').map(function (s) { return s.value; });
      state.prenom = $('#mf-prenom').value.trim();
      state.tel = $('#mf-tel').value.trim();
      state.email = $('#mf-email').value.trim();
      state.moment = checked('moment');
    }
    function writeForm() {
      $('#mf-date').value = state.date || '';
      setRadio('flex', state.flex); setRadio('type', state.type); setRadio('quantite', state.quantite);
      setRadio('etageDep', state.etageDep); setRadio('ascDep', state.ascDep); setRadio('etageArr', state.etageArr); setRadio('ascArr', state.ascArr);
      $$('input[name="services"]').forEach(function (s) { s.checked = state.services.indexOf(s.value) !== -1; });
      $('#mf-prenom').value = state.prenom || ''; $('#mf-tel').value = state.tel || ''; $('#mf-email').value = state.email || '';
      setRadio('moment', state.moment);
      ac.dep.set(state.dep); ac.arr.set(state.arr);
      syncAcces(); renderVolume();
    }

    /* Trajet */
    function km() { return (P.hasCoords(state.dep) && P.hasCoords(state.arr)) ? P.roadKm(state.dep, state.arr) : null; }
    function renderTrip() {
      var d = placeName(state.dep), a = placeName(state.arr), k = km(), key = SCREENS[current];
      var parts = [];
      if (d && a && key !== 'trajet') parts.push('<strong>' + esc(d) + ' <span aria-hidden="true">→</span><span class="sr-only"> vers </span> ' + esc(a) + '</strong>' + (k != null ? ', ' + (k < P.TARIFS.courteDistanceKm ? 'trajet court' : P.num(k) + '\u00a0km') : ''));
      if (state.type && key !== 'logement') parts.push(parts.length ? typeLabel(state.type) : '<strong>' + esc(typeLabel(state.type).replace(/^./, function (c) { return c.toUpperCase(); })) + '</strong>');
      // Volume venu du calculateur : rappelé pour montrer que le calcul est repris
      if (state.volumeSource === 'calculateur' && state.volumeManuel != null && parts.length) parts.push(P.vol(state.volumeManuel) + '\u00a0m³ calculés');
      $('[data-flow-trip]').innerHTML = parts.length ? 'Votre déménagement : ' + parts.join(', ') : '';
    }

    /* Volume */
    function autoVolume() { return P.autoVolume(state.type, state.quantite); }
    function volume() { return state.volumeManuel != null ? state.volumeManuel : autoVolume(); }
    function volumeAlert() {
      var v = volume();
      if (!state.type || v == null || state.volumeManuel == null) return '';
      return v > P.VOLUMES.maxPlausible[state.type] ? P.vol(v) + ' m³ indiqués pour un ' + typeLabel(state.type) + ' (habituellement ' + P.VOLUMES.habituel[state.type] + ' m³) : confusion m² / m³ possible' : '';
    }
    function renderVolume() {
      var v = volume();
      $('[data-volume-text]').innerHTML = v == null ? '' : 'Volume estimé : <strong>environ ' + P.vol(v) + ' m³</strong>' + (state.volumeManuel != null ? ' (votre saisie)' : '');
      var warn = $('#mf-volume-warn');
      if (volumeAlert()) {
        warn.innerHTML = '<div class="notice">' + icon('info') + '<div><p>Vous avez indiqué <strong>' + P.vol(v) + ' m³</strong> pour un ' + typeLabel(state.type) +
          ', qui représente en général ' + P.VOLUMES.habituel[state.type] + ' m³. S\'agit-il bien du volume en m³, et non de la surface en m² ?</p>' +
          '<button type="button" class="btn--link" data-volume-reset>Revenir à environ ' + autoVolume() + ' m³</button></div></div>';
      } else warn.innerHTML = '';
    }
    // Départ en maison : pas d'étage à préciser. Ascenseur demandé seulement au-dessus du rez-de-chaussée.
    function depIsHouse() { return state.type === 'maison'; }
    function needsAsc(side) { var e = side === 'dep' ? state.etageDep : state.etageArr; return !!e && e !== '0' && !(side === 'dep' && depIsHouse()); }
    function accesMissing() {
      var dep = depIsHouse() || !!state.etageDep, arr = !!state.etageArr;
      // Dans l'ordre de l'écran : départ (étage, ascenseur), puis arrivée
      if (!dep && !arr) return 'Choisissez l\'étage au départ et à l\'arrivée.';
      if (!dep) return 'Choisissez l\'étage au départ.';
      if (needsAsc('dep') && !state.ascDep) return 'Indiquez s\'il y a un ascenseur au départ.';
      if (!arr) return 'Choisissez l\'étage à l\'arrivée.';
      if (needsAsc('arr') && !state.ascArr) return 'Indiquez s\'il y a un ascenseur à l\'arrivée.';
      return '';
    }
    function syncAcces() {
      $('[data-floor-house]').hidden = !depIsHouse();
      $('[data-floor-pick]').hidden = depIsHouse();
      $('[data-asc="dep"]').hidden = !needsAsc('dep');
      $('[data-asc="arr"]').hidden = !needsAsc('arr');
      syncNext();
    }
    // « Continuer » reste inactif tant qu'il manque un étage (ou un ascenseur), avec la phrase qui dit quoi
    function syncNext() {
      var btn = $('[data-flow-next]'), hint = $('[data-flow-hint]');
      if (!btn || !hint) return;
      var miss = SCREENS[current] === 'acces' ? accesMissing() : '';
      hint.textContent = miss; hint.hidden = !miss;
      btn.classList.toggle('is-inactive', !!miss);
      if (miss) btn.setAttribute('aria-disabled', 'true'); else btn.removeAttribute('aria-disabled');
      if (miss) btn.setAttribute('aria-describedby', 'mf-flow-hint'); else btn.removeAttribute('aria-describedby');
    }
    function accesParams() {
      var a = [];
      if (!depIsHouse()) a.push({ cote: 'Départ', etage: state.etageDep, ascenseur: state.ascDep });
      a.push({ cote: 'Arrivée', etage: state.etageArr, ascenseur: state.ascArr });
      return a;
    }

    /* Estimation */
    function params() {
      return { dep: state.dep, arr: state.arr, volume: volume(), type: state.type, acces: accesParams(),
        mois: state.date ? parseInt(state.date.split('-')[1], 10) : null, services: state.services };
    }
    function renderEstimate() {
      var est = P.estimate(params());
      var box = $('[data-estimate]');
      var trajet = esc(placeName(state.dep)) + ' → ' + esc(placeName(state.arr));
      var html;
      if (est.surMesure) {
        var why = {
          'hors-metropole': 'Votre trajet sort de France métropolitaine : les déménageurs vous feront une proposition adaptée.',
          'corse': 'Un trajet avec traversée maritime demande une étude au cas par cas.',
          'adresse': 'Nous n\'avons pas pu situer précisément vos adresses. Les déménageurs vous feront une proposition adaptée.',
          'volume': 'Les déménageurs vous feront une proposition adaptée.'
        }[est.raison];
        html = '<p class="estimate__value estimate__value--text">Devis sur mesure</p><p class="estimate__meta">' + trajet + '</p><p class="estimate__note">' + why + '</p>';
        state.estimation = 'Devis sur mesure';
        state.distance = est.raison === 'adresse' ? 'non calculée (adresse non localisée)' : 'non calculée';
      } else {
        var range = P.num(est.bas) + '\u00a0à\u00a0' + P.euros(est.haut);
        html = '<p class="estimate__label">Prix habituel pour votre déménagement</p>' +
          '<p class="estimate__value">' + range + '</p>' +
          '<p class="estimate__meta">' + trajet + ' · ' + (est.court ? 'trajet court' : P.num(est.km) + ' km') + ' · environ ' + P.vol(est.volume) + ' m³</p>' +
          '<button type="button" class="estimate__why" aria-expanded="false" aria-controls="mf-why" data-why>Pourquoi ce prix ?</button>' +
          '<div class="estimate__detail" id="mf-why" hidden><dl>' +
            est.detail.map(function (d) { return '<div><dt>' + esc(d.libelle) + '</dt><dd>' + (d.montant ? P.euros(d.montant) : 'inclus') + '</dd></div>'; }).join('') +
            '<div class="estimate__total"><dt>Calcul central</dt><dd>' + P.euros(est.total) + '</dd></div>' +
          '</dl><p>La fourchette va de ' + Math.round((1 - P.TARIFS.fourchette.bas) * 100) + ' % en dessous à ' + Math.round((P.TARIFS.fourchette.haut - 1) * 100) + ' % au-dessus, pour tenir compte des écarts entre déménageurs.</p>' +
          '<p><a href="/comment-nous-fonctionnons#prix">Comment le prix est calculé et les déménageurs choisis</a></p></div>' +
          '<p class="estimate__note">Estimation indicative. Le devis définitif dépend du déménageur.</p>';
        state.estimation = range;
        state.distance = est.km;
      }
      // Haute saison (juin à septembre) : le chiffre vient du moteur de prix, rien d'autre
      var m = state.date ? parseInt(state.date.split('-')[1], 10) : 0;
      var hs = P.TARIFS.hauteSaison;
      $('[data-season]').innerHTML = hs.mois.indexOf(m) !== -1 ? '<div class="notice notice--season">' + icon('info') +
        '<p><strong>Haute saison\u00a0:</strong> les déménageurs sont plus demandés et les prix montent d\'environ ' + Math.round((hs.coef - 1) * 100) + '\u00a0%. Demander tôt vous laisse plus de choix.</p></div>' : '';
      clearTimeout(state.estTimer);
      if (reduce) { box.innerHTML = html; return; }
      box.classList.remove('is-revealed');
      box.innerHTML = '<p class="estimate__label">Calcul de votre estimation…</p><div class="skeleton" aria-hidden="true"></div><div class="skeleton skeleton--sm" aria-hidden="true"></div>';
      state.estTimer = setTimeout(function () { box.innerHTML = html; box.classList.add('is-revealed'); }, 900);
    }

    /* Validation */
    function setError(input, errEl, msg) {
      if (errEl) errEl.textContent = msg || '';
      if (input) {
        if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
        var w = input.closest('.input-wrap');
        if (w) w.classList.toggle('is-valid', !msg && !!input.value);
      }
      return !msg;
    }
    function normalizePhone(v) { return String(v || '').replace(/[\s.\-()]/g, '').replace(/^(\+33|0033)0/, '$1'); }
    function phoneOk(v) { return /^(?:\+33|0033|0)[1-9]\d{8}$/.test(normalizePhone(v)); }
    function formatPhone(v) { return normalizePhone(v).replace(/^(\+33|0033)/, '0').replace(/(\d{2})(?=\d)/g, '$1 ').trim(); }
    var emailOk = function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim()); };
    var V = {
      date: function () {
        var i = $('#mf-date'), v = i.value, msg = '';
        if (!v) msg = 'Indiquez une date, même approximative.';
        else if (v < iso(today)) msg = 'Cette date est déjà passée.';
        else if (v > iso(maxDate)) msg = 'Choisissez une date dans les deux prochaines années.';
        return setError(i, $('#mf-date-err'), msg);
      },
      logement: function () { var ok = !!checked('type'); setError(null, $('#mf-type-err'), ok ? '' : 'Choisissez votre type de logement.'); return ok; },
      acces: function () { syncNext(); return !accesMissing(); },
      prenom: function () { var i = $('#mf-prenom'); return setError(i, $('#mf-prenom-err'), i.value.trim() ? '' : 'Indiquez votre prénom, pour que le déménageur sache qui appeler.'); },
      tel: function () {
        var i = $('#mf-tel'), v = i.value.trim();
        return setError(i, $('#mf-tel-err'), !v ? 'Indiquez votre numéro : c\'est le moyen le plus rapide d\'obtenir un devis précis.' : (phoneOk(v) ? '' : 'Ce numéro semble incomplet. Exemple : 06 12 34 56 78.'));
      },
      email: function () {
        var i = $('#mf-email'), v = i.value.trim();
        return setError(i, $('#mf-email-err'), !v ? 'Indiquez votre e-mail pour recevoir les devis par écrit.' : (emailOk(v) ? '' : 'Cette adresse semble incomplète. Exemple : vous@exemple.fr.'));
      },
      consent: function () { var i = $('#mf-consent'); return setError(i, $('#mf-consent-err'), i.checked ? '' : 'Cochez cette case pour que les déménageurs puissent vous envoyer leurs devis.'); }
    };
    function validateScreen(key) {
      if (key === 'trajet') {
        var ok = [ac.dep.validate(), ac.arr.validate()].every(Boolean);
        if (ok) { state.dep = ac.dep.get(); state.arr = ac.arr.get(); }
        return ok;
      }
      if (key === 'date') return V.date();
      if (key === 'logement') return V.logement();
      if (key === 'acces') return V.acces();
      if (key === 'contact') return [V.prenom(), V.tel(), V.email(), V.consent()].every(Boolean);
      return true;
    }
    function screenValidQuietly(key) {
      if (key === 'trajet') return !!(state.dep && state.dep.label && state.arr && state.arr.label);
      if (key === 'date') return !!state.date && state.date >= iso(today);
      if (key === 'logement') return !!state.type;
      if (key === 'acces') return !accesMissing();
      return true;
    }

    /* Navigation entre écrans */
    var LABELS = { estimation: 'Recevoir mes devis gratuits', contact: 'Envoyer ma demande' };
    function skip() { return false; } // toutes les étapes s'affichent (8), maison comprise : l'étage d'arrivée compte
    function visibleIndex(i) { var n = 0; for (var j = 0; j < i; j++) if (!skip(SCREENS[j])) n++; return n + 1; }
    function total() { return SCREENS.filter(function (k) { return !skip(k); }).length; }

    function show(i, dir) {
      readForm();
      current = i;
      state.screen = i;
      var key = SCREENS[i];
      $$('.screen').forEach(function (s) { s.hidden = s.getAttribute('data-screen') !== key; s.classList.remove('is-in', 'is-back'); });
      var el = root.querySelector('[data-screen="' + key + '"]');
      if (!reduce && dir) { void el.offsetWidth; el.classList.add(dir > 0 ? 'is-in' : 'is-back'); }
      var n = visibleIndex(i), t = total();
      $('[data-flow-count]').textContent = 'Étape ' + n + ' sur ' + t + (n === t - 1 ? ' · Encore 1 minute' : '');
      var bar = $('.flow__progress');
      bar.setAttribute('aria-valuenow', String(n)); bar.setAttribute('aria-valuemax', String(t));
      bar.querySelector('span').style.transform = 'scaleX(' + (n / t) + ')';
      $('[data-flow-next-label]').textContent = LABELS[key] || 'Continuer';
      $('[data-consent-wrap]').hidden = key !== 'contact';
      if (key === 'acces') syncAcces(); else syncNext();
      $('[data-flow-back] span').textContent = i === 0 ? 'Revenir à la page' : 'Retour';
      panel.setAttribute('data-current', key);
      renderTrip();
      if (key === 'volume') renderVolume();
      if (key === 'estimation') renderEstimate();
      scroller.scrollTop = 0;
      // Focus : titre de l'écran (annoncé par les lecteurs d'écran)
      setTimeout(function () {
        var f = key === 'estimation' ? $('[data-estimate]') : el.querySelector('.screen__title');
        if (f) f.focus({ preventScroll: true });
      }, reduce ? 0 : 50);
      if (key === 'trajet' && !state.tracked.s2) { state.tracked.s2 = true; MC.track('form_step_2', { form_location: location.pathname }); }
      if (key === 'estimation' && !state.tracked.s3) { state.tracked.s3 = true; MC.track('form_step_3', { form_location: location.pathname }); }
      save();
    }
    function next() {
      var key = SCREENS[current];
      readForm();
      if (!validateScreen(key)) {
        var scr = root.querySelector('[data-screen="' + key + '"]');
        var bad = scr.querySelector('[aria-invalid="true"]') || (key === 'contact' && $('#mf-consent').getAttribute('aria-invalid') === 'true' ? $('#mf-consent') : null);
        if (!bad) {
          var p = Array.prototype.find.call(scr.querySelectorAll('.field__error'), function (x) { return x.textContent; });
          bad = p && p.closest('fieldset') && p.closest('fieldset').querySelector('input');
        }
        if (bad && bad.id === 'mf-consent') {
          // La case est dans le bloc fixe : on montre la fin de l'écran, aucun champ coupé au-dessus du bloc
          bad.focus({ preventScroll: true });
          scroller.scrollTo({ top: scroller.scrollHeight, behavior: reduce ? 'auto' : 'smooth' });
        } else if (bad) { bad.focus({ preventScroll: true }); (bad.closest('.field, .flow__consent, fieldset') || bad).scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' }); }
        return;
      }
      if (key === 'contact') { submit(); return; }
      var i = current + 1;
      while (i < SCREENS.length && skip(SCREENS[i])) i++;
      if (SCREENS[i] === 'estimation') {
        var btn = $('[data-flow-next]');
        btn.disabled = true;
        Promise.all([geocodeFallback('dep'), geocodeFallback('arr')]).then(function () { btn.disabled = false; show(i, 1); });
        return;
      }
      show(i, 1);
    }
    function back() {
      var i = current - 1;
      while (i >= 0 && skip(SCREENS[i])) i--;
      if (i < 0) { close(); return; }
      show(i, -1);
    }

    function geocodeFallback(key) {
      var s = state[key];
      if (!s || !s.label || P.hasCoords(s)) return Promise.resolve();
      var c = ('AbortController' in window) ? new AbortController() : null;
      var t = setTimeout(function () { if (c) c.abort(); }, 3000);
      var label = s.label;
      return fetch(LEAD_CONFIG.geocodeUrl + '?q=' + encodeURIComponent(label) + '&limit=1&index=address', c ? { signal: c.signal } : {})
        .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
        .then(function (data) {
          var f = data.features && data.features[0];
          if (!f || state[key].label !== label) return;
          var p = f.properties || {};
          if ((p.score || 0) < 0.4) return;
          var co = f.geometry.coordinates;
          state[key] = { label: label, cp: p.postcode || '', city: p.city || '', citycode: p.citycode || '', lat: co[1], lon: co[0], approx: true };
        })
        .catch(function () { /* « Devis sur mesure » si rien n'est trouvé */ })
        .then(function () { clearTimeout(t); });
    }

    /* Ouverture, fermeture, piège du focus */
    function open(at) {
      if (!isOpen) {
        lastFocus = document.activeElement;
        root.hidden = false;
        document.documentElement.classList.add('flow-open');
        void root.offsetWidth;
        root.classList.add('is-open');
        isOpen = true;
        try { history.pushState({ mcFlow: true }, ''); pushed = true; } catch (e) { pushed = false; }
        document.dispatchEvent(new CustomEvent('mc:form-started'));
        document.dispatchEvent(new CustomEvent('mc:flow', { detail: { open: true } }));
      }
      show(Math.max(0, Math.min(at || 0, SCREENS.length - 1)), 1);
    }
    function close(fromHistory) {
      if (!isOpen) return;
      readForm(); save();
      isOpen = false;
      root.classList.remove('is-open');
      document.documentElement.classList.remove('flow-open');
      setTimeout(function () { if (!isOpen) root.hidden = true; }, reduce ? 0 : 260);
      if (pushed && fromHistory !== true) { pushed = false; try { history.back(); } catch (e) {} }
      pushed = false;
      syncResume();
      document.dispatchEvent(new CustomEvent('mc:flow', { detail: { open: false } }));
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
    }
    window.addEventListener('popstate', function () { if (isOpen) close(true); });
    root.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); close(); return; }
      if (e.key !== 'Tab') return;
      var f = $$('button, [href], input:not([type="hidden"]):not([tabindex="-1"]), select, [tabindex="0"]').filter(function (el) { return el.offsetParent !== null && !el.disabled; });
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    });

    /* Événements */
    root.addEventListener('click', function (e) {
      if (e.target.closest('[data-flow-close]')) { close(); return; }
      if (e.target.closest('[data-flow-back]')) { back(); return; }
      var why = e.target.closest('[data-why]');
      if (why) { var o = why.getAttribute('aria-expanded') === 'true'; why.setAttribute('aria-expanded', o ? 'false' : 'true'); $('#mf-why').hidden = o; return; }
      if (e.target.closest('[data-volume-edit]')) {
        $('[data-volume-box]').hidden = false;
        var vi = $('#mf-volume'); vi.value = volume() || ''; vi.focus(); vi.select();
        return;
      }
      if (e.target.closest('[data-volume-reset]')) { state.volumeManuel = null; state.volumeSource = ''; $('#mf-volume').value = autoVolume() || ''; renderVolume(); save(); }
    });
    // Choix unique au doigt ou à la souris : on passe à la question suivante
    form.addEventListener('click', function (e) {
      var inp = e.target.closest('input[type="radio"]');
      if (!inp || e.detail === 0) return;
      var key = SCREENS[current];
      if ((key === 'logement' && inp.name === 'type') || (key === 'volume' && inp.name === 'quantite' && $('[data-volume-box]').hidden)) {
        setTimeout(function () { if (SCREENS[current] === key) next(); }, reduce ? 0 : 240);
      }
    });
    form.addEventListener('change', function (e) {
      var t = e.target;
      readForm();
      if (t.name === 'type') { if ($('#mf-type-err').textContent) V.logement(); }
      if (t.name === 'type' || /^(etage|asc)(Dep|Arr)$/.test(t.name)) syncAcces();
      if (t.name === 'date') V.date();
      if (t.name === 'quantite' || t.name === 'type') renderVolume();
      if (t.id === 'mf-consent' && $('#mf-consent-err').textContent) V.consent();
      save();
    });
    form.addEventListener('input', function (e) {
      var t = e.target;
      if (t.id === 'mf-volume') {
        var n = P.half(parseFloat(String(t.value).replace(',', '.')));
        state.volumeManuel = (n > 0 && n <= 300) ? n : null;
        state.volumeSource = ''; // corrigé à la main : ce n'est plus le chiffre du calculateur
        renderVolume();
      } else if (t.id === 'mf-prenom' || t.id === 'mf-tel' || t.id === 'mf-email') {
        var k = t.id.slice(3);
        if (t.getAttribute('aria-invalid') === 'true') V[k]();
        else t.closest('.input-wrap').classList.toggle('is-valid', k === 'prenom' ? !!t.value.trim() : (k === 'tel' ? phoneOk(t.value) : emailOk(t.value)));
      }
      readForm();
      save();
    });
    var pressing = false;
    form.addEventListener('pointerdown', function (e) { if (e.target.closest('button')) { pressing = true; setTimeout(function () { pressing = false; }, 600); } });
    form.addEventListener('focusout', function (e) {
      var t = e.target;
      if (!t.value || pressing || (e.relatedTarget && e.relatedTarget.tagName === 'BUTTON')) return;
      if (t.id === 'mf-prenom') V.prenom();
      if (t.id === 'mf-tel') V.tel();
      if (t.id === 'mf-email') V.email();
    });
    form.addEventListener('submit', function (e) { e.preventDefault(); next(); });

    /* Envoi */
    var submitBtn = $('[data-flow-next]'), submitError = $('[data-submit-error]');
    function setSending(on) {
      submitBtn.disabled = on;
      submitBtn.setAttribute('aria-busy', on ? 'true' : 'false');
      $('[data-flow-next-label]').textContent = on ? 'Envoi en cours…' : LABELS.contact;
      var sp = submitBtn.querySelector('.spinner');
      if (on && !sp) submitBtn.insertAdjacentHTML('afterbegin', '<span class="spinner" aria-hidden="true"></span>');
      if (!on && sp) sp.remove();
    }
    function frDate(v) { if (!v) return ''; var p = v.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
    /* Demande envoyée au serveur : réponses brutes ; le serveur vérifie tout, calcule l'estimation
       et rédige les e-mails (libellés, origine du contact). */
    function buildPayload() {
      var attrib = MC.getAttribution();
      var origin = (MC.getOrigin && MC.getOrigin()) || {};
      var pl = function (p) { return { label: p.label || '', cp: p.cp || '', city: p.city || '', citycode: p.citycode || '', lat: P.hasCoords(p) ? p.lat : null, lon: P.hasCoords(p) ? p.lon : null }; };
      return {
        website: $('#mf-website').value,
        prenom: state.prenom, tel: state.tel, email: state.email, consentement: $('#mf-consent').checked,
        dep: pl(state.dep), arr: pl(state.arr),
        date: state.date, flex: state.flex, type: state.type,
        etageDep: depIsHouse() ? '' : state.etageDep, ascDep: needsAsc('dep') ? state.ascDep : '',
        etageArr: state.etageArr, ascArr: needsAsc('arr') ? state.ascArr : '',
        quantite: state.quantite, volumeManuel: state.volumeManuel, volumeSource: state.volumeSource || '',
        services: state.services, moment: state.moment || '',
        estimationAffichee: state.estimation || '',
        page: location.pathname,
        attribution: {
          utm_source: attrib.utm_source || '', utm_medium: attrib.utm_medium || '', utm_campaign: attrib.utm_campaign || '',
          utm_term: attrib.utm_term || '', utm_content: attrib.utm_content || '', gclid: attrib.gclid || '',
          landing: attrib.landing || origin.landing || '', referrer: attrib.referrer || origin.referrer || ''
        }
      };
    }
    function goMerci() { window.location.href = link('merci'); }
    function submit() {
      if (state.sent) return;
      submitError.innerHTML = '';
      if ($('#mf-website').value) { goMerci(); return; }
      state.sent = true;
      setSending(true);
      var payload = buildPayload();
      var c = ('AbortController' in window) ? new AbortController() : null;
      var t = setTimeout(function () { if (c) c.abort(); }, LEAD_CONFIG.submitTimeout);
      fetch(LEAD_CONFIG.submitUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload),
        signal: c ? c.signal : undefined
      })
        .then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
        .then(function (r) {
          clearTimeout(t);
          if (!r.ok || !r.data || !r.data.ok) { var er = new Error('Réponse inattendue'); er.serverMessage = r.data && r.data.message; throw er; }
          MC.session.remove(LEAD_CONFIG.sessionKey);
          MC.session.set('mc_prenom', payload.prenom);
          // Récapitulatif affiché sur merci.html (trajet, logement, fourchette)
          MC.session.set('mc_recap', JSON.stringify({ trajet: placeName(state.dep) + ' → ' + placeName(state.arr), logement: typeLabel(state.type), estimation: state.estimation || '' }));
          // Conversion Google Ads et événement GA4 : envoyés au chargement de /merci (js/site.js)
          MC.session.set('mc_conv', location.pathname);
          goMerci();
        })
        .catch(function (err) {
          clearTimeout(t);
          state.sent = false;
          setSending(false);
          submitError.innerHTML = '<div class="notice notice--error" role="alert">' + icon('alert') +
            '<p>' + esc((err && err.serverMessage) || 'L\'envoi n\'a pas abouti. Vérifiez votre connexion puis réessayez.') +
            ' Le plus simple&nbsp;: appelez-nous au <a href="tel:+33189629242"><strong>01 89 62 92 42</strong></a>, nous prenons votre demande au téléphone.</p></div>';
          submitBtn.focus();
        });
    }

    /* Sauvegarde en session */
    var saveTimer = null;
    function save() {
      if (state.sent || state.restoring) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () {
        MC.session.set(LEAD_CONFIG.sessionKey, JSON.stringify({
          dep: state.dep, arr: state.arr, date: state.date, flex: state.flex, type: state.type,
          etageDep: state.etageDep, ascDep: state.ascDep, etageArr: state.etageArr, ascArr: state.ascArr, quantite: state.quantite, volumeManuel: state.volumeManuel, volumeSource: state.volumeSource || '', services: state.services,
          prenom: state.prenom, tel: state.tel, email: state.email, moment: state.moment, screen: state.screen
        }));
      }, 150);
    }
    function restore() {
      var raw = MC.session.get(LEAD_CONFIG.sessionKey);
      if (!raw) return false;
      var d;
      try { d = JSON.parse(raw); } catch (e) { return false; }
      if (!d || !(d.type || (d.dep && d.dep.label))) return false;
      state.restoring = true;
      ['dep', 'arr', 'date', 'flex', 'type', 'etageDep', 'ascDep', 'etageArr', 'ascArr', 'quantite', 'prenom', 'tel', 'email', 'moment'].forEach(function (k) { if (d[k] != null) state[k] = d[k]; });
      state.services = d.services || [];
      state.volumeManuel = typeof d.volumeManuel === 'number' ? d.volumeManuel : null;
      state.volumeSource = d.volumeSource || '';
      writeForm();
      var s = Math.max(0, Math.min(d.screen || 0, SCREENS.length - 1));
      // On ne reprend jamais au-delà d'une réponse manquante
      for (var i = 0; i < s; i++) if (!skip(SCREENS[i]) && !screenValidQuietly(SCREENS[i])) { s = i; break; }
      state.screen = s;
      state.restoring = false;
      return true;
    }

    return { open: open, close: close, restore: restore, writeForm: writeForm, save: save, setRadio: setRadio, isOpen: function () { return isOpen; },
      index: function (k) { return SCREENS.indexOf(k); } };
  })();

  /* ── Montage ─────────────────────────────────────────────────────────── */
  Array.prototype.slice.call(document.querySelectorAll('[data-lead-form]')).forEach(function (m, i) { quicks.push(createQuick(m, i)); });

  if (flow.restore()) syncResume();
  // Pages villes : la ville de la page est le départ proposé à l'étape du trajet
  var pre = quicks.filter(function (q) { return q.dep; })[0];
  if (pre && !(state.dep && state.dep.label)) { state.dep = pre.dep; flow.writeForm(); }

  // Boutons « Voir mon prix » : reprend le parcours s'il est commencé, sinon focus sur le 1er logement
  document.addEventListener('mc:focus-form', function () {
    setTimeout(function () {
      if (state.screen > 1 && !state.sent) { flow.open(state.screen); return; }
      var q = quicks[0];
      var b = q && q.el.querySelector('[data-quick-type]');
      if (b) b.focus({ preventScroll: true });
    }, reduce ? 0 : 450);
  });

  window.MC_FORM = {
    state: state,
    open: function (at) { flow.open(at); },
    close: function () { flow.close(); },
    isOpen: function () { return flow.isOpen(); },
    /* Préremplit le trajet et/ou le logement, puis ouvre le parcours à la première question sans réponse */
    prefill: function (o) {
      if (o.dep) state.dep = o.dep;
      if (o.arr) state.arr = o.arr;
      if (o.type) state.type = o.type;
      if (o.volume > 0) { state.volumeManuel = Math.min(300, Math.max(0.5, P.half(o.volume))); state.volumeSource = o.source || ''; }
      if (o.date) state.date = o.date;
      flow.writeForm();
      flow.open(!state.type ? 0 : (state.dep.label && state.arr.label ? flow.index('date') : flow.index('trajet')));
    }
  };
})();
