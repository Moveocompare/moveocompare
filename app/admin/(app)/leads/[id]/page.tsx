// Fiche lead : toutes les données de la demande, statut, attribution, envois (avec aperçu et test),
// commissions, notes, historique, journal des e-mails, suppression RGPD.
import { notFound } from 'next/navigation';
import { requireSession, adminTx } from '@/lib/admin/session';
import { assignedPartners, candidatesForLead, getSettings, type Row } from '@/lib/admin/data';
import { miseEnRelation, informerClient, demandeText } from '@/lib/admin/templates';
import {
  STATUTS, STATUT_LABEL, SOURCE_LABEL, LOGEMENT_LABEL, FLEX_LABEL, MOMENT_LABEL, ETAGE_LABEL, QUANTITE_LABEL, OPTIONS, FORMULES, COMMISSION_LABEL,
  frDate, frDateTime, formatPhone, telHref, waHref, euros,
} from '@/lib/admin/model';
import { Flash, Head, HZ, StatutBadge, ComBadge, Badge, one, type SP, Page } from '@/components/admin/bits';
import { Submit, CopyButton } from '@/components/admin/ui';
import { EmailLog, Timeline, NoteForm, FreeMail } from '@/components/admin/blocks';
import { setStatut, assignPartners, autoAssign, removeAssignment, sendRelation, sendClient, saveCommission, deleteLead } from '../../../actions';

export const metadata = { title: 'Fiche lead' };
const FU: Record<string, string> = { contact_j2: 'J+2 : avez-vous été contacté ?', apres_demenagement: 'Avec qui avez-vous déménagé ?', avis: 'Demande d\'avis Google' };
const ANSWER: Record<string, string> = { oui: 'Oui', pas_encore: 'Pas encore', autre: 'Un autre déménageur' };
const access = (l: Row, side: 'dep' | 'arr') => (side === 'dep' && l.logement === 'maison' ? 'Maison' : `${ETAGE_LABEL[l[`etage_${side}`]] || '—'}${l[`asc_${side}`] ? (l[`asc_${side}`] === 'oui' ? ', ascenseur' : ', sans ascenseur') : ''}`);
const pname = (p: Row) => (p.nom_commercial || p.raison_sociale) as string;

