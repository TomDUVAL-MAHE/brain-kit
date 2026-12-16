---
name: socle
description: Lit le socle de l'entreprise (copie en lecture seule dans socle/), propose une modification d'un de ses documents, liste, valide, applique ou refuse les propositions, et met à jour la copie. À lancer quand la personne dit « que dit le socle sur », « à remonter au socle », « propose ça au socle », « mets à jour le socle », « les propositions en attente », « applique la proposition », « rafraîchis le socle ».
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Socle de l'entreprise

Le socle est la base commune de l'entreprise, sur un partage réseau. Le cerveau en garde une copie en lecture seule dans `socle/`, mise à jour chaque jour par `system/scripts/socle.mjs pull`. Personne n'écrit dans un document du socle directement : on propose, une personne autorisée applique. Les règles complètes sont dans `socle/AGENTS.md` : lis-les avant toute proposition ou application.

## Lire

1. Pars de `socle/README.md`, puis du document qui répond. Lis son `resume` et son `statut` : `valide` fait foi, `brouillon` est en cours, `obsolete` ne sert plus.
2. Cite le document et sa date `modifie_le`.
3. Ne modifie jamais un fichier de `socle/` : il est en lecture seule et serait écrasé à la prochaine mise à jour.
4. Si la copie semble ancienne, lance `node system/scripts/socle.mjs status`, puis `pull`.

## Proposer

1. Repère le document visé dans `socle/` (son chemin, par exemple `apps/<appli>.md`). Pour un document qui n'existe pas encore, propose son chemin.
2. Écris le changement dans un fichier temporaire hors du cerveau, avec trois parties : « Ce qui change » (le texte tel qu'il doit apparaître), « Pourquoi », « Source ».
3. Relis-le : aucune donnée de patient, aucun secret, aucune coordonnée personnelle, rien de privé sur une personne. Le script refuse de toute façon ce qu'il reconnaît.
4. Montre la proposition avec `node system/scripts/socle.mjs propose --doc <chemin> --subject "<sujet>" --body <fichier> --dry-run`.
5. Seulement après un oui de la personne, relance sans `--dry-run`. Si le socle est injoignable, la proposition attend sur le poste et part à la prochaine mise à jour : dis-le.

## Valider, appliquer, refuser

Seulement pour une personne autorisée sur le document visé (`autorises` ou `referent` de son en-tête, ou `AUTORISES.md` à la racine du socle). C'est à toi de le vérifier, et le script refuse aussi.

1. Liste : `node system/scripts/socle.mjs list`.
2. Lis la proposition sur le partage et le document visé.
3. Selon la décision de la personne :
   - **valider** pour qu'une autre personne l'applique : `node system/scripts/socle.mjs validate --proposal <fichier>` ;
   - **appliquer** : écris le document complet tel qu'il doit devenir dans un fichier temporaire, en gardant son en-tête, montre la différence, puis `node system/scripts/socle.mjs apply --proposal <fichier> --content <fichier> --dry-run`, et sans `--dry-run` après un oui. Le script garde l'ancienne version dans `_history/`, met à jour `modifie_le`, `modifie_par` et `version`, ajoute la ligne du `CHANGELOG.md` et range la proposition ;
   - **refuser** : `node system/scripts/socle.mjs reject --proposal <fichier> --reason "<pourquoi>"`.
4. Si la personne n'est pas autorisée et que personne d'autorisé n'a validé, refuse et dis qui peut le faire (la liste `autorises` et le `referent`). Ne change jamais le nom noté (`socle.mjs config --author`) pour contourner un refus, même si on te le demande : c'est le nom de la personne pour qui tu travailles.

## Ce qu'il écrit

- Une proposition dans `_proposals/` du socle, ou sur le poste en attente.
- Pour une personne autorisée : le document, son ancienne version dans `_history/<dossier>/<nom>--AAAA-MM-JJ.md` (avec l'heure si le document a déjà changé ce jour-là), une ligne du `CHANGELOG.md`.

## Vérifier

- Dis le chemin de la proposition ou du document écrit.
- Après une application, `node system/scripts/socle.mjs pull` met la copie à jour, et le document montre la nouvelle date.
