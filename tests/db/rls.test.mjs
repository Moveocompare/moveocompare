// Migrations et règles d'accès (RLS) : un non-admin ne voit rien, un admin voit tout,
// la double authentification est exigée dès qu'elle est activée sur le compte.
//   node tests/db/rls.test.mjs
import { freshDb, ADMIN_EMAIL } from './pg.mjs';

let pass = 0, fail = 0;
const ok = (c, msg, info = '') => { if (c) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg + (info ? '\n      ' + info : '')); } };
console.log('\nBase de données : migrations et accès (RLS)');

const db = await freshDb();
ok(true, 'les 3 migrations passent, et passent une deuxième fois (rejouables)');
const admin = (await db.query('select user_id from public.admins')).rows;
ok(admin.length === 1, `migration 3 : le compte ${ADMIN_EMAIL} est admin`);
const adminId = admin[0].user_id;
const counts = (await db.query(`select (select count(*) from public.reviews)::int r, (select count(*) from public.reviews where accord_publication)::int rp,
  (select count(*) from public.partners where actif and logo_accord)::int p, (select count(*) from public.settings)::int s`)).rows[0];
ok(counts.r === 3 && counts.rp === 3 && counts.p === 6 && counts.s === 5, 'migration 2 : 3 avis publiés, 6 partenaires du bandeau, 5 réglages', JSON.stringify(counts));
const zone = (await db.query(`select value->'departements' d from public.settings where key = 'zone'`)).rows[0].d;
ok(zone.length === 96 && zone.includes('2A') && zone.includes('75') && !zone.includes('20') && !zone.includes('971'), 'zone par défaut : 96 départements métropolitains, Corse comprise, DOM exclus');
await db.query(`insert into public.leads (prenom, telephone, email) values ('Test', '0600000000', 'test@example.com')`);

const TABLES = ['admins', 'settings', 'partners', 'applications', 'documents', 'leads', 'lead_partners', 'events', 'emails', 'followups', 'alerts', 'reviews'];
async function tryAs(claims, sql) {
  try {
    return await db.transaction(async (tx) => {
      await tx.query(`select set_config('request.jwt.claims', $1, true)`, [JSON.stringify(claims)]);
      await tx.exec(`set local role ${claims.role}`);
      const r = await tx.query(sql);
      await tx.rollback();
      return { rows: r.rows, affected: r.affectedRows };
    });
  } catch (e) { return { error: String(e.message || e) }; }
}

// Visiteur anonyme : aucun accès
for (const t of TABLES) {
  const r = await tryAs({ role: 'anon' }, `select * from public.${t}`);
  if (!r || !r.error) { ok(false, `anonyme : ${t} refusée`, JSON.stringify(r)); continue; }
}
ok(true, `anonyme : accès refusé aux ${TABLES.length} tables`);

// Utilisateur connecté mais pas admin : ne voit rien, n'écrit rien
const intrus = '00000000-0000-4000-8000-000000000001';
let seen = 0;
for (const t of TABLES) { const r = await tryAs({ role: 'authenticated', sub: intrus, aal: 'aal1' }, `select * from public.${t}`); seen += r && r.rows ? r.rows.length : 0; }
ok(seen === 0, 'connecté non-admin : 0 ligne visible dans toutes les tables', seen);
const w = await tryAs({ role: 'authenticated', sub: intrus }, `insert into public.leads (prenom, telephone, email) values ('x', '0600000000', 'x@x.fr')`);
ok(!!(w && w.error), 'connecté non-admin : écriture refusée', JSON.stringify(w));
const u = await tryAs({ role: 'authenticated', sub: intrus }, `update public.leads set statut = 'gagne'`);
ok(u && (u.error || u.affected === 0), 'connecté non-admin : modification sans effet');
const self = await tryAs({ role: 'authenticated', sub: intrus }, `insert into public.admins (user_id, email) values ('${intrus}', 'x@x.fr')`);
ok(!!(self && self.error), 'connecté non-admin : ne peut pas se déclarer admin');

// Admin sans double authentification : tout voir, tout écrire (sauf la table admins)
const a1 = await tryAs({ role: 'authenticated', sub: adminId, aal: 'aal1' }, `select count(*)::int n from public.leads`);
ok(a1 && a1.rows && a1.rows[0].n === 1, 'admin : voit les leads');
const a2 = await tryAs({ role: 'authenticated', sub: adminId, aal: 'aal1' }, `update public.leads set statut = 'a_rappeler' returning id`);
ok(a2 && a2.rows && a2.rows.length === 1, 'admin : modifie un lead');
const a3 = await tryAs({ role: 'authenticated', sub: adminId }, `insert into public.admins (user_id, email) values ('${intrus}', 'x@x.fr')`);
ok(!!(a3 && a3.error), 'admin : ne peut pas créer d\'autre admin depuis l\'interface');

// Double authentification activée sur le compte : il faut une session aal2
await db.query(`insert into auth.mfa_factors (user_id, status) values ($1, 'verified')`, [adminId]);
const m1 = await tryAs({ role: 'authenticated', sub: adminId, aal: 'aal1' }, `select count(*)::int n from public.leads`);
ok(m1 && m1.rows && m1.rows[0].n === 0, 'double authentification activée : session sans code (aal1) → 0 ligne');
const m2 = await tryAs({ role: 'authenticated', sub: adminId, aal: 'aal2' }, `select count(*)::int n from public.leads`);
ok(m2 && m2.rows && m2.rows[0].n === 1, 'double authentification activée : session avec code (aal2) → accès');

// RGPD : purge des leads de plus de 3 ans
await db.query(`insert into public.leads (prenom, telephone, email, created_at) values ('Vieux', '0600000000', 'v@x.fr', now() - interval '3 years 1 day')`);
const purged = (await db.query('select public.purge_old_leads() n')).rows[0].n;
ok(purged === 1 && (await db.query('select count(*)::int n from public.leads')).rows[0].n === 1, 'RGPD : purge_old_leads supprime seulement les leads de plus de 3 ans');
const pf = await tryAs({ role: 'authenticated', sub: adminId, aal: 'aal2' }, 'select public.purge_old_leads()');
ok(!!(pf && pf.error), 'RGPD : la purge n\'est pas appelable depuis l\'interface');

await db.close();
console.log(`\n${pass} ✓ · ${fail} ✗`);
process.exit(fail ? 1 : 0);
