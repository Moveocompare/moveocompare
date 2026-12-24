'use client';
import { useActionState } from 'react';
import { login, verifyCode, type FormState } from '../auth-actions';

export function LoginForm() {
  const [s, act, pending] = useActionState(login, {} as FormState);
  return (
    <form action={act} className="adm-form">
      {s.error && <p className="adm-flash adm-flash--err" role="alert">{s.error}</p>}
      <div className="adm-field"><label htmlFor="email">E-mail</label><input id="email" name="email" type="email" className="input" autoComplete="username" required autoFocus /></div>
      <div className="adm-field"><label htmlFor="password">Mot de passe</label><input id="password" name="password" type="password" className="input" autoComplete="current-password" required /></div>
      <button type="submit" className="btn btn--primary btn--block" disabled={pending}>{pending ? 'Connexion…' : 'Se connecter'}</button>
    </form>
  );
}

export function CodeForm() {
  const [s, act, pending] = useActionState(verifyCode, {} as FormState);
  return (
    <form action={act} className="adm-form">
      {s.error && <p className="adm-flash adm-flash--err" role="alert">{s.error}</p>}
      <div className="adm-field"><label htmlFor="code">Code</label><input id="code" name="code" className="input" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} required autoFocus /></div>
      <button type="submit" className="btn btn--primary btn--block" disabled={pending}>{pending ? 'Vérification…' : 'Valider'}</button>
      <a href="/admin/connexion" className="adm-note">Revenir à la connexion</a>
    </form>
  );
}
