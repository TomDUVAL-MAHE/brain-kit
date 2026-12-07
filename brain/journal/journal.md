---
type: hub
created: __CREATED__
updated: __CREATED__
---

# Journal

Ce dossier garde la trace de tes journées. Trois sortes de notes, nommées par date :

- **Note du jour** : `journal/YYYY-MM-DD.md`, une par jour, depuis le gabarit `day`. Ce que tu as fait, décidé, appris, et ce qui reste pour demain.
- **Note de travail** : `journal/YYYY-MM-DD-<projet>.md`, une par projet travaillé ce jour-là, depuis le gabarit `work`. Le détail du travail sur ce projet.
- **Note de réunion** : `journal/YYYY-MM-DD-meeting-<sujet>.md`, depuis le gabarit `meeting`. Les participants, les décisions et les actions.

La revue de la semaine, écrite par le skill `weekly-review`, suit la forme d'une note de travail : `journal/YYYY-MM-DD-weekly-review.md`.

La note du jour fait le lien vers les notes de travail et de réunion de la journée. Les skills `end-of-day` et `meeting-notes` écrivent ces notes.

## Notes

<!-- Un lien wiki par note, la plus récente en haut. -->
