---
name: capture
description: Garde une information pour plus tard dans la boîte de réception du cerveau, datée et avec sa source, ou dans une note de knowledge si elle est longue. À lancer quand la personne dit « garde ça », « note ça pour plus tard », « capture cet article », « ajoute ça à ma veille ».
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Capture

## Quand l'utiliser

Quand la personne veut garder une information sans la ranger tout de suite : un lien, une idée, une explication, un extrait de conversation.

## Étapes

1. Repère ce qu'il faut garder et d'où ça vient (lien, document, personne, réunion). Si la source manque, demande-la en une question.
2. Vérifie qu'il n'y a aucun secret (mot de passe, jeton, clé) ni donnée de patient, ni rien de privé sur un collègue ou un client. S'il y en a un, dis-le, refuse de l'écrire et propose une version sans.
3. Si l'information tient en une ou deux phrases, ajoute une entrée en haut de la section « Entrées » de `knowledge/inbox.md`, au format de la note : `- YYYY-MM-DD : le contenu. Source : la source.`
4. Si elle est longue ou servira souvent, crée `knowledge/<sujet>.md` avec l'en-tête `type: knowledge`, `created` et `updated` à la date du jour, un titre, le contenu et une ligne « Source ». Ajoute un lien wiki vers cette note dans la section « Notes » de `knowledge/knowledge.md`.
5. Si l'information concerne clairement un projet ou une personne, propose de l'ajouter aussi à sa note, sans le faire sans accord.
6. Mets `updated` à la date du jour dans chaque note modifiée.

## Ce qu'il écrit

- Une ligne dans `knowledge/inbox.md`, ou une nouvelle note dans `knowledge/` et son lien dans `knowledge/knowledge.md`.

## Vérifier

- Dis à la personne le chemin de la note modifiée et cite la ligne ajoutée.
- La ligne porte une date et une source.
- Aucun secret n'a été écrit.
