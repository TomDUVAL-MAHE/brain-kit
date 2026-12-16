# Fiche Windows

À lire à l'étape 2, et chaque fois qu'un prérequis manque. Tout ce qui est écrit ici vient de la documentation officielle de chaque outil, dont le lien est donné, ou d'un essai sur un poste sans droits d'administrateur quand c'est précisé : en cas de doute, ouvre la page et suis-la plutôt que ta mémoire.

## Ce qu'il faut savoir

- Le dossier personnel est `%USERPROFILE%` (par exemple `C:\Users\prenom`). Les dossiers de configuration des outils d'IA y sont : `.claude`, `.copilot`, `.codex`.
- `Documents` et `Bureau` sont souvent déplacés dans OneDrive, ou le seront quand l'entreprise activera la sauvegarde de ces dossiers. Le cerveau ne s'y pose pas : `doctor` le refuse quand le dossier est déjà dans OneDrive, et le signale par une ligne `[attention]` sinon. Dis clairement à la personne que son cerveau partirait dans OneDrive, et propose `%USERPROFILE%\<nom du cerveau>`, par exemple `C:\Users\<prenom>\<nom du cerveau>`, même si le kit a été décompressé sur le Bureau.
- Les espaces et les accents dans les chemins sont acceptés par les scripts du kit. Mets toujours les chemins entre guillemets dans une commande.
- Le kit ne crée aucun lien symbolique et n'a besoin ni de WSL ni des droits d'administrateur.
- Le terminal est PowerShell. Claude Code recommande Git for Windows, qui apporte aussi Git Bash.
- Si la personne n'est pas développeuse, passe par l'application Claude (onglet Code) et ne lui propose pas PowerShell : tu lances toi-même les commandes du kit, et Node ou git s'installent par l'installeur de leur page officielle, d'un double-clic. Les commandes PowerShell de cette fiche sont pour un développeur qui les préfère, ou pour un poste sans droits d'administrateur où l'installeur est refusé : dis alors ce que fait chaque ligne avant que la personne la colle. Après une installation, la personne ferme et rouvre l'application Claude et dit « reprends l'installation », pour que la session voie le logiciel installé.

## Node (version 20 ou plus)

Page officielle : https://nodejs.org/en/download

