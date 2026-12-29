<!--
DOCUMENT INFORMATION
Document Name: SPECIFICATIONS_GLOBAL_FR.md
Author: Bruno DELNOZ / @NoXoZ.be
Email: bruno.delnoz@protonmail.com
Version: v7.0.8
Date / Time: 2026-12-29 03:09 +0100
Project: ChatGPT Export
Short description: Traduction française fidèle des spécifications globales.
-->

# Spécifications globales

## 1. Objectif et périmètre

1.1. Exporter localement les conversations ChatGPT courantes, les projets complets et les chats découverts du compte dans des archives ZIP Markdown lisibles.
1.2. Chromium est la plateforme de référence ; Chrome et Brave sont les cibles de compatibilité.

## 2. Architecture et entrées

2.1. Manifest V3 charge la configuration et le JavaScript de Generic UI avant le script hôte, puis les CSS générique et hôte.
2.2. Le content script gère la collecte, la création Markdown, l’inventaire des fichiers, l’assemblage ZIP et l’état UI. Le service worker background coordonne navigation, téléchargements et traitements par lots. Le document offscreen gère les transferts ZIP volumineux.
2.3. Les entrées sont les réponses ChatGPT authentifiées (page/API), les options utilisateur et le dossier cible facultatif. Aucun backend NoXoZ distinct.
2.4. `ui/` contient les modules, la documentation et le ZIP source immuables de Generic UI v7.0.3. `GENERIC_UI_SPECIFICATIONS.md` à la racine définit le contrat UI.

## 3. Exigences fonctionnelles

3.1. Chat courant FULL, START et END ; START/END utilisent la limite de messages. FULL PROJECT et ALL FULL CHAT traitent des chats entiers par lots séquentiels avec `#inZip`.
3.2. Markdown par chat, lots ZIP multichats indexés, fichiers Upload et Download facultatifs. Préserver la validation des contenus et signaler les téléchargements indisponibles.
3.3. Presse-papiers activé par défaut pour FULL chat courant uniquement ; copie exacte du Markdown généré après initiation réussie de la sauvegarde ; erreur de copie indépendante.
3.4. L’identité de projet utilise son identifiant immuable ; le nom réel reste obligatoire et les projets étrangers sont rejetés.
3.5. Quatre niveaux UI : BUTTON, MINI, MAXI USER, MAXI DEV. Persistance indépendante de la géométrie ; panneaux déplaçables, MINI et MAXI redimensionnables, séparateur Developer persistant, VIS et restauration des lots. Préserver STOP, les contrôles de logs, le choix du dossier et Reload X.
3.6. Collecter les références API structurées et les liens sandbox Markdown explicites des messages assistant visibles ; exclure exemples de code et chemins nus ; conserver les identifiants source.

## 4. Exigences non fonctionnelles et sécurité

4.1. Traitement local, aucune télémétrie, aucune nouvelle permission sans accord. Utiliser les endpoints ChatGPT authentifiés selon le besoin. Ne pas fabriquer les octets indisponibles.
4.2. Préserver les comportements et la documentation historique ; synchroniser version visible et manifest. Generic UI demeure immuable. Aucune écriture Git distante.
4.3. Les entrées, sorties, dossiers et contrôles sont définis dans README, INSTALL et les spécifications Generic UI ; l’extension ne fournit pas de CLI.

## 5. Acceptation et limites

5.1. Vérifier les ressources du manifest, la syntaxe, l’intégrité ZIP, la parité UI et les modifications source avec la référence. Tester les fonctions dans le navigateur pris en charge lorsque disponible ; distinguer contrôles statiques, simulations et tests authentifiés réels.
5.2. Les modifications ciblées figurent dans SPECIFICATIONS.md. Les nouvelles fonctionnalités et comportements serveur non autorisés sont hors périmètre.
5.3. Baseline vérifiée : code v7.0.4 fourni et correspondance exacte des modules UI ; la résolution des anciens échecs de téléchargement authentifié n’est pas démontrée.

## Historique

- v7.0.5 — 2026-12-02 17:12 +0100 — spécification globale initiale fondée sur le source v7.0.4 fourni et la documentation existante.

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
