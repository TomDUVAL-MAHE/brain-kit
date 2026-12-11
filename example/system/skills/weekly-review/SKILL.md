---
name: weekly-review
description: Fait la revue de la semaine à partir de l'usage de l'assistant et des notes du journal, propose une règle, un skill à créer et un skill à retirer, puis écrit la revue dans le journal. À lancer quand la personne dit « revue de la semaine », « fais le bilan de ma semaine », « qu'est-ce que je peux améliorer », « weekly review ».
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Revue de la semaine

## Quand l'utiliser

En fin de semaine, pour regarder comment la personne a travaillé avec l'assistant et ce qui peut s'améliorer. La revue propose les règles ; le skill `learn` les range dans le cerveau.

## Étapes

1. Lis le fichier `.brain-kit/telemetry.json` du dossier personnel (`~/.brain-kit/telemetry.json`). S'il existe et que `enabled` vaut `true`, le plugin de télémétrie est installé : passe la main au skill `weekly-review` fourni par ce plugin et ne calcule rien toi-même. Arrête ce skill ici.
2. Sinon, place-toi dans le cerveau et lance `node system/scripts/usage.mjs --days 7`. Rien ne quitte le poste.
3. Relis les notes de `journal/` des 7 derniers jours : notes du jour, notes de travail, notes de réunion.
4. Cherche trois choses et PROPOSE-les, sans rien appliquer :
   - **Une règle à apprendre** : une correction que la personne a donnée plusieurs fois.
   - **Un skill à créer** : une tâche faite plusieurs fois à la main, avec les mêmes étapes.
   - **Un skill à retirer** : un skill de `system/skills/` jamais lancé sur la période.
   Pour chaque proposition, cite ce qui la justifie (chiffre du script, note du journal). S'il n'y a rien à proposer pour un point, dis-le.
5. Demande l'accord de la personne pour chaque proposition. Applique seulement celles qu'elle accepte : la règle avec le skill `learn`, qui la montre une dernière fois avant de l'écrire, le skill avec `new-skill`, le retrait en supprimant le dossier du skill puis en lançant `sync`.
6. Écris la revue dans `journal/YYYY-MM-DD-weekly-review.md`, à la date du jour, avec l'en-tête `type: work`, `created` et `updated`. Sections : chiffres de la semaine, ce qui ressort du journal, propositions, ce qui a été accepté.
7. Ajoute un lien wiki vers la revue dans la section « Notes » de `journal/journal.md`, et dans la note du jour si elle existe.

## Ce qu'il écrit

- `journal/YYYY-MM-DD-weekly-review.md` et son lien dans `journal/journal.md`.
- Seulement avec accord : la règle rangée par `learn`, un nouveau skill, le retrait d'un skill.

## Vérifier

- Chaque proposition a sa justification.
- Rien n'a été appliqué sans accord explicite.
- La revue est listée dans `journal/journal.md`.
