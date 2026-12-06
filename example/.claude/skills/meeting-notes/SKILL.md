---
name: meeting-notes
description: Transforme des notes brutes de réunion en note de réunion rangée dans le journal, reliée au projet et aux participants, avec décisions et actions. À lancer quand la personne dit « mets au propre mes notes de réunion », « fais le compte rendu », « range cette réunion », « voilà mes notes de la réunion ».
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Note de réunion

## Quand l'utiliser

Quand la personne colle ou dicte des notes brutes prises pendant ou après une réunion.

## Étapes

1. Repère la date, l'objet, le projet et les participants. Si la date ou le projet manque, demande-le en une question.
2. Crée `journal/YYYY-MM-DD-meeting-<sujet>.md` depuis `templates/meeting.md`. Remplace `{{title}}` par un titre court et `{{date}}` par la date de la réunion.
3. Remplis les sections : objet, points abordés (résumés), décisions, actions (qui, quoi, pour quand), questions ouvertes. N'invente rien : ce qui n'est pas dans les notes n'y va pas.
4. Relie la note au projet (lien wiki vers sa note dans `projects/`) et à chaque participant qui a une fiche dans `people/`. Pour un participant sans fiche, propose le skill `update-person`.
5. Ajoute un lien wiki vers la note de réunion dans la section « Notes » de `journal/journal.md`, et dans la section « Réunions » de la note du jour si elle existe.
6. Reporte les décisions dans la section « Décisions » de la note du projet, avec la date et un lien vers la réunion.
7. Mets `updated` à la date du jour dans chaque note modifiée.

## Ce qu'il écrit

- Une note de réunion dans `journal/`.
- Des liens dans `journal/journal.md`, la note du jour et la note du projet.

## Vérifier

- Dis le chemin de la note, puis liste les décisions et les actions retenues pour que la personne les relise.
- Chaque action a un responsable ; sinon, signale-le.
- Aucun secret ni rien de privé sur les participants.