export default async function LeadPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const sp = await searchParams;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const a = await requireSession();
  const data = await adminTx(a.claims, async (tx) => {
    // toutes les requêtes partent ensemble (un seul aller-retour vers la base)
    const [[l], assigned, cands, others, st, events, emails, followups, alerts] = await Promise.all([
      tx`select * from public.leads where id = ${id}`,
      assignedPartners(tx, id),
      candidatesForLead(tx, id, 10),
      tx`select id, raison_sociale, nom_commercial from public.partners p where actif
        and not exists (select 1 from public.lead_partners x where x.lead_id = ${id} and x.partner_id = p.id) order by raison_sociale`,
      getSettings(tx),
      tx`select * from public.events where lead_id = ${id} order by at desc`,
      tx`select * from public.emails where lead_id = ${id} order by at desc`,
      tx`select * from public.followups where lead_id = ${id} order by prevu_le`,
      tx`select * from public.alerts where lead_id = ${id} and not traitee`,
    ]);
    if (!l) return null;
    return { l, assigned, cands, others, st, events, emails, followups, alerts };
  });
  if (!data) notFound();
  const { l, assigned, cands, others, st } = data;
  const active = assigned.filter((p) => p.actif);
  const apercu = one(sp.apercu);
  const clientSent = data.emails.some((e) => e.type === 'informer_client' && e.statut !== 'echec');
  const unsent = active.filter((p) => !p.envoye_at);
  const waText = demandeText(l);
  const path = `/admin/leads/${id}`;
  const room = 5 - assigned.length;
  const preview = apercu === 'relation' && active[0] ? miseEnRelation(l, active[0], st.conditions_commission) : apercu === 'client' && active.length ? informerClient(l, active) : null;

  return (
    <Page sp={sp}>
      <Head title={`#${l.numero} ${l.prenom}`} back={{ href: '/admin/leads', label: 'Leads' }}
        sub={<>Reçu le {frDateTime(l.created_at)} · {SOURCE_LABEL[l.source] || 'source inconnue'}</>}>
        <StatutBadge s={l.statut} />{l.hors_zone && <HZ />}
      </Head>
      <Flash sp={sp} />
      {data.alerts.map((x) => <p key={x.id} className="adm-flash adm-flash--err">{x.message}</p>)}

      <div className="adm-split adm-split--flow">
        <div>
          <section className="adm-card adm-first">
            <h2>Contact</h2>
            <dl className="adm-dl">
              <dt>Prénom</dt><dd>{l.prenom}</dd>
              <dt>Téléphone</dt><dd><a href={telHref(l.telephone)}>{formatPhone(l.telephone)}</a></dd>
              <dt>E-mail</dt><dd><a href={`mailto:${l.email}`}>{l.email}</a></dd>
              <dt>Créneau d&apos;appel</dt><dd>{MOMENT_LABEL[l.moment_appel] || '—'}</dd>
            </dl>
            <div className="adm-contact">
              <a className="btn btn--ghost" href={telHref(l.telephone)}>Appeler</a>
              <a className="btn btn--ghost" href={waHref(l.telephone)} target="_blank" rel="noopener">WhatsApp</a>
              <a className="btn btn--ghost" href={`mailto:${l.email}`}>E-mail</a>
            </div>
          </section>

          <section className="adm-card">
            <div className="adm-card__head"><h2>Déménagement</h2><CopyButton text={waText} label="Copier pour WhatsApp" className="btn btn--ghost btn--sm" /></div>
            <dl className="adm-dl">
              <dt>Départ</dt><dd>{l.dep_label} <span className="adm-note">({l.dep_dept})</span></dd>
              <dt>Accès au départ</dt><dd>{access(l, 'dep')}</dd>
              <dt>Arrivée</dt><dd>{l.arr_label} <span className="adm-note">({l.arr_dept})</span></dd>
              <dt>Accès à l&apos;arrivée</dt><dd>{access(l, 'arr')}</dd>
              <dt>Distance</dt><dd>{l.distance_km != null ? `${Math.round(Number(l.distance_km))} km` : '—'}</dd>
              <dt>Date</dt><dd>{frDate(l.date_demenagement)}{l.flexibilite ? ` · ${FLEX_LABEL[l.flexibilite] || l.flexibilite}` : ''}</dd>
              <dt>Logement</dt><dd>{LOGEMENT_LABEL[l.logement] || l.logement}{l.quantite ? ` · ${QUANTITE_LABEL[l.quantite] || l.quantite}` : ''}</dd>
              <dt>Volume</dt><dd>{l.volume != null ? `${String(Math.round(Number(l.volume) * 10) / 10).replace('.', ',')} m³` : '—'} <span className="adm-note">({l.volume_source === 'logement' ? 'estimé d\'après le logement' : 'saisi par le client'})</span></dd>
              <dt>Services</dt><dd>{(l.options || []).length ? (l.options as string[]).map((o) => OPTIONS[o] || o).join(', ') : 'Aucun'}</dd>
              <dt>Formule</dt><dd>{FORMULES[l.formule] || '—'}</dd>
              <dt>Estimation affichée</dt><dd>{l.estimation || '—'}{l.est_bas ? <span className="adm-note"> ({euros(l.est_bas)} à {euros(l.est_haut)})</span> : null}</dd>
            </dl>
          </section>

          <section className="adm-card">
            <h2>Attribution</h2>
            {assigned.length > 0 && (
              <table className="adm-table" style={{ marginBottom: 14 }}>
                <tbody>{assigned.map((p) => (
                  <tr key={p.id}>
                    <td data-label=""><a className="adm-row-link" href={`/admin/partenaires/${p.partner_id}`}>{pname(p)}</a>{!p.actif && <> <Badge k="alerte">inactif</Badge></>}<br /><span className="adm-note">{p.email || 'pas d\'e-mail'}{p.telephone ? ` · ${formatPhone(p.telephone)}` : ''}</span></td>
                    <td data-label="">{p.envoye_at ? <Badge k="ok">Envoyé le {frDateTime(p.envoye_at)}</Badge> : <Badge k="warn">Pas encore envoyé</Badge>}</td>
                    <td data-label="" className="num">
                      <span className="adm-actions" style={{ justifyContent: 'flex-end' }}>
                        {(p.whatsapp || p.telephone) && <a className="btn btn--ghost btn--sm" href={waHref(p.whatsapp || p.telephone, waText)} target="_blank" rel="noopener">WhatsApp</a>}
                        {!p.envoye_at && <form action={removeAssignment}><input type="hidden" name="id" value={id} /><input type="hidden" name="lp" value={p.id} /><Submit className="btn btn--ghost btn--sm">Retirer</Submit></form>}
                      </span>
                    </td>
                  </tr>
                ))}</tbody>
              </table>
            )}
            {room > 0 && (cands.length ? (
              <form action={assignPartners} className="adm-form">
                <input type="hidden" name="id" value={id} />
                <p className="adm-note" style={{ margin: 0 }}>Partenaires actifs qui couvrent ce trajet{l.formule ? ' et cette formule' : ''} ({room} place{room > 1 ? 's' : ''} sur 5) :</p>
                <div className="adm-checks">{cands.slice(0, 10).map((p, i) => (
                  <label key={p.id} className="adm-check"><input type="checkbox" name="partner" value={p.id} defaultChecked={i < room} /> {pname(p)} <span className="adm-note">({p.recents} en 30 j)</span></label>
                ))}</div>
                <div className="adm-actions"><Submit>Attribuer</Submit></div>
              </form>
            ) : assigned.length === 0 ? <p className="adm-flash adm-flash--err">Aucun partenaire ne couvre ce trajet.</p> : null)}
            {room > 0 && others.length > 0 && (
              <details style={{ marginTop: 12 }}>
                <summary className="adm-note" style={{ cursor: 'pointer' }}>Attribuer un autre partenaire actif (hors couverture)</summary>
                <form action={assignPartners} className="adm-actions" style={{ marginTop: 10 }}>
                  <input type="hidden" name="id" value={id} />
                  <select className="select" name="partner" aria-label="Partenaire" style={{ flex: '1 1 220px', minHeight: 44 }}>{others.map((p) => <option key={p.id} value={p.id}>{pname(p)}</option>)}</select>
                  <Submit>Ajouter</Submit>
                </form>
              </details>
            )}
            {room > 0 && cands.length > 0 && assigned.length === 0 && (
              <form action={autoAssign} style={{ marginTop: 8 }}><input type="hidden" name="id" value={id} /><Submit className="btn btn--ghost btn--sm">Attribuer automatiquement (les {Math.min(5, cands.length)} premiers)</Submit></form>
            )}

            {active.length > 0 && (
              <div className="adm-actions" style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--line)' }}>
                <a className={unsent.length ? 'btn btn--primary' : 'btn btn--ghost'} href={`${path}?apercu=relation#apercu`}>{unsent.length ? 'Envoyer la mise en relation' : 'Mise en relation envoyée'}</a>
                <a className="btn btn--ghost" href={`${path}?apercu=client#apercu`}>{clientSent ? 'Client informé' : 'Informer le client'}</a>
              </div>
            )}
          </section>

          {preview && (
            <section className="adm-card" id="apercu">
              <div className="adm-card__head"><h2>{apercu === 'relation' ? 'Aperçu : mise en relation' : 'Aperçu : informer le client'}</h2><a href={path} className="adm-note">Fermer</a></div>
              <p className="adm-note" style={{ marginTop: 0 }}>
                {apercu === 'relation'
                  ? <>Destinataires : {active.map((p) => `${pname(p)} (${p.email || 'pas d\'e-mail'})${p.envoye_at ? ' : déjà envoyé' : ''}`).join(', ')}. Aperçu pour {pname(active[0])}. Objet : « {preview.subject} »</>
                  : <>Destinataire : {l.email}. Objet : « {preview.subject} »</>}
              </p>
              <iframe className="adm-preview" title="Aperçu de l'e-mail" srcDoc={preview.html} sandbox="" />
              <div className="adm-actions" style={{ marginTop: 14 }}>
                <form action={apercu === 'relation' ? sendRelation : sendClient}><input type="hidden" name="id" value={id} /><input type="hidden" name="mode" value="test" /><Submit>M&apos;envoyer un test ({st.email_admin})</Submit></form>
                {(apercu === 'relation' ? unsent.length > 0 : !clientSent) ? (
                  <form action={apercu === 'relation' ? sendRelation : sendClient}><input type="hidden" name="id" value={id} /><input type="hidden" name="mode" value="envoi" />
                    <Submit className="btn btn--primary" pendingText="Envoi…" confirm={apercu === 'relation' ? `Envoyer la demande à ${unsent.map(pname).join(', ')} ?` : `Envoyer l'e-mail à ${l.email} ?`}>
                      {apercu === 'relation' ? `Envoyer à ${unsent.length} partenaire${unsent.length > 1 ? 's' : ''}` : 'Envoyer au client'}
                    </Submit>
                  </form>
                ) : <Badge k="ok">Déjà envoyé : un second envoi est bloqué</Badge>}
              </div>
            </section>
          )}

          {assigned.length > 0 && (
            <section className="adm-card">
              <h2>Commissions</h2>
              {assigned.map((p) => (
                <details key={p.id} className="adm-fold">
                  <summary>{pname(p)} <ComBadge s={p.commission_statut} /> <span className="adm-note" style={{ fontWeight: 400 }}>{p.montant_ht != null ? `${euros(p.montant_ht)} HT · ${euros(p.commission)} dus` : `taux ${String(p.commission_taux).replace('.', ',')} %`}</span></summary>
                  <form action={saveCommission} className="adm-form adm-form--2">
                    <input type="hidden" name="id" value={id} /><input type="hidden" name="lp" value={p.id} />
                    <div className="adm-field"><label htmlFor={`ht-${p.id}`}>Montant HT facturé au client</label><input id={`ht-${p.id}`} className="input" name="montant_ht" inputMode="decimal" defaultValue={p.montant_ht ?? ''} placeholder="ex. 1200" /></div>
                    <div className="adm-field"><label htmlFor={`co-${p.id}`}>Commission due (€)</label><input id={`co-${p.id}`} className="input" name="commission" inputMode="decimal" defaultValue={p.commission ?? ''} placeholder={`vide = ${String(p.commission_taux).replace('.', ',')} % du HT`} /></div>
                    <div className="adm-field"><label htmlFor={`cs-${p.id}`}>Statut</label><select id={`cs-${p.id}`} className="select" name="commission_statut" defaultValue={p.commission_statut}>{Object.entries(COMMISSION_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                    <div className="adm-actions" style={{ alignSelf: 'end' }}><Submit>Enregistrer</Submit></div>
                  </form>
                </details>
              ))}
            </section>
          )}

          <section className="adm-card">
            <h2>Notes et historique</h2>
            <NoteForm kind="lead" id={id} />
            <Timeline events={data.events} />
          </section>

          <section className="adm-card">
            <h2>E-mails</h2>
            <EmailLog rows={data.emails} />
            <FreeMail kind="lead" id={id} to={l.email} subject="Votre déménagement" greeting={`Bonjour ${l.prenom},\n\n`} />
          </section>
        </div>

        <aside>
          <section className="adm-card adm-second">
            <h2>Statut</h2>
            <form action={setStatut} className="adm-form">
              <input type="hidden" name="id" value={id} />
              <div className="adm-field"><label htmlFor="statut">Statut</label><select id="statut" className="select" name="statut" defaultValue={l.statut}>{STATUTS.map((s) => <option key={s} value={s}>{STATUT_LABEL[s]}</option>)}</select></div>
              <div className="adm-field"><label htmlFor="rappel_le">Date de rappel (si « À rappeler »)</label><input id="rappel_le" className="input" type="date" name="rappel_le" defaultValue={l.rappel_le ? new Date(l.rappel_le).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }) : ''} /></div>
              <div className="adm-field"><label htmlFor="partenaire_choisi">Déménageur retenu (si « Gagné »)</label><select id="partenaire_choisi" className="select" name="partenaire_choisi" defaultValue={l.partenaire_choisi || ''}><option value="">—</option>{assigned.map((p) => <option key={p.partner_id} value={p.partner_id}>{pname(p)}</option>)}</select></div>
              <div className="adm-field"><label htmlFor="formule">Formule</label><select id="formule" className="select" name="formule" defaultValue={l.formule || ''}><option value="">Non précisée</option>{Object.entries(FORMULES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
              <Submit className="btn btn--ghost btn--block">Enregistrer</Submit>
            </form>
          </section>

          <section className="adm-card">
            <h2>Relances</h2>
            {l.relances_off && <p className="adm-flash adm-flash--err">Le client s&apos;est désinscrit des relances.</p>}
            {data.followups.length ? (
              <ul className="adm-todo">{data.followups.map((f) => (
                <li key={f.id}><span>{FU[f.type]}<br /><span className="adm-note">{f.envoye_at ? `envoyée le ${frDateTime(f.envoye_at)}` : `prévue le ${frDateTime(f.prevu_le)}${st.relances[f.type as keyof typeof st.relances] ? '' : ' (désactivée)'}`}</span></span>
                  <span className="adm-todo__meta">{f.reponse ? <Badge k="ok">{ANSWER[f.reponse] || assigned.find((p) => p.partner_id === f.reponse)?.raison_sociale || f.reponse}</Badge> : null}</span></li>
              ))}</ul>
            ) : <p className="adm-note">Programmées automatiquement à la transmission.</p>}
          </section>

          <section className="adm-card">
            <h2>Origine</h2>
            <dl className="adm-dl">
              <dt>Source</dt><dd>{SOURCE_LABEL[l.source] || '—'}</dd>
              <dt>Page du formulaire</dt><dd className="adm-mono">{l.page || '—'}</dd>
              <dt>Page d&apos;arrivée</dt><dd className="adm-mono">{l.landing || '—'}</dd>
              <dt>Référent</dt><dd className="adm-mono">{l.referrer || '—'}</dd>
              {l.gclid && <><dt>gclid</dt><dd className="adm-mono">{l.gclid}</dd></>}
              {['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'].filter((k) => l[k]).map((k) => <div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd className="adm-mono">{l[k]}</dd></div>)}
            </dl>
          </section>

          <details className="adm-card">
            <summary style={{ cursor: 'pointer', fontWeight: 700, color: '#9b1c1c' }}>Supprimer ce lead (RGPD)</summary>
            <form action={deleteLead} className="adm-form" style={{ marginTop: 12 }}>
              <input type="hidden" name="id" value={id} />
              <p className="adm-note" style={{ margin: 0 }}>Supprime définitivement la demande, son historique, ses relances et ses attributions. Le journal des e-mails est anonymisé. Les leads sont aussi supprimés automatiquement 3 ans après leur réception.</p>
              <div className="adm-field"><label htmlFor="confirm">Tapez SUPPRIMER pour confirmer</label><input id="confirm" className="input" name="confirm" autoComplete="off" /></div>
              <Submit className="btn btn--danger" confirm="Supprimer définitivement ce lead ? Cette action est irréversible.">Supprimer définitivement</Submit>
            </form>
          </details>
        </aside>
      </div>
    </Page>
  );
}
