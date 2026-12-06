---
type: hub
created: __CREATED__
updated: __CREATED__
---

# Gabarits

Chaque nouvelle note part d'un gabarit. Il donne l'en-tête (`type`, `created`, `updated`) et les sections à remplir. Les variables `{{title}}` et `{{date}}` sont remplacées par le titre et la date du jour quand tu insères le gabarit avec le module Templates d'Obsidian ; l'assistant les remplace lui-même quand il crée la note.

## Les gabarits

| Gabarit | Note produite | Où elle va |
|---|---|---|
| [[person]] | une fiche personne | `people/<prenom-nom>.md` |
| [[project]] | une note de projet | `projects/<mon-projet>.md` |
| [[day]] | la note du jour | `journal/YYYY-MM-DD.md` |
| [[work]] | une note de travail sur un projet, pour un jour | `journal/YYYY-MM-DD-<projet>.md` |
| [[meeting]] | une note de réunion | `journal/YYYY-MM-DD-meeting-<sujet>.md` |
| [[decision]] | une note de décision | `projects/decision-<sujet>.md` |
| [[cockpit]] | un cockpit de chantier | `projects/cockpits/<chantier>.md` |

Les gabarits propres à ton métier sont listés dans [[pack]].

## Utiliser un gabarit

1. Copie le gabarit au bon endroit, avec un nom en anglais, en minuscules et avec des tirets.
2. Remplace les variables et les commentaires d'aide par le contenu.
3. Ajoute un lien vers la nouvelle note dans la note d'entrée de son dossier.

Pour changer la forme d'un type de note, modifie son gabarit : les notes suivantes en hériteront.
