// Avis clients : seuls ceux avec accord de publication apparaissent sur le site (après « Mettre à jour le site »).
import { requireAdmin } from '@/lib/admin/session';
import { asAdmin } from '@/lib/admin/db';
import { frDate } from '@/lib/admin/model';
import { Flash, Head, Badge, type SP, Page } from '@/components/admin/bits';
import { Submit } from '@/components/admin/ui';
import { rebuildSite } from '../../actions';

export const metadata = { title: 'Avis' };

export default async function Reviews({ searchParams }: { searchParams: SP }) {
  const sp = await searchParams;
  const a = await requireAdmin();
  const rows = await asAdmin(a.claims, (tx) => tx`select * from public.reviews order by ordre, created_at`);
  const pub = rows.filter((r) => r.accord_publication).length;
  return (
    <Page sp={sp}>
      <Head title="Avis" sub={`${pub} publié${pub > 1 ? 's' : ''} sur ${rows.length}. La section Avis du site n'apparaît qu'à partir de 3 avis publiés.`}>
        <form action={rebuildSite}><input type="hidden" name="back" value="/admin/avis" /><Submit pendingText="Lancement…">Mettre à jour le site</Submit></form>
        <a className="btn btn--primary" href="/admin/avis/nouveau">Ajouter un avis</a>
      </Head>
      <Flash sp={sp} />
      <div className="adm-grid adm-grid--2">
        {rows.map((r) => (
          <a key={r.id as string} href={`/admin/avis/${r.id}`} className="adm-card" style={{ textDecoration: 'none', color: 'inherit', margin: 0 }}>
            <div className="adm-card__head" style={{ marginBottom: 8 }}>
              <strong style={{ color: 'var(--ink)' }}>{r.prenom as string} · {r.trajet as string}</strong>
              {r.accord_publication ? <Badge k="ok">Publié</Badge> : <Badge k="perdu">Non publié</Badge>}
            </div>
            <p style={{ margin: '0 0 8px', color: 'var(--orange)', letterSpacing: 2 }} aria-label={`${r.note} sur 5`}>{'★'.repeat(r.note as number)}<span style={{ color: 'var(--line-strong)' }}>{'★'.repeat(5 - (r.note as number))}</span></p>
            <p style={{ margin: 0 }}>{r.texte as string}</p>
            <p className="adm-note" style={{ margin: '8px 0 0' }}>{[r.logement, r.date_avis && frDate(r.date_avis as string), r.source].filter(Boolean).join(' · ')}</p>
          </a>
        ))}
      </div>
      {!rows.length && <p className="adm-empty">Aucun avis.</p>}
    </Page>
  );
}
