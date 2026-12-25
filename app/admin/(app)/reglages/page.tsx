// Réglages : zone desservie (badge HORS ZONE), relances automatiques, lien d'avis Google, e-mail de
// notification, conditions de commission, double authentification, mise à jour du site.
import { cookies } from 'next/headers';
import { requireSession, adminTx } from '@/lib/admin/session';
import { AT, getUser } from '@/lib/admin/auth';
import { getSettings } from '@/lib/admin/data';
import { Flash, Head, Badge, type SP, Page } from '@/components/admin/bits';
import { Submit } from '@/components/admin/ui';
import { MfaPanel } from '@/components/admin/mfa';
import { saveSettings, rebuildSite } from '../../actions';

export const metadata = { title: 'Réglages' };
const RELANCES: [string, string, string, string][] = [
  ['contact_j2', 'J+2 après la transmission', '« Les déménageurs vous ont-ils contacté ? » Oui / Pas encore. « Pas encore » crée une alerte au tableau de bord.', 'relance_contact'],
  ['apres_demenagement', 'Le lendemain du déménagement', '« Avec qui avez-vous déménagé ? » Met à jour le lead : Gagné avec le partenaire, ou Perdu.', 'relance_apres'],
  ['avis', '7 jours après le déménagement', 'Demande d\'avis Google (lien ci-dessous). Seulement si le client n\'a pas répondu « Pas encore déménagé ».', 'relance_avis'],
];

export default async function Settings({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const a = await requireSession();
  const token = (await cookies()).get(AT)?.value || '';
  // réglages (base) et facteurs de double authentification (Supabase Auth) : en parallèle
  const [st, u] = await Promise.all([adminTx(a.claims, (tx) => getSettings(tx)), getUser(token).catch(() => null)]);
  const mfa = (u?.data.factors || []).some((f) => f.status === 'verified');
  return (
    <Page sp={sp}>
      <Head title="Réglages" sub={`Connecté en tant que ${a.email}`} />
      <Flash sp={sp} />
      <form action={saveSettings} className="adm-card">
        <h2>Relances automatiques</h2>
        <p className="adm-note" style={{ marginTop: 0 }}>Chaque relance part une seule fois par lead, avec un lien de désinscription. Vérifiées toutes les heures.</p>
        <ul className="adm-todo" style={{ marginBottom: 20 }}>{RELANCES.map(([k, t, d, tpl]) => (
          <li key={k}>
            <label className="adm-check" style={{ alignItems: 'flex-start' }}><input type="checkbox" name={k} defaultChecked={st.relances[k as keyof typeof st.relances]} style={{ marginTop: 3 }} />
              <span><strong>{t}</strong> {st.relances[k as keyof typeof st.relances] ? <Badge k="ok">activée</Badge> : <Badge k="perdu">désactivée</Badge>}<br /><span className="adm-note" style={{ fontWeight: 400 }}>{d} <a href={`/admin/emails?modele=${tpl}#apercu`}>Voir l&apos;e-mail</a></span></span></label>
          </li>
        ))}</ul>
        <div className="adm-form adm-form--2">
          <div className="adm-field adm-span"><label htmlFor="avis_google_url">Lien « Laisser un avis Google »</label><input id="avis_google_url" className="input" name="avis_google_url" type="url" defaultValue={st.avis_google_url} placeholder="https://g.page/r/…/review" /><p className="adm-hint">Fiche Google Business Profile &gt; « Demander des avis » &gt; copier le lien.{!st.avis_google_url && ' Tant qu\'il est vide, la demande d\'avis n\'est pas envoyée.'}</p></div>
          <div className="adm-field adm-span"><label htmlFor="zone">Zone desservie (départements)</label><textarea id="zone" className="input" name="zone" rows={3} defaultValue={st.zone.join(', ')} /><p className="adm-hint">Un lead dont le départ ou l&apos;arrivée est hors de cette liste reçoit le badge HORS ZONE. « * » = toute la France. Actuellement {st.zone.includes('*') ? 'toute la France' : `${st.zone.length} départements`}.</p></div>
          <div className="adm-field"><label htmlFor="email_admin">E-mail de notification et des tests</label><input id="email_admin" className="input" name="email_admin" type="email" defaultValue={st.email_admin} /></div>
          <div className="adm-field adm-span"><label htmlFor="conditions_commission">Conditions de commission (rappelées aux partenaires)</label><textarea id="conditions_commission" className="input" name="conditions_commission" rows={3} defaultValue={st.conditions_commission} /></div>
        </div>
        <div className="adm-actions" style={{ marginTop: 16 }}><Submit className="btn btn--primary">Enregistrer les réglages</Submit></div>
      </form>

      <div className="adm-grid adm-grid--2" style={{ marginTop: 16 }}>
        <section className="adm-card">
          <h2>Double authentification</h2>
          <MfaPanel active={mfa} />
        </section>
        <section className="adm-card">
          <h2>Site public</h2>
          <p className="adm-note" style={{ marginTop: 0 }}>Le bandeau des logos (partenaires actifs avec accord) et les avis (avec accord de publication) sont lus dans la base à chaque mise à jour du site.</p>
          <form action={rebuildSite}><input type="hidden" name="back" value="/admin/reglages" /><Submit pendingText="Lancement…">Mettre à jour le site</Submit></form>
        </section>
      </div>
    </Page>
  );
}
