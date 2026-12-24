// Connexion au back-office : Supabase Auth (e-mail + mot de passe, double authentification TOTP).
// Adresse et clé publique du projet : variables d'environnement SUPABASE_URL et
// SUPABASE_PUBLISHABLE_KEY (jamais écrites dans le code). Les jetons de session sont gardés dans
// des cookies httpOnly limités à /admin.
export const AT = 'mc_admin_at';
export const RT = 'mc_admin_rt';

export interface Tokens { access_token: string; refresh_token: string; expires_in: number }
export interface AuthUser { id: string; email: string; factors?: { id: string; status: string; factor_type: string; friendly_name?: string }[] }

const base = () => {
  const u = process.env.SUPABASE_URL, k = process.env.SUPABASE_PUBLISHABLE_KEY;
  if (!u || !k) throw new Error('SUPABASE_URL ou SUPABASE_PUBLISHABLE_KEY absente');
  // seule la racine du projet compte : une adresse copiée avec « /rest/v1/ » (ou un autre chemin) donnait une 404 à la connexion
  let origin: string;
  try { origin = new URL(u.trim()).origin; } catch { throw new Error('SUPABASE_URL invalide'); }
  return { url: origin + '/auth/v1', key: k.trim() };
};

async function call<T>(path: string, init: { method?: string; body?: unknown; token?: string } = {}): Promise<{ ok: boolean; status: number; data: T & { msg?: string; error_description?: string; message?: string } }> {
  const { url, key } = base();
  const res = await fetch(url + path, {
    method: init.method || (init.body ? 'POST' : 'GET'),
    headers: { apikey: key, 'Content-Type': 'application/json', ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}) },
    body: init.body ? JSON.stringify(init.body) : undefined,
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  let data: unknown = {};
  try { data = await res.json(); } catch { /* réponse vide */ }
  // journal Netlify : chemin, statut et code d'erreur Supabase seulement (jamais de clé, de jeton ni de mot de passe)
  if (!res.ok) { const d = data as { error_code?: string; code?: string | number; error?: string }; console.error('[auth] Supabase', path.split('?')[0], res.status, d.error_code || d.error || d.code || ''); }
  return { ok: res.ok, status: res.status, data: data as T & { msg?: string } };
}

export const signIn = (email: string, password: string) => call<Tokens & { user: AuthUser }>('/token?grant_type=password', { body: { email, password } });
export const refresh = (refresh_token: string) => call<Tokens>('/token?grant_type=refresh_token', { body: { refresh_token } });
export const getUser = (token: string) => call<AuthUser>('/user', { token });
export const signOut = (token: string) => call('/logout', { method: 'POST', token });
export const enrollTotp = (token: string) => call<{ id: string; totp: { qr_code: string; secret: string; uri: string } }>('/factors', { token, body: { factor_type: 'totp', friendly_name: 'Moveocompare ' + new Date().toISOString().slice(0, 10) } });
export const unenroll = (token: string, id: string) => call(`/factors/${id}`, { method: 'DELETE', token });
export const challenge = (token: string, factorId: string) => call<{ id: string }>(`/factors/${factorId}/challenge`, { token, body: {} });
export const verify = (token: string, factorId: string, challengeId: string, code: string) =>
  call<Tokens>(`/factors/${factorId}/verify`, { token, body: { challenge_id: challengeId, code } });

/** Contenu d'un jeton (déjà vérifié par Supabase via getUser avant tout usage). */
export function decode(token: string): { sub?: string; email?: string; aal?: string; exp?: number } {
  try { return JSON.parse(Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch { return {}; }
}

export const cookieOpts = (maxAge: number) => ({
  httpOnly: true, sameSite: 'lax' as const, path: '/admin', maxAge,
  secure: !/^http:\/\/(localhost|127\.0\.0\.1)/.test(process.env.SITE_URL || '') && process.env.NODE_ENV === 'production' && !process.env.ADMIN_INSECURE_COOKIES,
});
