# Fiche macOS

À lire à l'étape 2, et chaque fois qu'un prérequis manque. Tout ce qui est écrit ici vient de la documentation officielle de chaque outil, dont le lien est donné : en cas de doute, ouvre la page et suis-la plutôt que ta mémoire.

## Ce qu'il faut savoir

- Le dossier personnel est `~` (par exemple `/Users/prenom`). Les dossiers de configuration des outils d'IA y sont : `.claude`, `.copilot`, `.codex`.
- Si l'option iCloud « Bureau et Documents » est active, ces deux dossiers sont synchronisés. Le cerveau ne s'y pose pas : `doctor` le refuse. Propose `~/second-brain`.
- Le terminal est zsh. Pour qu'un outil décompressé à la main soit trouvé, son dossier `bin` s'ajoute au `PATH` par une ligne dans `~/.zshrc`, par exemple `export PATH="$HOME/node/bin:$PATH"`.

## Node (version 20 ou plus)

Page officielle : https://nodejs.org/en/download

1. Vérifie : `node --version`.
2. S'il manque, la page propose un installeur et une archive autonome. L'installeur peut demander le mot de passe d'un compte administrateur. Sans ce mot de passe, prends l'archive autonome : la personne la décompresse dans son dossier personnel et ajoute son dossier `bin` au `PATH`.
3. Ouvre un nouveau terminal et revérifie `node --version`.

## Git

Page officielle : https://git-scm.com/install/mac

1. Vérifie : `git --version`.
2. S'il manque, la page liste : les outils en ligne de commande d'Xcode (`xcode-select --install`, qui ouvre une fenêtre d'installation d'Apple) et Homebrew (`brew install git`).
3. Si la fenêtre d'installation demande un mot de passe administrateur que la personne n'a pas, l'étape est bloquée.

## Claude Code

Page officielle : https://code.claude.com/docs/en/setup

- Application de bureau : https://code.claude.com/docs/en/desktop
- En ligne de commande : `curl -fsSL https://claude.ai/install.sh | bash`.

## Obsidian (étape 5, facultatif)

Page officielle : https://obsidian.md/download

La page propose une image disque : la personne l'ouvre et glisse Obsidian dans le dossier Applications, puis ouvre le dossier du cerveau comme coffre.

## GitHub CLI (étape 7, développeurs)

Page officielle : https://cli.github.com/

Vérifie `gh --version`. S'il manque : `brew install gh` si Homebrew est présent ; sinon une archive autonome est publiée sur la page des versions du projet.

## Quand ça ne passe pas

Un installeur bloqué, un mot de passe administrateur qui manque, une règle qui interdit un outil : ne cherche pas de détour. Marque l'étape `blocked` avec la raison exacte, et dis à la personne à qui la transmettre dans son entreprise.
