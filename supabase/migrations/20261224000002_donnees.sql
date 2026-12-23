-- Moveocompare : back-office. Migration 2 sur 3 : réglages par défaut, avis et partenaires existants.
-- À coller après la migration 1. Sans risque si relancé (rien n'est écrasé).

-- Réglages (modifiables dans Réglages)
insert into public.settings (key, value) values
  -- Zone desservie : départements métropolitains (Corse comprise). Une demande dont le départ ou l'arrivée
  -- sort de cette liste reçoit le badge HORS ZONE.
  ('zone', jsonb_build_object('departements', (
     select jsonb_agg(d) from (
       select lpad(g::text, 2, '0') as d from generate_series(1, 95) g where g <> 20
       union all select '2A' union all select '2B'
     ) x))),
  -- Relances : désactivées tant que vous ne les activez pas
  ('relances', '{"contact_j2": false, "apres_demenagement": false, "avis": false}'),
  ('avis_google_url', '""'),
  -- Adresse qui reçoit les notifications et les envois test
  ('email_admin', '"contact@moveocompare.fr"'),
  -- Rappel des conditions de commission (repris dans l'e-mail de mise en relation)
  ('conditions_commission', '"En acceptant cette mise en relation, vous vous engagez à reverser à Moveocompare la commission convenue sur le montant HT facturé au client, si le déménagement est conclu. Merci de nous informer du résultat."')
on conflict (key) do nothing;

-- Avis existants (repris de content/data/avis.json, texte exact ; accord de publication déjà donné)
insert into public.reviews (texte, prenom, trajet, logement, note, source, accord_publication, ordre)
select * from (values
  ('Grâce à Moveocompare, j''ai économisé 350 € sur mon déménagement Paris → Bordeaux. J''ai reçu 4 devis en moins de 24 h. Le déménageur choisi était parfait, ponctuel et professionnel !',
   'Sophie M.', 'Paris → Bordeaux', 'T3', 5, 'recueilli directement', true, 1),
  ('Service impeccable ! En tant que famille avec 3 enfants, déménager était stressant. L''équipe Moveocompare m''a guidé à chaque étape. Le déménageur sélectionné était aux petits soins avec nos affaires.',
   'Thomas D.', 'Lyon → Paris', 'Maison', 5, 'recueilli directement', true, 2),
  ('Simple, rapide et efficace. Le formulaire prend 2 minutes et les devis arrivent vite. J''ai comparé 5 offres très différentes en termes de prix et de services. Excellent rapport qualité/prix !',
   'Amina K.', 'Marseille → Nantes', 'T2', 4, 'recueilli directement', true, 3)
) v(texte, prenom, trajet, logement, note, source, accord_publication, ordre)
where not exists (select 1 from public.reviews);

-- Partenaires du bandeau (repris de content/data/partenaires.json) : actifs, logo affiché avec accord.
-- Leurs départements ne sont pas encore renseignés : aucun lead ne leur est attribué avant que vous
-- complétiez leur fiche (départements, e-mail, documents).
insert into public.partners (raison_sociale, actif, logo_path, logo_echelle, logo_accord, ordre)
select * from (values
  ('AnyVan', true, 'assets/partenaires/bandeau/anyvan.png', 1.1, true, 1),
  ('Brevière', true, 'assets/partenaires/bandeau/breviere.png', 0.7, true, 2),
  ('WeMove', true, 'assets/partenaires/bandeau/wemove.png', 1.15, true, 3),
  ('Parker', true, 'assets/partenaires/bandeau/parker.png', 0.62, true, 4),
  ('Les Gentlemen du Déménagement', true, 'assets/partenaires/bandeau/gentlemen.png', 1.15, true, 5),
  ('Demeco', true, 'assets/partenaires/bandeau/demeco.png', 1, true, 6)
) v(raison_sociale, actif, logo_path, logo_echelle, logo_accord, ordre)
where not exists (select 1 from public.partners);
