<!--
DOCUMENT INFORMATION
Document Name: SPECIFICATIONS_FR.md
Author: Bruno DELNOZ / @NoXoZ.be
Email: bruno.delnoz@protonmail.com
Version: v7.0.8
Date / Time: 2026-12-29 03:09 +0100
Project: ChatGPT Export
Short description: Traduction française de la spécification ciblée.
-->

# ChatGPT Export — Spécifications

**Version :** 7.0.8
**Développeur :** @NoXoZ.be

Ce document décrit les comportements du projet. Le contrat d’affichage réutilisable est défini dans `GENERIC_UI_SPECIFICATIONS.md`.

## Exigences d’intégration UI

- L’interface générique ne doit pas modifier la logique métier des exports de chats/projets.
- Niveaux BUTTON, MINI, MAXI USER et MAXI DEV ; `<` et `>` naviguent d’un niveau.
- Position initiale de chaque niveau : bas gauche. MINI est le premier mode d’ouverture via la barre d’outils ; les clics suivants restaurent le dernier mode et sa géométrie.
- Les nouveaux onglets et actualisations ordinaires masquent l’UI sauf restauration d’un panneau visible par Always Visible ou lot actif.
- Position indépendante par niveau ; dimensions indépendantes pour MINI et les deux MAXI.
- `Reload X` est l’action de rechargement renommée, pas une réinitialisation ; elle restaure niveau, position et dimensions.
- Tous les modes sont déplaçables ; MINI et les deux MAXI sont redimensionnables.
- Export, fichiers, projet, compte et génération Markdown restent hors du module générique.

### p29 — Redimensionnement sans restriction d’usage

MINI, MAXI USER et MAXI DEV sont redimensionnables dans les deux dimensions ; minimum technique de 24 × 24 px. L’utilisabilité du contenu ne doit pas empêcher la réduction. BUTTON reste fixe ; persistance par mode inchangée.

### p31 — Copie Markdown du chat FULL courant

- `Copy MD to Clipboard` activé par défaut même après mise à niveau sans préférence ; choix persistant.
- Toggle seulement pour FULL courant dans MINI, MAXI USER et MAXI DEV.
- Terminer la sauvegarde ZIP puis copier exactement la chaîne Markdown du constructeur ZIP, sans troncature ni régénération ; EXP compact respecte ce choix.
- OFF, START, END, Full Project, ALL Full Chat, Project Sources, sauvegardes annulées ou échouées ne déclenchent pas la copie.
- Signaler séparément l’échec du presse-papiers sans annuler le ZIP ni considérer l’export échoué ; le mode téléchargement conserve sa sémantique d’initiation.
- Aucun changement d’identité projet, découverte, format Markdown, ZIP ou UI générique.

### v7.0.1 — Correspondance d’identité projet

- Comparer les chemins par l’identifiant `g-p-` de 32 caractères hexadécimaux, indépendamment du slug ou suffixe `/project` ; préserver routes historiques et URL originales.
- Appliquer à la découverte DOM du nom, aux liens de chats, à la racine de portée et au comptage des projets étrangers ; ces derniers ne peuvent satisfaire les contrôles de nom ou portée.
- Conserver nom réel DOM obligatoire, sélecteurs, garde `NOT_IN_PROJECT`, export, pièces jointes, presse-papiers et UI.
- Version 7.0.1 sans suffixe patch.

### v7.0.3 — Standard Generic UI

- VIS / Always Visible remplace AV ; préférence et restauration des lots inchangées. MINI et les deux MAXI : toggle pastel arrondi compact en haut à droite ; BUTTON conserve le toggle compact.
- La barre d’outils ouvre mode et géométrie mémorisés ; MINI possède huit poignées ; MAXI DEV possède séparateur persistant déplaçable, défilements User/Developer indépendants et markup commun titre, support et Target Folder.
- ZIP source, modules, spécification consolidée et README d’intégration dans `ui/`. Même ZIP distribué séparément, immuable sauf nouvelle version autorisée explicitement.
- FULL PROJECT et ALL FULL CHAT conservent progression et Stop ; annulation coopérative ; identité projet, API, Markdown, presse-papiers, récupération de fichiers, format ZIP et permissions inchangés.

