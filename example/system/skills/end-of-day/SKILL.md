---
name: end-of-day
description: Écrit ou complète la note du jour dans le journal, met à jour les projets touchés, puis fait un commit git local. À lancer quand la personne dit « fin de journée », « fais le point sur ma journée », « clôture la journée », « note ce que j'ai fait aujourd'hui ».
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Fin de journée

## Quand l'utiliser

À la fin d'une journée de travail, ou quand la personne veut garder la trace de ce qu'elle a fait.

## Étapes

1. Rassemble la matière : ce que la personne raconte, la conversation du jour, les notes du journal datées d'aujourd'hui, et `git status` dans le cerveau pour voir les notes modifiées.
2. Ouvre `journal/YYYY-MM-DD.md` pour la date du jour. S'il n'existe pas, crée-le depuis `templates/day.md` et ajoute son lien wiki en haut de la section « Notes » de `journal/journal.md`.
3. Complète les sections : ce qui a été fait, décisions, appris, pour demain. Garde ce qui est déjà écrit.
4. Pour chaque projet travaillé aujourd'hui, crée ou complète `journal/YYYY-MM-DD-<projet>.md` depuis `templates/work.md`, si le détail le justifie. Relie-la depuis la note du jour et depuis `journal/journal.md`.
5. Pour chaque projet touché, mets à jour sa note dans `projects/` : section « État », décisions du jour, prochaines étapes. Si un cockpit est ouvert pour ce chantier, mets aussi à jour son état.
6. Mets `updated` à la date du jour dans chaque note modifiée.
7. Si le cerveau a un dossier `socle/` : repère dans le travail du jour ce qui change une appli, un design, un client ou une façon de faire décrits dans le socle. Pour chaque point, dis en une ligne quel document du socle il touche et demande « à remonter au socle ? ». Pour chaque oui, suis le skill `socle`, partie « Proposer ». Rien ne part sans un oui.
8. Montre à la personne la liste des notes modifiées, puis fais un commit git local dans le cerveau : `git add -A` puis `git commit -m "Journal YYYY-MM-DD"`. Aucun envoi vers un dépôt distant.

## Ce qu'il écrit

- La note du jour, les notes de travail du jour, les notes de projet touchées.
- Les liens dans `journal/journal.md`.
- Un commit git local.
- Les propositions au socle que la personne a acceptées.

## Vérifier

- `git log -1 --stat` montre le commit et les notes qu'il contient.
- La note du jour est listée dans `journal/journal.md`.
- La section « Pour demain » dit par quoi reprendre.
