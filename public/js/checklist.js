/* ==========================================================================
   Moveocompare — checklist de déménagement (outils/checklist-demenagement.html)
   Les tâches sont écrites dans la page par tools/build.mjs. Ce script calcule
   la date de chaque étape à partir du jour J, coche, mesure la progression et
   garde le tout dans le navigateur.
   ========================================================================== */
(function () {
  'use strict';
  var root = document.querySelector('[data-plan]');
  if (!root) return;
  var KEY = 'mc_checklist_v1';
  var input = document.getElementById('plan-date');
  var data = { date: '', done: {} };
  try { var d = JSON.parse(localStorage.getItem(KEY) || 'null'); if (d && typeof d === 'object') data = { date: d.date || '', done: d.done || {} }; } catch (e) { /* rien */ }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function iso(dt) { return dt.getFullYear() + '-' + pad(dt.getMonth() + 1) + '-' + pad(dt.getDate()); }
  function parse(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
    return m ? new Date(+m[1], +m[2] - 1, +m[3]) : null;
  }
  function addDays(dt, n) { return new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + n); }
  // Mois calendaires ; le 31 mars moins un mois donne le 28 (ou 29) février
  function addMonths(dt, n) {
    var y = dt.getFullYear(), m = dt.getMonth() + n;
    var last = new Date(y, m + 1, 0).getDate();
    return new Date(y, m, Math.min(dt.getDate(), last));
  }
  /* Date de chaque étape, à partir du jour du déménagement */
  var OFFSETS = {
    m2: function (j) { return addMonths(j, -2); },
    m1: function (j) { return addMonths(j, -1); },
    j15: function (j) { return addDays(j, -15); },
    j7: function (j) { return addDays(j, -7); },
    j1: function (j) { return addDays(j, -1); },
    j0: function (j) { return j; },
    apres: function (j) { return addDays(j, 1); }
  };
  function label(dt) {
    var s = dt.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    return s.replace(/^(\D+ )1 /, '$11er ');
  }
  window.MC_PLAN = { dates: function (s) { var j = parse(s), o = {}; if (!j) return null; Object.keys(OFFSETS).forEach(function (k) { o[k] = iso(OFFSETS[k](j)); }); return o; } };

  var phases = Array.prototype.slice.call(root.querySelectorAll('[data-phase]'));
  var boxes = Array.prototype.slice.call(root.querySelectorAll('[data-task] input[type="checkbox"]'));

  function render() {
    var j = parse(data.date);
    var today = new Date(); today = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    phases.forEach(function (ph) {
      var k = ph.getAttribute('data-phase');
      var dateEl = ph.querySelector('[data-phase-date]');
      var lateEl = ph.querySelector('[data-phase-late]');
      if (!j) { dateEl.textContent = ''; dateEl.removeAttribute('datetime'); lateEl.hidden = true; return; }
      var dt = OFFSETS[k](j);
      dateEl.setAttribute('datetime', iso(dt));
      dateEl.textContent = (k === 'apres' ? 'à partir du ' : '') + label(dt);
      var open = Array.prototype.some.call(ph.querySelectorAll('input[type="checkbox"]'), function (b) { return !b.checked; });
      lateEl.hidden = !(k !== 'apres' && dt < today && open);
    });
    var n = boxes.filter(function (b) { return b.checked; }).length;
    var pct = boxes.length ? Math.round(n / boxes.length * 100) : 0;
    root.querySelector('[data-plan-count]').textContent = n + ' sur ' + boxes.length + ' tâches faites';
    root.querySelector('[data-plan-pct]').textContent = pct + ' %';
    root.querySelector('[data-plan-bar]').style.width = pct + '%';
    var bar = root.querySelector('[role="progressbar"]');
    bar.setAttribute('aria-valuenow', pct);
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch (e) { /* navigation privée */ } }

  boxes.forEach(function (b) {
    var id = b.closest('[data-task]').getAttribute('data-task');
    b.checked = !!data.done[id];
    b.closest('[data-task]').classList.toggle('is-done', b.checked);
  });
  if (data.date) input.value = data.date;

  input.addEventListener('change', function () { data.date = parse(input.value) ? input.value : ''; render(); save(); });
  root.addEventListener('change', function (e) {
    var b = e.target;
    var li = b.closest && b.closest('[data-task]');
    if (!li) return;
    if (b.checked) data.done[li.getAttribute('data-task')] = true; else delete data.done[li.getAttribute('data-task')];
    li.classList.toggle('is-done', b.checked);
    render();
    save();
  });
  /* Mobile : les explications s'ouvrent en touchant la tâche (la case, elle, coche) */
  var narrow = window.matchMedia('(max-width: 759px)');
  function toggle(li) {
    var open = !li.classList.contains('is-open');
    li.classList.toggle('is-open', open);
    li.querySelector('.task__more').setAttribute('aria-expanded', String(open));
  }
  root.addEventListener('click', function (e) {
    var more = e.target.closest('.task__more');
    var title = !more && narrow.matches && e.target.closest('.task__head label');
    if (!more && !title) return;
    e.preventDefault();
    toggle(e.target.closest('[data-task]'));
  });
  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-plan-print]')) { window.print(); return; }
    if (e.target.closest('[data-plan-reset]')) {
      data = { date: data.date, done: {} };
      boxes.forEach(function (b) { b.checked = false; b.closest('[data-task]').classList.remove('is-done'); });
      render(); save(); return;
    }
    // « Voir mon prix » : la date du déménagement est déjà remplie dans le formulaire
    var go = e.target.closest('[data-plan-go]');
    if (go && window.MC_FORM && data.date && data.date >= iso(new Date())) {
      e.preventDefault();
      e.stopPropagation();
      window.MC_FORM.prefill({ date: data.date });
    }
  }, true);
  render();
})();
