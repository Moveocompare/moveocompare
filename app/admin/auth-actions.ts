'use server';
// Connexion, code de double authentification, déconnexion et activation de la double authentification.
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AT, RT, signIn, signOut, getUser, challenge, verify, enrollTotp, unenroll, cookieOpts, decode, type Tokens } from '@/lib/admin/auth';
import { asAdmin } from '@/lib/admin/db';
import { requireAdmin } from '@/lib/admin/session';

export interface FormState { error?: string; ok?: string; qr?: string; secret?: string; factorId?: string }

async function store(t: Tokens) {
  const c = await cookies();
  c.set(AT, t.access_token, cookieOpts(t.expires_in || 3600));
  c.set(RT, t.refresh_token, cookieOpts(60 * 60 * 24 * 30));
}
async function clear() {
  const c = await cookies();
  c.set(AT, '', cookieOpts(0));
  c.set(RT, '', cookieOpts(0));
}
async function isAdmin(token: string, id: string, email: string) {
  try { return await asAdmin({ sub: id, email, aal: decode(token).aal || 'aal1' }, async (tx) => (await tx`select public.is_admin() as a`)[0].a as boolean); } catch { return false; }
}

export async function login(_: FormState, fd: FormData): Promise<FormState> {
  const email = String(fd.get('email') || '').trim().toLowerCase(), password = String(fd.get('password') || '');
  if (!email || !password) return { error: 'Saisissez votre e-mail et votre mot de passe.' };
  let r;
  try { r = await signIn(email, password); } catch { return { error: 'Connexion impossible pour le moment. Réessayez dans un instant.' }; }
  if (!r.ok) return { error: r.status === 429 ? 'Trop de tentatives. Patientez quelques minutes.' : r.status === 400 ? 'E-mail ou mot de passe incorrect.' : 'Connexion impossible pour le moment. Réessayez dans un instant.' };
  const factors = (r.data.user?.factors || []).filter((f) => f.status === 'verified');
  await store(r.data);
  if (factors.length) redirect('/admin/connexion?etape=code');
  if (!(await isAdmin(r.data.access_token, r.data.user.id, email))) {
    try { await signOut(r.data.access_token); } catch { /* */ }
    await clear();
    return { error: 'Ce compte n\'a pas accès au back-office.' };
  }
  redirect('/admin');
}

export async function verifyCode(_: FormState, fd: FormData): Promise<FormState> {
  const code = String(fd.get('code') || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(code)) return { error: 'Le code fait 6 chiffres.' };
  const token = (await cookies()).get(AT)?.value;
  if (!token) redirect('/admin/connexion');
  const u = await getUser(token);
  const f = (u.data.factors || []).find((x) => x.status === 'verified' && x.factor_type === 'totp');
  if (!u.ok || !f) redirect('/admin/connexion');
  const ch = await challenge(token, f.id);
  if (!ch.ok) return { error: 'Vérification impossible. Reconnectez-vous.' };
  const v = await verify(token, f.id, ch.data.id, code);
  if (!v.ok) return { error: 'Code incorrect ou expiré.' };
  if (!(await isAdmin(v.data.access_token, u.data.id, u.data.email))) { await clear(); return { error: 'Ce compte n\'a pas accès au back-office.' }; }
  await store(v.data);
  redirect('/admin');
}

export async function logout() {
  const token = (await cookies()).get(AT)?.value;
  if (token) { try { await signOut(token); } catch { /* */ } }
  await clear();
  redirect('/admin/connexion');
}

/* Double authentification (Réglages) */
export async function startMfa(_: FormState): Promise<FormState> {
  await requireAdmin();
  const token = (await cookies()).get(AT)?.value as string;
  const u = await getUser(token);
  for (const f of (u.data.factors || []).filter((x) => x.status !== 'verified')) await unenroll(token, f.id); // essais abandonnés
  const r = await enrollTotp(token);
  if (!r.ok) return { error: 'Impossible de démarrer l\'activation : ' + (r.data.msg || r.data.message || r.status) };
  return { qr: r.data.totp.qr_code, secret: r.data.totp.secret, factorId: r.data.id };
}

export async function confirmMfa(prev: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  const token = (await cookies()).get(AT)?.value as string;
  const code = String(fd.get('code') || '').replace(/\s/g, ''), factorId = String(fd.get('factorId') || '');
  if (!/^\d{6}$/.test(code)) return { ...prev, error: 'Le code fait 6 chiffres.' };
  const ch = await challenge(token, factorId);
  if (!ch.ok) return { ...prev, error: 'Activation impossible, recommencez.' };
  const v = await verify(token, factorId, ch.data.id, code);
  if (!v.ok) return { ...prev, error: 'Code incorrect. Vérifiez l\'heure de votre téléphone et réessayez.' };
  await store(v.data);
  return { ok: 'Double authentification activée. Le code vous sera demandé à chaque connexion.' };
}

export async function removeMfa(_: FormState, fd: FormData): Promise<FormState> {
  await requireAdmin();
  if (fd.get('confirm') !== 'oui') return { error: 'Cochez la case pour confirmer.' };
  const token = (await cookies()).get(AT)?.value as string;
  const u = await getUser(token);
  for (const f of u.data.factors || []) await unenroll(token, f.id);
  return { ok: 'Double authentification désactivée.' };
}
