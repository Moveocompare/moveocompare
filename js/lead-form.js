/* ==========================================================================
   Moveocompare — formulaire de demande de devis (composant unique)
   Utilisé sur toutes les pages qui contiennent <div data-lead-form>.
   Attributs facultatifs sur ce conteneur (pages villes) :
     data-depart-label="Paris" data-depart-lat="48.8566" data-depart-lon="2.3522"
     data-depart-cp="75001"
   ========================================================================== */

/* ──────────────────────────────────────────────────────────────────────────
   1. PARAMÈTRES TARIFAIRES — à ajuster librement
   Prix moyens du marché français (déménagement par un professionnel,
   formule standard : chargement, transport, déchargement).
   ────────────────────────────────────────────────────────────────────────── */
var TARIFS = {
  forfaitDossier: 150,          // € : déplacement de l'équipe, matériel, couvertures
  mainOeuvreParM3: 35,          // € par m³ : chargement + déchargement
  coutKmBase: 0.9,              // € par km de route : camion
  coutKmParM3: 0.025,           // € par km et par m³ : camion plus grand, carburant
  coefRoutier: 1.25,            // distance route ≈ distance à vol d'oiseau × 1,25
  courteDistanceKm: 15,         // en dessous (ou même commune) : trajet intra-ville
  forfaitCourteDistance: 60,    // € : remplace le coût kilométrique pour un trajet court
  longueDistance: { seuilKm: 600, supplement: 250 }, // € : nuit de l'équipe
  etageSansAscenseurParM3: 3,   // € par m³ et par étage, sans ascenseur
  hauteSaison: { mois: [6, 7, 8, 9], coef: 1.15 },   // juin à septembre : +15 %
  services: {
    emballage:   { fixe: 0,   parM3: 12 },  // emballage des cartons par l'équipe
    montage:     { fixe: 120, parM3: 3 },   // démontage + remontage des meubles
    gardeMeuble: { fixe: 150, parM3: 20 }   // manutention + 1er mois de stockage
  },
  prixMinimum: 290,             // € : en dessous, aucun déménageur ne se déplace
  fourchette: { bas: 0.85, haut: 1.2 },     // fourchette affichée autour du calcul
  arrondi: 10,                  // arrondi à 10 €
  corseSurMesure: true          // traversée maritime : pas d'estimation automatique
};

/* Volumes déduits (m³) selon le logement et la quantité d'affaires */
var VOLUMES = {
  logement: { studio: 10, t2: 20, t3: 30, t4: 45, maison: 60 },
  quantite: { peu: 0.75, normal: 1, beaucoup: 1.3 },
  // Au-delà, on soupçonne une confusion entre m² (surface) et m³ (volume)
  maxPlausible: { studio: 20, t2: 35, t3: 50, t4: 75, maison: 130 },
  habituel: { studio: '6 à 15', t2: '15 à 30', t3: '25 à 45', t4: '40 à 65', maison: '50 à 100' }
};

/* ──────────────────────────────────────────────────────────────────────────
   2. CONFIGURATION TECHNIQUE
   ────────────────────────────────────────────────────────────────────────── */
var LEAD_CONFIG = {
  web3formsKey: '359a5eac-9efd-40db-8161-8afedf4d0d2b',
  web3formsUrl: 'https://api.web3forms.com/submit',
  geocodeUrl: 'https://data.geopf.fr/geocodage/search',
  geocodeTimeout: 4000,
  submitTimeout: 15000
};

