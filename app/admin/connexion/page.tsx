// Connexion au back-office : e-mail + mot de passe, puis code à 6 chiffres si la double authentification est active.
import { redirect } from 'next/navigation';
import { currentAdmin } from '@/lib/admin/session';
import { LoginForm, CodeForm } from './forms';

export const metadata = { title: 'Connexion' };

export default async function Connexion({ searchParams }: { searchParams: Promise<{ etape?: string }> }) {
  const { etape } = await searchParams;
  if (etape !== 'code' && (await currentAdmin())) redirect('/admin');
  return (
    <main className="adm-login">
      <div className="adm-login__card">
        <img src="/brand/logo.svg" alt="Moveocompare" width="180" height="30" />
        {etape === 'code' ? (
          <>
            <h1>Code de vérification</h1>
            <p>Saisissez le code à 6 chiffres affiché par votre application d&apos;authentification.</p>
            <CodeForm />
          </>
        ) : (
          <>
            <h1>Back-office</h1>
            <p>Accès réservé à l&apos;équipe Moveocompare.</p>
            <LoginForm />
          </>
        )}
      </div>
    </main>
  );
}
