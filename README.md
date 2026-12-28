# Suivi Noz Vinted

Appli de suivi des articles achetés chez Noz et revendus sur Vinted. Page web installable sur le téléphone (Xiaomi 13T Pro, Android), données dans un Google Sheet du compte perso d'Aurélien. Projet : `jarvis-starter-kit/context/projet-noz-vinted/README.md`.

## Fichiers
- `index.html`, `app.js` : l'appli (5 écrans : Accueil, Articles, Stratégie, Ajout, Fiche article ; page « Par marque » retirée en version 10).
- `sw.js` : fait marcher l'appli sans réseau. Changer `CACHE` à chaque version publiée.
- `apps-script/Code.gs` : programme du Google Sheet (onglets « Articles » et « Journal », jamais effacés).
- `tests/` : `node tests/test-script.js` (47 vérifications du programme du Sheet) ; `node tests/serveur-test.js 8777` (aperçu avec articles fictifs, http://localhost:8777/?k=cle-essai, config « suivi-vinted » du launch.json du Jarvis).

## Parcours d'un article
À poster (ajout chez Noz) → En ligne (marque + prix demandé) → À envoyer (prix vendu + frais) → Envoyé → Terminé (argent reçu). Bouton « Revenir » pour corriger une étape. « Supprimer » = statut « Supprimé » dans le Sheet, rien n'est effacé.
Plus-value = prix vendu − prix payé − frais. Multiple = prix vendu ÷ prix payé. Alerte si en ligne depuis plus de 30 jours.

## Deux côtés séparés (version 10, préparée le 26/12/2026)
« Achat-revente Noz » (vert) et « Placard » (violet, vêtements qu'on avait déjà). Listes, compteurs, totaux et graphique ne portent que sur le côté choisi (`duCote()`), retenu d'une ouverture à l'autre (`sv-cote`). Règle : prix payé = 0 → placard, sinon Noz (case vide = Noz). Aucune colonne ajoutée, programme du Sheet inchangé. L'ajout au placard ne demande pas de prix payé ; pour changer un article de côté, « Modifier » puis le prix payé. Placard : pas de multiple, d'argent immobilisé ni de page Stratégie. Barre du bas identique des deux côtés (Accueil, Ajouter au centre, Articles) ; la Stratégie s'ouvre par un bouton en bas de l'accueil Noz.

## Photos (version 2, préparée le 15/12/2026)
Une photo par article, prise à l'ajout chez Noz ou depuis la fiche (« Ajouter une photo », « Changer »). Le téléphone la réduit (1000 px, plus une vignette de 160 px), la garde dans sa mémoire (IndexedDB, base « suivi-vinted ») et l'envoie dès que ça capte : le script la range dans le dossier Drive privé « Suivi Noz Vinted - photos » et la colonne « Photo » du Sheet donne son lien. Si le téléphone perd ses photos, l'appli les redemande au Drive (seulement les fichiers de ce dossier). Rien n'est jamais effacé du Drive, même en changeant de photo.
Le programme du Sheet n'est plus limité au seul Sheet (« @OnlyCurrentDoc » retiré) : il a besoin du Drive pour les photos.

## Annonce (version 3, en ligne depuis le 16/12/2026 : CACHE suivi-vinted-4, programme du Sheet « suivi-vinted 3 », déploiement version 3)
Fiche d'un article « À poster » : bloc « À remplir par toi » (Mesures en 4 cases épaules, aisselles, longueur, manche, gardées dans une seule colonne au format « aisselles 50, longueur 68 » ; Composition ; Défauts ; saisis sur le téléphone, depuis la fiche ou dans la ligne repliée « + Mesures, composition, défauts » de l'écran d'ajout) et bloc « Annonce Vinted » (titre, description, catégorie, état, couleur, matière, colis, prix plancher), écrit depuis le PC par l'action `annonce` du programme du Sheet. Bouton Copier seulement pour ce qui se tape dans Vinted (titre, description, marque, prix) ; le reste est « à choisir ». Colonnes « pc » : jamais écrasées par un envoi du téléphone. L'action `annonce` peut aussi changer nom, marque et prix visé (= prix affiché) et avance le repère. Badge « Annonce prête » dans la liste.
Les nouvelles colonnes s'ajoutent seules au bout de l'onglet Articles au premier envoi (pas besoin de relancer installer, qui afficherait la clé). Programme recollé le 16/12 par Claude dans le navigateur intégré : modifications appliquées au code en place via l'éditeur de la page, contrôle par empreinte SHA-256 identique au fichier local avant de remplacer.
Programme du PC (16/12/2026) : `outils/annonce-vinted.js` (liste, article, photo, annonce, infos : mesures, composition et défauts écrits comme le téléphone), utilisé par la commande `/annonce-vinted` du Jarvis. Clé lue dans un fichier du PC hors du dépôt ( clé seule ou lien d'installation entier), jamais affichée. Refuse un champ inconnu ou un article qui n'est plus « À poster », relit le Sheet après envoi. Essai sans toucher aux vraies données : `SUIVI_VINTED_URL=http://localhost:8777/exec` avec le serveur de test et un fichier de clé contenant `cle-essai`.

## Messages à copier (version 11, en ligne depuis le 26/12/2026)
Fiche d’un article en ligne : bloc repliable « Messages à copier » (nouveau favori, offre au favori à -12 %, contre-offre au plancher, « ton dernier prix ? » au plancher ; le message de lot est sur la page Stratégie), avec une case Prénom oubliée dès qu’on quitte la fiche. Fiche « À envoyer » : message de remerciement, ouvert d’office. Textes construits depuis l’annonce, la composition, les mesures et les défauts (messagesDe dans app.js). « node outils/annonce-vinted.js tout » lit tous les articles sans rien changer.

## Titre et description au placard (version 12, en ligne depuis le 28/12/2026)
Fiche d’un article du placard : « Coller titre et description » (ou « Modifier le titre et la description »), puis bouton Copier sur chacun. Un envoi ordinaire n’écrit pas les colonnes « pc » : le téléphone passe par l’action « annonce », déjà dans le programme du Sheet (rien à recoller). Sans réseau, le texte attend dans la file.

## Textes qui ont vendu (version 13, 28/12/2026)
Contre-offre : texte utilisé pour le Paul et l’Ellsworth (2 ventes sur 2). Offre au favori : texte des 3 ventes, avec un détail de la pièce pris dans les puces de l’annonce. `annArgument` n’entre plus dans la contre-offre. Ne changer ces deux textes qu’après un bilan écrit dans `jarvis-starter-kit/context/projet-noz-vinted/bilan-messages.md`.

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