(function () {
  'use strict';

  var mount = document.querySelector('[data-lead-form]');
  if (!mount) return;

  var MC = window.MC || { track: function () {}, conversion: function (cb) { cb && cb(); }, getAttribution: function () { return {}; }, session: { set: function () {} } };

  var scriptEl = document.currentScript || document.querySelector('script[src*="lead-form.js"]');
  var ROOT_URL = scriptEl ? new URL('../', scriptEl.src) : new URL('./', window.location.href);
  var link = function (p) { return new URL(p, ROOT_URL).href; };

  /* ── Icônes ─────────────────────────────────────────────────────────── */
  var ICONS = {
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4"/><path d="M12 17h.01"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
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

  /* ── État ───────────────────────────────────────────────────────────── */
  var state = {
    step: 0,               // 0 = saisie dans le hero, puis 1, 2, 3
    maxStep: 0,
    dep: { label: '' },
    arr: { label: '' },
    volumeManuel: null,
    tried: {},             // étapes où l'on a déjà tenté de valider
    sent: false
  };

  var ds = mount.dataset;
  if (ds.departLabel) {
    state.dep = {
      label: ds.departLabel,
      city: ds.departLabel,
      cp: ds.departCp || '',
      lat: ds.departLat ? parseFloat(ds.departLat) : null,
      lon: ds.departLon ? parseFloat(ds.departLon) : null,
      prefilled: true
    };
  }

  /* ── Gabarit ────────────────────────────────────────────────────────── */
  var today = new Date();
  var iso = function (d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  var maxDate = new Date(today.getFullYear() + 2, today.getMonth(), today.getDate());

  function addressField(key, label, placeholder, ico) {
    var id = 'mc-' + key;
    return '' +
      '<div class="field ac" data-ac="' + key + '">' +
        '<label class="field__label" for="' + id + '">' + label + '</label>' +
        '<div class="input-wrap">' + icon(ico) +
          '<input id="' + id + '" class="input input--icon" type="text" name="mc_' + key + '_q" ' +
            'autocomplete="off" autocorrect="off" autocapitalize="off" spellcheck="false" enterkeyhint="next" ' +
            'role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="' + id + '-list" ' +
            'aria-describedby="' + id + '-status ' + id + '-err" placeholder="' + placeholder + '">' +
          '<ul class="ac__list" id="' + id + '-list" role="listbox" aria-label="Suggestions d\'adresses" hidden></ul>' +
        '</div>' +
        '<p class="ac__status" id="' + id + '-status" aria-live="polite"></p>' +
        '<p class="field__error" id="' + id + '-err" role="alert"></p>' +
      '</div>';
  }

  function tiles(name, type, options, cls, legend, errId) {
    var html = '<fieldset class="group"' + (errId ? ' aria-describedby="' + errId + '"' : '') + '>' +
      '<legend class="group-label">' + legend + '</legend><div class="tiles ' + (cls || '') + '">';
    options.forEach(function (o) {
      html += '<label class="tile' + (type === 'checkbox' ? ' tile--check' : '') + (o.small ? ' tile--col' : '') + '">' +
        '<input type="' + type + '" name="' + name + '" value="' + o.value + '"' + (o.checked ? ' checked' : '') + '>' +
        '<span>' + o.label + (o.small ? '<small>' + o.small + '</small>' : '') + '</span></label>';
    });
    html += '</div>' + (errId ? '<p class="field__error" id="' + errId + '" role="alert"></p>' : '') + '</fieldset>';
    return html;
  }

  var etageOptions = '<option value="0">Rez-de-chaussée</option><option value="1">1er étage</option>';
  for (var e = 2; e <= 9; e++) etageOptions += '<option value="' + e + '">' + e + 'e étage</option>';
  etageOptions += '<option value="10">10e étage ou plus</option>';

  var hiddenNames = [
    'depart_label', 'depart_cp', 'depart_ville', 'depart_lat', 'depart_lon',
    'arrivee_label', 'arrivee_cp', 'arrivee_ville', 'arrivee_lat', 'arrivee_lon',
    'distance_km', 'estimation', 'volume_m3', 'alerte_volume',
    'utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid'
  ];

  mount.innerHTML = '' +
  '<form class="lead" novalidate aria-label="Demande d\'estimation de déménagement">' +
    '<div class="lead__progress" data-progress hidden>' +
      '<div class="lead__progress-top"><strong data-progress-label></strong><span data-progress-time></span></div>' +
      '<div class="lead__bar" role="progressbar" aria-label="Progression du formulaire" aria-valuemin="1" aria-valuemax="3" aria-valuenow="1"><span style="width:33%"></span></div>' +
    '</div>' +

    /* Étape 1 — Trajet (les adresses sont posées dès le hero) */
    '<fieldset class="lead__step" data-step="1">' +
      '<legend class="sr-only" data-legend1>Votre trajet</legend>' +
      '<div class="field__row field__row--2">' +
        addressField('dep', 'Adresse de départ', 'Ex. 12 rue de la Paix, Lyon', 'pin') +
        addressField('arr', 'Adresse d\'arrivée', 'Ex. Bordeaux', 'flag') +
      '</div>' +
      '<div data-step1-more hidden>' +
        '<div class="field" style="margin-top:16px">' +
          '<label class="field__label" for="mc-date">Date souhaitée</label>' +
          '<input id="mc-date" class="input" type="date" name="date" min="' + iso(today) + '" max="' + iso(maxDate) + '" aria-describedby="mc-date-err">' +
          '<p class="field__error" id="mc-date-err" role="alert"></p>' +
        '</div>' +
        tiles('flex', 'radio', [
          { value: 'fixe', label: 'Date fixe', checked: true },
          { value: 'semaine', label: '± 1 semaine' },
          { value: 'mois', label: '± 1 mois' }
        ], 'tiles--3', 'Vos dates sont-elles flexibles ?') +
      '</div>' +
      '<div class="lead__actions lead__actions--single">' +
        '<button type="button" class="btn btn--link" data-back hidden>' + icon('back') + 'Retour</button>' +
        '<button type="button" class="btn btn--primary btn--lg btn--block" data-next="1">Voir mon estimation' + icon('arrow') + '</button>' +
      '</div>' +
      '<ul class="lead__guarantees" data-guarantees>' +
        '<li>' + icon('check') + 'Gratuit</li>' +
        '<li>' + icon('check') + 'Sans engagement</li>' +
        '<li>' + icon('check') + 'Réponse sous 24 h</li>' +
      '</ul>' +
    '</fieldset>' +

    /* Étape 2 — Logement */
    '<fieldset class="lead__step" data-step="2" hidden>' +
      '<legend>Votre logement actuel</legend>' +
      tiles('type', 'radio', [
        { value: 'studio', label: 'Studio' },
        { value: 't2', label: 'T2' },
        { value: 't3', label: 'T3' },
        { value: 't4', label: 'T4 et +' },
        { value: 'maison', label: 'Maison' }
      ], '', 'Type de logement', 'mc-type-err') +
      '<div class="field__row field__row--2" data-etage-row>' +
        '<div class="field">' +
          '<label class="field__label" for="mc-etage">Étage</label>' +
          '<select id="mc-etage" class="select" name="etage">' + etageOptions + '</select>' +
        '</div>' +
        '<div data-ascenseur hidden>' +
          tiles('ascenseur', 'radio', [
            { value: 'oui', label: 'Oui' },
            { value: 'non', label: 'Non' }
          ], 'tiles--2', 'Ascenseur', 'mc-asc-err') +
        '</div>' +
      '</div>' +
      tiles('quantite', 'radio', [
        { value: 'peu', label: 'Peu', small: 'peu meublé' },
        { value: 'normal', label: 'Normal', small: 'meublé classique', checked: true },
        { value: 'beaucoup', label: 'Beaucoup', small: 'très meublé' }
      ], 'tiles--3', 'Quantité d\'affaires') +
      '<div class="volume-line" data-volume-line style="margin-top:-8px;margin-bottom:16px">' +
        '<span data-volume-text>Choisissez un type de logement pour estimer le volume.</span>' +
        '<button type="button" class="btn--link" data-volume-edit hidden>Modifier</button>' +
      '</div>' +
      '<div class="field" data-volume-box hidden>' +
        '<label class="field__label" for="mc-volume">Volume à déménager (m³)</label>' +
        '<div class="volume-edit"><input id="mc-volume" class="input" type="number" inputmode="numeric" min="1" max="300" step="1" name="volume" aria-describedby="mc-volume-hint mc-volume-warn"><span>m³</span></div>' +
        '<p class="field__hint" id="mc-volume-hint">Le volume de vos meubles et cartons en mètres cubes, et non la surface du logement.</p>' +
        '<div id="mc-volume-warn" aria-live="polite"></div>' +
      '</div>' +
      tiles('services', 'checkbox', [
        { value: 'emballage', label: 'Emballage des cartons' },
        { value: 'montage', label: 'Démontage et remontage' },
        { value: 'gardeMeuble', label: 'Garde-meuble' }
      ], 'tiles--stack tiles--services', 'Services souhaités <span style="font-weight:400;color:var(--muted)">(facultatif)</span>') +
      '<div class="lead__actions">' +
        '<button type="button" class="btn btn--link" data-back>' + icon('back') + 'Retour</button>' +
        '<button type="button" class="btn btn--primary btn--lg" data-next="2">Voir mon estimation' + icon('arrow') + '</button>' +
      '</div>' +
    '</fieldset>' +

    /* Étape 3 — Estimation puis coordonnées */
    '<fieldset class="lead__step" data-step="3" hidden>' +
      '<legend class="sr-only">Votre estimation et vos coordonnées</legend>' +
      '<div class="estimate" data-estimate tabindex="-1" aria-live="polite"></div>' +
      '<h3 class="lead__h">Recevez vos devis précis</h3>' +
      '<p class="lead__sub">Les déménageurs concernés par votre trajet vous contactent, en général sous 24 h.</p>' +
      '<div class="field">' +
        '<label class="field__label" for="mc-prenom">Prénom</label>' +
        '<input id="mc-prenom" class="input" type="text" name="prenom" autocomplete="given-name" maxlength="60" aria-describedby="mc-prenom-err">' +
        '<p class="field__error" id="mc-prenom-err" role="alert"></p>' +
      '</div>' +
      '<div class="field__row field__row--2" style="margin-bottom:16px">' +
        '<div class="field">' +
          '<label class="field__label" for="mc-tel">Téléphone</label>' +
          '<input id="mc-tel" class="input" type="tel" name="telephone" autocomplete="tel" inputmode="tel" placeholder="06 12 34 56 78" aria-describedby="mc-tel-err">' +
          '<p class="field__error" id="mc-tel-err" role="alert"></p>' +
        '</div>' +
        '<div class="field">' +
          '<label class="field__label" for="mc-email">E-mail</label>' +
          '<input id="mc-email" class="input" type="email" name="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" placeholder="vous@exemple.fr" aria-describedby="mc-email-err">' +
          '<p class="field__error" id="mc-email-err" role="alert"></p>' +
        '</div>' +
      '</div>' +
      '<p class="reassure">' + icon('lock') + '<span>Gratuit et sans engagement. Vos coordonnées ne sont partagées qu\'avec les déménageurs concernés par votre trajet. Pas de démarchage répété.</span></p>' +
      '<div class="field">' +
        '<label class="consent"><input type="checkbox" name="consentement" id="mc-consent" aria-describedby="mc-consent-err">' +
        '<span>J\'accepte que ma demande soit transmise aux déménageurs partenaires concernés, pour recevoir leurs devis. <a href="' + link('politique-confidentialite.html') + '" target="_blank" rel="noopener">Politique de confidentialité</a></span></label>' +
        '<p class="field__error" id="mc-consent-err" role="alert"></p>' +
      '</div>' +
      '<div class="hp" aria-hidden="true"><label for="mc-website">Ne pas remplir ce champ</label><input id="mc-website" type="text" name="website" tabindex="-1" autocomplete="off"></div>' +
      '<div data-submit-error></div>' +
      '<div class="lead__actions">' +
        '<button type="button" class="btn btn--link" data-back>' + icon('back') + 'Retour</button>' +
        '<button type="submit" class="btn btn--primary btn--lg" data-submit><span data-submit-text>Recevoir mes devis gratuits</span></button>' +
      '</div>' +
      '<p class="legal-line">En envoyant votre demande, vous acceptez les <a href="' + link('cgu.html') + '" target="_blank" rel="noopener">conditions d\'utilisation</a>.</p>' +
    '</fieldset>' +
    hiddenNames.map(function (n) { return '<input type="hidden" name="' + n + '">'; }).join('') +
  '</form>';

  var form = mount.querySelector('form');
  var $ = function (sel) { return form.querySelector(sel); };
  var $$ = function (sel) { return Array.prototype.slice.call(form.querySelectorAll(sel)); };
  var steps = { 1: $('[data-step="1"]'), 2: $('[data-step="2"]'), 3: $('[data-step="3"]') };
  var hidden = function (n) { return form.querySelector('input[type="hidden"][name="' + n + '"]'); };
  var setHidden = function (n, v) { var h = hidden(n); if (h) h.value = v == null ? '' : String(v); };

  if (state.dep.prefilled) $('#mc-dep').value = state.dep.label;

  /* Paramètres de campagne → champs cachés */
  var attr = MC.getAttribution();
  ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid'].forEach(function (k) {
    setHidden(k, attr[k] || '');
  });

  /* ── Erreurs ────────────────────────────────────────────────────────── */
  function setError(input, errEl, msg) {
    if (errEl) errEl.textContent = msg || '';
    if (input) {
      if (msg) input.setAttribute('aria-invalid', 'true');
      else input.removeAttribute('aria-invalid');
    }
    return !msg;
  }

  /* ── Autocomplétion d'adresse (Géoplateforme IGN) ───────────────────── */
  function setupAc(key) {
    var input = $('#mc-' + key);
    var list = $('#mc-' + key + '-list');
    var status = $('#mc-' + key + '-status');
    var wrap = input.closest('.ac');
    var timer = null;
    var ctrl = null;
    var items = [];
    var active = -1;

    function open() { list.hidden = false; input.setAttribute('aria-expanded', 'true'); }
    function close() {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      active = -1;
    }
    function setStatus(msg) { status.textContent = msg; }

    function toPlace(f) {
      var p = f.properties || {};
      var c = (f.geometry && f.geometry.coordinates) || [];
      return {
        label: p.label || '',
        name: p.name || p.label || '',
        cp: p.postcode || '',
        city: p.city || '',
        citycode: p.citycode || '',
        type: p.type || '',
        lon: typeof c[0] === 'number' ? c[0] : null,
        lat: typeof c[1] === 'number' ? c[1] : null
      };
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
        return '<li class="ac__item" role="option" id="mc-' + key + '-opt-' + i + '" data-i="' + i + '" aria-selected="false">' +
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
      var place = items[i];
      if (!place) return;
      input.value = place.label;
      state[key] = place;
      syncHidden();
      setError(input, $('#mc-' + key + '-err'), '');
      setStatus('');
      close();
      document.dispatchEvent(new CustomEvent('mc:form-started'));
      // Enchaîne naturellement vers l'adresse d'arrivée
      if (key === 'dep' && !$('#mc-arr').value.trim()) $('#mc-arr').focus();
    }

    function search(q) {
      var myCtrl = ('AbortController' in window) ? new AbortController() : null;
      ctrl = myCtrl || {};
      var mine = ctrl;
      var timeout = setTimeout(function () { if (myCtrl) myCtrl.abort(); }, LEAD_CONFIG.geocodeTimeout);
      var url = LEAD_CONFIG.geocodeUrl + '?q=' + encodeURIComponent(q) + '&limit=5&autocomplete=1&index=address';
      fetch(url, myCtrl ? { signal: myCtrl.signal } : {})
        .then(function (res) {
          if (!res.ok) throw new Error('HTTP ' + res.status);
          return res.json();
        })
        .then(function (data) {
          if (mine !== ctrl) return; // une frappe plus récente a pris le relais
          items = (data.features || []).map(toPlace).filter(function (p) { return p.label; }).slice(0, 5);
          setStatus('');
          if (document.activeElement === input) render();
        })
        .catch(function () {
          if (mine !== ctrl) return;
          items = [];
          close();
          setStatus('Suggestions indisponibles pour le moment. Saisissez votre adresse librement, puis continuez.');
        })
        .then(function () { clearTimeout(timeout); });
    }

    input.addEventListener('input', function () {
      // Toute modification invalide les coordonnées précédentes
      state[key] = { label: input.value.trim() };
      syncHidden();
      if (state.tried[1]) validateAddress(key);
      clearTimeout(timer);
      if (ctrl && ctrl.abort) ctrl.abort();
      ctrl = null;
      var q = input.value.trim();
      if (q.length < 3) { items = []; close(); setStatus(''); return; }
      timer = setTimeout(function () { search(q); }, 300);
    });

    input.addEventListener('keydown', function (e) {
      var opened = !list.hidden && list.querySelector('.ac__item');
      if (e.key === 'ArrowDown') {
        if (opened) { e.preventDefault(); highlight(active + 1); }
      } else if (e.key === 'ArrowUp') {
        if (opened) { e.preventDefault(); highlight(active - 1); }
      } else if (e.key === 'Enter') {
        if (opened && active >= 0) { e.preventDefault(); choose(active); }
        else if (!list.hidden) { e.preventDefault(); close(); }
        else { e.preventDefault(); onNext(1); }
      } else if (e.key === 'Escape') {
        if (!list.hidden) { e.preventDefault(); e.stopPropagation(); close(); }
      } else if (e.key === 'Tab') {
        close();
      }
    });

    // Garde le focus dans le champ (desktop) ; le choix se fait au clic / tap
    list.addEventListener('mousedown', function (e) { e.preventDefault(); });
    list.addEventListener('click', function (e) {
      var li = e.target.closest('.ac__item');
      if (li) choose(parseInt(li.getAttribute('data-i'), 10));
    });

    document.addEventListener('pointerdown', function (e) {
      if (!list.hidden && !wrap.contains(e.target)) close();
    });
    input.addEventListener('focus', function () {
      if (items.length && input.value.trim().length >= 3 && !state[key].lat) render();
    });
  }

  /* Géocodage de secours si l'adresse a été tapée sans choisir de suggestion */
  function geocodeFallback(key) {
    var s = state[key];
    if (!s || !s.label || s.lat != null || s.geocoding) return Promise.resolve();
    s.geocoding = true;
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, 3000);
    var label = s.label;
    return fetch(LEAD_CONFIG.geocodeUrl + '?q=' + encodeURIComponent(label) + '&limit=1&index=address', ctrl ? { signal: ctrl.signal } : {})
      .then(function (r) { if (!r.ok) throw new Error(); return r.json(); })
      .then(function (data) {
        var f = data.features && data.features[0];
        if (!f || state[key].label !== label) return;
        var p = f.properties || {};
        if ((p.score || 0) < 0.4) return;
        var c = f.geometry.coordinates;
        state[key] = { label: label, cp: p.postcode || '', city: p.city || '', citycode: p.citycode || '', lat: c[1], lon: c[0], approx: true };
        syncHidden();
      })
      .catch(function () { /* estimation « sur mesure » si rien n'est trouvé */ })
      .then(function () { clearTimeout(t); if (state[key]) state[key].geocoding = false; });
  }

  /* ── Volume ─────────────────────────────────────────────────────────── */
  function checked(name) {
    var el = form.querySelector('input[name="' + name + '"]:checked');
    return el ? el.value : '';
  }
  function autoVolume() {
    var type = checked('type');
    if (!type) return null;
    var q = VOLUMES.quantite[checked('quantite') || 'normal'] || 1;
    return Math.round(VOLUMES.logement[type] * q);
  }
  function volume() {
    return state.volumeManuel != null ? state.volumeManuel : autoVolume();
  }
  function volumeAlert() {
    var type = checked('type');
    var v = volume();
    if (!type || v == null || state.volumeManuel == null) return '';
    if (v > VOLUMES.maxPlausible[type]) {
      return v + ' m³ indiqués pour un ' + typeLabel(type) + ' (habituellement ' + VOLUMES.habituel[type] + ' m³) : confusion m² / m³ possible';
    }
    return '';
  }
  function typeLabel(t) {
    return { studio: 'studio', t2: 'T2', t3: 'T3', t4: 'T4 et +', maison: 'maison' }[t] || t;
  }

  function renderVolume() {
    var text = $('[data-volume-text]');
    var editBtn = $('[data-volume-edit]');
    var v = volume();
    if (v == null) {
      text.textContent = 'Choisissez un type de logement pour estimer le volume.';
      editBtn.hidden = true;
    } else {
      text.innerHTML = 'Volume estimé : <strong>environ ' + v + ' m³</strong>' + (state.volumeManuel != null ? ' (votre saisie)' : '');
      editBtn.hidden = !$('[data-volume-box]').hidden;
    }
    var warn = $('#mc-volume-warn');
    var type = checked('type');
    if (volumeAlert()) {
      var auto = autoVolume();
      warn.innerHTML = '<div class="notice">' + icon('info') + '<div><p>Vous avez indiqué <strong>' + v + ' m³</strong> pour un ' + typeLabel(type) +
        ', qui représente en général ' + VOLUMES.habituel[type] + ' m³. Vous avez bien indiqué un volume en m³ (et non la surface en m²) ?</p>' +
        '<button type="button" class="btn--link" data-volume-reset>Revenir à environ ' + auto + ' m³</button></div></div>';
    } else {
      warn.innerHTML = '';
    }
    setHidden('volume_m3', v == null ? '' : v);
    setHidden('alerte_volume', volumeAlert());
  }

  /* ── Estimation ─────────────────────────────────────────────────────── */
  function haversine(a, b) {
    var R = 6371;
    var toRad = function (d) { return d * Math.PI / 180; };
    var dLat = toRad(b.lat - a.lat);
    var dLon = toRad(b.lon - a.lon);
    var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  function hasCoords(p) { return p && typeof p.lat === 'number' && typeof p.lon === 'number' && !isNaN(p.lat) && !isNaN(p.lon); }
  function zone(p) {
    var cp = p.cp || '';
    if (/^9[78]/.test(cp)) return 'outremer';
    if (/^20/.test(cp) || (!cp && p.lon > 8.4 && p.lat < 43.1)) return 'corse';
    if (p.lat < 41.2 || p.lat > 51.2 || p.lon < -5.3 || p.lon > 9.7) return 'outremer';
    return 'metro';
  }
  var round = function (n) { return Math.round(n / TARIFS.arrondi) * TARIFS.arrondi; };
  var euros = function (n) { return n.toLocaleString('fr-FR') + ' €'; };

  function computeEstimate() {
    var d = state.dep, a = state.arr;
    var v = volume();
    if (!hasCoords(d) || !hasCoords(a)) return { surMesure: true, raison: 'adresse' };
    var zd = zone(d), za = zone(a);
    if (zd === 'outremer' || za === 'outremer') return { surMesure: true, raison: 'hors-metropole' };
    if (TARIFS.corseSurMesure && (zd === 'corse') !== (za === 'corse')) return { surMesure: true, raison: 'corse' };
    if (v == null) return { surMesure: true, raison: 'volume' };

    var km = Math.round(haversine(d, a) * TARIFS.coefRoutier);
    var court = km < TARIFS.courteDistanceKm || (d.citycode && d.citycode === a.citycode);
    var total = TARIFS.forfaitDossier + v * TARIFS.mainOeuvreParM3;
    total += court ? TARIFS.forfaitCourteDistance : km * (TARIFS.coutKmBase + TARIFS.coutKmParM3 * v);
    if (km >= TARIFS.longueDistance.seuilKm) total += TARIFS.longueDistance.supplement;

    var etage = parseInt($('#mc-etage').value, 10) || 0;
    if (checked('type') !== 'maison' && etage > 0 && checked('ascenseur') === 'non') {
      total += etage * v * TARIFS.etageSansAscenseurParM3;
    }
    var date = $('#mc-date').value;
    if (date) {
      var mois = parseInt(date.split('-')[1], 10);
      if (TARIFS.hauteSaison.mois.indexOf(mois) !== -1) total *= TARIFS.hauteSaison.coef;
    }
    $$('input[name="services"]:checked').forEach(function (s) {
      var t = TARIFS.services[s.value];
      if (t) total += t.fixe + t.parM3 * v;
    });
    total = Math.max(total, TARIFS.prixMinimum);
    return {
      surMesure: false,
      km: km,
      court: court,
      volume: v,
      bas: round(total * TARIFS.fourchette.bas),
      haut: round(total * TARIFS.fourchette.haut)
    };
  }

  function placeName(p) { return p.city || p.label || ''; }

  function renderEstimate() {
    var est = computeEstimate();
    var box = $('[data-estimate]');
    var v = volume();
    var trajet = esc(placeName(state.dep)) + ' → ' + esc(placeName(state.arr));
    if (est.surMesure) {
      var why = {
        'hors-metropole': 'Votre trajet sort de France métropolitaine : les déménageurs vous feront une proposition adaptée.',
        'corse': 'Un trajet avec traversée maritime demande une étude personnalisée.',
        'adresse': 'Nous n\'avons pas pu situer précisément vos adresses. Les déménageurs vous feront une proposition adaptée.',
        'volume': 'Les déménageurs vous feront une proposition adaptée.'
      }[est.raison];
      box.innerHTML = '<p class="estimate__label">Votre estimation</p>' +
        '<p class="estimate__value">Devis sur mesure</p>' +
        '<p class="estimate__meta">' + trajet + (v ? ' · environ ' + v + ' m³' : '') + '</p>' +
        '<p class="estimate__note">' + why + '</p>';
      setHidden('distance_km', est.raison === 'adresse' ? 'non calculée (adresse non localisée)' : 'non calculée');
      setHidden('estimation', 'Devis sur mesure');
    } else {
      var range = euros(est.bas) + ' – ' + euros(est.haut);
      box.innerHTML = '<p class="estimate__label">Votre estimation indicative</p>' +
        '<p class="estimate__value">' + range + '</p>' +
        '<p class="estimate__meta">' + trajet + ' · ' + (est.court ? 'trajet court' : 'environ ' + est.km.toLocaleString('fr-FR') + ' km') + ' · environ ' + est.volume + ' m³</p>' +
        '<p class="estimate__note">Estimation indicative. Le devis définitif dépend du déménageur.</p>';
      setHidden('distance_km', est.km);
      setHidden('estimation', range);
    }
    return est;
  }

  function syncHidden() {
    [['dep', 'depart'], ['arr', 'arrivee']].forEach(function (pair) {
      var s = state[pair[0]] || {};
      setHidden(pair[1] + '_label', s.label || '');
      setHidden(pair[1] + '_cp', s.cp || '');
      setHidden(pair[1] + '_ville', s.city || '');
      setHidden(pair[1] + '_lat', hasCoords(s) ? s.lat.toFixed(5) : '');
      setHidden(pair[1] + '_lon', hasCoords(s) ? s.lon.toFixed(5) : '');
    });
  }

  /* ── Validation ─────────────────────────────────────────────────────── */
  function validateAddress(key) {
    var input = $('#mc-' + key);
    var v = input.value.trim();
    var msg = '';
    if (!v) msg = key === 'dep' ? 'Indiquez votre adresse de départ (une ville suffit).' : 'Indiquez votre adresse d\'arrivée (une ville suffit).';
    else if (v.length < 2) msg = 'Cette adresse semble incomplète.';
    return setError(input, $('#mc-' + key + '-err'), msg);
  }
  function validateDate() {
    var input = $('#mc-date');
    var v = input.value;
    var msg = '';
    if (!v) msg = 'Indiquez une date, même approximative.';
    else if (v < iso(today)) msg = 'Cette date est déjà passée.';
    else if (v > iso(maxDate)) msg = 'Choisissez une date dans les deux prochaines années.';
    return setError(input, $('#mc-date-err'), msg);
  }
  function validateType() {
    var ok = !!checked('type');
    setError(null, $('#mc-type-err'), ok ? '' : 'Choisissez votre type de logement.');
    return ok;
  }
  function needsAscenseur() {
    return checked('type') !== 'maison' && (parseInt($('#mc-etage').value, 10) || 0) > 0;
  }
  function validateAscenseur() {
    if (!needsAscenseur()) { setError(null, $('#mc-asc-err'), ''); return true; }
    var ok = !!checked('ascenseur');
    setError(null, $('#mc-asc-err'), ok ? '' : 'Indiquez s\'il y a un ascenseur.');
    return ok;
  }
  function normalizePhone(v) {
    var s = String(v || '').replace(/[\s.\-()]/g, '');
    s = s.replace(/^(\+33|0033)0/, '$1');
    return s;
  }
  function phoneOk(v) { return /^(?:\+33|0033|0)[1-9]\d{8}$/.test(normalizePhone(v)); }
  function formatPhone(v) {
    var s = normalizePhone(v).replace(/^(\+33|0033)/, '0');
    return s.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
  }
  function validatePrenom() {
    var i = $('#mc-prenom');
    return setError(i, $('#mc-prenom-err'), i.value.trim() ? '' : 'Indiquez votre prénom.');
  }
  function validateTel() {
    var i = $('#mc-tel');
    var v = i.value.trim();
    var msg = !v ? 'Indiquez votre numéro de téléphone.' : (phoneOk(v) ? '' : 'Ce numéro ne semble pas valide. Exemple : 06 12 34 56 78.');
    return setError(i, $('#mc-tel-err'), msg);
  }
  function validateEmail() {
    var i = $('#mc-email');
    var v = i.value.trim();
    var msg = !v ? 'Indiquez votre adresse e-mail.' : (/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v) ? '' : 'Cette adresse e-mail semble incomplète. Exemple : vous@exemple.fr.');
    return setError(i, $('#mc-email-err'), msg);
  }
  function validateConsent() {
    var i = $('#mc-consent');
    return setError(i, $('#mc-consent-err'), i.checked ? '' : 'Cochez cette case pour que les déménageurs puissent vous envoyer leurs devis.');
  }

  function validateStep(n) {
    var results = [];
    if (n === 0) {
      results = [validateAddress('dep'), validateAddress('arr')];
    } else if (n === 1) {
      results = [validateAddress('dep'), validateAddress('arr'), validateDate()];
    } else if (n === 2) {
      results = [validateType(), validateAscenseur()];
    } else if (n === 3) {
      results = [validatePrenom(), validateTel(), validateEmail(), validateConsent()];
    }
    return results.every(Boolean);
  }

  function focusFirstError(stepEl) {
    var el = stepEl.querySelector('[aria-invalid="true"]');
    if (!el) {
      var err = Array.prototype.find.call(stepEl.querySelectorAll('.field__error'), function (p) { return p.textContent; });
      if (err) {
        var group = err.closest('fieldset');
        el = group && group.querySelector('input');
      }
    }
    if (el) el.focus();
  }

  /* ── Navigation entre étapes ───────────────────────────────────────── */
  var LABELS = {
    1: ['Étape 1 sur 3 · Votre trajet', 'Moins de 2 minutes'],
    2: ['Étape 2 sur 3 · Votre logement', 'Encore une minute'],
    3: ['Étape 3 sur 3 · Vos coordonnées', 'Dernière étape']
  };
  var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function scrollToForm() {
    var header = document.querySelector('.site-header');
    var top = form.getBoundingClientRect().top + window.scrollY - (header ? header.offsetHeight : 0) - 12;
    if (Math.abs(window.scrollY - top) > 8 && form.getBoundingClientRect().top < (header ? header.offsetHeight : 0)) {
      window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
    } else if (form.getBoundingClientRect().top > window.innerHeight * 0.4) {
      window.scrollTo({ top: Math.max(0, top), behavior: reduce ? 'auto' : 'smooth' });
    }
  }

  function showStep(n) {
    var prev = state.step;
    state.step = n;
    state.maxStep = Math.max(state.maxStep, n);

    // Barre de progression
    var prog = $('[data-progress]');
    prog.hidden = n === 0;
    if (n > 0) {
      $('[data-progress-label]').textContent = LABELS[n][0];
      $('[data-progress-time]').textContent = LABELS[n][1];
      var bar = $('.lead__bar');
      bar.setAttribute('aria-valuenow', String(n));
      bar.setAttribute('aria-valuetext', LABELS[n][0]);
      bar.querySelector('span').style.width = (n / 3 * 100) + '%';
    }

    // Étape 1 : partie « date » dévoilée après la saisie des adresses
    var s1 = n <= 1 ? 1 : n;
    [1, 2, 3].forEach(function (i) {
      steps[i].hidden = i !== s1;
      steps[i].classList.remove('is-entering');
    });
    if (prev !== n && n > 0) {
      void steps[s1].offsetWidth;
      steps[s1].classList.add('is-entering');
    }
    $('[data-step1-more]').hidden = n !== 1;
    $('[data-guarantees]').hidden = n !== 0;
    var legend1 = $('[data-legend1]');
    legend1.className = n === 1 ? '' : 'sr-only';
    var actions1 = steps[1].querySelector('.lead__actions');
    actions1.classList.toggle('lead__actions--single', n === 0);
    steps[1].querySelector('[data-back]').hidden = true;
    var next1 = steps[1].querySelector('[data-next="1"]');
    next1.classList.toggle('btn--block', n === 0);
    next1.firstChild.textContent = n === 0 ? 'Voir mon estimation' : 'Continuer';

    if (n === 3) renderEstimate();
    if (n === 2) renderVolume();

    if (n > 0) scrollToForm();

    // Focus sur le premier élément utile de l'étape
    setTimeout(function () {
      var target = null;
      if (n === 1) target = $('#mc-date');
      else if (n === 2) target = form.querySelector('input[name="type"]:checked') || form.querySelector('input[name="type"]');
      else if (n === 3) target = coarse ? $('[data-estimate]') : $('#mc-prenom');
      if (target) target.focus({ preventScroll: true });
    }, reduce ? 0 : 60);

    if (n === 2 && !state.tracked2) { state.tracked2 = true; MC.track('form_step_2', { form_location: location.pathname }); }
    if (n === 3 && !state.tracked3) { state.tracked3 = true; MC.track('form_step_3', { form_location: location.pathname }); }
    if (n === 1) document.dispatchEvent(new CustomEvent('mc:form-started'));
  }

  var geocoding = null;

  function onNext(from) {
    var current = state.step;
    if (from === 1 && current === 0) {
      state.tried[1] = true;
      if (!validateStep(0)) { focusFirstError(steps[1]); return; }
      geocoding = Promise.all([geocodeFallback('dep'), geocodeFallback('arr')]);
      showStep(1);
    } else if (from === 1) {
      state.tried[1] = true;
      if (!validateStep(1)) { focusFirstError(steps[1]); return; }
      geocoding = Promise.all([geocodeFallback('dep'), geocodeFallback('arr')]);
      showStep(2);
    } else if (from === 2) {
      state.tried[2] = true;
      if (!validateStep(2)) { focusFirstError(steps[2]); return; }
      var btn = steps[2].querySelector('[data-next="2"]');
      btn.disabled = true;
      (geocoding || Promise.resolve()).then(function () {
        btn.disabled = false;
        showStep(3);
      });
    }
  }

  form.addEventListener('click', function (e) {
    var next = e.target.closest('[data-next]');
    if (next) { onNext(parseInt(next.getAttribute('data-next'), 10)); return; }
    var back = e.target.closest('[data-back]');
    if (back) { showStep(Math.max(1, state.step - 1)); return; }
    if (e.target.closest('[data-volume-edit]')) {
      $('[data-volume-box]').hidden = false;
      $('[data-volume-edit]').hidden = true;
      var vi = $('#mc-volume');
      vi.value = volume() || '';
      vi.focus();
      vi.select();
      return;
    }
    if (e.target.closest('[data-volume-reset]')) {
      state.volumeManuel = null;
      $('#mc-volume').value = autoVolume() || '';
      renderVolume();
      $('#mc-volume').focus();
    }
  });

  form.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'type') {
      var isMaison = t.value === 'maison';
      $('[data-etage-row]').hidden = isMaison;
      if (isMaison) $('#mc-etage').value = '0';
      $('[data-ascenseur]').hidden = !needsAscenseur();
      if (state.tried[2]) validateType();
      if (state.volumeManuel == null && !$('[data-volume-box]').hidden) $('#mc-volume').value = autoVolume() || '';
      renderVolume();
    } else if (t.name === 'etage') {
      $('[data-ascenseur]').hidden = !needsAscenseur();
      if (state.tried[2]) validateAscenseur();
    } else if (t.name === 'ascenseur') {
      if (state.tried[2]) validateAscenseur();
    } else if (t.name === 'quantite') {
      if (state.volumeManuel == null && !$('[data-volume-box]').hidden) $('#mc-volume').value = autoVolume() || '';
      renderVolume();
    } else if (t.name === 'date') {
      validateDate();
    } else if (t.id === 'mc-consent') {
      if (state.tried[3]) validateConsent();
    }
  });

  form.addEventListener('input', function (e) {
    var t = e.target;
    if (t.id === 'mc-volume') {
      var n = parseInt(t.value, 10);
      state.volumeManuel = (n > 0 && n <= 300) ? n : null;
      renderVolume();
    } else if (state.tried[3] || t.getAttribute('aria-invalid') === 'true') {
      if (t.id === 'mc-prenom') validatePrenom();
      if (t.id === 'mc-tel') validateTel();
      if (t.id === 'mc-email') validateEmail();
    }
  });

  // Validation douce à la sortie d'un champ déjà rempli.
  // Si le visiteur appuie sur un bouton, on n'affiche rien à la sortie du champ :
  // un message inséré à ce moment décalerait le bouton sous son doigt.
  var pressingButton = false;
  form.addEventListener('pointerdown', function (e) {
    if (e.target.closest('button')) {
      pressingButton = true;
      setTimeout(function () { pressingButton = false; }, 600);
    }
  });
  form.addEventListener('focusout', function (e) {
    var t = e.target;
    if (!t.value || pressingButton) return;
    if (e.relatedTarget && e.relatedTarget.tagName === 'BUTTON' && form.contains(e.relatedTarget)) return;
    if (t.id === 'mc-tel') validateTel();
    if (t.id === 'mc-email') validateEmail();
  });

  // Entrée dans un champ texte = bouton principal de l'étape
  form.addEventListener('keydown', function (e) {
    if (e.key !== 'Enter' || e.target.closest('.ac')) return;
    var t = e.target;
    if (t.tagName === 'BUTTON' || t.tagName === 'A' || t.type === 'checkbox') return;
    if (state.step === 1) { e.preventDefault(); onNext(1); }
    else if (state.step === 2) { e.preventDefault(); onNext(2); }
  });

  /* ── Envoi ──────────────────────────────────────────────────────────── */
  function frDate(v) {
    if (!v) return '';
    var p = v.split('-');
    return p[2] + '/' + p[1] + '/' + p[0];
  }

  function buildPayload() {
    var get = function (n) { var h = hidden(n); return h ? h.value : ''; };
    var type = checked('type');
    var etage = parseInt($('#mc-etage').value, 10) || 0;
    var services = $$('input[name="services"]:checked').map(function (s) {
      return { emballage: 'Emballage des cartons', montage: 'Démontage et remontage', gardeMeuble: 'Garde-meuble' }[s.value];
    });
    var flex = { fixe: 'Date fixe', semaine: '± 1 semaine', mois: '± 1 mois' }[checked('flex')] || '';
    var quantite = { peu: 'Peu', normal: 'Normal', beaucoup: 'Beaucoup' }[checked('quantite')] || '';
    var depVille = state.dep.city || state.dep.label;
    var arrVille = state.arr.city || state.arr.label;
    var dist = get('distance_km');
    var attrib = MC.getAttribution();

    return {
      access_key: LEAD_CONFIG.web3formsKey,
      subject: 'Nouvelle demande de devis : ' + depVille + ' → ' + arrVille + ' (' + typeLabel(type) + ')',
      from_name: 'Moveocompare',
      replyto: $('#mc-email').value.trim(),
      botcheck: false,

      'Prénom': $('#mc-prenom').value.trim(),
      'Téléphone': formatPhone($('#mc-tel').value),
      'E-mail': $('#mc-email').value.trim(),

      'Adresse de départ': get('depart_label') || $('#mc-dep').value.trim(),
      'Code postal de départ': get('depart_cp') || 'non renseigné',
      'Ville de départ': get('depart_ville') || 'non renseignée',
      'Coordonnées de départ': get('depart_lat') ? get('depart_lat') + ', ' + get('depart_lon') : 'non localisée',
      'Adresse d\'arrivée': get('arrivee_label') || $('#mc-arr').value.trim(),
      'Code postal d\'arrivée': get('arrivee_cp') || 'non renseigné',
      'Ville d\'arrivée': get('arrivee_ville') || 'non renseignée',
      'Coordonnées d\'arrivée': get('arrivee_lat') ? get('arrivee_lat') + ', ' + get('arrivee_lon') : 'non localisée',
      'Distance estimée': /^\d+$/.test(dist) ? dist + ' km (route, estimation)' : dist,

      'Date souhaitée': frDate($('#mc-date').value),
      'Flexibilité': flex,

      'Type de logement': typeLabel(type),
      'Étage': type === 'maison' ? 'Maison' : (etage === 0 ? 'Rez-de-chaussée' : etage + (etage === 1 ? 'er' : 'e') + ' étage'),
      'Ascenseur': needsAscenseur() ? (checked('ascenseur') === 'oui' ? 'Oui' : 'Non') : 'Sans objet',
      'Quantité d\'affaires': quantite,
      'Volume estimé': get('volume_m3') + ' m³ (' + (state.volumeManuel != null ? 'saisi par le client' : 'déduit du logement') + ')',
      'Alerte volume': get('alerte_volume') || 'Aucune',
      'Services souhaités': services.length ? services.join(', ') : 'Aucun',

      'Estimation affichée au client': get('estimation'),

      'Consentement transmission aux déménageurs': 'Oui (' + new Date().toLocaleString('fr-FR') + ')',
      'Page d\'envoi': location.pathname,
      'Source (utm_source)': get('utm_source') || '—',
      'Support (utm_medium)': get('utm_medium') || '—',
      'Campagne (utm_campaign)': get('utm_campaign') || '—',
      'Mot-clé (utm_term)': get('utm_term') || '—',
      'Contenu (utm_content)': get('utm_content') || '—',
      'GCLID': get('gclid') || '—',
      'Page d\'arrivée sur le site': attrib.landing || '—',
      'Site référent': attrib.referrer || '—'
    };
  }

  var submitBtn = $('[data-submit]');
  var submitText = $('[data-submit-text]');
  var submitError = $('[data-submit-error]');

  function setSending(on) {
    submitBtn.disabled = on;
    submitBtn.setAttribute('aria-busy', on ? 'true' : 'false');
    submitText.textContent = on ? 'Envoi en cours…' : 'Recevoir mes devis gratuits';
    var sp = submitBtn.querySelector('.spinner');
    if (on && !sp) submitBtn.insertAdjacentHTML('afterbegin', '<span class="spinner" aria-hidden="true"></span>');
    if (!on && sp) sp.remove();
  }

  function goMerci() {
    window.location.href = link('merci.html');
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (state.step !== 3 || state.sent) return;
    state.tried[3] = true;
    submitError.innerHTML = '';
    if (!validateStep(3)) { focusFirstError(steps[3]); return; }

    // Pot de miel : un robot remplit ce champ invisible. On simule un succès sans rien envoyer.
    if ($('#mc-website').value) { goMerci(); return; }

    state.sent = true;
    setSending(true);
    var payload = buildPayload();
    var ctrl = ('AbortController' in window) ? new AbortController() : null;
    var t = setTimeout(function () { if (ctrl) ctrl.abort(); }, LEAD_CONFIG.submitTimeout);

    fetch(LEAD_CONFIG.web3formsUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl ? ctrl.signal : undefined
    })
      .then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
      .then(function (r) {
        clearTimeout(t);
        if (!r.ok || !r.data || !r.data.success) throw new Error((r.data && r.data.message) || 'Réponse inattendue');
        MC.session.set('mc_prenom', payload['Prénom']);
        MC.track('lead_generated', { form_location: location.pathname, value: 1, currency: 'EUR' });
        MC.conversion(goMerci);
      })
      .catch(function () {
        clearTimeout(t);
        state.sent = false;
        setSending(false);
        submitError.innerHTML = '<div class="notice notice--error" role="alert" style="margin-bottom:12px">' + icon('alert') +
          '<p>L\'envoi n\'a pas abouti. Vérifiez votre connexion puis réessayez. Si le problème continue, écrivez-nous à <a href="mailto:contact@moveocompare.fr">contact@moveocompare.fr</a>.</p></div>';
        submitBtn.focus();
      });
  });

  /* ── Démarrage ──────────────────────────────────────────────────────── */
  setupAc('dep');
  setupAc('arr');
  syncHidden();
  showStep(0);

  document.addEventListener('mc:focus-form', function () {
    setTimeout(function () {
      var stepEl = steps[state.step <= 1 ? 1 : state.step];
      var target = state.step === 0
        ? (state.dep.prefilled && !$('#mc-arr').value ? $('#mc-arr') : $('#mc-dep'))
        : stepEl.querySelector('input:not([type="hidden"]), select');
      if (target) target.focus({ preventScroll: true });
    }, reduce ? 0 : 400);
  });

  // Expose pour les tests de recette
  window.MC_FORM = { state: state, computeEstimate: computeEstimate, TARIFS: TARIFS };
})();
