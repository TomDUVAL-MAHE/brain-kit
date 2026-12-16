# brain-kit

Un second cerveau à installer sur ton poste : un dossier de notes et de règles en Markdown (des fichiers texte simples), que ton assistant d'IA lit pour savoir qui tu es, sur quoi tu travailles et comment tu veux qu'il t'aide.

Le kit contient deux choses : le gabarit du cerveau, et un agent d'installation (un assistant d'IA chargé de cette seule tâche) qui mène la discussion avec toi, étape par étape, jusqu'à un cerveau qui marche. Une fois installé, le cerveau est à toi et se suffit à lui-même : tu retires le kit.

Le kit marche sous Windows, macOS et Linux, pour trois métiers : développeur, designer, produit.

## Ce qu'il te faut

- **Claude Code**, l'assistant d'IA qui mène l'installation. Il s'ouvre dans l'application Claude (onglet Code) ou dans un terminal, la fenêtre où l'on tape des commandes (sous Windows, c'est PowerShell). Sous Windows, suis [Windows, pas à pas](#windows-pas-à-pas).
- **git**, un logiciel qui garde l'historique de tes notes sur ton poste. Un dossier dont git garde l'historique s'appelle un dépôt. Pas besoin de compte GitHub, le site où l'on publie des dépôts en ligne : publier ton cerveau sur un dépôt en ligne est facultatif.
- **Node 20 ou plus**, le programme qui fait tourner les scripts du kit, ses petits programmes.

S'il manque git ou Node, l'agent te guide.

L'installation est essayée avec Claude Code. Pour GitHub Copilot et Codex, le kit pose les fichiers qu'ils lisent (règles et skills), sans les essayer. Un skill est un savoir-faire que l'assistant applique à la demande.

Dans une entreprise, le kit demande une licence commerciale : voir [Licence](#licence).

## Installer

### Windows, pas à pas

**Tu ne codes pas (design, produit) ?** Tu n'as pas besoin de PowerShell. Installe l'application Claude (https://code.claude.com/docs/en/desktop), télécharge le kit et décompresse-le comme dit dans « Le kit » plus bas (points 1 et 2), ouvre son dossier dans l'onglet Code de l'application, puis passe à [Lancer l'installation](#lancer-linstallation). L'agent lance les commandes lui-même et t'aide à installer Node et git s'ils manquent.

La marche à suivre complète en ligne de commande, testée sur un poste Windows sans droits d'administrateur. Chaque commande se colle dans Windows PowerShell, puis se valide avec Entrée.

#### 1. Claude Code en ligne de commande

À faire en premier, même si l'application Claude Desktop est déjà là : elle n'installe pas la commande `claude` du terminal. Sur un poste sans droits d'administrateur, son installeur refuse une fonctionnalité qui demande ces droits et continue sans.

1. Ouvre **Windows PowerShell** depuis le menu Démarrer. Pas la version « (x86) ». Pas besoin de l'ouvrir en administrateur.
2. Colle cette commande :

   ```powershell
   irm https://claude.ai/install.ps1 | iex
   ```

3. Ferme toutes les fenêtres PowerShell, rouvres-en une, puis tape :

   ```powershell
   claude --version
   ```

   Tu dois voir un numéro, par exemple `2.1.347 (Claude Code)`.
4. Si PowerShell répond « Le terme « claude » n'est pas reconnu comme nom d'applet de commande », c'est que l'installeur n'a pas ajouté Claude au `PATH`, la liste des dossiers où Windows cherche les commandes que tu tapes. Colle ces deux lignes :

   ```powershell
   $currentPath = [Environment]::GetEnvironmentVariable('PATH', 'User')
   [Environment]::SetEnvironmentVariable('PATH', "$currentPath;$env:USERPROFILE\.local\bin", 'User')
   ```

   Ferme toutes les fenêtres PowerShell, rouvres-en une, et refais `claude --version`.

#### 2. Node 20 ou plus

1. Vérifie :

   ```powershell
   node --version
   ```

   Si tu vois `v20` ou plus, passe à [Git](#3-git).
2. S'il manque et que tu as les droits d'administrateur : lance l'installeur de https://nodejs.org/en/download.
3. S'il manque et que tu n'as pas les droits : sur la même page, choisis Windows, x64, puis **Standalone Binary (.zip)** en version LTS. Laisse le fichier dans Téléchargements et colle :

   ```powershell
   Expand-Archive "$env:USERPROFILE\Downloads\node-v*-win-x64.zip" -DestinationPath "$env:USERPROFILE\nodejs"
   $nodeDir = (Get-ChildItem "$env:USERPROFILE\nodejs" -Directory)[0].FullName
   $currentPath = [Environment]::GetEnvironmentVariable('PATH', 'User')
   [Environment]::SetEnvironmentVariable('PATH', "$currentPath;$nodeDir", 'User')
   ```

4. Ouvre un nouveau PowerShell et refais `node --version`.

#### 3. Git

1. Vérifie :

   ```powershell
   git --version
   ```

   Si tu vois un numéro, passe à [la suite](#4-le-kit).
2. S'il manque et que tu as les droits d'administrateur : lance l'installeur de https://git-scm.com/install/windows.
3. S'il manque et que tu n'as pas les droits : sur la même page, prends l'édition **Portable** 64 bits (`PortableGit-…-64-bit.7z.exe`). Lance-la et extrais-la dans `%LOCALAPPDATA%\Programs\Git`, c'est-à-dire `C:\Users\<toi>\AppData\Local\Programs\Git`. Puis colle :

   ```powershell
   $currentPath = [Environment]::GetEnvironmentVariable('PATH', 'User')
   [Environment]::SetEnvironmentVariable('PATH', "$currentPath;$env:LOCALAPPDATA\Programs\Git\cmd", 'User')
   ```

4. Ouvre un nouveau PowerShell et refais `git --version`. Tu dois voir un numéro, par exemple `git version 2.56.1.windows.2`.

#### 4. Le kit

1. Sur la page du dépôt, clique sur **Code**, puis **Download ZIP**.
2. Décompresse le ZIP dans ton dossier personnel, `C:\Users\<toi>\`. Pas dans OneDrive, pas sur le Bureau. Tu obtiens le dossier `brain-kit-main`.
3. Ouvre un nouveau PowerShell et colle :

   ```powershell
   cd "$env:USERPROFILE\brain-kit-main"
   claude
   ```

4. Passe à [Lancer l'installation](#lancer-linstallation).

### macOS et Linux

1. Télécharge le kit comme sous Windows ([Le kit](#4-le-kit), étape 1), et décompresse-le où tu veux.
2. Ouvre le dossier décompressé dans l'application Claude (onglet Code) ou dans Claude Code.
3. Passe à [Lancer l'installation](#lancer-linstallation).

### Lancer l'installation

1. Tape : **installe mon second cerveau**
2. Suis l'installation jusqu'à la fin. La partie suivante dit ce qui t'attend.

## Pendant l'installation

L'installation est une conversation guidée en treize étapes, que tu peux arrêter et reprendre à tout moment, comme dans l'exemple ci-dessous. L'agent te montre ce qu'il va lire ou écrire avant de le faire, et c'est toi qui dis oui : tu peux refuser les écritures qui touchent à ton compte.

> **Toi** : Installe mon second cerveau.
>
> **Agent** : Étape 1 sur 13, l'accueil. On va passer par treize étapes, de l'inventaire de ton poste jusqu'aux tests. À l'étape 2, je lis seulement ce que décrit `install/inventory.md`, jamais tes documents ni tes messageries. Tu fais quoi comme métier : développement, design, produit ?
>
> **Toi** : Produit. On peut commencer.
>
> **Agent** : Alors je lance les commandes moi-même et je te dis ce qu'elles donnent, en mots simples.
>
> **Agent** : Étape 2 sur 13, l'inventaire du poste. Je lance `doctor`, qui lit ton poste sans rien écrire. […] Le poste est prêt : Node, git et Claude Code sont là. Étape 3 sur 13 : tu m'as dit produit, je garde ce métier ?
>
> **Toi** : Oui. Mais je dois filer, on reprend demain ?
>
> **Agent** : Pas de souci, ton choix est noté. Demain, rouvre le dossier du kit et dis « reprends l'installation » : on repartira de l'étape 3, au nom du cerveau.

Les treize étapes :

1. **Accueil** : l'agent annonce les étapes et te demande ton métier. Si tu codes, il te demande si tu lances les commandes toi-même ou s'il les lance en t'expliquant ; sinon, il les lance lui-même.
2. **Inventaire du poste** : il lit ton poste sans rien écrire, et t'aide à installer ce qui manque.
3. **Choix** : ton métier, le nom du cerveau, son emplacement.
4. **Construction** : le cerveau est créé, et l'agent te propose la [sauvegarde](#sauvegarde).
5. **Lecteur de notes** : tu ouvres ton cerveau dans un lecteur de notes, Obsidian ou un autre.
6. **Réglages de l'outil** : les réglages proposés pour ton assistant, et un [garde-fou facultatif](#ce-que-le-kit-écrit).
7. **Connecteurs** : ton assistant se branche en lecture sur tes outils de travail.
8. **Socle d'entreprise, lecture** : la copie du [socle](#socle-dentreprise) de ton entreprise arrive dans ton cerveau. Facultatif tant que ton entreprise n'a pas de socle.
9. **Socle d'entreprise, remontée** : tu apprends à faire remonter un changement au socle.
10. **Entretien « qui je suis »** : ton assistant apprend qui tu es, et tu relis ce qu'il a écrit.
11. **Suivi d'usage** : un premier relevé de [ton usage](#ton-usage-reste-sur-ton-poste).
12. **Tests** : tu vérifies de tes propres mains que ton cerveau marche.
13. **Clôture** : le compte rendu est écrit dans ton cerveau.

## Ce que tu obtiens

Tu peux combiner plusieurs métiers, et ajouter un volet relation client (une fiche par client, ses demandes, vos échanges) si tu suis des clients. Un seul métier reste le cas le plus simple.

```
second-brain/                 le nom et l'emplacement sont à toi
├── AGENTS.md                 les règles de ton assistant, modifiables
├── Home.md                   la note d'accueil
├── me/                       qui tu es, tes objectifs, ta façon de travailler
├── projects/                 tes projets, et un cockpit par chantier en cours
├── people/                   les personnes avec qui tu travailles
├── clients/                  tes clients, si tu as pris le volet relation client
├── journal/                  une note par jour, tes réunions
├── knowledge/                ta veille et ta boîte de réception
├── templates/                la forme de chaque type de note
├── socle/                    la copie en lecture seule du socle de ton entreprise, s'il en a un
└── system/                   tes skills, tes sources externes, cinq scripts
```

Seize skills sont livrés : `capture`, `search`, `update-person`, `meeting-notes`, `end-of-day`, `cockpit`, `checkpoint`, `write-like-me`, `learn`, `new-skill`, `new-agent`, `sync`, `my-usage`, `weekly-review`, `backup`, `socle`. Le volet relation client ajoute `client-log`. Aucun agent n'est livré : tu crées les tiens quand tu en as besoin.

Le dossier `example/` montre un cerveau rempli pour une personne inventée.

## Socle d'entreprise

Si ton entreprise a une base commune (son fonctionnement, ses applis, ses designs, ses clients), ton cerveau s'y relie sans la mêler à tes notes. Cette base s'appelle le socle.

- **Lecture.** Une copie en lecture seule arrive dans le dossier `socle/` de ton cerveau, et se met à jour chaque jour et à l'ouverture de ta session. Elle n'entre ni dans git ni dans la sauvegarde. Hors du réseau de l'entreprise, la dernière copie reste lisible.
- **Remontée.** Quand tu changes une appli, un design ou un client, ton assistant te propose en fin de journée de le faire remonter. Rien ne part sans ton oui, et un filtre retient les secrets et les données personnelles. La proposition arrive dans le dossier `_proposals/` du socle.
- **Droits.** Chaque document dit qui peut le modifier (`autorises`). C'est l'assistant de chacun qui fait respecter ces droits : il n'applique une proposition que pour une personne autorisée, ou une fois qu'une personne autorisée l'a validée. L'ancienne version est gardée dans `_history/`, et `CHANGELOG.md` dit qui a changé quoi.

Le chemin du socle n'est jamais écrit dans le kit : l'agent te le demande à l'installation, ou le lit dans le fichier `company.md` de ton entreprise.

Pas encore de socle dans ton entreprise ? L'installation passe ces deux étapes et va jusqu'au bout. Le jour où il existe, ouvre une session sur ton cerveau et dis « branche mon cerveau au socle ».

Le partage réseau n'a pas d'historique propre : `_history/` et le journal en tiennent lieu. Une autre voie, non prévue par le kit pour l'instant, serait un dépôt git sur le partage, sans compte GitHub.

Pour créer un socle vide, et pour l'en-tête de ses documents : voir [Pour aller plus loin](#pour-aller-plus-loin).

## Sauvegarde

Elle est facultative. Pendant l'installation, l'agent te propose une sauvegarde dans ton drive, ton espace de stockage en ligne :

- chaque jour à 17h, une copie complète du cerveau (un seul fichier `.bundle`, tout l'historique) part dans un dossier de ton drive, OneDrive par défaut ;
- si ton poste était éteint à 17h, elle se fait dès qu'il se rallume ;
- les notes pas encore validées le sont d'abord, par un commit local (un enregistrement dans l'historique git) ;
- les 7 dernières copies sont gardées.

Le cerveau lui-même reste hors du drive. La planification automatique existe sous Windows. Sous macOS et Linux, pour l'instant, tu lances la sauvegarde à la main avec le skill `backup`, ou avec cette commande, depuis le cerveau :

```powershell
node system/scripts/backup.mjs run
```

**Restaurer.** Prends le fichier le plus récent du dossier de sauvegarde. Git suffit, même si le cerveau a disparu :

1. Colle :

   ```powershell
   git clone "<dossier de sauvegarde>/cerveau-AAAA-MM-JJ-HHMM.bundle" "<nouveau dossier>"
   ```

2. Dans le nouveau dossier, retire le lien vers le fichier de sauvegarde, vers lequel le clone pointe encore :

   ```powershell
   git remote remove origin
   ```

3. Toujours dans le nouveau dossier, pour que tes outils retrouvent le cerveau :

   ```powershell
   node system/scripts/sync-skills.mjs
   ```

Si un cerveau est encore là, le skill `backup` fait tout ça pour toi (`backup.mjs restore --from "<fichier>" --to "<nouveau dossier>"`).

**Arrêter la sauvegarde quotidienne.** Depuis le cerveau, colle la commande ci-dessous. Les copies déjà faites restent.

```powershell
node system/scripts/backup.mjs unschedule
```

## Après l'installation

- Ouvre une session (une conversation avec ton assistant) dans le dossier de ton cerveau et parle à ton assistant : il lit tes notes avant de répondre.
- Change ses règles dans `AGENTS.md` quand tu veux.
- Le kit ne met pas ton cerveau à jour : il t'appartient, tu le fais évoluer toi-même.

## Ce que le kit lit et écrit sur ton poste

### Ce que le kit ne lit jamais

Tes documents personnels, tes navigateurs, tes messageries. L'inventaire du poste est en lecture seule et se limite à ce que décrit `install/inventory.md`. Tu peux le lancer seul, hors de toute session, pour voir ce qu'il relève :

```powershell
node install/scripts/doctor.mjs
```

### Ce que le kit écrit

- Le dossier du cerveau, à l'endroit que tu choisis, avec un dépôt git local. Aucun dépôt distant.
- Un dossier `.brain-kit` dans ton dossier personnel : un fichier `config.json` qui donne le chemin du cerveau, un fichier `manifest.json` qui liste ce que le kit a écrit, et les sauvegardes.
- Pour chaque outil d'IA déjà présent (Claude Code, Copilot, Codex) : une copie des skills dans son dossier de skills, et un bloc délimité dans son fichier d'instructions, qui dit où est le cerveau. Un fichier qui existait est sauvegardé avant, et son contenu est gardé. Un skill du même nom qui n'est pas au kit n'est jamais écrasé.
- Si ton entreprise a un socle : un fichier `socle.json` dans `.brain-kit` (le chemin du socle et ton nom), le dossier `socle/` dans ton cerveau, les propositions en attente dans `.brain-kit/socle-propositions`, et, sous Windows, une tâche planifiée `brain-kit-socle`.
- Si tu acceptes la sauvegarde : un fichier `backup.json` dans `.brain-kit`, les fichiers de sauvegarde dans le dossier choisi, et, sous Windows, une tâche planifiée `brain-kit-sauvegarde` dans ton compte.

Pour Claude Code, l'agent te propose aussi un garde-fou facultatif, rangé dans ton cerveau : il refuse qu'un secret (clé, jeton, mot de passe) y soit écrit.

### Ton usage reste sur ton poste

Le skill `my-usage` relève, à la demande, tes sessions, tes tokens (les unités de texte que l'assistant consomme), tes outils et tes erreurs dans les journaux que Claude Code garde déjà sur ton poste. Rien n'est envoyé. Un plugin de télémétrie plus complet (un module qui s'ajoute à Claude Code et relève ton usage automatiquement), [`telemetry-brain-kit`](https://github.com/TomDUVAL-MAHE/telemetry-brain-kit), est proposé pendant l'installation : il est facultatif, et lui aussi garde tout sur le poste. Les règles que tu valides avec lui, le skill `learn` les range dans ton cerveau.

## En cas de problème

- **PowerShell ne reconnaît pas `claude`** : voir [Claude Code en ligne de commande](#1-claude-code-en-ligne-de-commande), point 4.
- **`npm` répond que l'exécution de scripts est désactivée sur ce système** : tape `npm.cmd` à la place de `npm`.
- **L'installation s'est arrêtée en route** : reprends-la comme dans l'exemple de [Pendant l'installation](#pendant-linstallation).
- **Ton cerveau a disparu** : voir [Sauvegarde](#sauvegarde), « Restaurer ».

### Annuler l'installation

1. Depuis le dossier du kit (gardé, ou téléchargé de nouveau), regarde ce qui serait retiré, sans rien toucher :

   ```powershell
   node install/scripts/uninstall.mjs
   ```

2. Retire-le :

   ```powershell
   node install/scripts/uninstall.mjs --apply
   ```

Sont retirés : les skills copiés dans ton compte (sauf ceux que tu as modifiés, qui restent en place), le bloc ajouté à tes fichiers d'instructions (tes propres lignes restent, et un fichier que le kit a créé disparaît s'il ne contient rien d'autre), puis ce que le kit a écrit dans `.brain-kit` (le dossier part s'il finit vide ; les fichiers du plugin de télémétrie restent). Rien n'est touché dans le dossier de ton cerveau, réglages compris : tu le gardes, ou tu le supprimes toi-même.

## Pour aller plus loin

### Créer un socle d'entreprise vide

Depuis le dossier du kit :

```powershell
node install/scripts/socle-init.mjs --to "<dossier>" --admin "<ton nom>"
```

Chaque document du socle commence par un en-tête lisible par n'importe quelle IA : `titre`, `resume`, `modifie_le`, `modifie_par`, `autorises`, `referent`, `statut`, et en option `version`, `prochaine_revue`, `confidentialite`, `liens`.

### Développer le kit

La documentation technique est en anglais, dans [`docs/`](docs/development.md). Les tests se lancent avec :

```powershell
npm test
```

## Licence

[PolyForm Noncommercial 1.0.0](LICENSE). L'usage personnel et non commercial est libre. **L'usage par une entreprise demande une licence commerciale, accordée par écrit par l'auteur quand il accompagne l'entreprise dans une mission.** [COMMERCIAL.md](COMMERCIAL.md) dit ce qui est permis, ce qui ne l'est pas et comment le contacter.

Required Notice: Copyright 2026 Tom Duval-Mahé (https://github.com/TomDUVAL-MAHE/brain-kit)
