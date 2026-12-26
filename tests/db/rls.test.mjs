// Migrations et règles d'accès (RLS) : un non-admin ne voit rien, un admin voit tout,
// la double authentification est exigée dès qu'elle est activée sur le compte.
//   node tests/db/rls.test.mjs
import { freshDb, ADMIN_EMAIL, MIGRATIONS } from './pg.mjs';

let pass = 0, fail = 0;
const ok = (c, msg, info = '') => { if (c) { pass++; console.log('  ✓ ' + msg); } else { fail++; console.log('  ✗ ' + msg + (info ? '\n      ' + info : '')); } };
console.log('\nBase de données : migrations et accès (RLS)');

const db = await freshDb();
ok(true, `les ${MIGRATIONS.length} migrations passent, et passent une deuxième fois (rejouables)`);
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

// Documents obligatoires avant activation : la règle est dans la base, quel que soit le client (interface, SQL, API)
console.log('\nDocuments obligatoires (règle appliquée par la base)');
const one = async (sql, p = []) => (await db.query(sql, p)).rows[0];
const err = async (sql, p = []) => { try { await db.query(sql, p); return ''; } catch (e) { return String(e.message || e); } };
const actifsAvant = (await one('select count(*)::int n from public.partners where actif')).n;
const regul = (await db.query(`select raison_sociale, public.documents_manquants(id) m from public.partners where actif and cardinality(public.documents_manquants(id)) > 0`)).rows;
ok(actifsAvant === 6 && regul.length === 6 && regul.every((r) => r.m.length === 5), 'partenaires déjà actifs : pas désactivés par la migration ; listés « à régulariser » (5 documents manquants chacun)', JSON.stringify(regul.map((r) => r.raison_sociale)));
let e1 = await err(`insert into public.partners (raison_sociale, actif) values ('Créé actif', true)`);
ok(/^Activation impossible/.test(e1) && (await one(`select count(*)::int n from public.partners where raison_sociale = 'Créé actif'`)).n === 0, 'création directement « actif » refusée', e1);
const pid = (await one(`insert into public.partners (raison_sociale) values ('Dossier Test') returning id`)).id;
e1 = await err('update public.partners set actif = true where id = $1', [pid]);
ok(/^Activation impossible/.test(e1) && ['inscription au registre des transporteurs', 'extrait Kbis de moins de 3 mois', 'responsabilité civile professionnelle', 'marchandises transportées', 'URSSAF de moins de 6 mois'].every((x) => e1.includes(x)), 'activation refusée sans document : les 5 manquants sont nommés', e1);
const today = (await one(`select public.jour_paris()::text d`)).d;
const addDoc = (type, o = {}) => db.query(`insert into public.documents (partner_id, type, recu, verifie, date_document, valide_jusqu) values ($1, $2, true, $3, $4, $5)
  on conflict (partner_id, type) where partner_id is not null do update set verifie = excluded.verifie, date_document = excluded.date_document, valide_jusqu = excluded.valide_jusqu`,
  [pid, type, o.verifie ?? true, o.date ?? null, o.valide ?? null]);
