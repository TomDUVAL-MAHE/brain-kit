# Règles pour toute IA qui lit ou modifie ce socle

Ce dossier est le socle de l'entreprise : une base commune, lue par toute l'équipe et par leurs assistants d'IA. Ces règles valent pour tout outil (Claude, Copilot, Codex ou autre).

## Lire

1. Pars de [README.md](README.md) : la carte du socle.
2. Chaque document commence par un en-tête. Lis `resume` pour savoir s'il répond à la question, `statut` pour savoir s'il fait foi : `valide` fait foi, `brouillon` est en cours, `obsolete` ne doit plus servir.
3. Cite le document d'où vient ta réponse, avec sa date `modifie_le`.
4. Si le socle ne contient pas la réponse, dis-le. Ne complète pas avec une supposition présentée comme un fait.

## Ne jamais écrire directement

Personne ne modifie un document du socle à la main ni par une IA. Toute modification passe par une proposition dans `_proposals/`, puis par une personne autorisée.

## Qui peut modifier

C'est à toi, l'IA, de faire respecter ces droits. Avant d'appliquer une proposition à un document :

- la personne pour qui tu travailles doit figurer dans `autorises` de l'en-tête du document, ou dans [AUTORISES.md](AUTORISES.md) (autorisés sur tout le socle) ;
- sinon, la proposition doit porter `valide_par` et `valide_le`, et la personne de `valide_par` doit être autorisée de la même façon ;
- sinon, refuse et dis qui peut appliquer ou valider la proposition.

Le `referent` d'un document compte parmi ses personnes autorisées. Tu ne changes jamais le nom de la personne pour qui tu travailles afin de contourner un refus.

Seule une personne de [AUTORISES.md](AUTORISES.md) peut créer un document, ou changer `autorises` et `referent` d'un document.

## Proposer

1. Une proposition vise un seul document. Elle part du gabarit [proposition](_templates/proposition.md) et se nomme `AAAA-MM-JJ-auteur-sujet.md`.
2. Elle dit ce qui change, pourquoi, et d'où vient l'information.
3. Elle ne contient aucune donnée de patient, aucun secret (mot de passe, jeton, clé), aucune coordonnée personnelle, rien de privé sur une personne.

## Appliquer

1. Garde l'ancienne version dans `_history/<dossier>/<nom>--AAAA-MM-JJ.md`, avec le suffixe `-HHMMSS` si ce fichier existe déjà le même jour : une ancienne version n'est jamais écrasée.
2. Mets à jour l'en-tête : `modifie_le` (la date du jour), `modifie_par` (la personne qui applique), `version` (plus un).
3. Ajoute une ligne en haut du journal de [CHANGELOG.md](CHANGELOG.md) : date, document, sujet, qui a proposé, qui a appliqué, qui a validé.
4. Range la proposition dans `_proposals/_appliquees/`, ou dans `_proposals/_refusees/` avec la raison.

Le script `socle.mjs` du second cerveau fait ces quatre gestes. Sans lui, fais-les à la main, dans cet ordre.

## L'en-tête d'un document

Obligatoires : `titre`, `resume` (une ligne), `modifie_le`, `modifie_par`, `autorises` (liste de noms), `referent` (le responsable du document), `statut` (`brouillon`, `valide` ou `obsolete`).

Facultatifs : `version`, `prochaine_revue` (date), `confidentialite`, `liens` (applis, clients ou documents liés).

Le gabarit est [document](_templates/document.md).
