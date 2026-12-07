# Fiche Codex

Le kit pose les fichiers que Codex lit, mais l'installation n'est essayée qu'avec Claude Code. Dis-le à la personne : avec Codex, rien n'est vérifié par le kit. Les faits viennent de la documentation officielle : https://learn.chatgpt.com/docs

## Ce que le kit pose

| Quoi | Où |
|---|---|
| Règles du cerveau | `AGENTS.md`, que Codex lit tel quel |
| Skills, dans le cerveau | `.agents/skills/` |
| Skills, pour toute session | `.agents/skills/` du dossier personnel |
| Chemin du cerveau, pour toute session | un bloc dans `.codex/AGENTS.md` du dossier personnel |

`sync-skills` n'écrit dans le dossier personnel que si le dossier `.codex` existe déjà.

## Ce qui change avec Codex

- Codex ne suit pas les imports : il ne lit pas `CLAUDE.md`, seulement `AGENTS.md`. Les règles du cerveau sont donc entièrement dans `AGENTS.md`.
- Un skill s'appelle avec `$nom`.
- Les connecteurs se déclarent dans le fichier de configuration de Codex, pas dans `.mcp.json`. Le kit ne l'écrit pas : suis la documentation de Codex.
- Les sous-agents sont des fichiers TOML. Le skill `new-agent` le rappelle.
- Le relevé d'usage (`my-usage`) ne lit que les journaux de Claude Code dans cette version.

## Installer Codex CLI

Page officielle : https://learn.chatgpt.com/docs/codex/cli

La page donne un script d'installation par système, ainsi que `npm install -g @openai/codex` et `brew install --cask codex`.
