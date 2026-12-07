# Fiche GitHub Copilot

Le kit pose les fichiers que Copilot lit, mais l'installation n'est essayée qu'avec Claude Code. Dis-le à la personne : avec Copilot, le test « qui suis-je ? » reste à faire par elle (test 11 de `install/tests.md`). Les faits viennent de la documentation officielle : https://docs.github.com/en/copilot

## Ce que le kit pose

| Quoi | Où | Lu par |
|---|---|---|
| Règles du cerveau | `AGENTS.md` | Copilot CLI, VS Code |
| Renvoi vers les règles | `.github/copilot-instructions.md` du cerveau | Visual Studio, qui ne lit que ce fichier |
| Skills, dans le cerveau | `.claude/skills/` et `.agents/skills/` | Copilot CLI, VS Code |
| Skills, pour toute session | `.agents/skills/` du dossier personnel | Copilot CLI |
| Chemin du cerveau, pour toute session | un bloc dans `.copilot/copilot-instructions.md` du dossier personnel | Copilot CLI, VS Code |

`sync-skills` n'écrit dans le dossier personnel que si le dossier `.copilot` existe déjà, c'est-à-dire si Copilot CLI a déjà servi sur le poste.

## Ce que le kit ne fait pas pour Copilot

- Les réglages et les permissions : ceux de `.claude/settings.json` ne sont pas repris par Copilot.
- Les connecteurs : Copilot lit un `.mcp.json` à la racine du dossier, mais une règle de l'organisation peut couper les serveurs MCP. Si un connecteur ne répond pas, c'est la première chose à faire vérifier par l'administrateur.
- Le relevé d'usage (`my-usage`) et la revue de la semaine : ils ne lisent que les journaux de Claude Code dans cette version.

## Installer Copilot CLI

Page officielle : https://docs.github.com/en/copilot/how-tos/copilot-cli/set-up-copilot-cli/install-copilot-cli

La page donne : `npm install -g @github/copilot` (demande Node 22 ou plus), `winget install GitHub.Copilot` sous Windows, `brew install --cask copilot-cli` sous macOS, et un script d'installation pour macOS et Linux.
