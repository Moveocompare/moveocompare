// Garde du back-office.
//  - Pages : requireSession() vérifie le jeton sur place (signature Supabase, sans appel réseau), puis chaque
//    lecture passe par adminTx(), qui contrôle l'appartenance à la table admins dans le même aller-retour
//    que les données (RLS en plus). Non admin : retour à /admin/connexion, aucune donnée affichée.
//  - Actions : requireAdmin() fait le contrôle admin complet avant toute écriture ou tout envoi.
import { cache } from 'react';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { AT, verifyToken } from './auth';
import { asAdmin, NotAdminError, type Claims, type Q } from './db';

export interface Admin { claims: Claims; email: string }

/** Jeton vérifié (sans appel réseau quand Supabase signe en ES256), ou null. Mis en cache le temps d'une requête. */
export const currentSession = cache(async (): Promise<Admin | null> => {
  const token = (await cookies()).get(AT)?.value;
  if (!token) return null;
  const v = await verifyToken(token);
  if (!v) return null;
  return { claims: { sub: v.id, email: v.email, aal: v.aal }, email: v.email };
});

/** Session admin complète (jeton + table admins, double authentification exigée par is_admin()), ou null. */
export const currentAdmin = cache(async (): Promise<Admin | null> => {
  const s = await currentSession();
  if (!s) return null;
  try { return (await asAdmin(s.claims, async () => true, { check: true })) ? s : null; } catch { return null; }
});

/** Pages : session valide, sinon connexion. Le contrôle admin se fait avec les données (adminTx). */
export async function requireSession(): Promise<Admin> {
  const s = await currentSession();
  if (!s) redirect('/admin/connexion');
  return s;
}

/** Actions : contrôle admin complet avant d'agir. */
export async function requireAdmin(): Promise<Admin> {
  const a = await currentAdmin();
  if (!a) redirect('/admin/connexion');
  return a;
}

/** Lecture pour une page : transaction RLS + contrôle admin dans le même aller-retour. */
export async function adminTx<T>(claims: Claims, fn: (tx: Q) => Promise<T>): Promise<T> {
  try { return await asAdmin(claims, fn, { check: true, readOnly: true }); } catch (e) {
    if (e instanceof NotAdminError) redirect('/admin/connexion');
    throw e;
  }
}
