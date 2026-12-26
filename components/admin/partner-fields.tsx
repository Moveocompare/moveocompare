// Champs communs à la fiche partenaire et à la fiche candidature.
import type { Row } from '@/lib/admin/data';
import { OPTIONS, FORMULES, DOCS, DOC_TYPES, DOC_DUREE_MOIS, DOC_ALERTE_JOURS, frDate } from '@/lib/admin/model';
import { Badge } from './bits';
import { Submit } from './ui';
import { saveDocs } from '@/app/admin/actions';

const depts = (d: string[] | null | undefined) => (!d || !d.length ? '' : d.includes('*') ? '*' : d.join(', '));
const F = ({ id, label, children, hint, span }: { id: string; label: string; children: React.ReactNode; hint?: string; span?: boolean }) => (
  <div className={`adm-field${span ? ' adm-span' : ''}`}><label htmlFor={id}>{label}</label>{children}{hint && <p className="adm-hint">{hint}</p>}</div>
);

export function CompanyFields({ p }: { p: Row }) {
  return (
    <>
      <F id="raison_sociale" label="Raison sociale"><input id="raison_sociale" className="input" name="raison_sociale" defaultValue={p.raison_sociale || ''} required /></F>
      <F id="nom_commercial" label="Nom commercial (affiché)"><input id="nom_commercial" className="input" name="nom_commercial" defaultValue={p.nom_commercial || ''} /></F>
      <F id="siren" label="SIREN"><input id="siren" className="input" name="siren" inputMode="numeric" defaultValue={p.siren || ''} placeholder="9 chiffres" /></F>
      <F id="registre_numero" label="N° au registre des transporteurs"><input id="registre_numero" className="input" name="registre_numero" defaultValue={p.registre_numero || ''} /></F>
      <F id="contact_nom" label="Contact"><input id="contact_nom" className="input" name="contact_nom" defaultValue={p.contact_nom || ''} /></F>
      <F id="email" label="E-mail (reçoit les mises en relation)"><input id="email" className="input" name="email" type="email" defaultValue={p.email || ''} /></F>
      <F id="telephone" label="Téléphone"><input id="telephone" className="input" name="telephone" type="tel" defaultValue={p.telephone || ''} /></F>
      <F id="whatsapp" label="WhatsApp"><input id="whatsapp" className="input" name="whatsapp" type="tel" defaultValue={p.whatsapp || ''} placeholder="si différent du téléphone" /></F>
      <F id="dep_depart" label="Départements au départ" hint="Ex. 75, 92, 93, 94. « * » = toute la France."><input id="dep_depart" className="input" name="dep_depart" defaultValue={depts(p.dep_depart)} /></F>
      <F id="dep_arrivee" label="Départements à l'arrivée" hint="Ex. 69, 13. « * » = toute la France."><input id="dep_arrivee" className="input" name="dep_arrivee" defaultValue={depts(p.dep_arrivee)} /></F>
      <div className="adm-field"><span>Formules proposées</span><div className="adm-checks">{Object.entries(FORMULES).map(([k, v]) => <label key={k} className="adm-check"><input type="checkbox" name="formules" value={k} defaultChecked={(p.formules || []).includes(k)} /> {v}</label>)}</div><p className="adm-hint">Aucune cochée = toutes.</p></div>
      <div className="adm-field"><span>Services</span><div className="adm-checks">{Object.entries(OPTIONS).map(([k, v]) => <label key={k} className="adm-check"><input type="checkbox" name="options" value={k} defaultChecked={(p.options || []).includes(k)} /> {v}</label>)}</div></div>
      <F id="volume_max" label="Volume maximum (m³)" hint="Vide = sans limite."><input id="volume_max" className="input" name="volume_max" inputMode="decimal" defaultValue={p.volume_max ?? ''} /></F>
    </>
  );
}

/** Jours restants avant la date de validité (heure de Paris) ; négatif si expiré. */
export function joursRestants(v: unknown): number | null {
  if (!v) return null;
  const today = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  const end = new Date(v as string).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' });
  return Math.round((Date.parse(end) - Date.parse(today)) / 864e5);
}

/** Documents obligatoires : reçu, date du document, validité, vérifié ; alerte 15 jours avant l'expiration. */
export function DocsForm({ kind, id, docs }: { kind: 'partner' | 'app'; id: string; docs: Row[] }) {
  const by = Object.fromEntries(docs.map((d) => [d.type, d]));
  const iso = (v: unknown) => (v ? new Date(v as string).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }) : '');
  const date = { minHeight: 44 };
  return (
    <form action={saveDocs} data-docs>
      <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />
      <table className="adm-table">
        <thead><tr><th>Document</th><th>Reçu</th><th>Date du document</th><th>Valable jusqu&apos;au</th><th>Vérifié</th></tr></thead>
        <tbody>{DOC_TYPES.map((t) => {
          const d = by[t] || {}, left = joursRestants(d.valide_jusqu), mois = DOC_DUREE_MOIS[t];
          const state = left != null && left < 0 ? <Badge k="alerte">expiré le {frDate(d.valide_jusqu)}</Badge>
            : left != null && left <= DOC_ALERTE_JOURS ? <Badge k="alerte">expire le {frDate(d.valide_jusqu)}</Badge>
            : d.verifie ? <Badge k="ok">vérifié</Badge> : d.recu ? <Badge k="warn">à vérifier</Badge> : <Badge k="perdu">manquant</Badge>;
          return (
            <tr key={t} data-doc={t}>
              <td data-label=""><strong>{DOCS[t]}</strong> {state}</td>
              <td data-label=""><label className="adm-check"><input type="checkbox" name={`${t}_recu`} defaultChecked={!!d.recu} /> Reçu</label></td>
              <td data-label="Date du document"><input className="input" type="date" name={`${t}_date`} defaultValue={iso(d.date_document)} aria-label={`${DOCS[t]} : date du document`} style={date} /></td>
              <td data-label="Valable jusqu'au">{mois
                ? <span className="adm-note">{d.valide_jusqu ? frDate(d.valide_jusqu) : '—'}<br />calculée : date du document + {mois} mois</span>
                : <input className="input" type="date" name={`${t}_valide`} defaultValue={iso(d.valide_jusqu)} aria-label={`${DOCS[t]} : valable jusqu'au`} style={date} />}</td>
              <td data-label=""><label className="adm-check"><input type="checkbox" name={`${t}_verifie`} defaultChecked={!!d.verifie} /> Vérifié</label>{d.verifie_le ? <><br /><span className="adm-note">le {frDate(d.verifie_le)}</span></> : null}</td>
            </tr>
          );
        })}</tbody>
      </table>
      <p className="adm-hint">« Vérifié » : vous avez contrôlé le document original (identité de l&apos;entreprise, dates, garanties). Les 5 documents vérifiés et valables sont obligatoires pour activer le partenaire. À expiration d&apos;un document vérifié, le partenaire est mis en pause automatiquement ; une alerte apparaît {DOC_ALERTE_JOURS} jours avant.</p>
      <div className="adm-actions" style={{ marginTop: 12 }}><Submit>Enregistrer les documents</Submit></div>
    </form>
  );
}
