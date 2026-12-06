---
name: new-agent
description: Aide à écrire un sous-agent dans system/agents, avec son rôle, quand l'appeler, ce qu'il a le droit de faire et ce qu'il rend, puis le copie là où l'outil le lit. À lancer quand la personne dit « crée un agent pour », « je veux un sous-agent qui », « ajoute un agent de relecture ».
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Nouvel agent

## Quand l'utiliser

Quand une tâche spécialisée revient souvent et mérite ses propres consignes, dans un contexte séparé. Lis `system/agents/agents.md` : si un skill suffit, propose plutôt `new-skill`.

## Étapes

1. Demande à la personne ce que l'agent doit faire et sur quel exemple récent il aurait servi.
2. Choisis un nom en anglais, en minuscules et avec des tirets (par exemple `code-reviewer`).
3. Écris `system/agents/<name>.md` avec l'en-tête `type: agent`, `created` et `updated` à la date du jour, puis quatre sections :
   - **Rôle** : ce qu'il fait, en deux phrases ;
   - **Quand l'appeler** : les situations et les demandes qui le déclenchent ;
   - **Ce qu'il a le droit de faire** : ce qu'il lit, ce qu'il peut modifier, ce qu'il ne fait jamais (envoyer, supprimer, publier) ;
   - **Ce qu'il rend** : la forme exacte du résultat.
4. Ajoute un lien wiki vers la note dans la section « Agents » de `system/agents/agents.md`.
5. Explique où l'outil de la personne lit les agents :
   - Claude Code et Copilot CLI : dans le dossier `.claude/agents/` du cerveau, un fichier `<name>.md` avec un en-tête `name` et `description`, puis les consignes ;
   - Codex : un fichier TOML dans `.codex/agents/` du cerveau ; reprends le nom, la description et les consignes en suivant la documentation de Codex.
6. Avec l'accord de la personne, crée cette copie au bon endroit.

## Ce qu'il écrit

- `system/agents/<name>.md`, la source de l'agent.
- Un lien dans `system/agents/agents.md`.
- Avec accord, la copie lue par l'outil.

## Vérifier

- L'outil liste le nouvel agent (redémarre la session si besoin).
- Après une modification de la source, refais la copie.
