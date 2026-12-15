# Socle de l'entreprise

La base commune de l'équipe : comment l'entreprise fonctionne, ses applis, ses designs, ses clients. Chaque personne en a une copie en lecture seule dans son second cerveau, mise à jour chaque jour. Toute IA qui travaille pour l'équipe lit d'abord [AGENTS.md](AGENTS.md).

## La carte

| Dossier | Ce qu'on y trouve |
|---|---|
| `fonctionnement/` | l'organisation, les règles, les façons de faire |
| `applis/` | une fiche par application : à quoi elle sert, comment elle marche, qui s'en occupe |
| `designs/` | le système de design, les règles visuelles, où sont les maquettes |
| `clients/` | une fiche par client : le contexte, le périmètre, les interlocuteurs par rôle |
| `_gabarits/` | la forme d'un document et d'une proposition |
| `_propositions/` | les propositions de modification, en attente, appliquées ou refusées |
| `_historique/` | les anciennes versions des documents modifiés |

Ces dossiers métier sont un point de départ : l'équipe les adapte. Les dossiers qui commencent par `_` et les fichiers de la racine font marcher le socle, ils gardent leur nom.

## Fichiers de la racine

- [AGENTS.md](AGENTS.md) : les règles pour toute IA.
- [AUTORISES.md](AUTORISES.md) : les personnes autorisées à modifier tout le socle.
- [CHANGELOG.md](CHANGELOG.md) : qui a changé quoi, et quand.

## Modifier un document

Personne n'écrit directement dans un document. On propose, une personne autorisée applique :

1. Une proposition est déposée dans `_propositions/` (souvent par le second cerveau de quelqu'un, à sa fin de journée).
2. Une personne autorisée pour le document la relit. Elle l'applique, la valide pour qu'une autre l'applique, ou la refuse.
3. À l'application, l'ancienne version part dans `_historique/`, l'en-tête du document est mis à jour, et une ligne s'ajoute au [CHANGELOG.md](CHANGELOG.md).

Le partage n'a pas d'historique propre : `_historique/` et le journal en tiennent lieu.
