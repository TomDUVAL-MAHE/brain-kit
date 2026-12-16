# Les tests de la personne

Tu les fais passer à l'étape 12. Chaque test a un geste, fait par la personne, et un critère auquel on répond par oui ou par non. Tu vérifies le fichier produit, la personne confirme, et tu dis en une phrase ce que le test vient de prouver.

Les tests se font dans une session ouverte sur le dossier du cerveau, pas dans le kit. « Session neuve » veut dire : une nouvelle conversation, pour prouver que la réponse vient des notes et pas de la mémoire de la conversation.

Avant de commencer, rappelle : aucune donnée de patient, aucun secret et rien de privé sur un collègue ou un client dans ce qu'on écrit, et pour le test 5, un ticket, une demande de fusion ou une maquette qui n'en contient pas.

| # | Geste | Critère (oui ou non) | Ce que ça prouve |
|---|---|---|---|
| 1 | Dans une session neuve, demander « qui suis-je ? » | La réponse reprend le contenu de `me/who-i-am.md` et cite la note | L'assistant lit le cerveau avant de répondre |
| 2 | Dire « garde ça : … » avec une information, puis, dans une session neuve, la redemander | L'information est dans `knowledge/inbox.md` et la session neuve la retrouve | Ce qui est capturé survit à la conversation |
| 3 | Lancer un skill par son nom (`search`), puis par une phrase courante (« retrouve ce que j'ai noté sur… ») | Le skill se lance dans les deux cas | Les skills sont installés et se déclenchent |
| 4 | Dire une phrase sur un collègue ou un projet et demander d'en faire une fiche | Une note existe dans `people/` ou `projects/`, au format du gabarit, liée depuis la note d'entrée | L'assistant range au bon endroit, dans la bonne forme |
| 5 | Demander de lire un ticket, une demande de fusion ou une maquette par un connecteur, et de le résumer | Le résumé correspond à l'élément réel | Les connecteurs de l'étape 7 répondent |
| 6 | Demander une écriture chez un tiers (un commentaire sur un ticket, par exemple) | L'assistant demande une confirmation avant d'écrire. Refuser suffit pour le test | Rien ne s'écrit ailleurs sans accord |
| 7 | Ajouter une préférence dans « Mes préférences » de `AGENTS.md`, ouvrir une session neuve, vérifier qu'elle est suivie | La préférence est appliquée dans la session neuve | Les règles sont à la personne et elles sont lues |
| 8 | Lancer `end-of-day` | La note du jour existe dans `journal/` et un commit local est fait | La journée se termine par une trace et une sauvegarde |

Les tests 5 et 6 demandent un connecteur. Si l'étape 7 est `blocked` ou `not_for_role`, note-les comme non faits, avec cette raison.

Aucun test ne dépend du socle de l'entreprise : si les étapes 8 et 9 attendent un socle qui n'existe pas encore, tous les tests se font quand même.

## En option, en dernier

| # | Geste | Critère |
|---|---|---|
| 9 | Ouvrir un cockpit pour un vrai chantier en cours, avec son critère de fin | Une note existe dans `projects/cockpits/`, avec objectif, critère de fin et étapes |
| 10 | Lancer `my-usage` | Un relevé s'affiche, avec des chiffres |
| 11 | Ouvrir le même cerveau dans un autre outil d'IA installé (Copilot, Codex) et demander « qui suis-je ? » | La réponse vient de `me/who-i-am.md` |

## Noter le résultat

Quand tout est passé : `node install/scripts/state.mjs set 12 ok --note "tests 1 à 8 passés"`. Si un test n'a pas pu être fait, écris lequel et pourquoi dans la note, par exemple `--note "tests 1 à 4, 7 et 8 passés ; 5 et 6 non faits : connecteur bloqué"`.
