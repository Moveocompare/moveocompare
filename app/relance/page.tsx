// Réponse d'un client à une relance. Le lien de l'e-mail ouvre cette page, la réponse n'est enregistrée
// qu'au clic sur « Confirmer » (les antivirus qui ouvrent les liens ne répondent pas à la place du client).
import type { Metadata } from 'next';
import { sql, dbConfigured } from '@/lib/admin/db';
import { answer } from './actions';
import { Shell } from '@/components/public-box';

export const metadata: Metadata = { title: 'Votre réponse | Moveocompare', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';
type SP = Promise<Record<string, string | undefined>>;

const LABEL: Record<string, string> = { oui: 'Oui, j\'ai été contacté', pas_encore: 'Pas encore', autre: 'Un autre déménageur' };
const Q: Record<string, string> = { contact_j2: 'Les déménageurs vous ont-ils contacté ?', apres_demenagement: 'Avec qui avez-vous déménagé ?' };

export default async function Relance({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  if (sp.fait) return <Shell><h1>{sp.fait === '1' ? 'C\'est noté' : 'Oups'}</h1><p>{sp.m || ''}</p><a className="btn btn--ghost" href="/">Retour au site</a></Shell>;
  const t = sp.t || '', q = sp.q || '', r = sp.r || '';
  let label = q === 'apres_demenagement' && r === 'pas_encore' ? 'Pas encore déménagé' : LABEL[r] || '';
  if (!label && /^[0-9a-f-]{36}$/i.test(r) && /^[0-9a-f-]{36}$/i.test(t) && dbConfigured()) {
    try {
      const [p] = await sql()`select coalesce(p.nom_commercial, p.raison_sociale) as nom from public.leads l join public.lead_partners lp on lp.lead_id = l.id
        join public.partners p on p.id = lp.partner_id where l.token = ${t} and p.id = ${r}`;
      if (p) label = p.nom as string;
    } catch { /* */ }
  }
  if (!Q[q] || !label) return <Shell><h1>Lien incomplet</h1><p>Ce lien n&apos;est pas valide. Répondez simplement à l&apos;e-mail reçu, nous lirons votre réponse.</p></Shell>;
  return (
    <Shell>
      <h1>{Q[q]}</h1>
      <p>Votre réponse : <strong>{label}</strong></p>
      <form action={answer} className="pub-box__choices">
        <input type="hidden" name="t" value={t} /><input type="hidden" name="q" value={q} /><input type="hidden" name="r" value={r} />
        <button className="btn btn--primary btn--block" type="submit">Confirmer ma réponse</button>
      </form>
    </Shell>
  );
}
