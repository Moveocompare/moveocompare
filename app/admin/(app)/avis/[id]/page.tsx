// Ajout ou modification d'un avis. La preuve est interne : jamais affichée sur le site.
import { notFound } from 'next/navigation';
import { requireAdmin } from '@/lib/admin/session';
import { asAdmin } from '@/lib/admin/db';
import type { Row } from '@/lib/admin/data';
import { Flash, Head, type SP, Page } from '@/components/admin/bits';
import { Submit } from '@/components/admin/ui';
import { saveReview, deleteReview } from '../../../actions';

export const metadata = { title: 'Avis' };

export default async function ReviewPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const { id } = await params;
  const sp = await searchParams;
  const isNew = id === 'nouveau';
  if (!isNew && !/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const a = await requireAdmin();
  const r: Row | undefined = isNew ? { note: 5, ordre: 100 } : (await asAdmin(a.claims, (tx) => tx`select * from public.reviews where id = ${id}`))[0];
  if (!r) notFound();
  const iso = r.date_avis ? new Date(r.date_avis).toLocaleDateString('sv-SE', { timeZone: 'Europe/Paris' }) : '';
  return (
    <Page sp={sp}>
      <Head title={isNew ? 'Ajouter un avis' : `Avis de ${r.prenom}`} back={{ href: '/admin/avis', label: 'Avis' }} />
      <Flash sp={sp} />
      <form action={saveReview} className="adm-card">
        {!isNew && <input type="hidden" name="id" value={id} />}
        <div className="adm-form adm-form--2">
          <div className="adm-field adm-span"><label htmlFor="texte">Texte exact de l&apos;avis</label><textarea id="texte" className="input" name="texte" rows={5} defaultValue={r.texte || ''} required /><p className="adm-hint">Sans guillemets (le site les ajoute). Ne reformulez pas les mots du client.</p></div>
          <div className="adm-field"><label htmlFor="prenom">Prénom et initiale</label><input id="prenom" className="input" name="prenom" defaultValue={r.prenom || ''} placeholder="Sophie M." required /></div>
          <div className="adm-field"><label htmlFor="trajet">Trajet</label><input id="trajet" className="input" name="trajet" defaultValue={r.trajet || ''} placeholder="Paris → Bordeaux" required /></div>
          <div className="adm-field"><label htmlFor="logement">Logement</label><input id="logement" className="input" name="logement" defaultValue={r.logement || ''} placeholder="T3" /></div>
          <div className="adm-field"><label htmlFor="note">Note</label><select id="note" className="select" name="note" defaultValue={String(r.note || 5)}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} / 5</option>)}</select></div>
          <div className="adm-field"><label htmlFor="date_avis">Date</label><input id="date_avis" className="input" type="date" name="date_avis" defaultValue={iso} /></div>
          <div className="adm-field"><label htmlFor="source">Source</label><input id="source" className="input" name="source" defaultValue={r.source || ''} placeholder="recueilli directement, Google…" /></div>
          <div className="adm-field adm-span"><label htmlFor="preuve">Preuve (interne)</label><textarea id="preuve" className="input" name="preuve" rows={2} defaultValue={r.preuve || ''} placeholder="Ex. e-mail du client du 12/03, capture dans le dossier Avis" /><p className="adm-hint">Jamais affichée sur le site.</p></div>
          <div className="adm-field"><label htmlFor="ordre">Ordre</label><input id="ordre" className="input" name="ordre" inputMode="numeric" defaultValue={r.ordre ?? 100} /></div>
          <div className="adm-field" style={{ alignSelf: 'end' }}><label className="adm-check"><input type="checkbox" name="accord_publication" defaultChecked={!!r.accord_publication} /> Le client a accepté la publication</label></div>
        </div>
        <div className="adm-actions" style={{ marginTop: 16 }}><Submit className="btn btn--primary">Enregistrer</Submit></div>
      </form>
      {!isNew && (
        <form action={deleteReview} style={{ marginTop: 16 }}>
          <input type="hidden" name="id" value={id} />
          <Submit className="btn btn--danger" confirm="Supprimer cet avis ?">Supprimer l&apos;avis</Submit>
        </form>
      )}
    </Page>
  );
}
