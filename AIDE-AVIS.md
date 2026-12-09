# Avis clients : comment les collecter et les afficher

Le site n'affiche que de vrais avis. La section « Avis » et les étoiles dans Google (données structurées `Review` et `AggregateRating`) apparaissent automatiquement dès que le fichier `data/avis.json` contient **au moins 3 avis complets**. La note moyenne s'affiche alors aussi dans la bande de confiance, sous le haut de page. En dessous de 3, rien ne s'affiche.

## 1. Collecter de vrais avis

### Google Business Profile (prioritaire)

1. Créez ou revendiquez la fiche sur https://business.google.com.
2. Dans la fiche, ouvrez « Demander des avis » et copiez le lien court.
3. Envoyez ce lien aux clients **après** leur déménagement, par exemple 3 jours après la date prévue. Message possible :

   > Bonjour [prénom], votre déménagement s'est bien passé ? Si Moveocompare vous a été utile, votre avis aidera d'autres personnes à déménager sereinement : [lien]. Merci !

4. Collez ce même lien dans `data/avis.json`, champ `lienLaisserAvis` : le bouton « Laisser un avis » apparaîtra sous les avis.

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

Ouvrez `data/avis.json`. Pour chaque avis, copiez le bloc `_modele` dans la liste `avis`, puis remplissez-le :

```json
{
  "lienLaisserAvis": "https://g.page/r/VOTRE-LIEN/review",
  "avis": [
    {
      "prenom": "Prénom du client",
      "ville": "Sa ville",
      "note": 5,
      "texte": "Le texte exact de l'avis, sans modification.",
      "date": "2027-01-15",
      "source": "Google"
    }
  ]
}
```

- `note` : nombre entier de 1 à 5.
- `date` : format AAAA-MM-JJ.
- `source` : Google, Trustpilot, ou « e-mail » si l'avis vous a été envoyé directement.
- Séparez les avis par une virgule. Pas de virgule après le dernier.
- Un avis sans prénom, sans texte ou avec une note invalide est ignoré.

Vérifiez que le fichier est valide (par exemple sur https://jsonlint.com) avant de le mettre en ligne. Si le fichier est invalide, la section reste simplement masquée.

## 3. Les autres fichiers de données

- `data/stats.json` : vos chiffres réels (demandes transmises, partenaires…). Un chiffre vide est masqué ; le bandeau n'apparaît qu'à partir de 2 chiffres remplis. N'y mettez que des chiffres que vous pouvez justifier.
- `data/partenaires.json` : logos du bandeau « Nos déménageurs partenaires ». Passez `afficher` à `false` pour retirer un logo. N'affichez un logo qu'avec l'accord écrit de la société.
- `data/entreprise.json` : raison sociale, SIRET, adresse et médiateur (affichés en pied de page sur tout le site), ainsi que le bloc « Qui est derrière » de l'accueil (photo portrait 4:5, prénom, ville, trois phrases). Tant que le prénom et une phrase manquent, l'accueil affiche un texte de repli neutre avec le numéro de téléphone.
