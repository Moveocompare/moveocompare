// Tests : une base Postgres locale (PGlite, en mémoire) avec les migrations du back-office appliquées.
import fs from 'node:fs';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
export const MIGRATIONS = fs.readdirSync(path.join(ROOT, 'supabase/migrations')).filter((f) => f.endsWith('.sql')).sort();
export const ADMIN_EMAIL = 'contact@moveocompare.fr';

/** Base prête : stub Supabase, compte admin créé, migrations appliquées (deux fois : elles doivent être rejouables). */
export async function freshDb({ twice = true } = {}) {
  const db = new PGlite({ extensions: { pgcrypto, pg_trgm } });
  await db.exec(fs.readFileSync(path.join(ROOT, 'tests/db/supabase-stub.sql'), 'utf8'));
  await db.query('insert into auth.users (email) values ($1)', [ADMIN_EMAIL]);
  for (let i = 0; i < (twice ? 2 : 1); i++) for (const f of MIGRATIONS) await db.exec(fs.readFileSync(path.join(ROOT, 'supabase/migrations', f), 'utf8'));
  return db;
}

/** Exécute fn en tant qu'utilisateur Supabase (rôle authenticated ou anon, claims JWT), dans une transaction annulée ensuite. */
export async function as(db, { role = 'authenticated', sub = null, aal = 'aal1' } = {}, fn) {
  return db.transaction(async (tx) => {
    await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(sub ? { sub, aal, role } : { role })]);
    await tx.exec(`set local role ${role}`);
    try { return await fn(tx); } finally { await tx.rollback(); }
  }).catch((e) => { if (/rollback/i.test(String(e && e.message))) return undefined; throw e; });
}
