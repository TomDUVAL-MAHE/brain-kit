# Fiche Claude Code

Claude Code est l'outil avec lequel le kit est essayé. Cette fiche dit ce que le kit pose pour lui, et comment faire ce qu'aucun script ne fait. Les faits viennent de la documentation officielle : https://code.claude.com/docs

## Ce que le kit pose

| Quoi | Où | Par quoi |
|---|---|---|
| Règles du cerveau | `AGENTS.md`, et `CLAUDE.md` d'une ligne (`@AGENTS.md`) | `build-brain` |
| Skills, pour une session ouverte sur le cerveau | `.claude/skills/` du cerveau | `build-brain`, puis le skill `sync` |
| Skills, pour toute session | `.claude/skills/` du dossier personnel | `sync-skills` |
| Chemin du cerveau, pour toute session | un bloc délimité dans `.claude/CLAUDE.md` du dossier personnel | `sync-skills` |
| Réglages proposés | `.claude/settings.json` du cerveau | `apply-settings` |
| Garde-fou, facultatif | `system/scripts/guard.mjs` du cerveau, branché dans `.claude/settings.json` | `build-brain`, puis `apply-settings --guard` |

Le fichier `CLAUDE.md` d'une ligne existe parce que Claude Code ne lit `AGENTS.md` tout seul que s'il n'y a aucun `CLAUDE.md` dans le dossier ou au-dessus.

## Réglages (étape 6)

Documentation : https://code.claude.com/docs/en/settings et https://code.claude.com/docs/en/permissions

`node install/scripts/apply-settings.mjs --show` affiche le fichier proposé :
- `model` : `claude-opus-5-5`, et `effortLevel` : `medium` ;
- `permissions.allow` : la lecture des notes du cerveau, les commandes git locales (`status`, `diff`, `log`, `add`, `commit`), la copie des skills à l'intérieur du cerveau (`sync-skills.mjs --project-only`) et le relevé d'usage (`usage.mjs`). La copie des skills vers le compte, elle, demande toujours une confirmation.

Tout le reste continue de demander une confirmation. Le kit ne propose jamais de mode qui retire les confirmations.

Le garde-fou (documentation : https://code.claude.com/docs/en/hooks) est un script du cerveau que Claude Code lance avant chaque écriture et chaque commande : il refuse d'enregistrer un secret dans le cerveau. Propose le profil `minimal`. Avec `--guard minimal` ou `--guard standard`, `apply-settings` l'ajoute aux réglages : un hook `PreToolUse` et la valeur `BRAIN_HOOKS` dans `env`. Les profils :
- `minimal` : refuse une écriture dans le cerveau qui ajoute une clé, un jeton ou un mot de passe reconnaissable ;
- `standard` : `minimal`, plus une demande de confirmation avant de modifier `AGENTS.md` ou `.claude/settings.json` du cerveau, avant une suppression récursive qui vise le cerveau (`rm -r`, `rmdir /s`, `rd /s`, `del /s`, `Remove-Item -Recurse` et ses alias, `find -delete`, `xargs rm -r`, aussi dans `bash -c`, `cmd /c`, `powershell -Command`, un groupe `{ ... }` ou un bloc `& { ... }`), avant une suppression qui reçoit une recherche récursive du cerveau (`find ... | xargs rm`, `Get-ChildItem -Recurse ... | Remove-Item`) et avant `git push --force`, `--mirror` ou `--delete` du cerveau ;
- `off` : ne fait rien. La personne change de profil en modifiant `BRAIN_HOOKS` dans `.claude/settings.json` du cerveau.

Le garde-fou ne dit jamais oui à la place de la personne : quand il laisse passer, les confirmations habituelles s'appliquent. Les règles d'autorisation d'un dossier ne s'appliquent qu'une fois le dossier déclaré de confiance par la personne, à l'ouverture.

## Plugins (étapes 6 et 9)

Documentation : https://code.claude.com/docs/en/plugins/install

Un plugin s'installe depuis une place de marché, qui peut être un dépôt GitHub.

- Dans une session : `/plugin marketplace add <compte>/<dépôt>`, puis `/plugin install <plugin>@<place-de-marché>`. Le nom de la place de marché est celui que déclare le dépôt, pas son adresse.
- En ligne de commande : `claude plugin marketplace add <compte>/<dépôt>`, puis `claude plugin install <plugin>@<place-de-marché>`. `claude plugin list` affiche les plugins installés.
- Dans l'application de bureau : le bouton **+** à côté de la zone de saisie, puis l'entrée des plugins.

Pour `i-have-adhd` (étape 6) : dépôt `ayghri/i-have-adhd`, plugin et place de marché du même nom, donc `i-have-adhd@i-have-adhd`.

Pour le plugin de télémétrie (étape 9) : dépôt `TomDUVAL-MAHE/telemetry-brain-kit`. Prends la ligne d'installation exacte dans son README.

Lis toujours le README d'un plugin avec la personne avant de l'installer : un plugin peut lancer des commandes sur le poste.

## Connecteurs (étape 7)

Documentation : https://code.claude.com/docs/en/mcp

- Quand l'application propose un connecteur prêt à l'emploi pour l'outil (GitHub, Jira, Figma), passe par lui : la personne se connecte avec son propre compte, dans la fenêtre de l'éditeur de l'outil.
- Sinon, un fichier `.mcp.json` à la racine du cerveau déclare le serveur, en suivant la page ci-dessus. Aucun jeton en clair dans ce fichier : il est dans git.
- Ne tape jamais un mot de passe ou un jeton à la place de la personne.

## Revue de la semaine planifiée (étape 9)

Documentation : https://code.claude.com/docs/en/desktop-scheduled-tasks

Dans l'application de bureau : onglet **Code**, **Scheduled** dans la barre latérale, **New task**. Dans les réglages avancés, choisir l'exécution sur cet ordinateur seulement, le dossier du cerveau, un déclencheur hebdomadaire, et comme demande : « lance le skill weekly-review ». Une tâche locale ne tourne que si l'application est ouverte et le poste allumé. Sans application de bureau, la personne lance `weekly-review` à la main.

## Vérifier que tout est lu

Dans une session ouverte sur le cerveau : la liste des skills montre les quatorze skills du cerveau, et « qui suis-je ? » répond depuis `me/who-i-am.md`.
