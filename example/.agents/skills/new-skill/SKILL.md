---
name: new-skill
description: Crée un nouveau skill dans system/skills avec un en-tête à deux clés, puis lance sync pour que chaque outil le voie. À lancer quand la personne dit « crée un skill pour », « je fais souvent cette tâche », « transforme ça en skill », « ajoute une commande pour ».
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Nouveau skill

## Quand l'utiliser

Quand une tâche revient souvent et suit toujours les mêmes étapes.

## Étapes

1. Demande à la personne ce que fait le skill, quand elle le lancerait et ce qu'elle dirait pour le lancer. Fais-lui raconter la dernière fois qu'elle a fait la tâche à la main.
2. Choisis un nom court, en anglais, en minuscules, avec des chiffres et des tirets seulement (par exemple `weekly-report`). Vérifie qu'aucun dossier de `system/skills/` ne porte déjà ce nom.
3. Crée `system/skills/<name>/SKILL.md`. L'en-tête YAML a exactement deux clés :
   - `name` : le nom du dossier ;
   - `description` : une ligne qui dit ce que fait le skill et quand le lancer, avec les phrases que la personne dirait.
4. Écris le corps : la première ligne dit où se trouve le cerveau (reprends-la d'un autre skill), puis quand l'utiliser, les étapes numérotées, ce qu'il écrit et où, comment vérifier. Reste court.
5. Montre le skill à la personne et ajuste-le avec elle.
6. Ajoute le skill, avec une phrase, dans la liste « Skills » de `system/system.md`, et mets `updated` à la date du jour.
7. Lance le skill `sync`.

## Skills publiés par d'autres

On trouve aussi des skills publiés par d'autres personnes. Avant d'en installer un, relis-le en entier avec la personne : ce qu'il lit, ce qu'il écrit, ce qu'il envoie, les commandes qu'il lance. N'installe rien qui envoie des données hors du poste sans son accord. Un skill retenu se copie dans `system/skills/<name>/`, puis on lance `sync`.

## Ce qu'il écrit

- `system/skills/<name>/SKILL.md` et une ligne dans `system/system.md`.

## Vérifier

- L'en-tête n'a que `name` et `description`, et `name` est égal au nom du dossier.
- Après `sync`, le skill apparaît dans la liste des skills de l'outil.
