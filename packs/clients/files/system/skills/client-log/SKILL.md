---
name: client-log
description: Note un échange ou une demande d'un client dans sa fiche du dossier clients, et crée la fiche si elle manque. À lancer quand la personne dit « note mon appel avec », « le client m'a demandé », « j'ai eu un mail de », « mets à jour la fiche client », « où en est la demande de ».
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Suivi client

## Quand l'utiliser

Après un échange avec un client (appel, mail, réunion), quand il fait une demande, ou quand la personne veut savoir où en est une demande.

## Étapes

1. Identifie le client : le nom de l'organisation. Le nom de fichier est `clients/<client>.md`, en minuscules, sans accent, avec des tirets.
2. Cherche la fiche dans `clients/` et dans la liste de `clients/clients.md`. Si elle n'existe pas, crée-la depuis `templates/client.md` : remplace `{{title}}` par le nom du client, `{{date}}` par la date du jour, et retire les lignes d'aide des sections que tu remplis. Ajoute un lien wiki vers la fiche dans la section « Fiches » de `clients/clients.md`.
3. Ajoute une ligne en haut de « Historique des échanges » : `- YYYY-MM-DD, <canal>, avec <nom et rôle> : ce qui en est sorti.`
4. Si l'échange contient une demande :
   - petite, elle tient en une ligne dans « Demandes en cours » de la fiche : date, demande, échéance, état ;
   - si elle demande du travail, crée `clients/<client>-request-<sujet>.md` depuis `templates/client-request.md`, mets un lien vers elle dans la fiche et dans « Demandes en cours » de `clients/clients.md`.
5. Une demande close : passe son état à « close », note la réponse et retire-la de « Demandes en cours ».
6. Si un interlocuteur est nouveau, ajoute-le dans « Interlocuteurs » avec son rôle. Propose une fiche dans `people/` avec le skill `update-person` s'il revient souvent.
7. Relie la fiche aux projets concernés, et mets `updated` à la date du jour dans chaque note modifiée.

## Ce qu'on n'écrit pas

- Rien de privé sur les interlocuteurs : ni santé, ni famille, ni opinion personnelle, ni coordonnée personnelle.
- Aucun secret : ni mot de passe, ni jeton, ni clé, ni accès que le client t'a confié.
- Aucune donnée de patient, ni donnée personnelle des clients du client.
- Si la personne te donne une information de ce genre, dis-le et ne l'écris pas.

## Ce qu'il écrit

- `clients/<client>.md`, créée ou complétée.
- `clients/<client>-request-<sujet>.md` pour une demande qui demande du travail.
- Les liens dans `clients/clients.md`.

## Vérifier

- Dis le chemin des notes modifiées et cite la ligne ajoutée à l'historique.
- La fiche est listée dans `clients/clients.md`.
