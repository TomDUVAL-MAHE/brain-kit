---
type: hub
created: __CREATED__
updated: __CREATED__
---

# Système

Ce dossier contient ce qui fait marcher le cerveau : les sources externes, les skills, les agents et les scripts.

## Notes

- [[sources]] : la documentation de l'équipe, les outils branchés et les dépôts de code que l'assistant peut lire.
- [[system/agents/agents|agents]] : les sous-agents, et comment en créer un.
- [[pack]] : ce que ton métier ajoute au socle (notes et gabarits).
- [[account-instructions]] : le bloc d'instructions écrit dans le compte de l'outil.

## Skills

La source des skills est `system/skills/<name>/SKILL.md`. Après une création ou une modification, lance `sync` pour mettre à jour les copies que chaque outil lit.

- `capture` : garde une information dans la boîte de réception, avec sa date et sa source.
- `search` : cherche dans le cerveau et répond en citant les notes.
- `update-person` : crée ou met à jour la fiche d'une personne après un échange.
- `meeting-notes` : transforme des notes brutes en note de réunion, avec décisions et actions.
- `end-of-day` : écrit la note du jour, met à jour les projets touchés et fait un commit local.
- `cockpit` : ouvre, reprend ou ferme le cockpit d'un chantier.
- `checkpoint` : écrit un point de reprise dans le cockpit actif ou la note du jour.
- `write-like-me` : rédige un texte dans ton style et apprend de tes corrections.
- `learn` : range dans le cerveau les règles que tu as validées.
- `new-skill` : crée un nouveau skill.
- `new-agent` : aide à écrire un sous-agent.
- `sync` : recopie les skills vers les dossiers que chaque outil lit.
- `my-usage` : résume ton usage de l'assistant sur les derniers jours.
- `weekly-review` : fait la revue de la semaine et propose des améliorations.
- `backup` : sauvegarde le cerveau dans le dossier choisi, règle la sauvegarde quotidienne, restaure.
- `socle` : lit le socle de l'entreprise, propose une modification, valide ou applique une proposition.

## Scripts

Les scripts du cerveau sont dans `system/scripts/`. Les skills `sync`, `my-usage`, `weekly-review`, `backup` et `socle` lancent `sync-skills.mjs`, `usage.mjs`, `backup.mjs` et `socle.mjs`.

`guard.mjs` est le garde-fou, facultatif : branché dans `.claude/settings.json`, il refuse qu'un secret soit écrit dans le cerveau. Son profil se règle par la valeur `BRAIN_HOOKS` de ce fichier.
