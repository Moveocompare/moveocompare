'use client';
// Petits composants interactifs du back-office.
import { useState, type ReactNode } from 'react';
import { useFormStatus } from 'react-dom';
import { usePathname } from 'next/navigation';

/** Bouton d'envoi : désactivé pendant l'envoi (pas de double clic), confirmation facultative. */
export function Submit({ children, className = 'btn btn--ghost', confirm, name, value, pendingText }: { children: ReactNode; className?: string; confirm?: string; name?: string; value?: string; pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} name={name} value={value} disabled={pending}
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
