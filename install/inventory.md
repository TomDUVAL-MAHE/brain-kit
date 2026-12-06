# L'inventaire du poste

L'inventaire est fait par `node install/scripts/doctor.mjs`, en lecture seule. Sa sortie est montrée à la personne avant toute écriture. Tu ne complètes pas l'inventaire par des commandes à toi.

Une précision : pour connaître la version d'un outil, `doctor` lance sa commande `--version`. Le script lui-même n'écrit rien, mais un outil interrogé peut créer ses propres dossiers de travail dans le dossier personnel, comme il le fait à chaque lancement.

## Ce qui est lu

| Quoi | Comment | Pourquoi |
|---|---|---|
| Système, version, processeur | informations du système | choisir la bonne fiche dans `install/os/` |
| Mémoire et espace libre | informations du système | prévenir si le poste est juste |
| Shell | variable d'environnement | savoir quel terminal la personne utilise |
| Versions de git, de Node, de l'outil d'IA, de `gh` | la commande `--version` de chaque outil | vérifier les prérequis |
| Présence d'Obsidian | existence de l'application à son emplacement habituel | préparer l'étape 5 |
| Dossiers de configuration d'IA (`.claude`, `.copilot`, `.codex`) | existence du dossier et du fichier d'instructions, jamais leur contenu | savoir quels outils sont là, et prévenir avant de toucher un fichier existant |
| Dossiers synchronisés (OneDrive, iCloud, Dropbox et autres) | noms des dossiers, jamais leur contenu | ne pas y poser le cerveau |
| Droit d'écriture dans le dossier personnel | test d'accès | vérifier qu'on pourra créer le cerveau |
| Identité git | `git config --global` (nom et adresse) | préparer le premier commit |
| Dépôts de code | présence d'un dossier `.git` dans les dossiers de code habituels (`Developer`, `dev`, `src`, `code`, `projects`, `repos`, `workspace`, `git`, `work`, `Sites`, `source/repos`), sur deux niveaux | remplir la liste des dépôts à l'étape 7 |

## Ce qui n'est jamais lu

- Les documents personnels : `Documents`, `Bureau`, `Téléchargements`, les photos, et tout dossier qui n'est pas dans la liste ci-dessus.
- Les navigateurs : historique, favoris, mots de passe, onglets.
- Les messageries et les mails.
- Le contenu des fichiers de configuration d'IA déjà présents, et le contenu des dépôts de code.
- Les trousseaux et les gestionnaires de mots de passe.

Si la personne demande d'aller lire un de ces endroits pour l'installation, refuse et explique pourquoi. Si elle veut ajouter un dépôt de code rangé ailleurs, elle te donne son chemin elle-même.

## Ce que l'inventaire devient

Rien n'est gardé de l'inventaire, sauf ce que la personne choisit d'écrire à l'étape 7 dans `system/sources.md` (ses dépôts de code, ses outils). La sortie de `doctor` n'est jamais copiée dans le cerveau.