1. Vérifie : `node --version`.
2. S'il manque et que la personne a les droits d'administrateur : l'installeur de la page.
3. S'il manque et qu'elle ne les a pas : sur la même page, elle choisit Windows, x64, puis **Standalone Binary (.zip)** en version LTS, et laisse le fichier dans Téléchargements. Donne-lui ces lignes telles quelles, à coller dans PowerShell (testées sur un poste sans droits d'administrateur) :

   ```powershell
   Expand-Archive "$env:USERPROFILE\Downloads\node-v*-win-x64.zip" -DestinationPath "$env:USERPROFILE\nodejs"
   $nodeDir = (Get-ChildItem "$env:USERPROFILE\nodejs" -Directory)[0].FullName
   $currentPath = [Environment]::GetEnvironmentVariable('PATH', 'User')
   [Environment]::SetEnvironmentVariable('PATH', "$currentPath;$nodeDir", 'User')
   ```

4. Elle ouvre un nouveau PowerShell et revérifie `node --version`.
5. Si `npm` répond que l'exécution de scripts est désactivée sur ce système, elle tape `npm.cmd` à la place de `npm`.

Le `PATH` modifié n'atteint pas la session déjà ouverte : pour que tu voies Node, la personne quitte Claude Code, rouvre PowerShell, revient dans le dossier du kit et relance `claude`, puis dit « reprends l'installation ».

Si l'entreprise fournit Node par un autre moyen (portail logiciel, gestionnaire de paquets), passe par là.

## Git

Page officielle : https://git-scm.com/install/windows

1. Vérifie : `git --version`.
2. S'il manque, la page propose l'installeur de Git for Windows, une édition portable (PortableGit, une archive qui se décompresse dans un dossier, sans installation) et la commande `winget install --id Git.Git -e --source winget`. Avec les droits d'administrateur, prends l'installeur.
3. Sans droits d'administrateur, prends l'édition **Portable** 64 bits (`PortableGit-…-64-bit.7z.exe`). La personne la lance et l'extrait dans `%LOCALAPPDATA%\Programs\Git`, c'est-à-dire `C:\Users\<prenom>\AppData\Local\Programs\Git`. Puis donne-lui ces lignes telles quelles (testées sur un poste sans droits d'administrateur) :

   ```powershell
   $currentPath = [Environment]::GetEnvironmentVariable('PATH', 'User')
   [Environment]::SetEnvironmentVariable('PATH', "$currentPath;$env:LOCALAPPDATA\Programs\Git\cmd", 'User')
   ```

4. Elle ouvre un nouveau PowerShell et revérifie `git --version` : un numéro s'affiche, par exemple `git version 2.56.1.windows.2`. Comme pour Node, la session Claude Code en cours ne voit pas le nouveau `PATH` : elle relance `claude` depuis ce nouveau PowerShell.

## Claude Code

Page officielle : https://code.claude.com/docs/en/setup

- Application de bureau, à proposer d'abord, et seule à proposer à une personne qui ne code pas : https://code.claude.com/docs/en/desktop
- En ligne de commande, pour un développeur qui la veut, dans PowerShell : `irm https://claude.ai/install.ps1 | iex`. La documentation précise qu'il n'est pas nécessaire d'être administrateur.
- Si PowerShell refuse de lancer la commande (règle de l'entreprise), n'essaie pas de la contourner : l'application de bureau suffit pour l'installation.

## Obsidian (étape 5, facultatif)

Page officielle : https://obsidian.md/download

La page propose un installeur pour Windows. La personne le lance elle-même, puis ouvre le dossier du cerveau comme coffre.

## GitHub CLI (étape 7, développeurs)

Page officielle : https://cli.github.com/

Vérifie `gh --version`. S'il manque, la page donne la commande d'installation pour Windows ; des archives autonomes sont aussi publiées sur la page des versions du projet.

## Sauvegarde vers le drive (étape 4, facultatif)

Le cerveau reste hors de OneDrive ; seule sa sauvegarde y va. Le script `system/scripts/backup.mjs` du cerveau fait tout, sans droits d'administrateur :

- `schedule --dry-run` montre le dossier proposé (`<OneDrive>\brain-kit-backups\<nom du cerveau>`, avec le OneDrive de l'entreprise en premier) et la tâche, sans rien écrire ;
- `schedule` crée la tâche planifiée `brain-kit-sauvegarde` dans le compte de la personne : chaque jour à 17h, lancée dès que possible si le poste était éteint à 17h, même sur batterie ;
- la tâche lance Node par `conhost.exe --headless` : aucune fenêtre ne s'ouvre, et rien ne dépend de VBScript ;
- `run` sauvegarde tout de suite, `status` dit comment s'est passée la dernière, `unschedule` retire la tâche et garde les fichiers.

La tâche appelle Node par son chemin complet. Si Node change de dossier (nouvelle archive décompressée ailleurs), relance `schedule`.

Pour voir la tâche : `schtasks /Query /TN brain-kit-sauvegarde /V /FO LIST`, ou le Planificateur de tâches, à la racine de la bibliothèque.

Si l'entreprise interdit les tâches planifiées, `schedule` le dit : marque la sauvegarde comme refusée avec la raison, et propose le skill `backup` à lancer à la main.

## Socle d'entreprise (étapes 8 et 9)

- Un socle sur un partage réseau s'écrit avec son chemin réseau complet, entre guillemets : `"\\<serveur>\<partage>\<dossier>"`. Vérifie d'abord qu'il répond : `Test-Path "<chemin>"` doit afficher `True`. Le partage doit être joignable avec la session Windows de la personne : le kit ne demande et n'écrit aucun mot de passe.
- `socle.mjs schedule` crée la tâche `brain-kit-socle` dans le compte de la personne, sans droits d'administrateur : à l'ouverture de session (deux minutes après) et chaque jour à 12h, avec rattrapage, sans fenêtre (`conhost.exe --headless`, comme la sauvegarde).
- En télétravail sans VPN, la tâche échoue sans bruit : la dernière copie reste lisible et `socle.mjs status` dit depuis quand. Les propositions faites hors réseau attendent dans `%USERPROFILE%\.brain-kit\socle-propositions` et partent à la mise à jour suivante.
- La copie locale est en lecture seule (attribut Windows). Ne le retire pas : une copie modifiée serait écrasée à la mise à jour suivante.

## Quand ça ne passe pas

Un installeur bloqué, un proxy qui refuse un téléchargement, une règle qui interdit un outil : ne cherche pas de détour. Marque l'étape `blocked` avec la raison exacte (le message affiché), et dis à la personne à qui la transmettre dans son entreprise.
