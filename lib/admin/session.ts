// Garde du back-office : chaque page et chaque action vérifie la session auprès de Supabase,
// puis l'appartenance à la table admins (via la RLS). Sinon : retour à /admin/connexion.
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AT, decode, getUser, type AuthUser } from './auth';
import { asAdmin, type Claims } from './db';

export interface Admin { claims: Claims; email: string; user: AuthUser; mfa: boolean }

/** Session vérifiée, ou null. Mise en cache le temps d'une requête. */
export const currentAdmin = cache(async (): Promise<Admin | null> => {
  const token = (await cookies()).get(AT)?.value;
  if (!token) return null;
  let r;
  try { r = await getUser(token); } catch { return null; }
  if (!r.ok || !r.data.id) return null;
  const jwt = decode(token);
  const claims: Claims = { sub: r.data.id, email: r.data.email, aal: jwt.aal || 'aal1' };
  const mfa = (r.data.factors || []).some((f) => f.status === 'verified');
  if (mfa && claims.aal !== 'aal2') return null;
  let ok = false;
  try { ok = await asAdmin(claims, async (tx) => (await tx`select public.is_admin() as a`)[0].a as boolean); } catch { return null; }
  return ok ? { claims, email: r.data.email, user: r.data, mfa } : null;
});

/** À appeler en tête de chaque page et de chaque action du back-office. */
export async function requireAdmin(): Promise<Admin> {
  const a = await currentAdmin();
  if (!a) redirect('/admin/connexion');
  return a;
}

/** Raccourci : requête soumise à la RLS au nom de l'admin connecté. */
export async function adminDb<T>(fn: Parameters<typeof asAdmin<T>>[1]): Promise<T> {
  const a = await requireAdmin();
  return asAdmin(a.claims, fn);
}
