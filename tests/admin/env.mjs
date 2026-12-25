// Environnement de test du back-office, 100 % local : aucune requête vers Supabase ni Resend.
//  - base : PGlite (Postgres en mémoire) avec les migrations, servie en TCP pour Next.js ;
//  - connexion : un faux service Supabase Auth (mêmes adresses REST que GoTrue), mot de passe et code TOTP ;
//  - Next.js : « next start » sur le port 3100, e-mails en mode test (écrits dans .resend-outbox).
import http from 'node:http';
import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { randomUUID, generateKeyPairSync, sign } from 'node:crypto';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { freshDb, ROOT, ADMIN_EMAIL } from '../db/pg.mjs';

export const PORT = 3100, BASE = `http://127.0.0.1:${PORT}`;
export const DB_PORT = 5544, AUTH_PORT = 5545;
export const PASSWORDS = { [ADMIN_EMAIL]: 'mot-de-passe-admin', 'autre@example.com': 'mot-de-passe-autre' };
export const TOTP_OK = '123456';
export const OUTBOX = path.join(ROOT, '.resend-outbox');
export const hooks = [];

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
/* Proxy TCP qui retarde chaque paquet de `ms` dans chaque sens (aller-retour = 2 × ms) : simule l'éloignement
   entre les fonctions Netlify (États-Unis) et Supabase (Paris), pour mesurer le back-office en conditions réelles. */
function delayProxy(listenPort, targetPort, ms) {
  const srv = net.createServer((c) => {
    const up = net.connect(targetPort, '127.0.0.1');
    const pipe = (a, b) => { a.on('data', (d) => setTimeout(() => { if (!b.destroyed) b.write(d); }, ms)); a.on('end', () => setTimeout(() => b.end(), ms)); a.on('error', () => b.destroy()); };
    pipe(c, up); pipe(up, c);
  });
  return new Promise((r) => srv.listen(listenPort, '127.0.0.1', () => r(srv)));
}

