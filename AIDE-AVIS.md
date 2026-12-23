# Avis clients : comment les collecter et les afficher

Le site n'affiche que de vrais avis. La section « Avis » (juste après « Ce que vous évitez ») apparaît automatiquement dès que le fichier `content/data/avis.json` contient **au moins 3 avis complets**. En dessous de 3, rien ne s'affiche. Le site n'affiche ni note globale ni nombre d'avis à partir de ces avis, et n'ajoute aucune donnée structurée de note (`AggregateRating`) : sans plateforme publique, Google ne les accepterait pas. Une note publique (Google, Trustpilot) se renseigne dans `content/data/stats.json`, avec son lien.

## 1. Collecter de vrais avis

### Google Business Profile (prioritaire)

1. Créez ou revendiquez la fiche sur https://business.google.com.
2. Dans la fiche, ouvrez « Demander des avis » et copiez le lien court.
3. Envoyez ce lien aux clients **après** leur déménagement, par exemple 3 jours après la date prévue. Message possible :

   > Bonjour [prénom], votre déménagement s'est bien passé ? Si Moveocompare vous a été utile, votre avis aidera d'autres personnes à déménager sereinement : [lien]. Merci !

4. Collez ce même lien dans `content/data/avis.json`, champ `lienLaisserAvis` : le bouton « Laisser un avis » apparaîtra sous les avis.

### Trustpilot (facultatif)

1. Créez un compte entreprise gratuit sur https://business.trustpilot.com.
2. Utilisez leur lien d'invitation, ou les invitations automatiques par e-mail.

### Règles à respecter (droit de la consommation)

- Ne publiez que des avis de personnes qui ont réellement utilisé le service.
- N'écrivez jamais d'avis vous-même, ne modifiez pas le texte d'un client et ne triez pas pour ne garder que les bons avis.
- N'offrez pas de contrepartie en échange d'un avis positif.
- Gardez une trace de chaque avis (capture ou lien), au cas où l'on vous demanderait d'en prouver l'origine.
- Demandez l'accord du client pour reprendre son avis sur le site, avec son prénom et sa ville uniquement.

## 2. Ajouter un avis sur le site

Ouvrez `content/data/avis.json`. Pour chaque avis, copiez le bloc `_modele` dans la liste `avis`, puis remplissez-le :

```json
{
  "lienLaisserAvis": "https://g.page/r/VOTRE-LIEN/review",
  "avis": [
    {
      "prenom": "Prénom N.",
      "trajet": "Lyon → Paris",
      "logement": "T3",
      "note": 5,
      "date": "2027-01-15",
      "texte": "Le texte exact de l'avis, sans modification.",
      "source": "recueilli directement"
    }
  ]
}
```

- `note` : nombre entier de 1 à 5.
- `date` : format AAAA-MM-JJ.
- `source` : interne, non affiché (Google, Trustpilot, e-mail…). Gardez la preuve correspondante.
- `logement` : facultatif (Studio, T2, T3, Maison).
- Séparez les avis par une virgule. Pas de virgule après le dernier.
- Un avis sans prénom, sans texte, sans trajet ou avec une note invalide est ignoré. La date est facultative : elle s'affiche si elle est renseignée (une date mal écrite écarte l'avis). La réglementation sur les avis en ligne demande d'afficher la date de chaque avis : renseignez-la dès que possible.
- Les guillemets « » sont ajoutés par le site : ne les mettez pas dans le texte (s'ils y sont, ils ne sont pas doublés).

Vérifiez que le fichier est valide (par exemple sur https://jsonlint.com) avant de le mettre en ligne. Si le fichier est invalide, la section reste simplement masquée.

## 3. Les autres fichiers de données

- `content/data/stats.json` : vos chiffres réels (partenaires, demandes transmises, économie moyenne, note publique). Un chiffre vide est masqué ; la ligne n'apparaît qu'à partir de 2 chiffres remplis. Chaque chiffre a un champ `source` (ou `methode`) interne, jamais affiché : notez-y d'où il vient. La note n'apparaît qu'avec son nombre d'avis et le lien vers la page publique.
- `content/data/partenaires.json` : logos du bandeau « Nos déménageurs partenaires ». Passez `afficher` à `false` pour retirer un logo. N'affichez un logo qu'avec l'accord écrit de la société.
- `content/data/entreprise.json` : raison sociale, SIRET, adresse et médiateur (affichés en pied de page sur tout le site), ainsi que le bloc « Qui est derrière » de l'accueil (photo portrait 4:5, prénom, ville, trois phrases). Tant que le prénom et une phrase manquent, l'accueil affiche un texte de repli neutre avec le numéro de téléphone.
