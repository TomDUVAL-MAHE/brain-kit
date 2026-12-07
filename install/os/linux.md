# Fiche Linux

À lire à l'étape 2, et chaque fois qu'un prérequis manque. Tout ce qui est écrit ici vient de la documentation officielle de chaque outil, dont le lien est donné : en cas de doute, ouvre la page et suis-la plutôt que ta mémoire.

## Ce qu'il faut savoir

- Le dossier personnel est `~` (par exemple `/home/prenom`). Les dossiers de configuration des outils d'IA y sont : `.claude`, `.copilot`, `.codex`.
- Le terminal est le plus souvent bash. Pour qu'un outil décompressé à la main soit trouvé, son dossier `bin` s'ajoute au `PATH` par une ligne dans `~/.bashrc`, par exemple `export PATH="$HOME/node/bin:$PATH"`.
- L'outil d'IA s'utilise surtout en ligne de commande. L'application de bureau de Claude existe en bêta pour Ubuntu et Debian.
- Propose `~/second-brain` comme emplacement.

## Node (version 20 ou plus)

Page officielle : https://nodejs.org/en/download

1. Vérifie : `node --version`. La version fournie par la distribution est parfois plus ancienne que 20.
2. Sans droits d'administrateur, prends l'archive autonome de la page : la personne la décompresse dans son dossier personnel et ajoute son dossier `bin` au `PATH`.
3. Ouvre un nouveau terminal et revérifie `node --version`.

## Git

Page officielle : https://git-scm.com/install/linux

1. Vérifie : `git --version`. Il est souvent déjà présent.
2. S'il manque, la page donne la commande de chaque distribution, à lancer avec les droits d'administrateur : `apt-get install git` (Debian, Ubuntu), `dnf install git` (Fedora).
3. Sans ces droits, l'étape est bloquée : la personne demande l'installation à son service informatique.

## Claude Code

Page officielle : https://code.claude.com/docs/en/setup

- En ligne de commande : `curl -fsSL https://claude.ai/install.sh | bash`.
- Application de bureau (bêta, Ubuntu et Debian) : https://code.claude.com/docs/en/desktop

## Obsidian (étape 5, facultatif)

Page officielle : https://obsidian.md/download

La page propose une AppImage, un paquet Snap, un paquet Deb et un Flatpak maintenu par la communauté. L'AppImage ne demande pas de droits d'administrateur : `chmod u+x Obsidian-<version>.AppImage`, puis on la lance. Avec Flatpak : `flatpak install flathub md.obsidian.Obsidian`.

## GitHub CLI (étape 7, développeurs)

Page officielle : https://cli.github.com/

Vérifie `gh --version`. S'il manque, la page donne la marche à suivre par distribution ; des archives autonomes sont aussi publiées sur la page des versions du projet.

## Quand ça ne passe pas

Un paquet qui demande des droits que la personne n'a pas, un proxy qui refuse un téléchargement : ne cherche pas de détour. Marque l'étape `blocked` avec la raison exacte, et dis à la personne à qui la transmettre dans son entreprise.