const plus = (n, unit = 'day') => one(`select (public.jour_paris() + interval '${n} ${unit}')::date::text d`).then((r) => r.d);
await addDoc('registre', { valide: await plus(5, 'year') });
await addDoc('rc_pro', { valide: await plus(1, 'year') });
await addDoc('marchandises', { valide: await plus(1, 'year') });
await addDoc('kbis', { date: await plus(-1, 'month') });
await addDoc('urssaf', { verifie: false, date: await plus(-1, 'month') });
e1 = await err('update public.partners set actif = true where id = $1', [pid]);
ok(/^Activation impossible/.test(e1) && e1.includes('URSSAF') && !e1.includes('Kbis') && !e1.includes('registre'), 'document reçu mais pas « vérifié » : activation refusée, seul l\'URSSAF est cité', e1);
const kb = await one(`select valide_jusqu::text v, verifie_le from public.documents where partner_id = $1 and type = 'kbis'`, [pid]);
ok(kb.v === await plus(2, 'month') && kb.verifie_le, 'Kbis : validité calculée par la base (date du document + 3 mois), date de vérification enregistrée', JSON.stringify(kb));
const ur = await one(`select valide_jusqu::text v from public.documents where partner_id = $1 and type = 'urssaf'`, [pid]);
ok(ur.v === await plus(5, 'month'), 'URSSAF : validité calculée (date du document + 6 mois)', ur.v);
e1 = await err(`update public.documents set verifie = true, date_document = $2 where partner_id = $1 and type = 'urssaf'`, [pid, await plus(-7, 'month')]);
ok(/déjà expiré/.test(e1), 'URSSAF de plus de 6 mois : refusée comme « vérifiée » (déjà expirée)', e1);
e1 = await err(`update public.documents set verifie = true, date_document = null where partner_id = $1 and type = 'urssaf'`, [pid]);
ok(/date du document/.test(e1), 'document « vérifié » sans date : refusé', e1);
e1 = await err(`update public.documents set verifie = true, valide_jusqu = null where partner_id = $1 and type = 'rc_pro'`, [pid]);
ok(/date de validité/.test(e1), 'assurance « vérifiée » sans date de validité : refusée', e1);
await addDoc('urssaf', { date: await plus(-1, 'month') });
const adm = await tryAs({ role: 'authenticated', sub: adminId, aal: 'aal2' }, `update public.partners set actif = true where id = '${pid}' returning actif`);
ok(adm && adm.rows && adm.rows[0].actif === true, 'admin (rôle de l\'interface) : activation acceptée avec les 5 documents vérifiés et valables', JSON.stringify(adm));
await db.query(`update public.partners set pause_motif = 'ancien motif' where id = $1`, [pid]);
await db.query('update public.partners set actif = true where id = $1', [pid]);
ok((await one('select actif, pause_motif from public.partners where id = $1', [pid])).pause_motif === null, 'activation : le motif de pause est effacé');
// Expiration : pause automatique
const n0 = await one('select public.verifier_documents() n');
ok(n0.n === 0 && (await one('select count(*)::int n from public.partners where actif')).n === actifsAvant + 1, 'tâche planifiée, aucun document expiré : personne n\'est mis en pause (les 6 anciens actifs restent actifs)');
await db.query(`update public.documents set date_document = $2 where partner_id = $1 and type = 'kbis'`, [pid, await one(`select (public.jour_paris() - interval '3 months' - interval '1 day')::date::text d`).then((r) => r.d)]);
const kbx = await one(`select valide_jusqu::text v from public.documents where partner_id = $1 and type = 'kbis'`, [pid]);
ok(kbx.v === await plus(-1), 'Kbis de 3 mois et 1 jour : valable jusqu\'à hier', kbx.v);
const n1 = await one('select public.verifier_documents() n');
const paused = await one('select actif, pause_motif, pause_le from public.partners where id = $1', [pid]);
const al = await one(`select count(*)::int n, max(message) m from public.alerts where partner_id = $1 and not traitee`, [pid]);
const ev = await one(`select count(*)::int n from public.events where partner_id = $1 and message like 'Mis en pause automatiquement%'`, [pid]);
ok(n1.n === 1 && paused.actif === false && /^Document expiré : extrait Kbis/.test(paused.pause_motif) && paused.pause_le, 'expiration : partenaire passé en pause automatiquement, avec le motif', JSON.stringify(paused));
ok(al.n === 1 && /mis en pause automatiquement/.test(al.m) && ev.n === 1, 'expiration : une alerte au tableau de bord et une ligne d\'historique', JSON.stringify(al));
ok((await one('select public.verifier_documents() n')).n === 0 && (await one(`select count(*)::int n from public.alerts where partner_id = $1`, [pid])).n === 1, 'tâche relancée : pas de deuxième pause ni de deuxième alerte');
ok((await one('select count(*)::int n from public.partners where actif')).n === actifsAvant, 'les 6 anciens actifs (sans document vérifié) ne sont pas mis en pause');
e1 = await err('update public.partners set actif = true where id = $1', [pid]);
ok(/^Activation impossible/.test(e1) && e1.includes('Kbis'), 'réactivation refusée tant que le Kbis expiré n\'est pas remplacé', e1);
ok(today.length === 10, 'date du jour calculée à l\'heure de Paris', today);
// Accès
const vf = await tryAs({ role: 'authenticated', sub: adminId, aal: 'aal2' }, 'select public.verifier_documents()');
ok(!!(vf && vf.error), 'la mise en pause automatique n\'est pas appelable depuis l\'interface (tâche planifiée seulement)');
const dm = await tryAs({ role: 'anon' }, `select public.documents_manquants('${pid}')`);
ok(!!(dm && dm.error), 'visiteur anonyme : ne peut pas interroger les documents d\'un partenaire');
const ia = await tryAs({ role: 'authenticated', sub: intrus }, `update public.documents set verifie = true where partner_id = '${pid}' returning id`);
ok(ia && (ia.error || ia.rows.length === 0), 'connecté non-admin : ne peut pas marquer un document « vérifié »');
const ix = await tryAs({ role: 'authenticated', sub: intrus }, `select * from public.documents`);
ok(ix && (ix.error || ix.rows.length === 0), 'connecté non-admin : ne voit aucun document');

await db.close();
console.log(`\n${pass} ✓ · ${fail} ✗`);
process.exit(fail ? 1 : 0);
