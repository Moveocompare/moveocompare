// Squelette affiché tout de suite pendant le chargement d'un écran du back-office (barre fine en haut,
// emplacement du titre et des cartes) : l'interface réagit au clic sans attendre la base.
export default function Loading() {
  return (
    <div className="adm-loading" role="status" aria-live="polite">
      <span className="sr-only">Chargement…</span>
      <div className="adm-loading__bar" aria-hidden="true" />
      <div className="adm-skel adm-skel--title" aria-hidden="true" />
      <div className="adm-skel adm-skel--card" aria-hidden="true" />
      <div className="adm-skel adm-skel--card adm-skel--short" aria-hidden="true" />
    </div>
  );
}
