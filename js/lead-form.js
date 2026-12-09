/* ==========================================================================
   Moveocompare — formulaire de demande de devis (composant unique)

   <div data-lead-form>            formulaire complet (un seul par page)
   <div data-lead-form="relais">   adresses seules ; transmet au formulaire principal
   Attributs facultatifs (pages villes) :
     data-depart-label="Paris" data-depart-lat="48.8566" data-depart-lon="2.3522"

   Le calcul du prix est dans js/tarifs.js (chargé avant ce fichier).
   ========================================================================== */
var LEAD_CONFIG = {
  web3formsKey: '359a5eac-9efd-40db-8161-8afedf4d0d2b',
  web3formsUrl: 'https://api.web3forms.com/submit',
  geocodeUrl: 'https://data.geopf.fr/geocodage/search',
  geocodeTimeout: 4000,
  submitTimeout: 15000,
  sessionKey: 'mc_form_v2'
};

(function () {
  'use strict';

  var P = window.MC_PRICING;
  var MC = window.MC || {
    track: function () {}, conversion: function (cb) { if (cb) cb(); },
    getAttribution: function () { return {}; },
    session: { set: function () {}, get: function () { return null; }, remove: function () {} }
  };
  if (!P) return;

  var scriptEl = document.currentScript || document.querySelector('script[src*="lead-form.js"]');
  var ROOT_URL = scriptEl ? new URL('../', scriptEl.src) : new URL('./', window.location.href);
  var link = function (p) { return new URL(p, ROOT_URL).href; };
  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;

  /* ── Icônes ─────────────────────────────────────────────────────────── */
  var ICONS = {
    pin: '<path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
    flag: '<path d="M5 21V4"/><path d="M5 4h11l-2 4 2 4H5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    lock: '<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><path d="M12 8h.01"/>',
    alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.5"/><path d="M12 16.5h.01"/>',
    back: '<path d="M15 6l-6 6 6 6"/>',
    arrow: '<path d="M5 12h14"/><path d="M13 6l6 6-6 6"/>',
    route: '<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h6a3 3 0 0 0 0-6h-4a3 3 0 0 1 0-6h6"/>',
    shield: '<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z"/><path d="M9 12l2 2 4-4"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    gift: '<path d="M4 11h16v9H4z"/><path d="M12 11v9"/><path d="M3 7h18v4H3z"/><path d="M12 7c-2-4-6-3-5 0M12 7c2-4 6-3 5 0"/>',
    hand: '<path d="M7 11V6a1.5 1.5 0 0 1 3 0v4M10 10V4.5a1.5 1.5 0 0 1 3 0V10M13 10V5.5a1.5 1.5 0 0 1 3 0V12"/><path d="M16 9.5a1.5 1.5 0 0 1 3 0V14a7 7 0 0 1-7 7h-.5A6.5 6.5 0 0 1 6 17.5L4.3 14a1.5 1.5 0 0 1 2.6-1.5L7 13"/>'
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
  var iso = function (d) {
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  };
  var maxDate = new Date(today.getFullYear() + 2, today.getMonth(), today.getDate());
  var TYPE_LABEL = { studio: 'studio', t2: 'T2', t3: 'T3', t4: 'T4 et +', maison: 'maison' };
  var typeLabel = function (t) { return TYPE_LABEL[t] || t; };
  var placeName = function (p) { return (p && (p.city || p.label)) || ''; };

  /* ── Gabarits ───────────────────────────────────────────────────────── */
  function addressField(pfx, key, label, placeholder, ico, ac) {
    var id = pfx + '-' + key;
    return '' +
      '<div class="field ac" data-ac="' + key + '">' +
        '<label class="field__label" for="' + id + '">' + label + '</label>' +
        '<div class="input-wrap">' + icon(ico, 'input-ico') +
          '<input id="' + id + '" class="input input--icon" type="text" name="' + (key === 'dep' ? 'adresse-depart' : 'adresse-arrivee') + '" ' +
            'autocomplete="' + ac + '" autocapitalize="off" spellcheck="false" enterkeyhint="next" inputmode="text" ' +
            'role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="' + id + '-list" ' +
            'aria-describedby="' + id + '-status ' + id + '-err" placeholder="' + placeholder + '">' +
          icon('check', 'input-ok') +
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

  function textField(pfx, key, label, attrs, help) {
    var id = pfx + '-' + key;
    return '<div class="field">' +
      '<label class="field__label" for="' + id + '">' + label + '</label>' +
      '<div class="input-wrap"><input id="' + id + '" class="input" ' + attrs + ' aria-describedby="' + (help ? id + '-help ' : '') + id + '-err">' + icon('check', 'input-ok') + '</div>' +
      (help ? '<p class="field__hint" id="' + id + '-help">' + help + '</p>' : '') +
      '<p class="field__error" id="' + id + '-err" role="alert"></p></div>';
  }

  var GUARANTEES = '<ul class="lead__guarantees" data-guarantees>' +
    '<li>' + icon('gift') + 'Gratuit</li>' +
    '<li>' + icon('hand') + 'Sans engagement</li>' +
    '<li>' + icon('shield') + 'Données protégées</li>' +
    '<li>' + icon('clock') + 'Réponse sous 24\u00a0h</li>' +
  '</ul>';

  /* ======================================================================
     Autocomplétion d'adresse (Géoplateforme IGN) — partagée
     ====================================================================== */
  function setupAutocomplete(form, pfx, key, state, onChange) {
    var input = form.querySelector('#' + pfx + '-' + key);
    var list = form.querySelector('#' + pfx + '-' + key + '-list');
    var status = form.querySelector('#' + pfx + '-' + key + '-status');
    var err = form.querySelector('#' + pfx + '-' + key + '-err');
    var wrap = input.closest('.ac');
    var timer = null, ctrl = null, items = [], active = -1, tried = false;

    function open() { list.hidden = false; input.setAttribute('aria-expanded', 'true'); }
    function close() {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      active = -1;
    }
    function setStatus(msg) { status.textContent = msg; }
    function markValid() {
      input.closest('.input-wrap').classList.toggle('is-valid', P.hasCoords(state[key]) && !input.getAttribute('aria-invalid'));
    }
    function validate() {
      tried = true;
      var v = input.value.trim();
      var msg = '';
      if (!v) msg = key === 'dep' ? 'Indiquez d\'où vous partez. Une ville suffit.' : 'Indiquez où vous emménagez. Une ville suffit.';
      else if (v.length < 2) msg = 'Cette adresse semble incomplète.';
      err.textContent = msg;
      if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
      markValid();
      return !msg;
    }
    function toPlace(f) {
      var p = f.properties || {};
      var c = (f.geometry && f.geometry.coordinates) || [];
      return {
        label: p.label || '', name: p.name || p.label || '', cp: p.postcode || '', city: p.city || '',
        citycode: p.citycode || '', type: p.type || '',
        lon: typeof c[0] === 'number' ? c[0] : null, lat: typeof c[1] === 'number' ? c[1] : null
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
      var place = items[i];
      if (!place) return;
      input.value = place.label;
      state[key] = place;
      err.textContent = '';
      input.removeAttribute('aria-invalid');
      setStatus('');
      close();
      markValid();
      onChange();
      document.dispatchEvent(new CustomEvent('mc:form-started'));
      var other = form.querySelector('#' + pfx + '-arr');
      if (key === 'dep' && other && !other.value.trim()) other.focus();
    }
    function search(q) {
      var myCtrl = ('AbortController' in window) ? new AbortController() : null;
      ctrl = myCtrl || {};
      var mine = ctrl;
      var timeout = setTimeout(function () { if (myCtrl) myCtrl.abort(); }, LEAD_CONFIG.geocodeTimeout);
      fetch(LEAD_CONFIG.geocodeUrl + '?q=' + encodeURIComponent(q) + '&limit=5&autocomplete=1&index=address', myCtrl ? { signal: myCtrl.signal } : {})
        .then(function (res) { if (!res.ok) throw new Error('HTTP ' + res.status); return res.json(); })
        .then(function (data) {
          if (mine !== ctrl) return;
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
      state[key] = { label: input.value.trim() };
      onChange();
      if (tried) validate(); else markValid();
      clearTimeout(timer);
      if (ctrl && ctrl.abort) ctrl.abort();
      ctrl = null;
      var q = input.value.trim();
      if (q.length < 3) { items = []; close(); setStatus(''); return; }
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
    document.addEventListener('pointerdown', function (e) {
      if (!list.hidden && !wrap.contains(e.target)) close();
    });

    return {
      validate: validate,
      set: function (place) {
        state[key] = place || { label: '' };
        input.value = (place && place.label) || '';
        err.textContent = '';
        input.removeAttribute('aria-invalid');
        markValid();
      },
      markValid: markValid
    };
  }

  /* ======================================================================
     Formulaire relais (appel final) : adresses seules
     ====================================================================== */
  function createRelay(mount) {
    var pfx = 'mcr';
    mount.innerHTML = '<form class="lead lead--relay" novalidate aria-label="Démarrer une estimation">' +
      '<div class="field__row field__row--2">' +
        addressField(pfx, 'dep', 'Adresse de départ', 'Ex. 12 rue de la Paix, Lyon', 'pin', 'off') +
        addressField(pfx, 'arr', 'Adresse d\'arrivée', 'Ex. Bordeaux', 'flag', 'off') +
      '</div>' +
      '<div class="lead__actions lead__actions--single"><button type="submit" class="btn btn--primary btn--lg btn--block">Voir mon estimation' + icon('arrow') + '</button></div>' +
      '</form>';
    var form = mount.querySelector('form');
    var state = { dep: { label: '' }, arr: { label: '' } };
    var ac = {
      dep: setupAutocomplete(form, pfx, 'dep', state, function () {}),
      arr: setupAutocomplete(form, pfx, 'arr', state, function () {})
    };
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = [ac.dep.validate(), ac.arr.validate()].every(Boolean);
      if (!ok) { var bad = form.querySelector('[aria-invalid="true"]'); if (bad) bad.focus(); return; }
      if (window.MC_FORM && window.MC_FORM.prefill) window.MC_FORM.prefill({ dep: state.dep, arr: state.arr });
    });
  }

  /* ======================================================================
     Formulaire principal
     ====================================================================== */
  function createMain(mount) {
    var pfx = 'mc';
    var state = { step: 0, dep: { label: '' }, arr: { label: '' }, volumeManuel: null, tried: {}, sent: false, tracked: {} };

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
      '<div class="lead__top" data-top hidden>' +
        '<div class="lead__recap" data-recap hidden>' + icon('route') + '<span data-recap-text></span>' +
          '<button type="button" class="lead__recap-edit" data-edit-trip>Modifier</button></div>' +
        '<div class="lead__progress">' +
          '<div class="lead__progress-top"><strong data-progress-label></strong><span data-progress-time></span></div>' +
          '<div class="lead__bar" role="progressbar" aria-label="Progression du formulaire" aria-valuemin="1" aria-valuemax="3" aria-valuenow="1"><span style="width:33%"></span></div>' +
        '</div>' +
      '</div>' +

      '<fieldset class="lead__step" data-step="1">' +
        '<legend class="sr-only">Votre trajet</legend>' +
        '<div class="field__row field__row--2">' +
          addressField(pfx, 'dep', 'Adresse de départ', 'Ex. 12 rue de la Paix, Lyon', 'pin', 'address-line1') +
          addressField(pfx, 'arr', 'Adresse d\'arrivée', 'Ex. Bordeaux', 'flag', 'off') +
        '</div>' +
        '<div data-step1-more hidden>' +
          '<div class="field__row field__row--2 step1-more">' +
            textField(pfx, 'date', 'Date souhaitée', 'type="date" name="date" min="' + iso(today) + '" max="' + iso(maxDate) + '"') +
            '<div>' + tiles('flex', 'radio', [
              { value: 'fixe', label: 'Fixe', checked: true },
              { value: 'semaine', label: '± 1 sem.' },
              { value: 'mois', label: '± 1 mois' }
            ], 'tiles--3', 'Flexibilité') + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="lead__actions lead__actions--single">' +
          '<button type="button" class="btn btn--primary btn--lg btn--block" data-next="1"><span data-next1-text>Voir mon estimation</span>' + icon('arrow') + '</button>' +
        '</div>' +
        GUARANTEES +
      '</fieldset>' +

      '<fieldset class="lead__step" data-step="2" hidden>' +
        '<legend class="lead__legend">Votre logement actuel</legend>' +
        tiles('type', 'radio', [
          { value: 'studio', label: 'Studio' }, { value: 't2', label: 'T2' }, { value: 't3', label: 'T3' },
          { value: 't4', label: 'T4 et +' }, { value: 'maison', label: 'Maison' }
        ], 'tiles--5', 'Type de logement', pfx + '-type-err') +
        '<div class="field__row field__row--2" data-etage-row>' +
          '<div class="field"><label class="field__label" for="mc-etage">Étage</label>' +
            '<select id="mc-etage" class="select" name="etage">' + etageOptions + '</select></div>' +
          '<div data-ascenseur hidden>' + tiles('ascenseur', 'radio', [
            { value: 'oui', label: 'Oui' }, { value: 'non', label: 'Non' }
          ], 'tiles--2', 'Ascenseur', pfx + '-asc-err') + '</div>' +
        '</div>' +
        tiles('quantite', 'radio', [
          { value: 'peu', label: 'Peu', small: 'peu meublé' },
          { value: 'normal', label: 'Normal', small: 'meublé classique', checked: true },
          { value: 'beaucoup', label: 'Beaucoup', small: 'très meublé' }
        ], 'tiles--3', 'Quantité d\'affaires') +
        '<div class="volume-line" data-volume-line>' +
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
        ], 'tiles--stack tiles--services', 'Services souhaités <span class="muted">(facultatif)</span>') +
        '<div class="lead__actions">' +
          '<button type="button" class="btn btn--back" data-back aria-label="Retour à l\'étape précédente">' + icon('back') + '<span class="btn--back__txt">Retour</span></button>' +
          '<button type="button" class="btn btn--primary btn--lg" data-next="2">Voir mon estimation' + icon('arrow') + '</button>' +
        '</div>' +
      '</fieldset>' +

      '<fieldset class="lead__step" data-step="3" hidden>' +
        '<legend class="sr-only">Votre estimation et vos coordonnées</legend>' +
        '<div class="estimate" data-estimate tabindex="-1" aria-live="polite"></div>' +
        '<h3 class="lead__h">Recevez vos devis précis</h3>' +
        '<p class="lead__sub">Les déménageurs concernés par votre trajet vous contactent, en général sous 24\u00a0h.</p>' +
        textField(pfx, 'prenom', 'Prénom', 'type="text" name="prenom" autocomplete="given-name" autocapitalize="words" enterkeyhint="next" maxlength="60"') +
        '<div class="field__row field__row--2">' +
          textField(pfx, 'tel', 'Téléphone', 'type="tel" name="telephone" autocomplete="tel" inputmode="tel" enterkeyhint="next" placeholder="06 12 34 56 78"',
            'Chaque déménageur concerné vous contacte une seule fois pour établir son devis.') +
          textField(pfx, 'email', 'E-mail', 'type="email" name="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="vous@exemple.fr"') +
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
          '<button type="button" class="btn btn--back" data-back aria-label="Retour à l\'étape précédente">' + icon('back') + '<span class="btn--back__txt">Retour</span></button>' +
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
    var checked = function (name) { var el = form.querySelector('input[name="' + name + '"]:checked'); return el ? el.value : ''; };

    var ac = {
      dep: setupAutocomplete(form, pfx, 'dep', state, onPlacesChange),
      arr: setupAutocomplete(form, pfx, 'arr', state, onPlacesChange)
    };

    var attr = MC.getAttribution();
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'gclid'].forEach(function (k) { setHidden(k, attr[k] || ''); });

    /* ── Trajet : récapitulatif, champs cachés, carte ──────────────────── */
    function km() { return (P.hasCoords(state.dep) && P.hasCoords(state.arr)) ? P.roadKm(state.dep, state.arr) : null; }
    function onPlacesChange() {
      [['dep', 'depart'], ['arr', 'arrivee']].forEach(function (pair) {
        var s = state[pair[0]] || {};
        setHidden(pair[1] + '_label', s.label || '');
        setHidden(pair[1] + '_cp', s.cp || '');
        setHidden(pair[1] + '_ville', s.city || '');
        setHidden(pair[1] + '_lat', P.hasCoords(s) ? s.lat.toFixed(5) : '');
        setHidden(pair[1] + '_lon', P.hasCoords(s) ? s.lon.toFixed(5) : '');
      });
      renderRecap();
      document.dispatchEvent(new CustomEvent('mc:places', { detail: { dep: state.dep, arr: state.arr, km: km() } }));
      save();
    }
    function renderRecap() {
      var d = placeName(state.dep), a = placeName(state.arr), k = km();
      var t = (d && a) ? esc(d) + ' <span aria-hidden="true">→</span><span class="sr-only"> vers </span> ' + esc(a) : '';
      if (t && k != null) t += ' <span class="lead__recap-km">· ' + (k < P.TARIFS.courteDistanceKm ? 'trajet court' : P.num(k) + ' km') + '</span>';
      $('[data-recap-text]').innerHTML = t;
      $('[data-recap]').hidden = !t;
    }

    /* ── Volume ────────────────────────────────────────────────────────── */
    function autoVolume() { return P.autoVolume(checked('type'), checked('quantite')); }
    function volume() { return state.volumeManuel != null ? state.volumeManuel : autoVolume(); }
    function volumeAlert() {
      var type = checked('type'), v = volume();
      if (!type || v == null || state.volumeManuel == null) return '';
      if (v > P.VOLUMES.maxPlausible[type]) {
        return v + ' m³ indiqués pour un ' + typeLabel(type) + ' (habituellement ' + P.VOLUMES.habituel[type] + ' m³) : confusion m² / m³ possible';
      }
      return '';
    }
    function renderVolume() {
      var text = $('[data-volume-text]'), editBtn = $('[data-volume-edit]'), v = volume();
      if (v == null) {
        text.textContent = 'Choisissez un type de logement pour estimer le volume.';
        editBtn.hidden = true;
      } else {
        text.innerHTML = 'Volume estimé : <strong>environ ' + v + ' m³</strong>' + (state.volumeManuel != null ? ' (votre saisie)' : '');
        editBtn.hidden = !$('[data-volume-box]').hidden;
      }
      var warn = $('#mc-volume-warn'), type = checked('type');
      if (volumeAlert()) {
        warn.innerHTML = '<div class="notice">' + icon('info') + '<div><p>Vous avez indiqué <strong>' + v + ' m³</strong> pour un ' + typeLabel(type) +
          ', qui représente en général ' + P.VOLUMES.habituel[type] + ' m³. Vous avez bien indiqué un volume en m³ (et non la surface en m²) ?</p>' +
          '<button type="button" class="btn--link" data-volume-reset>Revenir à environ ' + autoVolume() + ' m³</button></div></div>';
      } else {
        warn.innerHTML = '';
      }
      setHidden('volume_m3', v == null ? '' : v);
      setHidden('alerte_volume', volumeAlert());
    }

    /* ── Estimation ────────────────────────────────────────────────────── */
    function params() {
      var date = $('#mc-date').value;
      return {
        dep: state.dep, arr: state.arr, volume: volume(), type: checked('type'),
        etage: $('#mc-etage').value, ascenseur: checked('ascenseur'),
        mois: date ? parseInt(date.split('-')[1], 10) : null,
        services: $$('input[name="services"]:checked').map(function (s) { return s.value; })
      };
    }
    function renderEstimate() {
      var est = P.estimate(params());
      var box = $('[data-estimate]');
      var v = volume();
      var trajet = esc(placeName(state.dep)) + ' → ' + esc(placeName(state.arr));
      var html;
      if (est.surMesure) {
        var why = {
          'hors-metropole': 'Votre trajet sort de France métropolitaine : les déménageurs vous feront une proposition adaptée.',
          'corse': 'Un trajet avec traversée maritime demande une étude personnalisée.',
          'adresse': 'Nous n\'avons pas pu situer précisément vos adresses. Les déménageurs vous feront une proposition adaptée.',
          'volume': 'Les déménageurs vous feront une proposition adaptée.'
        }[est.raison];
        html = '<p class="estimate__label">Votre estimation</p>' +
          '<p class="estimate__value">Devis sur mesure</p>' +
          '<p class="estimate__meta">' + trajet + (v ? ' · environ ' + v + ' m³' : '') + '</p>' +
          '<p class="estimate__note">' + why + '</p>';
        setHidden('distance_km', est.raison === 'adresse' ? 'non calculée (adresse non localisée)' : 'non calculée');
        setHidden('estimation', 'Devis sur mesure');
      } else {
        var range = P.euros(est.bas) + ' – ' + P.euros(est.haut);
        html = '<p class="estimate__label">Votre estimation indicative</p>' +
          '<p class="estimate__value">' + range + '</p>' +
          '<p class="estimate__meta">' + trajet + ' · ' + (est.court ? 'trajet court' : 'environ ' + P.num(est.km) + ' km') + ' · environ ' + est.volume + ' m³</p>' +
          '<button type="button" class="estimate__why" aria-expanded="false" aria-controls="mc-why" data-why>Pourquoi ce prix ?</button>' +
          '<div class="estimate__detail" id="mc-why" hidden><dl>' +
            est.detail.map(function (d) {
              return '<div><dt>' + esc(d.libelle) + '</dt><dd>' + (d.montant ? P.euros(d.montant) : '—') + '</dd></div>';
            }).join('') +
            '<div class="estimate__total"><dt>Calcul central</dt><dd>' + P.euros(est.total) + '</dd></div>' +
          '</dl><p>La fourchette va de ' + Math.round((1 - P.TARIFS.fourchette.bas) * 100) + ' % en dessous à ' + Math.round((P.TARIFS.fourchette.haut - 1) * 100) + ' % au-dessus de ce calcul, pour tenir compte des écarts entre déménageurs.</p></div>' +
          '<p class="estimate__note">Estimation indicative. Le devis définitif dépend du déménageur.</p>';
        setHidden('distance_km', est.km);
        setHidden('estimation', range);
      }
      clearTimeout(state.estTimer);
      if (reduce) { box.innerHTML = html; return; }
      box.classList.remove('is-revealed');
      box.classList.add('is-loading');
      box.innerHTML = '<p class="estimate__label">Calcul de votre estimation…</p><div class="skeleton" aria-hidden="true"></div><div class="skeleton skeleton--sm" aria-hidden="true"></div>';
      state.estTimer = setTimeout(function () {
        box.classList.remove('is-loading');
        box.innerHTML = html;
        box.classList.add('is-revealed');
      }, 700);
    }

    /* ── Validation ────────────────────────────────────────────────────── */
    function setError(input, errEl, msg) {
      if (errEl) errEl.textContent = msg || '';
      if (input) {
        if (msg) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
        var w = input.closest('.input-wrap');
        if (w) w.classList.toggle('is-valid', !msg && !!input.value);
      }
      return !msg;
    }
    function validateDate() {
      var i = $('#mc-date'), v = i.value, msg = '';
      if (!v) msg = 'Indiquez une date, même approximative.';
      else if (v < iso(today)) msg = 'Cette date est déjà passée.';
      else if (v > iso(maxDate)) msg = 'Choisissez une date dans les deux prochaines années.';
      return setError(i, $('#mc-date-err'), msg);
    }
    function validateType() {
      var ok = !!checked('type');
      setError(null, $('#mc-type-err'), ok ? '' : 'Choisissez votre type de logement.');
      return ok;
    }
    function needsAscenseur() { return checked('type') !== 'maison' && (parseInt($('#mc-etage').value, 10) || 0) > 0; }
    function validateAscenseur() {
      if (!needsAscenseur()) { setError(null, $('#mc-asc-err'), ''); return true; }
      var ok = !!checked('ascenseur');
      setError(null, $('#mc-asc-err'), ok ? '' : 'Indiquez s\'il y a un ascenseur.');
      return ok;
    }
    function normalizePhone(v) { return String(v || '').replace(/[\s.\-()]/g, '').replace(/^(\+33|0033)0/, '$1'); }
    function phoneOk(v) { return /^(?:\+33|0033|0)[1-9]\d{8}$/.test(normalizePhone(v)); }
    function formatPhone(v) { return normalizePhone(v).replace(/^(\+33|0033)/, '0').replace(/(\d{2})(?=\d)/g, '$1 ').trim(); }
    var emailOk = function (v) { return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v).trim()); };
    function validatePrenom() {
      var i = $('#mc-prenom');
      return setError(i, $('#mc-prenom-err'), i.value.trim() ? '' : 'Indiquez votre prénom, pour que le déménageur sache qui appeler.');
    }
    function validateTel() {
      var i = $('#mc-tel'), v = i.value.trim();
      return setError(i, $('#mc-tel-err'), !v ? 'Indiquez votre numéro : c\'est le moyen le plus rapide d\'obtenir un devis précis.' : (phoneOk(v) ? '' : 'Ce numéro semble incomplet. Exemple : 06 12 34 56 78.'));
    }
    function validateEmail() {
      var i = $('#mc-email'), v = i.value.trim();
      return setError(i, $('#mc-email-err'), !v ? 'Indiquez votre e-mail pour recevoir les devis par écrit.' : (emailOk(v) ? '' : 'Cette adresse semble incomplète. Exemple : vous@exemple.fr.'));
    }
    function validateConsent() {
      var i = $('#mc-consent');
      return setError(i, $('#mc-consent-err'), i.checked ? '' : 'Cochez cette case pour que les déménageurs puissent vous envoyer leurs devis.');
    }
    function validateStep(n) {
      var r = [];
      if (n === 0) r = [ac.dep.validate(), ac.arr.validate()];
      else if (n === 1) r = [ac.dep.validate(), ac.arr.validate(), validateDate()];
      else if (n === 2) r = [validateType(), validateAscenseur()];
      else if (n === 3) r = [validatePrenom(), validateTel(), validateEmail(), validateConsent()];
      return r.every(Boolean);
    }
    function focusFirstError(stepEl) {
      var el = stepEl.querySelector('[aria-invalid="true"]');
      if (!el) {
        var errP = Array.prototype.find.call(stepEl.querySelectorAll('.field__error'), function (p) { return p.textContent; });
        var g = errP && errP.closest('fieldset');
        el = g && g.querySelector('input');
      }
      if (el) el.focus();
    }

    /* ── Sauvegarde en session (retour arrière, rechargement) ──────────── */
    var saveTimer = null;
    function save() {
      if (state.restoring || state.sent) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () {
        MC.session.set(LEAD_CONFIG.sessionKey, JSON.stringify({
          step: state.step, dep: state.dep, arr: state.arr, volumeManuel: state.volumeManuel,
          date: $('#mc-date').value, flex: checked('flex'), type: checked('type'),
          etage: $('#mc-etage').value, ascenseur: checked('ascenseur'), quantite: checked('quantite'),
          services: $$('input[name="services"]:checked').map(function (s) { return s.value; }),
          prenom: $('#mc-prenom').value, tel: $('#mc-tel').value, email: $('#mc-email').value
        }));
      }, 200);
    }
    function setRadio(name, v) {
      var el = v && form.querySelector('input[name="' + name + '"][value="' + v + '"]');
      if (el) el.checked = true;
    }
    function quietOk(n) {
      if (n === 1) return !!(state.dep.label && state.arr.label && $('#mc-date').value && $('#mc-date').value >= iso(today));
      if (n === 2) return !!checked('type') && (!needsAscenseur() || !!checked('ascenseur'));
      return true;
    }
    function restore() {
      var raw = MC.session.get(LEAD_CONFIG.sessionKey);
      if (!raw) return false;
      var d;
      try { d = JSON.parse(raw); } catch (err) { return false; }
      if (!d || !d.dep || !(d.dep.label || d.arr.label)) return false;
      state.restoring = true;
      ac.dep.set(d.dep); ac.arr.set(d.arr);
      if (d.date) $('#mc-date').value = d.date;
      setRadio('flex', d.flex); setRadio('type', d.type); setRadio('ascenseur', d.ascenseur); setRadio('quantite', d.quantite);
      if (d.etage) $('#mc-etage').value = d.etage;
      (d.services || []).forEach(function (s) { setRadio('services', s); });
      ['prenom', 'tel', 'email'].forEach(function (k) {
        if (d[k]) { $('#mc-' + k).value = d[k]; }
      });
      state.volumeManuel = typeof d.volumeManuel === 'number' ? d.volumeManuel : null;
      syncLogement();
      onPlacesChange();
      state.restoring = false;
      var target = Math.min(d.step || 0, 3);
      if (target >= 3 && !(quietOk(1) && quietOk(2))) target = 2;
      if (target >= 2 && !quietOk(1)) target = 1;
      if (target >= 1 && !(state.dep.label && state.arr.label)) target = 0;
      showStep(target, { silent: true });
      return true;
    }

    /* ── Navigation ────────────────────────────────────────────────────── */
    var LABELS = {
      1: ['Étape 1 sur 3 · Trajet', 'Moins de 2 min'],
      2: ['Étape 2 sur 3 · Logement', 'Encore 1 min'],
      3: ['Étape 3 sur 3 · Coordonnées', 'Dernière étape']
    };
    function scrollToForm(force) {
      var header = document.querySelector('.site-header');
      var h = header ? header.offsetHeight : 0;
      var r = form.getBoundingClientRect();
      if (force || r.top < h || r.top > window.innerHeight * 0.4) {
        window.scrollTo({ top: Math.max(0, r.top + window.scrollY - h - 12), behavior: reduce ? 'auto' : 'smooth' });
      }
    }
    function showStep(n, opts) {
      opts = opts || {};
      var prev = state.step;
      state.step = n;
      form.classList.toggle('is-started', n > 0);
      $('[data-top]').hidden = n === 0;
      if (n > 0) {
        $('[data-progress-label]').textContent = LABELS[n][0];
        $('[data-progress-time]').textContent = LABELS[n][1];
        var bar = $('.lead__bar');
        bar.setAttribute('aria-valuenow', String(n));
        bar.setAttribute('aria-valuetext', LABELS[n][0]);
        bar.querySelector('span').style.width = (n / 3 * 100) + '%';
      }
      var s1 = n <= 1 ? 1 : n;
      [1, 2, 3].forEach(function (i) { steps[i].hidden = i !== s1; steps[i].classList.remove('is-entering', 'is-entering-back'); });
      if (prev !== n && n > 1 && !reduce) {
        void steps[s1].offsetWidth;
        steps[s1].classList.add(n >= prev ? 'is-entering' : 'is-entering-back');
      }
      $('[data-step1-more]').hidden = n !== 1;
      $('[data-guarantees]').hidden = n !== 0;
      $('[data-next1-text]').textContent = n === 0 ? 'Voir mon estimation' : 'Continuer';
      $('[data-edit-trip]').hidden = n <= 1;

      if (n === 2) renderVolume();
      if (n === 3) renderEstimate();
      if (!opts.silent && n > 0) scrollToForm();

      if (!opts.silent) {
        setTimeout(function () {
          var t = null;
          if (n === 1) t = $('#mc-date');
          else if (n === 2) t = form.querySelector('input[name="type"]:checked') || form.querySelector('input[name="type"]');
          else if (n === 3) t = coarse ? $('[data-estimate]') : $('#mc-prenom');
          if (t) t.focus({ preventScroll: true });
        }, reduce ? 0 : 60);
      }
      if (n === 2 && !state.tracked[2]) { state.tracked[2] = true; MC.track('form_step_2', { form_location: location.pathname }); }
      if (n === 3 && !state.tracked[3]) { state.tracked[3] = true; MC.track('form_step_3', { form_location: location.pathname }); }
      if (n >= 1) document.dispatchEvent(new CustomEvent('mc:form-started'));
      save();
    }

    function geocodeFallback(key) {
      var s = state[key];
      if (!s || !s.label || P.hasCoords(s) || s.geocoding) return Promise.resolve();
      s.geocoding = true;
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
          ac[key].markValid();
          onPlacesChange();
        })
        .catch(function () { /* « Devis sur mesure » si rien n'est trouvé */ })
        .then(function () { clearTimeout(t); if (state[key]) state[key].geocoding = false; });
    }
    var geocoding = null;

    function onNext(from) {
      if (from === 1 && state.step === 0) {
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
        (geocoding || Promise.resolve()).then(function () { btn.disabled = false; showStep(3); });
      }
    }

    function syncLogement() {
      var isMaison = checked('type') === 'maison';
      $('[data-etage-row]').hidden = isMaison;
      if (isMaison) $('#mc-etage').value = '0';
      $('[data-ascenseur]').hidden = !needsAscenseur();
      if (state.volumeManuel == null && !$('[data-volume-box]').hidden) $('#mc-volume').value = autoVolume() || '';
      renderVolume();
    }

    form.addEventListener('click', function (e) {
      var next = e.target.closest('[data-next]');
      if (next) { onNext(parseInt(next.getAttribute('data-next'), 10)); return; }
      if (e.target.closest('[data-back]')) { showStep(Math.max(1, state.step - 1)); return; }
      if (e.target.closest('[data-edit-trip]')) { showStep(1); $('#mc-dep').focus(); return; }
      var why = e.target.closest('[data-why]');
      if (why) {
        var open = why.getAttribute('aria-expanded') === 'true';
        why.setAttribute('aria-expanded', open ? 'false' : 'true');
        $('#mc-why').hidden = open;
        return;
      }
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
        save();
        $('#mc-volume').focus();
      }
    });

    form.addEventListener('change', function (e) {
      var t = e.target;
      if (t.name === 'type' || t.name === 'etage' || t.name === 'quantite') {
        syncLogement();
        if (state.tried[2]) { validateType(); validateAscenseur(); }
      } else if (t.name === 'ascenseur') {
        if (state.tried[2]) validateAscenseur();
      } else if (t.name === 'date') {
        validateDate();
      } else if (t.id === 'mc-consent') {
        if (state.tried[3]) validateConsent();
      }
      save();
    });

    form.addEventListener('input', function (e) {
      var t = e.target;
      if (t.id === 'mc-volume') {
        var n = parseInt(t.value, 10);
        state.volumeManuel = (n > 0 && n <= 300) ? n : null;
        renderVolume();
      } else if (t.id === 'mc-prenom' || t.id === 'mc-tel' || t.id === 'mc-email') {
        if (state.tried[3] || t.getAttribute('aria-invalid') === 'true') {
          if (t.id === 'mc-prenom') validatePrenom();
          if (t.id === 'mc-tel') validateTel();
          if (t.id === 'mc-email') validateEmail();
        } else {
          // Coche verte dès que la saisie est correcte, jamais d'erreur pendant la frappe
          var ok = t.id === 'mc-prenom' ? !!t.value.trim() : (t.id === 'mc-tel' ? phoneOk(t.value) : emailOk(t.value));
          t.closest('.input-wrap').classList.toggle('is-valid', ok);
        }
      }
      save();
    });

    // Validation douce à la sortie d'un champ. Si l'on appuie sur un bouton, on n'affiche
    // rien à ce moment-là : un message inséré décalerait le bouton sous le doigt.
    var pressingButton = false;
    form.addEventListener('pointerdown', function (e) {
      if (e.target.closest('button')) { pressingButton = true; setTimeout(function () { pressingButton = false; }, 600); }
    });
    form.addEventListener('focusout', function (e) {
      var t = e.target;
      if (!t.value || pressingButton) return;
      if (e.relatedTarget && e.relatedTarget.tagName === 'BUTTON' && form.contains(e.relatedTarget)) return;
      if (t.id === 'mc-prenom') validatePrenom();
      if (t.id === 'mc-tel') validateTel();
      if (t.id === 'mc-email') validateEmail();
    });

    form.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.defaultPrevented) return;
      var t = e.target;
      if (t.tagName === 'BUTTON' || t.tagName === 'A' || t.type === 'checkbox') return;
      if (state.step <= 1) { e.preventDefault(); onNext(1); }
      else if (state.step === 2) { e.preventDefault(); onNext(2); }
    });

    /* ── Envoi ─────────────────────────────────────────────────────────── */
    function frDate(v) { if (!v) return ''; var p = v.split('-'); return p[2] + '/' + p[1] + '/' + p[0]; }
    function buildPayload() {
      var get = function (n) { var h = hidden(n); return h ? h.value : ''; };
      var type = checked('type');
      var etage = parseInt($('#mc-etage').value, 10) || 0;
      var services = $$('input[name="services"]:checked').map(function (s) { return P.TARIFS.services[s.value] ? P.TARIFS.services[s.value].libelle : s.value; });
      var dist = get('distance_km');
      var attrib = MC.getAttribution();
      var depVille = state.dep.city || state.dep.label, arrVille = state.arr.city || state.arr.label;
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
        'Flexibilité': { fixe: 'Date fixe', semaine: '± 1 semaine', mois: '± 1 mois' }[checked('flex')] || '',
        'Type de logement': typeLabel(type),
        'Étage': type === 'maison' ? 'Maison' : (etage === 0 ? 'Rez-de-chaussée' : etage + (etage === 1 ? 'er' : 'e') + ' étage'),
        'Ascenseur': needsAscenseur() ? (checked('ascenseur') === 'oui' ? 'Oui' : 'Non') : 'Sans objet',
        'Quantité d\'affaires': { peu: 'Peu', normal: 'Normal', beaucoup: 'Beaucoup' }[checked('quantite')] || '',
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

    var submitBtn = $('[data-submit]'), submitText = $('[data-submit-text]'), submitError = $('[data-submit-error]');
    function setSending(on) {
      submitBtn.disabled = on;
      submitBtn.setAttribute('aria-busy', on ? 'true' : 'false');
      submitText.textContent = on ? 'Envoi en cours…' : 'Recevoir mes devis gratuits';
      var sp = submitBtn.querySelector('.spinner');
      if (on && !sp) submitBtn.insertAdjacentHTML('afterbegin', '<span class="spinner" aria-hidden="true"></span>');
      if (!on && sp) sp.remove();
    }
    function goMerci() { window.location.href = link('merci.html'); }

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      if (state.step !== 3 || state.sent) return;
      state.tried[3] = true;
      submitError.innerHTML = '';
      if (!validateStep(3)) { focusFirstError(steps[3]); return; }
      if ($('#mc-website').value) { goMerci(); return; }
      state.sent = true;
      setSending(true);
      var payload = buildPayload();
      var c = ('AbortController' in window) ? new AbortController() : null;
      var t = setTimeout(function () { if (c) c.abort(); }, LEAD_CONFIG.submitTimeout);
      fetch(LEAD_CONFIG.web3formsUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify(payload),
        signal: c ? c.signal : undefined
      })
        .then(function (res) { return res.json().then(function (data) { return { ok: res.ok, data: data }; }); })
        .then(function (r) {
          clearTimeout(t);
          if (!r.ok || !r.data || !r.data.success) throw new Error((r.data && r.data.message) || 'Réponse inattendue');
          MC.session.remove(LEAD_CONFIG.sessionKey);
          MC.session.set('mc_prenom', payload['Prénom']);
          MC.track('lead_generated', { form_location: location.pathname, value: 1, currency: 'EUR' });
          MC.conversion(goMerci);
        })
        .catch(function () {
          clearTimeout(t);
          state.sent = false;
          setSending(false);
          submitError.innerHTML = '<div class="notice notice--error" role="alert">' + icon('alert') +
            '<p>L\'envoi n\'a pas abouti. Vérifiez votre connexion puis réessayez. Si cela continue, écrivez-nous à <a href="mailto:contact@moveocompare.fr">contact@moveocompare.fr</a>.</p></div>';
          submitBtn.focus();
        });
    });

    /* ── Démarrage ─────────────────────────────────────────────────────── */
    var ds = mount.dataset;
    var restored = restore();
    if (!restored && ds.departLabel) {
      ac.dep.set({
        label: ds.departLabel, city: ds.departLabel, cp: '',
        lat: ds.departLat ? parseFloat(ds.departLat) : null,
        lon: ds.departLon ? parseFloat(ds.departLon) : null, prefilled: true
      });
      onPlacesChange();
    }
    if (!restored) showStep(0, { silent: true });

    document.addEventListener('mc:focus-form', function () {
      setTimeout(function () {
        var t;
        if (state.step === 0) t = (state.dep.label && !$('#mc-arr').value) ? $('#mc-arr') : $('#mc-dep');
        else t = steps[state.step <= 1 ? 1 : state.step].querySelector('input:not([type="hidden"]), select');
        if (t) t.focus({ preventScroll: true });
      }, reduce ? 0 : 400);
    });

    window.MC_FORM = {
      state: state,
      /* Préremplit le trajet (et éventuellement le logement), puis ouvre l'étape 1 */
      prefill: function (o) {
        if (o.dep) ac.dep.set(o.dep);
        if (o.arr) ac.arr.set(o.arr);
        if (o.type) { setRadio('type', o.type); syncLogement(); }
        onPlacesChange();
        showStep(1, { silent: true });
        scrollToForm(true);
        setTimeout(function () { $('#mc-date').focus({ preventScroll: true }); }, reduce ? 0 : 500);
      }
    };
    // Informe la carte si des adresses sont déjà connues (ville préremplie, session restaurée)
    setTimeout(function () { document.dispatchEvent(new CustomEvent('mc:places', { detail: { dep: state.dep, arr: state.arr, km: km() } })); }, 0);
  }

  /* ── Montage ─────────────────────────────────────────────────────────── */
  var mounts = Array.prototype.slice.call(document.querySelectorAll('[data-lead-form]'));
  var main = mounts.filter(function (m) { return m.getAttribute('data-lead-form') !== 'relais'; })[0];
  if (main) createMain(main);
  mounts.forEach(function (m) { if (m.getAttribute('data-lead-form') === 'relais') createRelay(m); });
})();
