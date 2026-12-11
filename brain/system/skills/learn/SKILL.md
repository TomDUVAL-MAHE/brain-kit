---
name: learn
description: Range dans le cerveau les règles que la personne a validées, venues des corrections récurrentes acceptées dans le plugin de télémétrie ou de la conversation, dans AGENTS.md ou dans la note du projet, après son accord. À lancer quand la personne dit « retiens ça », « range mes règles », « apprends de mes corrections », quand elle corrige deux fois la même chose, ou après une revue de la semaine.
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Apprendre une règle

## Quand l'utiliser

Pour qu'une règle validée par la personne serve à toutes les sessions suivantes. Le skill `weekly-review` du plugin de télémétrie accepte les règles ; `learn` les range dans le cerveau. Une correction de style d'écriture reste au skill `write-like-me`.

## Étapes

1. Règles du plugin. Lis `~/.brain-kit/telemetry.json` (le dossier `.brain-kit` du dossier personnel). S'il existe, ouvre `instincts.json` dans le dossier donné par `cards_path` ; si tu connais le dossier du plugin, `node <dossier du plugin>/client/cli.mjs instincts --json` donne aussi ce chemin dans son champ `file`. Ignore le fichier si `schema` ne vaut pas 1. Garde les instincts au statut `accepted` dont `rule` n'est pas vide et dont l'`id` n'est pas déjà dans `system/learned.json`. Le format est décrit dans `docs/instincts-schema.md` du dépôt du plugin `telemetry-brain-kit`. Ne prends que `id`, `rule`, `scope` et `project`.
2. Règles de la conversation, avec ou sans plugin. Si la personne dit « retiens ça », ou t'a corrigé deux fois sur la même chose, formule une règle de deux lignes au plus, générale et à l'impératif, sans recopier ses phrases.
3. Choisis la portée. Globale : la section « Règles apprises » de `AGENTS.md`. Propre à un projet : la section « Règles apprises » de sa note dans `projects/`, créée à la fin de la note si elle manque. Pour un instinct de portée `project`, son `project` est un nom de dossier : cherche la note qui lui correspond dans `projects/projects.md`, et demande si aucune ne correspond.
4. Montre chaque règle, sa portée et la note visée. Si une règle proche existe déjà, propose de la reformuler plutôt que d'en ajouter une. Attends un oui explicite ; la personne peut reformuler ou refuser.
5. Après le oui, ajoute la règle en une ligne : `- La règle. (YYYY-MM-DD)`. Mets `updated` à la date du jour si la note a un en-tête.
6. Pour une règle du plugin, ajoute son `id` à `system/learned.json`, créé au premier usage : `{ "version": 1, "instincts": [ { "id": "ins-…", "date": "YYYY-MM-DD", "note": "AGENTS.md" } ] }`. Si la personne refuse de la ranger, ajoute-le avec `"note": null`, pour ne plus la proposer.

## Règles

- Rien n'est écrit sans le oui de la personne sur le texte exact.
- Ne modifie jamais les fichiers du plugin : ni `instincts.json`, ni le dossier `cards_path`, ni ses commandes `--accept` ou `--reject`.
- Ne recopie ni `sample`, ni `refs`, ni chemin de journal, ni secret, ni nom de client.

## Ce qu'il écrit

- Une ligne dans « Règles apprises » de `AGENTS.md` ou d'une note de projet, et `system/learned.json`.

## Vérifier

- Cite la ligne ajoutée et le chemin de la note.
- Chaque instinct rangé ou refusé a son `id` dans `system/learned.json`.
