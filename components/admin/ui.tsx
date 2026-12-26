'use client';
// Petits composants interactifs du back-office.
import { useEffect, useState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';

/** Bouton d'envoi : désactivé pendant l'envoi (pas de double clic), confirmation facultative. */
export function Submit({ children, className = 'btn btn--ghost', confirm, name, value, pendingText, disabled, title }: { children: ReactNode; className?: string; confirm?: string; name?: string; value?: string; pendingText?: string; disabled?: boolean; title?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} name={name} value={value} disabled={pending || disabled} title={title} aria-disabled={disabled || undefined}
      onClick={(e) => { if (confirm && !window.confirm(confirm)) e.preventDefault(); }}>
      {pending ? (pendingText || 'Un instant…') : children}
    </button>
  );
}

/** Copie un texte (WhatsApp, numéro…) dans le presse-papiers. */
export function CopyButton({ text, label = 'Copier', className = 'btn btn--ghost' }: { text: string; label?: string; className?: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className={className} onClick={async () => {
      try { await navigator.clipboard.writeText(text); } catch {
        const t = document.createElement('textarea'); t.value = text; document.body.appendChild(t); t.select(); document.execCommand('copy'); t.remove();
      }
      setDone(true); setTimeout(() => setDone(false), 2000);
    }}>{done ? 'Copié' : label}</button>
  );
}

export interface NavItem { href: string; label: string; count?: number }
/** Menu : lien de la page en cours marqué ; le menu mobile se referme après un choix. */
export function NavLinks({ items }: { items: NavItem[] }) {
  const path = usePathname();
  return (
    <>
      {items.map((i) => {
        const cur = i.href === '/admin' ? path === '/admin' : path === i.href || path.startsWith(i.href + '/');
        return (
          <li key={i.href}>
            <a href={i.href} aria-current={cur ? 'page' : undefined}>
              {i.label}{i.count ? <span className="adm-nav__count">{i.count}</span> : null}
            </a>
          </li>
        );
      })}
    </>
  );
}

/**
 * Navigation instantanée dans le back-office : les liens internes (/admin…) changent de page sans
 * recharger tout le document ; le squelette de chargement (loading.tsx) s'affiche aussitôt.
 * Préchargement au survol / au toucher. Ignorés : nouvel onglet, touches de modification, export CSV.
 */
export function InstantNav() {
  const router = useRouter();
  useEffect(() => {
    const target = (e: Event) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target || a.hasAttribute('download') || a.origin !== location.origin) return null;
      const { pathname } = a;
      if (!pathname.startsWith('/admin') || pathname.startsWith('/admin/leads/export') || pathname === '/admin/connexion') return null;
      return a;
    };
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = target(e); if (!a) return;
      if (a.pathname === location.pathname && a.search === location.search && a.hash) return; // ancre dans la page
      e.preventDefault();
      router.push(a.pathname + a.search + a.hash);
      (a.closest('details') as HTMLDetailsElement | null)?.removeAttribute('open'); // menu mobile refermé
    };
    const seen = new Set<string>();
    const onHover = (e: Event) => { const a = target(e); if (!a) return; const u = a.pathname + a.search; if (!seen.has(u)) { seen.add(u); router.prefetch(u); } };
    document.addEventListener('click', onClick);
    document.addEventListener('mouseover', onHover, { passive: true });
    document.addEventListener('touchstart', onHover, { passive: true });
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('mouseover', onHover); document.removeEventListener('touchstart', onHover); };
  }, [router]);
  return null;
}
