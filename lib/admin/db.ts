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
    });
  }
  return client;
}

export interface Claims { sub: string; email?: string; aal?: string; role?: string }

/** Exécute fn dans une transaction soumise à la RLS, avec l'identité de l'admin connecté. */
export async function asAdmin<T>(claims: Claims, fn: (tx: Q) => Promise<T>): Promise<T> {
  const res = await sql().begin(async (raw) => {
    const tx = raw as unknown as Q; // le type TransactionSql de postgres.js perd la signature d'appel
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ ...claims, role: 'authenticated' })}, true)`;
    await tx.unsafe('set local role authenticated');
    return fn(tx);
  });
  return res as T;
}

/** Ajoute un délai maximal à une promesse (le site public ne doit jamais attendre la base). */
export function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error(`délai dépassé (${ms} ms)`)), ms))]);
}
