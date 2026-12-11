---
name: cockpit
description: Ouvre, reprend ou ferme le cockpit d'un chantier en cours dans projects/cockpits, depuis le gabarit, avec objectif, critère de fin, étapes, état et journal des décisions. À lancer quand la personne dit « ouvre un cockpit pour », « on reprend le chantier », « où en est ce chantier », « ferme le cockpit ».
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Cockpit de chantier

## Quand l'utiliser

Pour un travail en plusieurs étapes, repris d'une session à l'autre. Lis `projects/cockpits/cockpits.md` pour la liste des chantiers en cours.

## Ouvrir un chantier

1. Demande l'objectif et le critère de fin, s'ils ne sont pas déjà clairs. Un critère de fin se vérifie : « la page est en ligne », pas « la page est mieux ».
2. Crée `projects/cockpits/<chantier>.md` depuis `templates/cockpit.md`. Remplace `{{title}}` et `{{date}}`.
3. Remplis l'objectif, le critère de fin, et découpe les étapes en cases à cocher. Relie le projet s'il existe.
4. Ajoute un lien wiki vers le cockpit dans « Chantiers en cours » de `projects/cockpits/cockpits.md`, avec son objectif en une phrase.

## Reprendre un chantier

1. Lis le cockpit : la section « Reprise » d'abord si elle est remplie, puis objectif, état, étapes non cochées, dernières décisions.
2. Résume en trois lignes où en est le chantier et propose la prochaine étape.
3. Pendant le travail, coche les étapes faites, mets à jour « État » et ajoute chaque décision datée au journal des décisions.

## Fermer un chantier

1. Vérifie le critère de fin avec la personne. S'il n'est pas atteint, dis ce qui manque.
2. Écris l'état final et la date de fermeture dans « État ».
3. Déplace son lien de « Chantiers en cours » vers « Chantiers fermés » dans `projects/cockpits/cockpits.md`.
4. Reporte les décisions durables dans la note du projet.

## Ce qu'il écrit

- `projects/cockpits/<chantier>.md`, et son lien dans `projects/cockpits/cockpits.md`.
- Mets `updated` à la date du jour dans chaque note modifiée.

## Vérifier

- Le cockpit est listé dans la bonne section de `projects/cockpits/cockpits.md`.
- L'état dit en une phrase par quoi reprendre.
