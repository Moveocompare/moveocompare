// E-mails : modèles (aperçu, envoi test à vous) et journal de tous les envois avec leur statut Resend.
import { requireSession, adminTx } from '@/lib/admin/session';
import { getSettings } from '@/lib/admin/data';
import { TEMPLATES } from '@/lib/admin/templates';
import { Flash, Head, one, type SP, Page, Pager, pageOf, PER_PAGE } from '@/components/admin/bits';
import { Submit } from '@/components/admin/ui';
import { EmailLog } from '@/components/admin/blocks';
import { sendTemplateTest, refreshStatuses } from '../../actions';

export const metadata = { title: 'E-mails' };

export default async function Emails({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const a = await requireSession();
  const page = pageOf(sp);
  const { st, log } = await adminTx(a.claims, async (tx) => { const [st, log] = await Promise.all([getSettings(tx), tx`select *, count(*) over ()::int as total from public.emails order by at desc limit ${PER_PAGE} offset ${(page - 1) * PER_PAGE}`]); return { st, log }; });
  const cur = TEMPLATES.find((t) => t.id === one(sp.modele));
  const m = cur?.build({ conditions: st.conditions_commission, googleUrl: st.avis_google_url, adminEmail: st.email_admin });
  return (
    <Page sp={sp}>
      <Head title="E-mails" sub="Tous les modèles reprennent la base commune : logo, couleurs, pied de page légal. Les aperçus utilisent des données d'exemple." />
      <Flash sp={sp} />
      <div className="adm-split">
        <section className="adm-card">
          <h2>Modèles</h2>
          <ul className="adm-todo">{TEMPLATES.map((t) => (
            <li key={t.id}>
              <span><a href={`/admin/emails?modele=${t.id}#apercu`} aria-current={cur?.id === t.id ? 'true' : undefined}>{t.nom}</a><br /><span className="adm-note">{t.quand}</span></span>
              <form action={sendTemplateTest} className="adm-todo__meta"><input type="hidden" name="modele" value={t.id} /><Submit className="btn btn--ghost btn--sm">Test</Submit></form>
            </li>
          ))}</ul>
          <p className="adm-hint">« Test » envoie le modèle à {st.email_admin}, avec [TEST] dans l&apos;objet.</p>
        </section>
        <aside>
          {m ? (
            <section className="adm-card" id="apercu">
              <div className="adm-card__head"><h2>{cur!.nom}</h2><a className="adm-note" href="/admin/emails">Fermer</a></div>
              <p className="adm-note" style={{ marginTop: 0 }}>Objet : « {m.subject} »</p>
              <iframe className="adm-preview" title="Aperçu de l'e-mail" srcDoc={m.html} sandbox="" />
            </section>
          ) : <section className="adm-card"><p className="adm-empty">Choisissez un modèle pour voir son aperçu.</p></section>}
        </aside>
      </div>
      <section className="adm-card" style={{ marginTop: 16 }} id="journal">
        <div className="adm-card__head"><h2>Journal</h2><form action={refreshStatuses}><Submit className="btn btn--ghost btn--sm" pendingText="Mise à jour…">Actualiser les statuts Resend</Submit></form></div>
        <EmailLog rows={log} withRef />
        <Pager page={page} total={(log[0]?.total as number) || 0} href={(n) => `/admin/emails?page=${n}#journal`} />
      </section>
    </Page>
  );
}
