/* ==========================================================================
   Moveocompare — demande de devis (V3, parcours type appli)

   <div data-lead-form>        première question (départ, arrivée) posée dans la page.
                               Attributs facultatifs : data-depart-label, data-depart-lat,
                               data-depart-lon (pages villes), data-note (ligne de réassurance),
                               data-theme="dark" (sur fond sombre).
   Le reste des questions s'ouvre dans un panneau : plein écran sur mobile,
   panneau latéral sur ordinateur. Une question par écran.
   Le calcul du prix est dans js/tarifs.js (chargé avant ce fichier).
   ========================================================================== */
var LEAD_CONFIG = {
  web3formsKey: '359a5eac-9efd-40db-8161-8afedf4d0d2b',
  web3formsUrl: 'https://api.web3forms.com/submit',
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
    getAttribution: function () { return {}; },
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
    date: '', flex: 'fixe', type: '', etage: '0', ascenseur: '', quantite: 'normal',
    volumeManuel: null, services: [], prenom: '', tel: '', email: '',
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
     Première question, posée dans la page (départ, arrivée)
     ====================================================================== */
  function createQuick(mount, index) {
    var pfx = index === 0 ? 'mc' : 'mc' + (index + 1);
    var note = mount.getAttribute('data-note') || 'Gratuit, sans engagement. Votre numéro n\'est demandé qu\'après l\'estimation.';
    mount.innerHTML = '<form class="quick' + (mount.getAttribute('data-theme') === 'dark' ? ' quick--dark' : '') + '" novalidate aria-label="Estimer mon déménagement">' +
      '<div class="quick__fields">' +
        addressField(pfx, 'dep', 'Vous partez de', 'Ville ou adresse de départ', 'pin', index === 0 ? 'address-line1' : 'off') +
        addressField(pfx, 'arr', 'Vous arrivez à', 'Ville ou adresse d\'arrivée', 'flag', 'off') +
      '</div>' +
      '<button type="submit" class="btn btn--primary btn--lg quick__submit"><span data-quick-label>Estimer mon déménagement</span>' + icon('arrow') + '</button>' +
      '<p class="quick__note">' + esc(note) + '</p>' +
      '</form>';
    var form = mount.querySelector('form');
    var q = { form: form };
    function onPlace(key, place, typing) {
      state[key] = place;
      state.sameTrip = false;
      if (!typing) syncQuicks(q);
      flow.save();
    }
    q.dep = setupAutocomplete(form, pfx, 'dep', onPlace);
    q.arr = setupAutocomplete(form, pfx, 'arr', onPlace);
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var ok = [q.dep.validate(), q.arr.validate()].every(Boolean);
      if (!ok) { var bad = form.querySelector('[aria-invalid="true"]'); if (bad) bad.focus(); return; }
      state.dep = q.dep.get();
      state.arr = q.arr.get();
      syncQuicks(q);
      flow.open(state.sameTrip && state.screen > 0 ? state.screen : 0);
    });
    var ds = mount.dataset;
    if (ds.departLabel) {
      q.dep.set({ label: ds.departLabel, city: ds.departLabel, cp: '', lat: ds.departLat ? parseFloat(ds.departLat) : null, lon: ds.departLon ? parseFloat(ds.departLon) : null, prefilled: true });
      q.prefilledDep = true;
    }
    return q;
  }
  function syncQuicks(from) {
    quicks.forEach(function (q) {
      if (q === from) return;
      q.dep.set(state.dep);
      q.arr.set(state.arr);
    });
  }

  /* ======================================================================
     Parcours (panneau)
     ====================================================================== */
  var flow = (function () {
    var etageOptions = '<option value="0">Rez-de-chaussée</option><option value="1">1er étage</option>';
    for (var e = 2; e <= 9; e++) etageOptions += '<option value="' + e + '">' + e + 'e étage</option>';
    etageOptions += '<option value="10">10e étage ou plus</option>';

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
        '<h2 class="screen__title" id="ms-' + key + '" tabindex="-1">' + title + '</h2>' +
        (sub ? '<p class="screen__sub">' + sub + '</p>' : '') + body + '</section>';
    }

    var SCREENS = ['date', 'logement', 'acces', 'volume', 'services', 'estimation', 'contact'];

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
          '<div class="flow__progress" role="progressbar" aria-label="Progression" aria-valuemin="1" aria-valuemax="7" aria-valuenow="1"><span></span></div>' +
          '<p class="flow__trip" data-flow-trip></p>' +
        '</div>' +
        '<form class="flow__body" novalidate>' +
          '<div class="flow__screens">' +
          screen('date', 'Quand souhaitez-vous déménager ?', 'Une date approximative suffit. Les prix varient selon la saison.',
            textField('date', 'Date souhaitée', 'type="date" name="date" min="' + iso(today) + '" max="' + iso(maxDate) + '"') +
            '<fieldset class="group"><legend class="field__label">Vos dates sont-elles flexibles ?</legend>' +
            tiles('flex', 'radio', [{ value: 'fixe', label: 'Date fixe', checked: true }, { value: 'semaine', label: '± 1 semaine' }, { value: 'mois', label: '± 1 mois' }], 'tiles--3') + '</fieldset>') +
          screen('logement', 'Vous quittez quel type de logement ?', '',
            '<fieldset class="group" aria-describedby="mf-type-err"><legend class="sr-only">Type de logement</legend>' +
            tiles('type', 'radio', [
              { value: 'studio', label: 'Studio', small: 'environ 10 m³' }, { value: 't2', label: 'T2', small: 'environ 20 m³' },
              { value: 't3', label: 'T3', small: 'environ 30 m³' }, { value: 't4', label: 'T4 et plus', small: 'environ 45 m³' },
              { value: 'maison', label: 'Maison', small: 'environ 60 m³' }
            ], 'tiles--stack') + '<p class="field__error" id="mf-type-err" role="alert"></p></fieldset>') +
          screen('acces', 'À quel étage habitez-vous ?', 'Les étages sans ascenseur demandent plus de temps à l\'équipe.',
            '<div class="field"><label class="field__label" for="mf-etage">Étage</label><select id="mf-etage" class="select" name="etage">' + etageOptions + '</select></div>' +
            '<fieldset class="group" data-ascenseur aria-describedby="mf-asc-err" hidden><legend class="field__label">Y a-t-il un ascenseur ?</legend>' +
            tiles('ascenseur', 'radio', [{ value: 'oui', label: 'Oui' }, { value: 'non', label: 'Non' }], 'tiles--2') +
            '<p class="field__error" id="mf-asc-err" role="alert"></p></fieldset>') +
          screen('volume', 'Vous avez beaucoup d\'affaires ?', 'Nous en déduisons le volume. Vous pouvez le corriger si vous le connaissez.',
            '<fieldset class="group"><legend class="sr-only">Quantité d\'affaires</legend>' +
            tiles('quantite', 'radio', [
              { value: 'peu', label: 'Peu', small: 'logement peu meublé' },
              { value: 'normal', label: 'Normalement', small: 'meublé classique', checked: true },
              { value: 'beaucoup', label: 'Beaucoup', small: 'très meublé, cave ou grenier' }
            ], 'tiles--stack') + '</fieldset>' +
            '<div class="volume-line"><span data-volume-text></span><button type="button" class="btn--link" data-volume-edit>Modifier</button></div>' +
            '<div class="field" data-volume-box hidden><label class="field__label" for="mf-volume">Volume à déménager (m³)</label>' +
              '<div class="volume-edit"><input id="mf-volume" class="input" type="number" inputmode="numeric" min="1" max="300" step="1" name="volume" aria-describedby="mf-volume-hint mf-volume-warn"><span>m³</span></div>' +
              '<p class="field__hint" id="mf-volume-hint">Le volume de vos meubles et cartons, en mètres cubes. Pas la surface du logement.</p>' +
              '<div id="mf-volume-warn" aria-live="polite"></div></div>') +
          screen('services', 'Besoin d\'un coup de main en plus ?', 'Facultatif. Sans rien cocher, les déménageurs chiffrent le chargement, le transport et le déchargement.',
            tiles('services', 'checkbox', [
              { value: 'emballage', label: 'Emballage des cartons', small: 'les déménageurs emballent pour vous' },
              { value: 'montage', label: 'Démontage et remontage', small: 'lits, armoires, cuisine' },
              { value: 'gardeMeuble', label: 'Garde-meuble', small: 'si vos dates ne coïncident pas' }
            ], 'tiles--stack')) +
          screen('estimation', 'Votre estimation', '', '<div class="estimate" data-estimate tabindex="-1" aria-live="polite"></div>') +
          screen('contact', 'Où les déménageurs peuvent-ils vous joindre ?', 'Seuls les déménageurs concernés par votre trajet reçoivent votre demande. Chacun vous contacte une seule fois.',
            textField('prenom', 'Prénom', 'type="text" name="prenom" autocomplete="given-name" autocapitalize="words" enterkeyhint="next" maxlength="60"') +
            textField('tel', 'Téléphone', 'type="tel" name="telephone" autocomplete="tel" inputmode="tel" enterkeyhint="next" placeholder="06 12 34 56 78"') +
            textField('email', 'E-mail', 'type="email" name="email" autocomplete="email" inputmode="email" autocapitalize="off" spellcheck="false" enterkeyhint="done" placeholder="vous@exemple.fr"', 'Pour recevoir les devis par écrit.') +
            '<div class="field"><label class="consent"><input type="checkbox" name="consentement" id="mf-consent" aria-describedby="mf-consent-err">' +
            '<span>J\'accepte que ma demande soit transmise aux déménageurs partenaires concernés, pour recevoir leurs devis. <a href="' + link('politique-confidentialite.html') + '" target="_blank" rel="noopener">Confidentialité</a></span></label>' +
            '<p class="field__error" id="mf-consent-err" role="alert"></p></div>' +
            '<div class="hp" aria-hidden="true"><label for="mf-website">Ne pas remplir ce champ</label><input id="mf-website" type="text" name="website" tabindex="-1" autocomplete="off"></div>' +
            '<div data-submit-error></div>' +
            '<p class="legal-line">Gratuit, sans engagement. En envoyant votre demande, vous acceptez les <a href="' + link('cgu.html') + '" target="_blank" rel="noopener">conditions d\'utilisation</a>.</p>') +
          '</div>' +
          '<div class="flow__foot"><button type="submit" class="btn btn--primary btn--lg btn--block" data-flow-next><span data-flow-next-label>Continuer</span>' + icon('arrow') + '</button></div>' +
        '</form>' +
      '</div>';
    document.body.appendChild(root);

    var panel = root.querySelector('.flow__panel');
    var form = root.querySelector('form');
    var scroller = root.querySelector('.flow__screens');
    var $ = function (s) { return root.querySelector(s); };
    var $$ = function (s) { return Array.prototype.slice.call(root.querySelectorAll(s)); };
    var checked = function (n) { var el = form.querySelector('input[name="' + n + '"]:checked'); return el ? el.value : ''; };
    var setRadio = function (n, v) { var el = v && form.querySelector('input[name="' + n + '"][value="' + v + '"]'); if (el) el.checked = true; };
    var current = 0, isOpen = false, lastFocus = null, pushed = false;

    /* Lecture et écriture des réponses */
    function readForm() {
      state.date = $('#mf-date').value;
      state.flex = checked('flex') || 'fixe';
      state.type = checked('type');
      state.etage = $('#mf-etage').value;
      state.ascenseur = checked('ascenseur');
      state.quantite = checked('quantite') || 'normal';
      state.services = $$('input[name="services"]:checked').map(function (s) { return s.value; });
      state.prenom = $('#mf-prenom').value.trim();
      state.tel = $('#mf-tel').value.trim();
      state.email = $('#mf-email').value.trim();
    }
    function writeForm() {
      $('#mf-date').value = state.date || '';
      setRadio('flex', state.flex); setRadio('type', state.type); setRadio('ascenseur', state.ascenseur); setRadio('quantite', state.quantite);
      $('#mf-etage').value = state.etage || '0';
      $$('input[name="services"]').forEach(function (s) { s.checked = state.services.indexOf(s.value) !== -1; });
      $('#mf-prenom').value = state.prenom || ''; $('#mf-tel').value = state.tel || ''; $('#mf-email').value = state.email || '';
      syncAcces(); renderVolume();
    }

    /* Trajet */
    function km() { return (P.hasCoords(state.dep) && P.hasCoords(state.arr)) ? P.roadKm(state.dep, state.arr) : null; }
    function renderTrip() {
      var d = placeName(state.dep), a = placeName(state.arr), k = km();
      var t = 'Votre déménagement : <strong>' + esc(d) + ' <span aria-hidden="true">→</span><span class="sr-only"> vers </span> ' + esc(a) + '</strong>';
      if (k != null) t += ', ' + (k < P.TARIFS.courteDistanceKm ? 'trajet court' : P.num(k) + ' km');
      if (state.type && SCREENS[current] !== 'logement' && current > 1) t += ', ' + typeLabel(state.type);
      $('[data-flow-trip]').innerHTML = t;
    }

    /* Volume */
    function autoVolume() { return P.autoVolume(state.type, state.quantite); }
    function volume() { return state.volumeManuel != null ? state.volumeManuel : autoVolume(); }
    function volumeAlert() {
      var v = volume();
      if (!state.type || v == null || state.volumeManuel == null) return '';
      return v > P.VOLUMES.maxPlausible[state.type] ? v + ' m³ indiqués pour un ' + typeLabel(state.type) + ' (habituellement ' + P.VOLUMES.habituel[state.type] + ' m³) : confusion m² / m³ possible' : '';
    }
    function renderVolume() {
      var v = volume();
      $('[data-volume-text]').innerHTML = v == null ? '' : 'Volume estimé : <strong>environ ' + v + ' m³</strong>' + (state.volumeManuel != null ? ' (votre saisie)' : '');
      var warn = $('#mf-volume-warn');
      if (volumeAlert()) {
        warn.innerHTML = '<div class="notice">' + icon('info') + '<div><p>Vous avez indiqué <strong>' + v + ' m³</strong> pour un ' + typeLabel(state.type) +
          ', qui représente en général ' + P.VOLUMES.habituel[state.type] + ' m³. S\'agit-il bien du volume en m³, et non de la surface en m² ?</p>' +
          '<button type="button" class="btn--link" data-volume-reset>Revenir à environ ' + autoVolume() + ' m³</button></div></div>';
      } else warn.innerHTML = '';
    }
    function needsAscenseur() { return state.type !== 'maison' && (parseInt(state.etage, 10) || 0) > 0; }
    function syncAcces() { $('[data-ascenseur]').hidden = !needsAscenseur(); }

    /* Estimation */
    function params() {
      return { dep: state.dep, arr: state.arr, volume: volume(), type: state.type, etage: state.etage, ascenseur: state.ascenseur,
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
        var range = P.euros(est.bas) + ' – ' + P.euros(est.haut);
        html = '<p class="estimate__label">Prix habituel pour votre déménagement</p>' +
          '<p class="estimate__value">' + range + '</p>' +
          '<p class="estimate__meta">' + trajet + ' · ' + (est.court ? 'trajet court' : P.num(est.km) + ' km') + ' · environ ' + est.volume + ' m³</p>' +
          '<button type="button" class="estimate__why" aria-expanded="false" aria-controls="mf-why" data-why>Pourquoi ce prix ?</button>' +
          '<div class="estimate__detail" id="mf-why" hidden><dl>' +
            est.detail.map(function (d) { return '<div><dt>' + esc(d.libelle) + '</dt><dd>' + (d.montant ? P.euros(d.montant) : '—') + '</dd></div>'; }).join('') +
            '<div class="estimate__total"><dt>Calcul central</dt><dd>' + P.euros(est.total) + '</dd></div>' +
          '</dl><p>La fourchette va de ' + Math.round((1 - P.TARIFS.fourchette.bas) * 100) + ' % en dessous à ' + Math.round((P.TARIFS.fourchette.haut - 1) * 100) + ' % au-dessus, pour tenir compte des écarts entre déménageurs.</p></div>' +
          '<p class="estimate__note">Estimation indicative. Le devis définitif dépend du déménageur.</p>';
        state.estimation = range;
        state.distance = est.km;
      }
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
      acces: function () {
        if (!needsAscenseur()) { setError(null, $('#mf-asc-err'), ''); return true; }
        var ok = !!checked('ascenseur');
        setError(null, $('#mf-asc-err'), ok ? '' : 'Indiquez s\'il y a un ascenseur.');
        return ok;
      },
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
      if (key === 'date') return V.date();
      if (key === 'logement') return V.logement();
      if (key === 'acces') return V.acces();
      if (key === 'contact') return [V.prenom(), V.tel(), V.email(), V.consent()].every(Boolean);
      return true;
    }
    function screenValidQuietly(key) {
      if (key === 'date') return !!state.date && state.date >= iso(today);
      if (key === 'logement') return !!state.type;
      if (key === 'acces') return !needsAscenseur() || !!state.ascenseur;
      return true;
    }

    /* Navigation entre écrans */
    var LABELS = { estimation: 'Recevoir mes devis gratuits', contact: 'Envoyer ma demande' };
    function skip(key) { return key === 'acces' && state.type === 'maison'; }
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
      bar.querySelector('span').style.width = (n / t * 100) + '%';
      $('[data-flow-next-label]').textContent = LABELS[key] || 'Continuer';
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
      if (key === 'logement' && !state.tracked.s2) { state.tracked.s2 = true; MC.track('form_step_2', { form_location: location.pathname }); }
      if (key === 'estimation' && !state.tracked.s3) { state.tracked.s3 = true; MC.track('form_step_3', { form_location: location.pathname }); }
      save();
    }
    function next() {
      var key = SCREENS[current];
      readForm();
      if (!validateScreen(key)) {
        var scr = root.querySelector('[data-screen="' + key + '"]');
        var bad = scr.querySelector('[aria-invalid="true"]');
        if (!bad) {
          var p = Array.prototype.find.call(scr.querySelectorAll('.field__error'), function (x) { return x.textContent; });
          bad = p && p.closest('fieldset') && p.closest('fieldset').querySelector('input');
        }
        if (bad) bad.focus();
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
          syncQuicks(null);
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
      state.sameTrip = true;
      quicks.forEach(function (q) { var l = q.form.querySelector('[data-quick-label]'); if (l) l.textContent = 'Reprendre ma demande'; });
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
      if (e.target.closest('[data-volume-reset]')) { state.volumeManuel = null; $('#mf-volume').value = autoVolume() || ''; renderVolume(); save(); }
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
      if (t.name === 'type' || t.name === 'etage') { syncAcces(); if ($('#mf-type-err').textContent) V.logement(); }
      if (t.name === 'ascenseur' && $('#mf-asc-err').textContent) V.acces();
      if (t.name === 'date') V.date();
      if (t.name === 'quantite' || t.name === 'type') renderVolume();
      if (t.id === 'mf-consent' && $('#mf-consent-err').textContent) V.consent();
      save();
    });
    form.addEventListener('input', function (e) {
      var t = e.target;
      if (t.id === 'mf-volume') {
        var n = parseInt(t.value, 10);
        state.volumeManuel = (n > 0 && n <= 300) ? n : null;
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
    function buildPayload() {
      var attrib = MC.getAttribution();
      var d = state.dep, a = state.arr;
      var etage = parseInt(state.etage, 10) || 0;
      var dist = state.distance;
      var services = state.services.map(function (s) { return P.TARIFS.services[s] ? P.TARIFS.services[s].libelle : s; });
      var coords = function (p) { return P.hasCoords(p) ? p.lat.toFixed(5) + ', ' + p.lon.toFixed(5) : 'non localisée'; };
      return {
        access_key: LEAD_CONFIG.web3formsKey,
        subject: 'Nouvelle demande de devis : ' + (d.city || d.label) + ' → ' + (a.city || a.label) + ' (' + typeLabel(state.type) + ')',
        from_name: 'Moveocompare',
        replyto: state.email,
        botcheck: false,
        'Prénom': state.prenom,
        'Téléphone': formatPhone(state.tel),
        'E-mail': state.email,
        'Adresse de départ': d.label,
        'Code postal de départ': d.cp || 'non renseigné',
        'Ville de départ': d.city || 'non renseignée',
        'Coordonnées de départ': coords(d),
        'Adresse d\'arrivée': a.label,
        'Code postal d\'arrivée': a.cp || 'non renseigné',
        'Ville d\'arrivée': a.city || 'non renseignée',
        'Coordonnées d\'arrivée': coords(a),
        'Distance estimée': typeof dist === 'number' ? dist + ' km (route, estimation)' : String(dist || ''),
        'Date souhaitée': frDate(state.date),
        'Flexibilité': { fixe: 'Date fixe', semaine: '± 1 semaine', mois: '± 1 mois' }[state.flex] || '',
        'Type de logement': typeLabel(state.type),
        'Étage': state.type === 'maison' ? 'Maison' : (etage === 0 ? 'Rez-de-chaussée' : etage + (etage === 1 ? 'er' : 'e') + ' étage'),
        'Ascenseur': needsAscenseur() ? (state.ascenseur === 'oui' ? 'Oui' : 'Non') : 'Sans objet',
        'Quantité d\'affaires': { peu: 'Peu', normal: 'Normal', beaucoup: 'Beaucoup' }[state.quantite] || '',
        'Volume estimé': volume() + ' m³ (' + (state.volumeManuel != null ? 'saisi par le client' : 'déduit du logement') + ')',
        'Alerte volume': volumeAlert() || 'Aucune',
        'Services souhaités': services.length ? services.join(', ') : 'Aucun',
        'Estimation affichée au client': state.estimation || '',
        'Consentement transmission aux déménageurs': 'Oui (' + new Date().toLocaleString('fr-FR') + ')',
        'Page d\'envoi': location.pathname,
        'Source (utm_source)': attrib.utm_source || '—',
        'Support (utm_medium)': attrib.utm_medium || '—',
        'Campagne (utm_campaign)': attrib.utm_campaign || '—',
        'Mot-clé (utm_term)': attrib.utm_term || '—',
        'Contenu (utm_content)': attrib.utm_content || '—',
        'GCLID': attrib.gclid || '—',
        'Page d\'arrivée sur le site': attrib.landing || '—',
        'Site référent': attrib.referrer || '—'
      };
    }
    function goMerci() { window.location.href = link('merci.html'); }
    function submit() {
      if (state.sent) return;
      submitError.innerHTML = '';
      if ($('#mf-website').value) { goMerci(); return; }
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
          if (!r.ok || !r.data || !r.data.success) throw new Error('Réponse inattendue');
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
    }

    /* Sauvegarde en session */
    var saveTimer = null;
    function save() {
      if (state.sent || state.restoring) return;
      clearTimeout(saveTimer);
      saveTimer = setTimeout(function () {
        MC.session.set(LEAD_CONFIG.sessionKey, JSON.stringify({
          dep: state.dep, arr: state.arr, date: state.date, flex: state.flex, type: state.type, etage: state.etage,
          ascenseur: state.ascenseur, quantite: state.quantite, volumeManuel: state.volumeManuel, services: state.services,
          prenom: state.prenom, tel: state.tel, email: state.email, screen: state.screen
        }));
      }, 150);
    }
    function restore() {
      var raw = MC.session.get(LEAD_CONFIG.sessionKey);
      if (!raw) return false;
      var d;
      try { d = JSON.parse(raw); } catch (e) { return false; }
      if (!d || !d.dep || !(d.dep.label && d.arr && d.arr.label)) return false;
      state.restoring = true;
      ['dep', 'arr', 'date', 'flex', 'type', 'etage', 'ascenseur', 'quantite', 'prenom', 'tel', 'email'].forEach(function (k) { if (d[k] != null) state[k] = d[k]; });
      state.services = d.services || [];
      state.volumeManuel = typeof d.volumeManuel === 'number' ? d.volumeManuel : null;
      writeForm();
      var s = Math.max(0, Math.min(d.screen || 0, SCREENS.length - 1));
      // On ne reprend jamais au-delà d'une réponse manquante
      for (var i = 0; i < s; i++) if (!skip(SCREENS[i]) && !screenValidQuietly(SCREENS[i])) { s = i; break; }
      state.screen = s;
      state.sameTrip = true;
      state.restoring = false;
      return true;
    }

    return { open: open, close: close, restore: restore, writeForm: writeForm, save: save, setRadio: setRadio, isOpen: function () { return isOpen; } };
  })();

  /* ── Montage ─────────────────────────────────────────────────────────── */
  Array.prototype.slice.call(document.querySelectorAll('[data-lead-form]')).forEach(function (m, i) { quicks.push(createQuick(m, i)); });

  if (flow.restore()) {
    quicks.forEach(function (q) {
      q.dep.set(state.dep); q.arr.set(state.arr);
      var l = q.form.querySelector('[data-quick-label]');
      if (l && state.screen > 0) l.textContent = 'Reprendre ma demande';
    });
    if (state.screen > 0) document.dispatchEvent(new CustomEvent('mc:form-started'));
  } else {
    var pre = quicks.filter(function (q) { return q.prefilledDep; })[0];
    if (pre) state.dep = pre.dep.get();
  }

  // Lien « Mon estimation » : reprend le parcours s'il est commencé, sinon place le curseur
  document.addEventListener('mc:focus-form', function () {
    setTimeout(function () {
      var q = quicks[0];
      if (!q) return;
      if (state.dep.label && state.arr.label && state.screen > 0) { flow.open(state.screen); return; }
      var t = (q.dep.input.value && !q.arr.input.value) ? q.arr.input : q.dep.input;
      t.focus({ preventScroll: true });
    }, reduce ? 0 : 450);
  });

  window.MC_FORM = {
    state: state,
    open: function (at) { flow.open(at); },
    close: function () { flow.close(); },
    isOpen: function () { return flow.isOpen(); },
    /* Préremplit le trajet (et éventuellement le logement), puis ouvre le parcours */
    prefill: function (o) {
      if (o.dep) state.dep = o.dep;
      if (o.arr) state.arr = o.arr;
      if (o.type) state.type = o.type;
      quicks.forEach(function (q) { q.dep.set(state.dep); q.arr.set(state.arr); });
      flow.writeForm();
      flow.open(0);
    }
  };
})();