### v7.0.4 — Downloaded Files

- Collecter les liens Markdown sandbox explicites dans les messages assistant visibles en plus des références API structurées ; conserver identifiants chat, projet et message.
- Exclure code clôturé, inline, indenté et chemins nus ; éviter les références structurées en doublon pour le même message et chemin sandbox.
- Collecteur partagé FULL CHAT, FULL PROJECT et ALL FULL CHAT. Validation des contenus, uploads, permissions et Generic UI v7.0.3 inchangés.
- Récupération dépendante du backend ChatGPT authentifié ; ne pas fabriquer de contenu indisponible.

## v7.0.5 — Périmètre et acceptation

1. Objectif : synchroniser livraison et documentation avec Generic UI fourni et conventions courantes du projet.
2. Entrées : package complet v7.0.4 et ZIP Generic UI v7.0.3 fourni.
3. Sortie : ZIP complet versionné et ZIP runtime interne actualisé ; ZIP Generic UI autonome identique octet par octet.
4. Interface : Chromium de référence ; Brave et Chrome cibles de compatibilité. Préserver contrôles hôte, préférences, modes et fichiers.
5. Contraintes : aucune nouvelle permission, endpoint backend, écriture Git, logique export ou modification Generic UI. Préserver documentation historique et ressources du dépôt.
6. Acceptation : comparer le source runtime hors métadonnées de release, vérifier fichiers UI et contenu des deux ZIP, références manifest et syntaxe JavaScript ; signaler les tests non exécutés.
7. Hors périmètre : nouvelles fonctions métier, récupération serveur et validation authentifiée réelle.

## Historique

- v7.0.5 — 2026-12-02 17:12 +0100 — packaging/documentation et identification de release. Les exigences précédentes restent applicables.

## v7.0.6 — Intégration MAXI DEV

1. Initialiser le ratio hôte absent ou invalide à 0,55 (User 55 %, Developer 45 %).
2. Conserver les ratios valides enregistrés. Le séparateur, son glissement et les panneaux défilants restent fournis par Generic UI v7.0.3, inchangé octet par octet.
3. Autoriser le retour à la ligne du titre MAXI pour afficher la version.
4. Critères : deux panneaux utilisables à l’ouverture, glissement et persistance, absence de séparateur hors MAXI DEV, parité du moteur d’export et des permissions, intégrité ZIP.

Historique : v7.0.6 — 2026-12-02 17:25 +0100 — correction ciblée de l’intégration.


## v7.0.7 — Export complet depuis les épingles / récents

1. Conserver l'identifiant immuable du projet, indépendamment du slug.
2. Si son lien de navigation est absent, récupérer le nom réel via les métadonnées authentifiées du projet et énumérer ses chats via la liste paginée propre à cet identifiant.
3. Refuser les réponses incomplètes ou non concordantes ; préserver la découverte DOM normale et le Generic UI v7.0.3.

Historique : v7.0.7 — 2026-12-29 00:31 +0100 — correction ciblée Full Project.


## v7.0.8 — Exports de fichiers indépendants

1. Quatre boutons immédiats : fichiers téléversés ou proposés en téléchargement, pour le chat ou le projet courant, dans MINI et MAXI USER/DEV.
2. Le projet est énuméré par son identifiant et son API paginée ; chaque chat est lu via les métadonnées authentifiées, sans navigation ni export de transcript Markdown. Les sources propres au projet restent distinctes.
3. Un ZIP par opération, dossier par chat dans un projet, conservation des homonymes et des fichiers originaux, même Markdown. Aucun document conversationnel généré, aucun changement de préférences.
4. Respecter le mode de destination existant ; progression, annulation et indication explicite des échecs/ZIP partiels.
5. Préserver les interfaces existantes, les permissions et Generic UI v7.0.3.

Historique : v7.0.8 — 2026-12-29 03:09 +0100 — quatre actions indépendantes.
