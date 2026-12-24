// Fiche candidature : vérification (registre officiel), demande et relance des documents, checklist,
// conversion en partenaire (inactif) ou refus (e-mail courtois facultatif).
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin/session';
import { asAdmin } from '@/lib/admin/db';
import { demandeDocuments } from '@/lib/admin/templates';
import { frDateTime, formatPhone, telHref } from '@/lib/admin/model';
import { Flash, Head, AppBadge, Badge, one, type SP, Page } from '@/components/admin/bits';
import { Submit } from '@/components/admin/ui';
import { CompanyFields, DocsForm } from '@/components/admin/partner-fields';
import { EmailLog, Timeline, NoteForm, FreeMail } from '@/components/admin/blocks';
import { saveApp, requestDocs, convertApp, refuseApp } from '../../../actions';

export const metadata = { title: 'Candidature' };
const REGISTRE = 'https://www.ecologie.gouv.fr/politiques-publiques/liste-entreprises-inscrites-registre-electronique-national-entreprises';

export default async function AppPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const a = await requireAdmin();
  const data = await asAdmin(a.claims, async (tx) => {
    const [app] = await tx`select * from public.applications where id = ${id}`;
    if (!app) return null;
    return {
      app, docs: await tx`select * from public.documents where application_id = ${id}`,
      events: await tx`select * from public.events where application_id = ${id} order by at desc`,
      emails: await tx`select * from public.emails where application_id = ${id} order by at desc`,
      email: (await tx`select value from public.settings where key = 'email_admin'`)[0]?.value || 'contact@moveocompare.fr',
    };
  });
  if (!data) notFound();
  const { app, docs } = data;
  const apercu = one(sp.apercu);
  const relance = !!app.documents_demandes_at;
  const preview = apercu === 'documents' ? demandeDocuments(app, docs, relance) : null;
  const dept = (app.dep_depart || []).find((d: string) => d !== '*');
  const closed = app.statut === 'convertie' || app.statut === 'refusee';
  const path = `/admin/candidatures/${id}`;

  return (
    <Page sp={sp}>
      <Head title={app.raison_sociale} back={{ href: '/admin/candidatures', label: 'Candidatures' }} sub={`Reçue le ${frDateTime(app.created_at)} · consentement donné le ${frDateTime(app.consentement_at)}`}>
        <AppBadge s={app.statut} />
      </Head>
      <Flash sp={sp} />
      {app.partner_id && <p className="adm-flash">Convertie : <a href={`/admin/partenaires/${app.partner_id}`}>ouvrir la fiche partenaire</a>.</p>}

      <div className="adm-split">
        <div>
          <section className="adm-card">
            <h2>Vérifier l&apos;entreprise</h2>
            <dl className="adm-dl">
              <dt>Contact</dt><dd>{app.contact_nom} · <a href={telHref(app.telephone)}>{formatPhone(app.telephone)}</a> · <a href={`mailto:${app.email}`}>{app.email}</a></dd>
              <dt>SIREN</dt><dd>{app.siren || '—'}</dd>
              <dt>N° au registre</dt><dd>{app.registre_numero || '—'}</dd>
              {app.message && <><dt>Message</dt><dd style={{ whiteSpace: 'pre-wrap' }}>{app.message}</dd></>}
            </dl>
            <div className="adm-contact">
              <a className="btn btn--ghost" href={REGISTRE} target="_blank" rel="noopener">Registre officiel des transporteurs</a>
              {dept && <a className="btn btn--ghost" href={`https://www2.transports.developpement-durable.gouv.fr/registres/marchandises/${dept}.pdf`} target="_blank" rel="noopener">Liste du {dept} (PDF)</a>}
              {app.siren && <a className="btn btn--ghost" href={`https://annuaire-entreprises.data.gouv.fr/entreprise/${app.siren}`} target="_blank" rel="noopener">Annuaire des entreprises</a>}
            </div>
            <p className="adm-hint">Registre tenu par le ministère chargé des transports (listes mises à jour deux fois par semaine). Dans le PDF, cherchez le SIREN ou la raison sociale.</p>
          </section>

          <form action={saveApp} className="adm-card">
            <h2>Informations</h2>
            <input type="hidden" name="id" value={id} />
            <div className="adm-form adm-form--2">
              <CompanyFields p={app} />
              <div className="adm-field adm-span"><label htmlFor="notes">Notes</label><textarea id="notes" className="input" name="notes" rows={3} defaultValue={app.notes || ''} /></div>
            </div>
            <div className="adm-actions" style={{ marginTop: 16 }}><Submit>Enregistrer</Submit></div>
          </form>

          {preview && (
            <section className="adm-card" id="apercu">
              <div className="adm-card__head"><h2>Aperçu : {relance ? 'relance des documents' : 'demande de documents'}</h2><a className="adm-note" href={path}>Fermer</a></div>
              <p className="adm-note" style={{ marginTop: 0 }}>Destinataire : {app.email}. Objet : « {preview.subject} »</p>
              <iframe className="adm-preview" title="Aperçu de l'e-mail" srcDoc={preview.html} sandbox="" />
              <div className="adm-actions" style={{ marginTop: 14 }}>
                <form action={requestDocs}><input type="hidden" name="id" value={id} /><input type="hidden" name="relance" value={relance ? '1' : '0'} /><input type="hidden" name="mode" value="test" /><Submit>M&apos;envoyer un test ({data.email as string})</Submit></form>
                <form action={requestDocs}><input type="hidden" name="id" value={id} /><input type="hidden" name="relance" value={relance ? '1' : '0'} /><input type="hidden" name="mode" value="envoi" /><Submit className="btn btn--primary" confirm={`Envoyer à ${app.email} ?`} pendingText="Envoi…">Envoyer</Submit></form>
              </div>
            </section>
          )}

          <section className="adm-card"><h2>Notes et historique</h2><NoteForm kind="app" id={id} /><Timeline events={data.events} /></section>
          <section className="adm-card"><h2>E-mails</h2><EmailLog rows={data.emails} /><FreeMail kind="app" id={id} to={app.email} subject="Votre candidature Moveocompare" greeting={`Bonjour ${app.contact_nom},`} /></section>
        </div>

        <aside>
          <section className="adm-card">
            <h2>Documents</h2>
            <p className="adm-note" style={{ marginTop: 0 }}>
              {app.documents_demandes_at ? <>Demandés le {frDateTime(app.documents_demandes_at)}{app.relance_at ? <>, relancé le {frDateTime(app.relance_at)}</> : null}.</> : 'Pas encore demandés.'}
            </p>
            {!closed && <a className="btn btn--ghost btn--block" href={`${path}?apercu=documents#apercu`} style={{ marginBottom: 14 }}>{relance ? 'Relancer' : 'Demander les documents'}</a>}
            <DocsForm kind="app" id={id} docs={docs} />
          </section>
          {!closed && (
            <section className="adm-card">
              <h2>Décision</h2>
              <form action={convertApp} style={{ marginBottom: 14 }}>
                <input type="hidden" name="id" value={id} />
                <Submit className="btn btn--primary btn--block" confirm="Créer un partenaire inactif à partir de cette candidature ?">Convertir en partenaire</Submit>
                <p className="adm-hint">Crée une fiche partenaire inactive (documents repris). Vous l&apos;activez après vérification.</p>
              </form>
              <form action={refuseApp} className="adm-form">
                <input type="hidden" name="id" value={id} />
                <label className="adm-check"><input type="checkbox" name="email" defaultChecked /> Envoyer un e-mail de refus courtois</label>
                <Submit className="btn btn--danger btn--block" confirm="Refuser cette candidature ?">Refuser</Submit>
              </form>
            </section>
          )}
          {closed && <section className="adm-card"><Badge k={app.statut}>{app.statut === 'convertie' ? 'Candidature convertie' : 'Candidature refusée'}</Badge></section>}
        </aside>
      </div>
    </Page>
  );
}
