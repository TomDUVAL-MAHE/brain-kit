---
name: update-person
description: Crée ou met à jour la fiche d'une personne avec qui on travaille dans people, depuis le gabarit, après un échange. À lancer quand la personne dit « mets à jour la fiche de », « crée une fiche pour », « j'ai parlé avec », « note ce que je sais de ce collègue ».
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Fiche personne

## Quand l'utiliser

Après un échange avec quelqu'un, ou quand la personne veut garder ce qu'elle sait du travail avec un collègue.

## Étapes

1. Identifie la personne : prénom, nom, rôle. Le nom de fichier est `people/<prenom-nom>.md`, en minuscules, sans accent, avec des tirets.
2. Cherche si la fiche existe déjà dans `people/` et dans la liste de `people/people.md`.
3. Si elle n'existe pas, crée-la depuis `templates/person.md` : remplace `{{title}}` par le prénom et le nom, `{{date}}` par la date du jour, et retire les commentaires d'aide des sections que tu remplis. Ajoute un lien wiki vers la fiche dans la section « Fiches » de `people/people.md`, avec son rôle.
4. Ajoute ce que tu as appris de l'échange dans la bonne section : rôle, sujets en commun, façon de travailler ensemble. Ajoute une ligne datée dans « Historique des échanges ».
5. Relie la fiche aux projets concernés, et la note du projet à la fiche si le lien manque.
6. Mets `updated` à la date du jour.

## Ce qu'on n'écrit pas

- Rien de privé : ni santé, ni famille, ni opinion personnelle, ni jugement sur la personne.
- Aucune coordonnée personnelle, aucun secret.
- Si la personne te donne une information de ce genre, dis-le et ne l'écris pas.

## Ce qu'il écrit

- `people/<prenom-nom>.md`, créée ou complétée.
- Un lien dans `people/people.md` si la fiche est nouvelle.

## Vérifier

- Dis le chemin de la fiche et résume ce qui a changé.
- La fiche est listée dans `people/people.md`.
