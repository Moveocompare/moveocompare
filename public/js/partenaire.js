// Candidature partenaire (/devenir-partenaire) : envoi sans recharger la page, message de confirmation.
// Sans JavaScript, le formulaire est posté normalement et le serveur renvoie vers #merci ou #erreur.
(function () {
  var form = document.querySelector('[data-partner-form]');
  if (!form) return;
  var started = Date.now();
  form.elements.t.value = String(started);
  var err = form.querySelector('[data-partner-error]');
  var done = document.querySelector('[data-partner-done]');
  var btn = form.querySelector('button[type="submit"]');
  form.addEventListener('submit', function (e) {
    e.preventDefault();
    err.textContent = '';
    var bad = Array.prototype.filter.call(form.elements, function (el) { return el.willValidate && !el.checkValidity(); });
    Array.prototype.forEach.call(form.elements, function (el) { if (el.willValidate) el.setAttribute('aria-invalid', el.checkValidity() ? 'false' : 'true'); });
    if (bad.length) {
      err.textContent = bad[0].type === 'checkbox' ? 'Cochez la case de consentement pour envoyer votre candidature.' : 'Complétez les champs signalés en rouge.';
      bad[0].focus();
      return;
    }
    btn.disabled = true;
    var data = new FormData(form);
    var body = {};
    data.forEach(function (v, k) { if (k === 'formules' || k === 'options') (body[k] = body[k] || []).push(v); else body[k] = v; });
    fetch('/api/partenaire', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { return { ok: r.ok, j: j }; }); })
      .then(function (res) {
        if (!res.ok) { err.textContent = res.j.error || 'L\'envoi n\'a pas abouti. Réessayez dans un instant.'; btn.disabled = false; return; }
        form.classList.add('is-sent');
        done.classList.add('is-on');
        done.focus();
      })
      .catch(function () { err.textContent = 'Connexion impossible. Vérifiez votre réseau et réessayez.'; btn.disabled = false; });
  });
})();