export async function start({ latency = 0, poolMax = 1, logQueries = false } = {}) {
  const db = await freshDb({ twice: false });
  await db.query(`insert into auth.users (email) values ('autre@example.com')`);
  const users = Object.fromEntries((await db.query('select id, email from auth.users')).rows.map((u) => [u.email, { id: u.id, email: u.email, factors: [] }]));
  const byId = (id) => Object.values(users).find((u) => u.id === id);
  const sessions = new Map(); // jeton d'accès → { user, aal }
  const state = { issuer: `http://127.0.0.1:${AUTH_PORT}` };
  const refreshes = new Map();
  // Comme Supabase : jetons signés en ES256, clé publique servie sur /auth/v1/.well-known/jwks.json
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = { ...publicKey.export({ format: 'jwk' }), kid: 'cle-test', alg: 'ES256', use: 'sig' };
  const signed = (payload) => { const data = `${b64({ alg: 'ES256', kid: 'cle-test', typ: 'JWT' })}.${b64(payload)}`; return `${data}.${sign('sha256', Buffer.from(data), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url')}`; };
  const issue = (u, aal) => {
    const at = signed({ iss: `${state.issuer}/auth/v1`, sub: u.id, email: u.email, aal, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 3600, session_id: randomUUID() });
    const rt = randomUUID();
    sessions.set(at, { user: u, aal }); refreshes.set(rt, { user: u, aal });
    return { access_token: at, refresh_token: rt, expires_in: 3600, token_type: 'bearer', user: { id: u.id, email: u.email, factors: u.factors } };
  };

  const auth = http.createServer(async (req, res) => {
    let body = ''; for await (const c of req) body += c;
    const json = body ? JSON.parse(body) : {};
    const send = (status, o) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(o)); };
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/hook') { hooks.push(Date.now()); return send(200, {}); }
    if (url.pathname === '/auth/v1/.well-known/jwks.json') return send(200, { keys: [jwk] });
    const p = url.pathname.replace(/^\/auth\/v1/, '');
    const tok = (req.headers.authorization || '').replace(/^Bearer /, '');
    const s = sessions.get(tok);
    if (p === '/token' && url.searchParams.get('grant_type') === 'password') {
      const u = users[json.email];
      if (!u || PASSWORDS[json.email] !== json.password) return send(400, { error: 'invalid_grant', error_description: 'Invalid login credentials' });
      return send(200, issue(u, 'aal1'));
    }
    if (p === '/token' && url.searchParams.get('grant_type') === 'refresh_token') {
      const r = refreshes.get(json.refresh_token); if (!r) return send(400, { error: 'invalid_grant' });
      refreshes.delete(json.refresh_token); return send(200, issue(r.user, r.aal));
    }
    if (!s) return send(401, { msg: 'invalid JWT' });
    if (p === '/user') return send(200, { id: s.user.id, email: s.user.email, factors: s.user.factors });
    if (p === '/logout') { sessions.delete(tok); return send(204, {}); }
    if (p === '/factors' && req.method === 'POST') {
      const f = { id: randomUUID(), status: 'unverified', factor_type: 'totp', friendly_name: json.friendly_name };
      s.user.factors.push(f);
      return send(200, { id: f.id, type: 'totp', totp: { qr_code: 'data:image/svg+xml;utf-8,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20"><rect width="20" height="20" fill="#fff"/><path d="M2 2h6v6H2zM12 2h6v6h-6zM2 12h6v6H2zM11 11h3v3h-3zM15 15h3v3h-3z" fill="#0b1b3a"/></svg>'), secret: 'JBSWY3DPEHPK3PXP', uri: 'otpauth://totp/test' } });
    }
    const m = p.match(/^\/factors\/([0-9a-f-]+)(\/challenge|\/verify)?$/);
    if (m) {
      const f = s.user.factors.find((x) => x.id === m[1]); if (!f) return send(404, { msg: 'factor not found' });
      if (req.method === 'DELETE') { s.user.factors = s.user.factors.filter((x) => x !== f); await db.query('delete from auth.mfa_factors where id = $1', [f.id]); return send(200, { id: f.id }); }
      if (m[2] === '/challenge') return send(200, { id: randomUUID() });
      if (m[2] === '/verify') {
        if (json.code !== TOTP_OK) return send(422, { msg: 'Invalid TOTP code entered' });
        if (f.status !== 'verified') { f.status = 'verified'; await db.query(`insert into auth.mfa_factors (id, user_id, status) values ($1, $2, 'verified')`, [f.id, s.user.id]); }
        return send(200, issue(byId(s.user.id), 'aal2'));
      }
    }
    send(404, { msg: 'not found ' + p });
  });
  await new Promise((r) => auth.listen(AUTH_PORT, '127.0.0.1', r));

  // Next.js charge le module de base dans plusieurs couches (pages, API) : une connexion par couche.
  // PGlite n'a qu'une session : les tests envoient leurs requêtes l'une après l'autre.
  const pgServer = new PGLiteSocketServer({ db, port: DB_PORT, host: '127.0.0.1', maxConnections: 40 });
  await pgServer.start();

  fs.rmSync(OUTBOX, { recursive: true, force: true });
  const proxies = latency ? [await delayProxy(DB_PORT + 2, DB_PORT, latency), await delayProxy(AUTH_PORT + 2, AUTH_PORT, latency)] : [];
  const dbPort = latency ? DB_PORT + 2 : DB_PORT, authPort = latency ? AUTH_PORT + 2 : AUTH_PORT;
  state.issuer = `http://127.0.0.1:${authPort}`;
  const env = {
    ...process.env, RESEND_TEST_MODE: '1', RESEND_API_KEY: '', DB_POOL_MAX: String(poolMax), ADMIN_INSECURE_COOKIES: '1', ...(logQueries ? { DB_LOG_QUERIES: '1' } : {}),
    DATABASE_URL: `postgres://postgres:postgres@127.0.0.1:${dbPort}/postgres`,
    SUPABASE_URL: `http://127.0.0.1:${authPort}/rest/v1/`, /* comme sur Netlify : l'adresse copiée avec /rest/v1/ doit marcher */ SUPABASE_PUBLISHABLE_KEY: 'cle-publique-de-test',
    SITE_URL: BASE, NETLIFY_BUILD_HOOK_URL: `http://127.0.0.1:${AUTH_PORT}/hook`,
  };
  const next = spawn(path.join(ROOT, 'node_modules/.bin/next'), ['start', '-p', String(PORT), '-H', '127.0.0.1'], { cwd: ROOT, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
  let log = ''; next.stdout.on('data', (d) => { log += d; }); next.stderr.on('data', (d) => { log += d; });
  for (let i = 0; i < 80; i++) { try { if ((await fetch(BASE + '/robots.txt')).ok) break; } catch { /* démarrage */ } await new Promise((r) => setTimeout(r, 400)); }

  const stop = async () => { try { process.kill(-next.pid, 'SIGTERM'); } catch { /* */ } auth.close(); proxies.forEach((x) => x.close()); await pgServer.stop().catch(() => {}); };
  process.on('exit', () => { try { process.kill(-next.pid, 'SIGTERM'); } catch { /* */ } });
  return { db, users, pgServer, env, stop, log: () => log };
}

export const mails = () => { try { return fs.readdirSync(OUTBOX).sort().map((f) => JSON.parse(fs.readFileSync(path.join(OUTBOX, f), 'utf8'))); } catch { return []; } };
