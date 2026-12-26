-- Moveocompare : back-office. Migration 5 : vérification obligatoire des documents avant activation.
-- À coller dans Supabase > SQL Editor > « Run ». Rejouable sans risque.
--
-- Règles appliquées par la base (pas seulement par l'interface) :
--  1. un partenaire ne peut passer « actif » que si ses 5 documents obligatoires sont marqués « vérifié »
--     et encore valables : inscription au registre des transporteurs, extrait Kbis (moins de 3 mois),
--     attestation RC professionnelle, assurance des marchandises transportées, attestation URSSAF (moins de 6 mois) ;
--  2. chaque document vérifié a une date de validité ; pour le Kbis et l'URSSAF, elle est calculée
--     à partir de la date du document (+ 3 mois, + 6 mois) ;
--  3. public.verifier_documents() (appelée chaque heure par le back-office) met en pause tout partenaire
--     actif dont un document vérifié a expiré, avec une alerte ;
--  4. les partenaires DÉJÀ actifs ne sont pas désactivés par cette migration.

-- Type de document : inscription au registre des transporteurs
alter table public.documents drop constraint if exists documents_type_check;
alter table public.documents add constraint documents_type_check
  check (type in ('registre', 'kbis', 'rc_pro', 'marchandises', 'urssaf', 'licence'));
-- L'ancienne « licence de transport » devient l'inscription au registre (même pièce), si elle n'existe pas déjà
update public.documents d set type = 'registre' where d.type = 'licence'
  and not exists (select 1 from public.documents x where x.type = 'registre'
    and (x.partner_id = d.partner_id or x.application_id = d.application_id));

alter table public.documents add column if not exists verifie boolean not null default false;
alter table public.documents add column if not exists verifie_le timestamptz;
alter table public.documents add column if not exists date_document date;

alter table public.partners add column if not exists pause_motif text;
alter table public.partners add column if not exists pause_le timestamptz;

alter table public.alerts add column if not exists partner_id uuid references public.partners (id) on delete cascade;
create index if not exists alerts_partner on public.alerts (partner_id);

-- Date du jour à Paris (la base tourne en UTC)
create or replace function public.jour_paris() returns date language sql stable as $$
  select (now() at time zone 'Europe/Paris')::date
$$;

create or replace function public.document_libelle(t text) returns text language sql immutable as $$
  select case t
    when 'registre' then 'inscription au registre des transporteurs'
    when 'kbis' then 'extrait Kbis de moins de 3 mois'
    when 'rc_pro' then 'attestation d''assurance responsabilité civile professionnelle'
    when 'marchandises' then 'assurance des marchandises transportées'
    when 'urssaf' then 'attestation URSSAF de moins de 6 mois'
    when 'licence' then 'licence de transport'
    else t end
$$;

create or replace function public.documents_obligatoires() returns text[] language sql immutable as $$
  select array['registre', 'kbis', 'rc_pro', 'marchandises', 'urssaf']
$$;

-- Documents obligatoires absents, non vérifiés ou expirés (dans l'ordre de la liste)
create or replace function public.documents_manquants(pid uuid) returns text[] language sql stable as $$
  select coalesce(array_agg(r.t order by r.o), '{}')
  from unnest(public.documents_obligatoires()) with ordinality as r(t, o)
  where not exists (select 1 from public.documents d where d.partner_id = pid and d.type = r.t
    and d.verifie and d.valide_jusqu is not null and d.valide_jusqu >= public.jour_paris())
$$;
revoke all on function public.documents_manquants(uuid) from public, anon;
grant execute on function public.documents_manquants(uuid) to authenticated;

-- Avant chaque enregistrement d'un document : validité calculée, contrôles de cohérence
create or replace function public.documents_controle() returns trigger language plpgsql as $$
declare j date := public.jour_paris();
begin
  if new.type = 'kbis' and new.date_document is not null then new.valide_jusqu := (new.date_document + interval '3 months')::date; end if;
  if new.type = 'urssaf' and new.date_document is not null then new.valide_jusqu := (new.date_document + interval '6 months')::date; end if;
  if new.verifie then
    if new.type in ('kbis', 'urssaf') and new.date_document is null then
      raise exception 'Document non vérifiable : indiquez la date du document (%).', public.document_libelle(new.type) using errcode = 'check_violation';
    end if;
    if new.date_document is not null and new.date_document > j then
      raise exception 'Document non vérifiable : la date du document est dans le futur (%).', public.document_libelle(new.type) using errcode = 'check_violation';
    end if;
    if new.valide_jusqu is null then
      raise exception 'Document non vérifiable : indiquez la date de validité (%).', public.document_libelle(new.type) using errcode = 'check_violation';
    end if;
    if (tg_op = 'INSERT' or not old.verifie) and new.valide_jusqu < j then
      raise exception 'Document non vérifiable : il est déjà expiré (%, valable jusqu''au %).', public.document_libelle(new.type), to_char(new.valide_jusqu, 'DD/MM/YYYY') using errcode = 'check_violation';
    end if;
    new.recu := true;
    new.recu_le := coalesce(new.recu_le, j);
    if tg_op = 'INSERT' or not old.verifie then new.verifie_le := now(); end if;
  else
    new.verifie_le := null;
  end if;
  new.updated_at := now();
  return new;
end $$;
drop trigger if exists documents_controle on public.documents;
create trigger documents_controle before insert or update on public.documents
  for each row execute function public.documents_controle();
-- Filet de sécurité si le déclencheur était supprimé
alter table public.documents drop constraint if exists documents_verifie_valide;
alter table public.documents add constraint documents_verifie_valide check (not verifie or valide_jusqu is not null);

-- Avant chaque activation d'un partenaire (création « actif » ou passage inactif → actif) : dossier complet exigé
create or replace function public.partners_controle_activation() returns trigger language plpgsql as $$
declare manquants text[];
begin
  if new.actif and (tg_op = 'INSERT' or not old.actif) then
    manquants := case when tg_op = 'INSERT' then public.documents_obligatoires() else public.documents_manquants(new.id) end;
    if cardinality(manquants) > 0 then
      raise exception 'Activation impossible : document(s) manquant(s), non vérifié(s) ou expiré(s) : %.',
        (select string_agg(public.document_libelle(m), ', ' order by o) from unnest(manquants) with ordinality as u(m, o))
        using errcode = 'check_violation';
    end if;
    new.pause_motif := null;
    new.pause_le := null;
  end if;
  return new;
end $$;
drop trigger if exists partners_controle_activation on public.partners;
create trigger partners_controle_activation before insert or update of actif on public.partners
  for each row execute function public.partners_controle_activation();

-- Tâche planifiée : pause des partenaires dont un document vérifié a expiré (une alerte et une entrée d'historique chacun)
create or replace function public.verifier_documents() returns int language plpgsql as $$
declare n int;
begin
  with expires as (
    select p.id, coalesce(p.nom_commercial, p.raison_sociale) as nom,
      string_agg(public.document_libelle(d.type) || ' (valable jusqu''au ' || to_char(d.valide_jusqu, 'DD/MM/YYYY') || ')', ', ' order by d.valide_jusqu) as docs
    from public.partners p join public.documents d on d.partner_id = p.id
    where p.actif and d.verifie and d.valide_jusqu < public.jour_paris() and d.type = any (public.documents_obligatoires())
    group by p.id
  ), pauses as (
    update public.partners p set actif = false, pause_motif = 'Document expiré : ' || e.docs, pause_le = now()
    from expires e where p.id = e.id returning p.id, e.nom, e.docs
  ), alertes as (
    insert into public.alerts (type, partner_id, message)
    select 'partenaire_pause', id, nom || ' mis en pause automatiquement : document expiré, ' || docs || '. Il ne reçoit plus de demandes.' from pauses
  )
  insert into public.events (partner_id, type, message, auteur)
  select id, 'statut', 'Mis en pause automatiquement : document expiré, ' || docs, 'automatique' from pauses;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.verifier_documents() from public, anon, authenticated;

-- Vérification : partenaires actifs à qui il manque au moins un document vérifié (à régulariser)
select coalesce(nom_commercial, raison_sociale) as partenaire, public.documents_manquants(id) as documents_manquants
from public.partners where actif and cardinality(public.documents_manquants(id)) > 0 order by ordre, raison_sociale;
