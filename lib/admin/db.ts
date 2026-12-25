// Connexion à la base Supabase (Postgres), côté serveur uniquement.
// L'adresse vient uniquement de la variable d'environnement DATABASE_URL (pooler Supabase,
// mode transaction, port 6543) : jamais écrite dans le code.
//  - sql : connexion du serveur (rôle propriétaire). Sert au site public (enregistrer une demande,
//    une candidature, une réponse de relance) et aux fonctions planifiées.
//  - asAdmin : chaque requête du back-office passe par le rôle « authenticated » avec les claims
//    de la session : la RLS de Supabase s'applique (un non-admin ne voit rien).
import postgres from 'postgres';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** Client SQL (connexion du serveur ou transaction admin : même usage). */
export type Q = postgres.Sql<Record<string, any>>;
type Sql = Q;
let client: Sql | null = null;

export const dbConfigured = () => !!process.env.DATABASE_URL;

export function sql(): Sql {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL absente');
  if (!client) {
    client = postgres(process.env.DATABASE_URL, {
      prepare: false,            // pooler Supabase en mode transaction
      max: Number(process.env.DB_POOL_MAX) || 3,
      idle_timeout: 20,
      connect_timeout: 5,
      ssl: /localhost|127\.0\.0\.1/.test(process.env.DATABASE_URL) ? false : 'require',
      onnotice: () => {},
      transform: { undefined: null },
      // mesure (tests/admin/perf.mjs) : une ligne par requête SQL envoyée ; jamais activé en production
      ...(process.env.DB_LOG_QUERIES === '1' ? { debug: (_c: number, q: string) => console.log('[sql]', Date.now() % 100000, q.replace(/\s+/g, ' ').slice(0, 70)) } : {}),
    });
  }
  return client;
}

export interface Claims { sub: string; email?: string; aal?: string; role?: string }

/** L'identité n'est pas celle d'un admin : la page renvoie vers la connexion. */
export class NotAdminError extends Error { constructor() { super('accès réservé aux admins'); } }

/* Requêtes en un seul aller-retour.
   Avec des paramètres ($1…), la bibliothèque postgres demande d'abord leur type au serveur (un aller-retour
   de plus) et bloque les requêtes suivantes jusqu'à la réponse : avec la base à Paris et le serveur loin,
   chaque requête coûtait ~180 ms, les unes après les autres. Dans une transaction admin, les valeurs simples
   (texte, nombre, booléen, date, null) sont donc écrites en littéraux SQL échappés (guillemet simple doublé,
   standard_conforming_strings forcé à on, caractère nul refusé) et la requête part en protocole étendu
   (une seule instruction possible) : toutes les requêtes d'un écran partent ensemble. Une valeur d'un autre
   genre (objet pour insert/update, json, tableau) garde le chemin normal, avec paramètres. */
const LIT = Symbol('litteral');
type Lit = { [LIT]: string };
const isLit = (v: unknown): v is Lit => !!v && typeof v === 'object' && LIT in (v as object);

/** Littéral SQL sûr, ou null si la valeur doit passer en paramètre. Exporté pour les tests. */
export function literal(v: unknown): string | null {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'string') return v.includes('\0') ? null : `'${v.replace(/'/g, "''")}'`;
  if (typeof v === 'number') return Number.isFinite(v) ? `'${v}'` : null;
  if (typeof v === 'bigint') return `'${v}'`;
  if (typeof v === 'boolean') return v ? "'t'::boolean" : "'f'::boolean";
  if (v instanceof Date) return Number.isNaN(+v) ? null : `'${v.toISOString()}'::timestamptz`;
  if (isLit(v)) return v[LIT];
  return null;
}

/** Requête (ou fragment) aux valeurs écrites en clair : envoyée seulement quand on l'attend, comme la bibliothèque. */
function lazy(conn: Q, text: string) {
  let p: Promise<unknown> | null = null;
  const run = () => (p ??= (conn.unsafe(text, [], { simple: false } as never) as unknown as { execute(): Promise<unknown> }).execute());
  const q = {
    [LIT]: text,
    then: (a?: (x: unknown) => unknown, b?: (e: unknown) => unknown) => run().then(a, b),
    catch: (b: (e: unknown) => unknown) => run().catch(b),
    finally: (f: () => void) => run().finally(f),
    execute() { run(); return q; },
  };
  return q;
}

/** Client de transaction : même usage que postgres (tag, helpers), valeurs simples écrites en littéraux. */
function inline(conn: Q): Q {
  const tag = (strings: unknown, ...values: unknown[]) => {
    if (!Array.isArray(strings) || !('raw' in strings)) return (conn as any)(strings, ...values); // tx(objet, …) : helper
    const parts = values.map(literal);
    if (parts.some((x) => x === null)) {
      if (values.some(isLit)) throw new Error('fragment SQL écrit en clair mêlé à un paramètre : à réécrire');
      return (conn as any)(strings, ...values);
    }
    let text = strings[0] as string;
    parts.forEach((x, i) => { text += x + (strings as string[])[i + 1]; });
    return lazy(conn, text);
  };
  return new Proxy(tag, { get: (_t, k) => { const v = (conn as any)[k]; return typeof v === 'function' ? v.bind(conn) : v; } }) as unknown as Q;
}

/**
 * Exécute fn dans une transaction soumise à la RLS, avec l'identité de l'admin connecté.
 * Tout part ensemble sur une même connexion (pipelining) : début de transaction, identité, contrôle admin
 * (option check), requêtes de la page (Promise.all), sans attendre de réponse entre elles.
 * Option readOnly (pages) : transaction en lecture seule, et la fin de transaction n'est pas attendue
 * avant d'afficher (la connexion n'est rendue qu'après).
 */
export async function asAdmin<T>(claims: Claims, fn: (tx: Q) => Promise<T>, opts: { check?: boolean; readOnly?: boolean } = {}): Promise<T> {
  const conn = await sql().reserve();
  const raw = conn as unknown as Q;
  const tx = inline(raw);
  const quiet = <P extends Promise<unknown>>(p: P) => { p.catch(() => {}); return p; };
  const run = (text: string) => quiet((raw.unsafe(text, [], { simple: false } as never) as unknown as { execute(): Promise<any> }).execute());
  let released = false;
  const release = () => { if (!released) { released = true; conn.release(); } };
  try {
    const begin = run(opts.readOnly ? 'begin read only' : 'begin');
    const conf = run('set local standard_conforming_strings = on');
    const who = run(`select set_config('request.jwt.claims', ${literal(JSON.stringify({ ...claims, role: 'authenticated' }))}, true), set_config('role', 'authenticated', true)`);
    const admin = opts.check ? run('select public.is_admin() as a') : null;
    let out: T;
    try {
      const work = quiet(fn(tx));
      await begin; await conf; await who;
      if (admin && !(await admin)[0]?.a) { await work.catch(() => {}); throw new NotAdminError(); }
      out = await work;
    } catch (e) {
      await raw`rollback`.catch(() => {});
      release();
      throw e;
    }
    if (opts.readOnly) { run('commit').catch(() => {}).finally(release); return out; }
    await raw`commit`;
    return out;
  } finally {
    if (!opts.readOnly) release();
  }
}

/** Ajoute un délai maximal à une promesse (le site public ne doit jamais attendre la base). */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`délai dépassé (${ms} ms)`)), ms))]);
}
