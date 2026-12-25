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

/* ── Vérification locale du jeton (sans appel réseau) ──────────────────────────────────────
   Supabase signe les jetons avec une clé asymétrique (ES256) dont la clé publique est publiée
   (/auth/v1/.well-known/jwks.json) : on la garde en mémoire 10 minutes et on vérifie la signature
   et l'expiration ici. Jeton signé autrement (ancienne clé partagée) : vérification par Supabase (getUser). */
type Jwk = JsonWebKey & { kid?: string; alg?: string };
let jwks: { at: number; keys: Jwk[] } | null = null;
async function publicKeys(): Promise<Jwk[]> {
  if (jwks && Date.now() - jwks.at < 600_000) return jwks.keys;
  try {
    const r = await call<{ keys?: Jwk[] }>('/.well-known/jwks.json');
    jwks = { at: Date.now(), keys: r.ok ? (r.data.keys || []) : [] };
  } catch { jwks = { at: Date.now() - 540_000, keys: [] }; } // nouvel essai dans 1 minute
  return jwks.keys;
}
const b64u = (x: string) => Buffer.from(x.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

export interface Verified { id: string; email: string; aal: string }
/** Jeton valide (signature, expiration, émetteur) → identité ; sinon null. */
export async function verifyToken(token: string): Promise<Verified | null> {
  const [h, p, sig] = token.split('.');
  if (!h || !p || !sig) return null;
  let head: { alg?: string; kid?: string }, body: { sub?: string; email?: string; aal?: string; exp?: number; iss?: string; role?: string };
  try { head = JSON.parse(b64u(h).toString('utf8')); body = JSON.parse(b64u(p).toString('utf8')); } catch { return null; }
  const key = head.alg === 'ES256' && head.kid ? (await publicKeys()).find((k) => k.kid === head.kid && k.kty === 'EC') : undefined;
  if (key) {
    try {
      const k = await crypto.subtle.importKey('jwk', { kty: 'EC', crv: key.crv, x: key.x, y: key.y }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, k, b64u(sig), new TextEncoder().encode(`${h}.${p}`));
      const iss = base().url;
      if (!ok || !body.sub || !body.exp || body.exp * 1000 <= Date.now() || (body.iss && body.iss !== iss) || body.role !== 'authenticated') return null;
      return { id: body.sub, email: body.email || '', aal: body.aal || 'aal1' };
    } catch { return null; }
  }
  // clé inconnue (ancienne clé partagée, ou clés pas encore lues) : Supabase vérifie lui-même
  const r = await getUser(token).catch(() => null);
  if (!r || !r.ok || !r.data.id) return null;
  return { id: r.data.id, email: r.data.email, aal: body.aal || 'aal1' };
}

/** Contenu d'un jeton, sans vérification (à n'utiliser qu'après verifyToken ou getUser). */
export function decode(token: string): { sub?: string; email?: string; aal?: string; exp?: number } {
  try { return JSON.parse(Buffer.from(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')); } catch { return {}; }
}

export const cookieOpts = (maxAge: number) => ({
  httpOnly: true, sameSite: 'lax' as const, path: '/admin', maxAge,
  secure: !/^http:\/\/(localhost|127\.0\.0\.1)/.test(process.env.SITE_URL || '') && process.env.NODE_ENV === 'production' && !process.env.ADMIN_INSECURE_COOKIES,
});
