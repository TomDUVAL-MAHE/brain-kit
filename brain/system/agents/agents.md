---
type: hub
created: __CREATED__
updated: __CREATED__
---

# Agents

Aucun agent n'est livré avec le cerveau. Ce dossier accueille ceux que tu créeras.

## Ce qu'est un sous-agent

Un sous-agent est un assistant spécialisé que l'assistant principal appelle pour une tâche précise. Il travaille avec ses propres instructions, dans un contexte séparé, puis rend un résultat. L'assistant principal reste celui avec qui tu parles.

## Quand en créer un

- Une tâche revient souvent et demande toujours les mêmes consignes (relire un texte, préparer une revue de code, résumer une réunion longue).
- La tâche lit beaucoup de contenu dont tu ne veux que le résultat.
- Tu veux limiter ce qu'il a le droit de faire (lire seulement, ne rien envoyer).

Si une simple suite d'étapes suffit, un skill est plus léger qu'un agent.

## Créer un agent

Lance le skill `new-agent`. Il t'aide à écrire la note de l'agent dans `system/agents/<name>.md` (rôle, quand l'appeler, ce qu'il a le droit de faire, ce qu'il rend), puis la copie là où ton outil la lit, avec ton accord.

## Agents

<!-- Un lien wiki par agent, suivi de son rôle en une phrase. -->
