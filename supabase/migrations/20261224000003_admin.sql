-- Moveocompare : back-office. Migration 3 sur 3 : votre compte administrateur.
-- AVANT de coller : créez votre compte dans Supabase > Authentication > Users > « Add user »
-- (« Create new user », e-mail + mot de passe, cochez « Auto Confirm User »).
-- Si votre e-mail de connexion n'est pas contact@moveocompare.fr, remplacez-le ci-dessous.
insert into public.admins (user_id, email)
select id, email from auth.users where lower(email) = lower('contact@moveocompare.fr')
on conflict (user_id) do nothing;

-- Vérification : doit afficher une ligne avec votre e-mail
select email, created_at from public.admins;
