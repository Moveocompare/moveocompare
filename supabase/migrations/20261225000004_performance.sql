-- Moveocompare — performance du back-office (V15.3)
-- Index pour les filtres de la liste des leads (statut, source, département, dates), la recherche
-- (nom, e-mail, villes, téléphone), les fiches (e-mails, événements, relances, alertes) et le tableau de bord.
-- Rejouable sans risque (if not exists). Aucune donnée modifiée, sauf l'échelle de 3 logos (bandeau du site).

create extension if not exists pg_trgm;

-- Leads : filtres et tris
create index if not exists leads_statut_created on public.leads (statut, created_at desc);
create index if not exists leads_source_created on public.leads (source, created_at desc);
create index if not exists leads_dep_dept on public.leads (dep_dept);
create index if not exists leads_arr_dept on public.leads (arr_dept);
create index if not exists leads_rappel on public.leads (rappel_le) where statut = 'a_rappeler';
create index if not exists leads_partenaire_choisi on public.leads (partenaire_choisi) where partenaire_choisi is not null;

-- Leads : recherche « contient » (même expression que lib/admin/leads-query.ts)
create index if not exists leads_recherche on public.leads using gin ((
  coalesce(prenom, '') || ' ' || coalesce(email, '') || ' ' || coalesce(dep_ville, '') || ' ' || coalesce(arr_ville, '')
  || ' ' || coalesce(dep_label, '') || ' ' || coalesce(arr_label, '')
) gin_trgm_ops);
create index if not exists leads_recherche_tel on public.leads using gin ((
  regexp_replace(regexp_replace(coalesce(telephone, ''), '\D', '', 'g'), '^33', '0')
) gin_trgm_ops);

-- Fiches et listes
create index if not exists lead_partners_partner on public.lead_partners (partner_id, created_at desc);
create index if not exists followups_a_envoyer on public.followups (prevu_le) where envoye_at is null;
create index if not exists alerts_ouvertes on public.alerts (created_at desc) where not traitee;
create index if not exists alerts_lead on public.alerts (lead_id);
create index if not exists emails_lead on public.emails (lead_id, at desc);
create index if not exists emails_partner on public.emails (partner_id, at desc);
create index if not exists emails_application on public.emails (application_id, at desc);
create index if not exists events_partner on public.events (partner_id, at desc);
create index if not exists events_application on public.events (application_id, at desc);
create index if not exists documents_echeance on public.documents (valide_jusqu) where valide_jusqu is not null;
create index if not exists applications_statut_created on public.applications (statut, created_at desc);
create index if not exists applications_created on public.applications (created_at desc);

-- Bandeau des partenaires : même taille perçue pour tous les logos (V15.3)
update public.partners set logo_echelle = 0.85 where logo_path = 'assets/partenaires/bandeau/breviere.png' and logo_echelle = 0.7;
update public.partners set logo_echelle = 1.15 where logo_path = 'assets/partenaires/bandeau/demeco.png' and logo_echelle = 1;
update public.partners set logo_echelle = 1.05 where logo_path = 'assets/partenaires/bandeau/gentlemen.png' and logo_echelle = 1.15;

analyze public.leads;
