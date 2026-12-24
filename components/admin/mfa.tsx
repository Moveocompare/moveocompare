'use client';
// Activation de la double authentification : QR code à scanner (Google Authenticator, 1Password…), puis code à 6 chiffres.
import { useActionState } from 'react';
import { startMfa, confirmMfa, removeMfa, type FormState } from '@/app/admin/auth-actions';

export function MfaPanel({ active }: { active: boolean }) {
  const [s1, start, p1] = useActionState(startMfa, {} as FormState);
  const [s2, confirm, p2] = useActionState(confirmMfa, {} as FormState);
  const [s3, remove, p3] = useActionState(removeMfa, {} as FormState);
  if (s2.ok) return <p className="adm-flash">{s2.ok}</p>;
  if (s3.ok) return <p className="adm-flash">{s3.ok}</p>;
  if (active) return (
    <form action={remove} className="adm-form">
      <p className="adm-flash" style={{ margin: 0 }}>Activée : un code est demandé à chaque connexion.</p>
      {s3.error && <p className="adm-flash adm-flash--err">{s3.error}</p>}
      <label className="adm-check"><input type="checkbox" name="confirm" value="oui" /> Je veux la désactiver</label>
      <button type="submit" className="btn btn--danger" disabled={p3}>Désactiver</button>
    </form>
  );
  if (s1.qr) {
    const factorId = s2.factorId || s1.factorId;
    return (
      <form action={confirm} className="adm-form">
        <p className="adm-note" style={{ margin: 0 }}>1. Scannez ce QR code avec votre application d&apos;authentification.</p>
        <img className="adm-qr" src={s1.qr} alt="QR code de double authentification" />
        <p className="adm-hint" style={{ margin: 0 }}>Ou saisissez la clé : <span className="adm-mono">{s1.secret}</span></p>
        <input type="hidden" name="factorId" value={factorId} />
        {s2.error && <p className="adm-flash adm-flash--err">{s2.error}</p>}
        <div className="adm-field"><label htmlFor="mfa-code">2. Code affiché</label><input id="mfa-code" className="input" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required /></div>
        <button type="submit" className="btn btn--primary" disabled={p2}>{p2 ? 'Vérification…' : 'Activer'}</button>
      </form>
    );
  }
  return (
    <form action={start} className="adm-form">
      <p className="adm-note" style={{ margin: 0 }}>Non activée. Recommandé : un code à 6 chiffres de votre téléphone sera demandé en plus du mot de passe.</p>
      {s1.error && <p className="adm-flash adm-flash--err">{s1.error}</p>}
      <button type="submit" className="btn btn--ghost" disabled={p1}>{p1 ? 'Préparation…' : 'Activer la double authentification'}</button>
    </form>
  );
}
