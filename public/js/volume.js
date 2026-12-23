/* ==========================================================================
   Moveocompare — calculateur de volume (outils/calcul-volume-demenagement.html)
   Les meubles et leurs volumes sont écrits dans la page par tools/build.mjs
   (source : data/volumes-meubles.json). Ce script compte, additionne, garde la
   sélection dans le navigateur et ouvre le formulaire avec le volume rempli.
   ========================================================================== */
(function () {
  'use strict';
  var root = document.querySelector('[data-vol]');
  if (!root) return;
  var KEY = 'mc_volume_v1';
  var P = window.MC_PRICING;
  var LABEL = { studio: 'un studio', t2: 'un T2', t3: 'un T3', t4: 'un T4 ou plus', maison: 'une maison' };
  var items = Array.prototype.slice.call(root.querySelectorAll('[data-item]'));
  var counts = {};
  try { counts = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) { counts = {}; }

  // Arrondi à 0,5 m³ près : le total, le bouton et le formulaire affichent le même chiffre
  function fmt(v) { return P.vol(v); }
  function total() {
    return items.reduce(function (s, li) { return s + (counts[li.getAttribute('data-item')] || 0) * parseFloat(li.getAttribute('data-m3')); }, 0);
  }
  // Tranche affichée : de la borne précédente à la borne suivante moins 0,5 m³ (aucun trou, aucun chevauchement)
  function tranche(type) {
    var order = ['studio', 't2', 't3', 't4', 'maison'], B = P.VOLUMES.bornes, i = order.indexOf(type);
    var lo = i === 0 ? P.VOLUMES.petit : B[order[i - 1]];
    return type === 'maison' ? lo + '\u00a0m³ et plus' : P.vol(lo) + ' à ' + P.vol(B[type] - 0.5) + '\u00a0m³';
  }
  function message(v) {
    if (!(v > 0)) return 'Ajoutez vos meubles pièce par pièce.';
    if (P.half(v) < P.VOLUMES.petit) return 'Petit volume\u00a0: chambre, studio peu meublé ou quelques meubles.';
    var type = P.typeFromVolume(v);
    return 'Ce volume correspond en général à ' + LABEL[type] + ' (' + tranche(type) + ').';
  }
  function rounded(v) { return Math.max(0.5, P.half(v)); }

  function render() {
    items.forEach(function (li) {
      var n = counts[li.getAttribute('data-item')] || 0;
      li.querySelector('output').textContent = n;
      li.querySelector('[data-dec]').disabled = n === 0;
      li.classList.toggle('is-on', n > 0);
    });
    Array.prototype.forEach.call(root.querySelectorAll('[data-room]'), function (room) {
      var v = 0;
      Array.prototype.forEach.call(room.querySelectorAll('[data-item]'), function (li) { v += (counts[li.getAttribute('data-item')] || 0) * parseFloat(li.getAttribute('data-m3')); });
      var el = room.querySelector('[data-room-sum]');
      el.textContent = v > 0 ? fmt(v) + ' m³' : '';
      el.classList.toggle('is-on', v > 0);
    });
    var v = total();
    Array.prototype.forEach.call(document.querySelectorAll('[data-vol-total]'), function (el) { el.textContent = fmt(v > 0 ? rounded(v) : 0) + ' m³'; });
    Array.prototype.forEach.call(document.querySelectorAll('[data-vol-type]'), function (el) { el.textContent = message(v); });
    // À 0 m³ : bouton désactivé « Ajoutez vos meubles » ; actif dès le premier meuble
    Array.prototype.forEach.call(document.querySelectorAll('[data-vol-go]'), function (a) {
      var off = !(v > 0);
      a.classList.toggle('is-disabled', off);
      if (off) { a.setAttribute('aria-disabled', 'true'); a.setAttribute('tabindex', '-1'); } else { a.removeAttribute('aria-disabled'); a.removeAttribute('tabindex'); }
      a.querySelector('[data-vol-cta]').textContent = off ? 'Ajoutez vos meubles' : 'Voir mon prix';
    });
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(counts)); } catch (e) { /* navigation privée : pas de sauvegarde */ }
  }

  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-inc], [data-dec]');
    if (!b) return;
    var li = b.closest('[data-item]');
    var id = li.getAttribute('data-item');
    var step = parseInt(li.getAttribute('data-pas') || '1', 10);
    var n = (counts[id] || 0) + (b.hasAttribute('data-inc') ? step : -step);
    n = Math.max(0, Math.min(999, n));
    if (n) counts[id] = n; else delete counts[id];
    render();
    save();
  });

  document.addEventListener('click', function (e) {
    if (e.target.closest('[data-vol-reset]')) { counts = {}; render(); save(); return; }
    var cta = e.target.closest('[data-vol-go]');
    if (!cta) return;
    var v = total();
    if (!(v > 0)) { e.preventDefault(); e.stopPropagation(); return; } // bouton désactivé tant qu'aucun meuble
    if (!window.MC_FORM) return;
    e.preventDefault();
    e.stopPropagation();
    window.MC_FORM.prefill({ type: P.typeFromVolume(v), volume: rounded(v), source: 'calculateur' });
  }, true);

  window.MC_VOLUME = { message: message }; // pour les tests
  document.body.classList.add('has-vbar');
  render();
})();
