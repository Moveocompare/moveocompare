// Désinscription des relances (lien en bas de chaque relance).
import type { Metadata } from 'next';
import { Shell } from '@/components/public-box';
import { unsub } from '../relance/actions';

export const metadata: Metadata = { title: 'Désinscription | Moveocompare', robots: { index: false, follow: false } };
export const dynamic = 'force-dynamic';

export default async function Desinscription({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  if (sp.fait === '1') return <Shell><h1>Vous êtes désinscrit</h1><p>Vous ne recevrez plus de relance de Moveocompare pour cette demande.</p><a className="btn btn--ghost" href="/">Retour au site</a></Shell>;
  if (sp.fait === '0') return <Shell><h1>Lien expiré</h1><p>Écrivez-nous à contact@moveocompare.fr et nous vous désinscrirons.</p></Shell>;
  return (
    <Shell>
      <h1>Ne plus recevoir nos relances</h1>
      <p>Nous ne vous écrirons plus au sujet de votre demande de devis.</p>
      <form action={unsub}><input type="hidden" name="t" value={sp.t || ''} /><button className="btn btn--primary btn--block" type="submit">Me désinscrire</button></form>
    </Shell>
  );
}
