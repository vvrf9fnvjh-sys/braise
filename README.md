# Braise — casino fictif

31 jeux. On joue en Braises, une monnaie de jeu sans valeur réelle. Frontend en HTML/CSS/JavaScript, serveur en PHP + SQLite.

## Prérequis

PHP 8.1 ou plus, avec les extensions `pdo_sqlite`, `mbstring` et `gd` (photos de profil).

## Lancer sur votre ordinateur

    cd braise
    php -S 0.0.0.0:8000 router.php

Ouvrez http://localhost:8000. Depuis un téléphone sur le même Wi-Fi : http://ADRESSE-IP-DE-L-ORDINATEUR:8000.
Gardez bien `router.php` dans la commande : il empêche de télécharger la base de données.

Si PHP n'est pas installé : XAMPP (Windows), `brew install php` (Mac), `sudo apt install php php-sqlite3 php-gd php-mbstring` (Linux).

## Mettre en ligne (pour un vrai classement mondial)

Le classement est « mondial » entre les joueurs du même serveur : il faut l'héberger pour que d'autres s'inscrivent.

- Envoyez le dossier sur un hébergement PHP (Apache). Les fichiers `.htaccess` protègent `data/`, `lib/` et `tests/`.
- `data/` et `uploads/` doivent être accessibles en écriture.
- Utilisez HTTPS : sans lui, les mots de passe circulent en clair et les notifications du navigateur sont bloquées.
- Sous Nginx, les `.htaccess` sont ignorés : interdisez vous-même `/data/`, `/lib/`, `/tests/` et l'exécution de PHP dans `/uploads/`.
- Après l'envoi, vérifiez que `https://votre-site/data/braise.sqlite` répond bien « accès refusé ».

## Lien et icône sur le téléphone (gratuit, avec alwaysdata)

1. Créez un compte sur https://www.alwaysdata.com (offre gratuite « Public Cloud 100 Mo »). Le nom du compte donne l'adresse : `nom.alwaysdata.net`.
2. Dans l'administration : Accès distant > FTP (ou SSH), définissez un mot de passe.
3. Envoyez le CONTENU de `braise-en-ligne.zip` (décompressé) dans le dossier `www/`, avec FileZilla par exemple.
   Les fichiers `.htaccess` sont cachés : activez l'affichage des fichiers cachés et vérifiez qu'ils sont bien envoyés.
4. Dans Web > Sites, vérifiez que le site est de type PHP (8.1 ou plus) avec `www/` comme racine, et forcez HTTPS.
5. Vérifiez que `https://nom.alwaysdata.net/data/braise.sqlite` répond « accès refusé » après avoir créé un compte dans le jeu.
6. Ouvrez le lien sur le téléphone puis « Installer sur mon téléphone ».

## Images des jeux (facultatif)

Voir `PROMPTS.md`. Déposez les images dans `assets/img/games/` avec le nom indiqué : elles remplacent les icônes.

## Réinitialiser

Arrêtez le serveur et supprimez `data/braise.sqlite*`.

## Réglages

- `lib/core.php` : solde de départ, mises minimale et maximale, gain maximal.
- `api.php`, fonction `daily_amount` : montants du bonus quotidien.
- `lib/games.php` : règles et multiplicateurs.

## Tests

    php tests/rtp.php        # retour au joueur de chaque jeu
    php tests/vp.php         # vidéo poker

## Mise à jour en ligne

Recoller la commande dans la console de l’hébergeur. La base est mise à jour au premier chargement ; comptes, soldes et messages sont conservés.
