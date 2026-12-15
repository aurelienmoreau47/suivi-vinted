# Suivi Noz Vinted

Appli de suivi des articles achetés chez Noz et revendus sur Vinted. Page web installable sur le téléphone (Xiaomi 13T Pro, Android), données dans un Google Sheet du compte perso d'Aurélien. Projet : `jarvis-starter-kit/context/projet-noz-vinted/README.md`.

## Fichiers
- `index.html`, `app.js` : l'appli (5 écrans : Accueil, Ajout chez Noz, Articles, Fiche article, Par marque).
- `sw.js` : fait marcher l'appli sans réseau. Changer `CACHE` à chaque version publiée.
- `apps-script/Code.gs` : programme du Google Sheet (onglets « Articles » et « Journal », jamais effacés).
- `tests/` : `node tests/test-script.js` (26 vérifications du programme du Sheet) ; `node tests/serveur-test.js 8777` (aperçu avec articles fictifs, http://localhost:8777/?k=cle-essai, config « suivi-vinted » du launch.json du Jarvis).

## Parcours d'un article
À poster (ajout chez Noz) → En ligne (marque + prix demandé) → À envoyer (prix vendu + frais) → Envoyé → Terminé (argent reçu). Bouton « Revenir » pour corriger une étape. « Supprimer » = statut « Supprimé » dans le Sheet, rien n'est effacé.
Plus-value = prix vendu − prix payé − frais. Multiple = prix vendu ÷ prix payé. Alerte si en ligne depuis plus de 30 jours.

## Photos (version 2, préparée le 15/12/2026)
Une photo par article, prise à l'ajout chez Noz ou depuis la fiche (« Ajouter une photo », « Changer »). Le téléphone la réduit (1000 px, plus une vignette de 160 px), la garde dans sa mémoire (IndexedDB, base « suivi-vinted ») et l'envoie dès que ça capte : le script la range dans le dossier Drive privé « Suivi Noz Vinted - photos » et la colonne « Photo » du Sheet donne son lien. Si le téléphone perd ses photos, l'appli les redemande au Drive (seulement les fichiers de ce dossier). Rien n'est jamais effacé du Drive, même en changeant de photo.
Le programme du Sheet n'est plus limité au seul Sheet (« @OnlyCurrentDoc » retiré) : il a besoin du Drive pour les photos.

## En ligne depuis le 15/12/2026
https://aurelienmoreau47.github.io/suivi-vinted/ (dépôt public aurelienmoreau47/suivi-vinted, GitHub Pages sur main). Sheet « Suivi Noz Vinted » du compte perso, programme « Suivi Noz Vinted », déploiement « Reception articles v1 » (adresse /exec dans app.js). Le lien d'installation avec la clé n'est que dans le journal Apps Script (afficherLien) et chez Aurélien.
Mise à jour du site : modifier, changer CACHE dans sw.js, commit, git push (le compte perso est enregistré sur le PC).

## Étapes suivies pour la mise en ligne
1. Aurélien crée un Google Sheet vide « Suivi Noz Vinted » dans son compte perso, puis Extensions > Apps Script, renomme le projet « Suivi Noz Vinted ».
2. Coller `apps-script/Code.gs`, enregistrer. Vérifier le fuseau (Paramètres du projet : Europe/Paris).
3. Lancer `installer` (autoriser), le journal affiche le lien d'installation avec la clé. La clé ne va jamais dans le chat ni dans le dépôt.
4. Déployer > Nouveau déploiement > Application web, exécuter en tant que « Moi », accès « Tout le monde ». Coller l'adresse /exec dans `URL_SCRIPT_EN_LIGNE` (app.js).
5. Dépôt public `aurelienmoreau47/suivi-vinted` (créé par Aurélien), GitHub Pages sur la branche principale. Adresse : https://aurelienmoreau47.github.io/suivi-vinted/
6. Sur le téléphone : ouvrir le lien d'installation dans Chrome, puis menu ⋮ > Ajouter à l'écran d'accueil.

Mise à jour du programme du Sheet : coller le nouveau Code.gs, enregistrer, lancer `installer` une fois (autorise le Drive, ajoute la colonne « Photo » au bout de l'onglet Articles, garde la même clé), puis Déployer > Gérer les déploiements > crayon > Nouvelle version.
Tant que le programme n'est pas à jour, les photos restent en attente dans le téléphone (« photo à envoyer »), rien ne se perd.
