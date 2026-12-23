-- Moveocompare : back-office. Migration 1 sur 3 : tables, règles d'accès (RLS), fonctions.
-- À coller tel quel dans Supabase > SQL Editor > New query, puis « Run ». Sans risque si relancé.
--
-- Accès : RLS activée sur toutes les tables. Seuls les admins (table admins) lisent et écrivent,
-- et, si la double authentification est activée sur leur compte, seulement une fois le code saisi.
-- Le site public (formulaire, candidatures, relances) écrit côté serveur avec la connexion
-- DATABASE_URL (rôle propriétaire), jamais depuis le navigateur.

create extension if not exists pgcrypto;

-- ── Admins ────────────────────────────────────────────────────────────
create table if not exists public.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  created_at timestamptz not null default now()
);

-- Admin = présent dans admins ET, si un second facteur est vérifié sur le compte, session en aal2.
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public, auth as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid())
    and (
      coalesce(auth.jwt() ->> 'aal', 'aal1') = 'aal2'
      or not exists (select 1 from auth.mfa_factors f where f.user_id = auth.uid() and f.status = 'verified')
    );
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

-- ── Réglages (clé / valeur) ───────────────────────────────────────────
create table if not exists public.settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- ── Partenaires ───────────────────────────────────────────────────────
create table if not exists public.partners (
  id uuid primary key default gen_random_uuid(),
  raison_sociale text not null,
  nom_commercial text,
  siren text check (siren is null or siren ~ '^\d{9}$'),
  registre_numero text,                         -- inscription au registre des transporteurs
  contact_nom text,
  telephone text,
  whatsapp text,
  email text,
  dep_depart text[] not null default '{}',      -- départements couverts au départ ('75', '2A'…), '*' = toute la France
  dep_arrivee text[] not null default '{}',     -- départements couverts à l'arrivée
  formules text[] not null default '{}',        -- economique, standard, cle_en_main
  options text[] not null default '{}',         -- emballage, montage, gardeMeuble (mêmes clés que le formulaire)
  volume_max numeric,                           -- m³, vide = sans limite
  actif boolean not null default false,
  logo_path text,                               -- chemin du logo sur le site (assets/partenaires/bandeau/…)
  logo_echelle numeric not null default 1,
  logo_accord boolean not null default false,   -- accord écrit pour afficher le logo
  logo_accord_date date,
  commission_taux numeric not null default 10,  -- % du montant HT facturé au client
  notes text,
  ordre int not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── Candidatures partenaires ──────────────────────────────────────────
create table if not exists public.applications (
  id uuid primary key default gen_random_uuid(),
  statut text not null default 'a_verifier' check (statut in ('a_verifier', 'documents_demandes', 'convertie', 'refusee')),
  raison_sociale text not null,
  siren text,
  registre_numero text,
  contact_nom text not null,
  telephone text not null,
  whatsapp text,
  email text not null,
  dep_depart text[] not null default '{}',
  dep_arrivee text[] not null default '{}',
  formules text[] not null default '{}',
  options text[] not null default '{}',
  volume_max numeric,
  message text,
  consentement_at timestamptz not null,
  ip_hash text,
  documents_demandes_at timestamptz,
  relance_at timestamptz,
  partner_id uuid references public.partners (id) on delete set null,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── Documents (partenaire ou candidature) ─────────────────────────────
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid references public.partners (id) on delete cascade,
  application_id uuid references public.applications (id) on delete cascade,
  type text not null check (type in ('kbis', 'rc_pro', 'marchandises', 'urssaf', 'licence')),
  recu boolean not null default false,
  recu_le date,
  valide_jusqu date,
  updated_at timestamptz not null default now(),
  check ((partner_id is null) <> (application_id is null))
);
create unique index if not exists documents_partner_type on public.documents (partner_id, type) where partner_id is not null;
create unique index if not exists documents_application_type on public.documents (application_id, type) where application_id is not null;

-- ── Leads (demandes de devis) ─────────────────────────────────────────
create table if not exists public.leads (
  id uuid primary key default gen_random_uuid(),
  numero bigint generated always as identity,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  statut text not null default 'nouveau'
    check (statut in ('nouveau', 'a_rappeler', 'transmis', 'devis_envoyes', 'gagne', 'perdu', 'faux_contact')),
  rappel_le date,
  -- contact
  prenom text not null,
  telephone text not null,
  email text not null,
  moment_appel text,
  -- trajet
  dep_label text, dep_cp text, dep_ville text, dep_citycode text, dep_dept text, dep_lat double precision, dep_lon double precision,
  arr_label text, arr_cp text, arr_ville text, arr_citycode text, arr_dept text, arr_lat double precision, arr_lon double precision,
  distance_km numeric,
  -- logement
  logement text, quantite text,
  etage_dep text, asc_dep text, etage_arr text, asc_arr text,
  volume numeric, volume_source text,
  options text[] not null default '{}',
  formule text,
  date_demenagement date, flexibilite text,
  -- estimation
  estimation text, est_bas numeric, est_haut numeric,
  -- origine
  page text, landing text, referrer text, gclid text,
  utm_source text, utm_medium text, utm_campaign text, utm_term text, utm_content text,
  source text check (source in ('google_ads', 'seo', 'ia', 'direct', 'autre')),
  hors_zone boolean not null default false,
  -- relances
  token uuid not null default gen_random_uuid(),   -- liens des e-mails (réponse aux relances, désinscription)
  relances_off boolean not null default false,       -- désinscription des relances
  partenaire_choisi uuid references public.partners (id) on delete set null,
  notes text
);
create index if not exists leads_created on public.leads (created_at desc);
create index if not exists leads_statut on public.leads (statut);
create unique index if not exists leads_token on public.leads (token);

-- Partenaires attribués à un lead, avec le suivi de la commission
create table if not exists public.lead_partners (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  partner_id uuid not null references public.partners (id) on delete restrict,
  created_at timestamptz not null default now(),
  envoye_at timestamptz,                         -- mise en relation envoyée
  montant_ht numeric,                            -- montant HT facturé au client par le partenaire
  commission numeric,                            -- commission due à Moveocompare
  commission_statut text not null default 'a_facturer' check (commission_statut in ('a_facturer', 'facturee', 'payee')),
  unique (lead_id, partner_id)
);

-- Historique horodaté de chaque action
create table if not exists public.events (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  lead_id uuid references public.leads (id) on delete cascade,
  partner_id uuid references public.partners (id) on delete cascade,
  application_id uuid references public.applications (id) on delete cascade,
  type text not null,
  message text not null,
  auteur text not null default 'système'
);
create index if not exists events_lead on public.events (lead_id, at desc);

-- Journal des e-mails envoyés (clé d'unicité : protection contre le double envoi)
create table if not exists public.emails (
  id uuid primary key default gen_random_uuid(),
  at timestamptz not null default now(),
  type text not null,
  destinataire text not null,
  sujet text not null,
  lead_id uuid references public.leads (id) on delete set null,
  partner_id uuid references public.partners (id) on delete set null,
  application_id uuid references public.applications (id) on delete set null,
  cle text unique,
  resend_id text,
  statut text not null default 'envoye',          -- envoye, echec, test, ou le dernier statut connu chez Resend
  erreur text
);
create index if not exists emails_at on public.emails (at desc);

-- Relances automatiques (une ligne par lead et par type : jamais deux fois)
create table if not exists public.followups (
  id uuid primary key default gen_random_uuid(),
  lead_id uuid not null references public.leads (id) on delete cascade,
  type text not null check (type in ('contact_j2', 'apres_demenagement', 'avis')),
  prevu_le timestamptz not null,
  envoye_at timestamptz,
  reponse text,
  repondu_at timestamptz,
  unique (lead_id, type)
);

-- Alertes du tableau de bord (« Pas encore contacté », etc.)
create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  type text not null,
  lead_id uuid references public.leads (id) on delete cascade,
  message text not null,
  traitee boolean not null default false
);

-- ── Avis clients ──────────────────────────────────────────────────────
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  texte text not null,
  prenom text not null,                           -- prénom + initiale
  trajet text not null,
  logement text,
  note int not null check (note between 1 and 5),
  date_avis date,
  source text,
  preuve text,                                    -- note interne, jamais affichée
  accord_publication boolean not null default false,
  ordre int not null default 100,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ── Mises à jour automatiques ─────────────────────────────────────────
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
do $$
declare t text;
begin
  foreach t in array array['settings', 'partners', 'applications', 'documents', 'leads', 'reviews'] loop
    execute format('drop trigger if exists touch on public.%I', t);
    execute format('create trigger touch before update on public.%I for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- ── RLS : tout est fermé, sauf aux admins ─────────────────────────────
do $$
declare t text;
begin
  foreach t in array array['admins', 'settings', 'partners', 'applications', 'documents', 'leads', 'lead_partners',
                           'events', 'emails', 'followups', 'alerts', 'reviews'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('alter table public.%I force row level security', t);
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
-- Un admin ne peut pas en créer un autre depuis l'interface : la table admins est en lecture seule pour eux.
drop policy if exists admin_all on public.admins;
drop policy if exists admin_read on public.admins;
create policy admin_read on public.admins for select to authenticated using (public.is_admin());
revoke insert, update, delete on public.admins from authenticated;
grant usage on sequence public.events_id_seq to authenticated;

-- Le rôle propriétaire (connexion DATABASE_URL, côté serveur) garde l'accès complet malgré « force ».
do $$
declare t text;
begin
  foreach t in array array['admins', 'settings', 'partners', 'applications', 'documents', 'leads', 'lead_partners',
                           'events', 'emails', 'followups', 'alerts', 'reviews'] loop
    execute format('drop policy if exists owner_all on public.%I', t);
    execute format('create policy owner_all on public.%I for all to postgres using (true) with check (true)', t);
  end loop;
end $$;

-- ── RGPD : suppression des leads de plus de 3 ans ─────────────────────
create or replace function public.purge_old_leads() returns int language plpgsql as $$
declare n int;
begin
  delete from public.leads where created_at < now() - interval '3 years';
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.purge_old_leads() from public, anon, authenticated;
