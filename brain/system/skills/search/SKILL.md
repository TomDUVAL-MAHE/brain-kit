---
name: search
description: Cherche une information dans le cerveau, en partant des notes d'entrée puis par recherche de texte, et répond en citant les notes. À lancer quand la personne dit « cherche dans mes notes », « qu'est-ce que j'ai sur ce sujet », « on avait décidé quoi pour ce projet », « retrouve ce que j'ai noté ».
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Recherche

## Quand l'utiliser

Pour toute question sur la personne, ses projets, ses collègues, ses décisions ou ce qu'elle a noté.

## Étapes

1. Reformule la question en quelques mots clés : noms de projets, de personnes, termes techniques, dates.
2. Ouvre `Home.md`, puis la note d'entrée du dossier le plus probable (`projects/projects.md`, `people/people.md`, `journal/journal.md`, `knowledge/knowledge.md`). Suis les liens vers les notes qui correspondent.
3. Si les notes d'entrée ne suffisent pas, lance la recherche de texte de ton outil dans tous les fichiers `.md` du cerveau, sans tenir compte de la casse. Essaie aussi les variantes (singulier, pluriel, synonyme).
4. Lis les passages trouvés. Pour une question datée, regarde aussi les notes du journal autour de cette date.
5. Réponds en commençant par la réponse, puis cite chaque note utilisée par son chemin.
6. Sépare ce qui est écrit dans une note de ce que tu en déduis.

## Quand rien n'est trouvé

- Dis clairement que le cerveau ne contient pas la réponse, et liste où tu as cherché.
- Si `system/sources.md` liste une source externe pertinente, propose de la consulter.
- Si la personne te donne la réponse, propose de la garder avec le skill `capture`.

## Ce qu'il écrit

Rien. Ce skill lit seulement.

## Vérifier

- Chaque affirmation de la réponse renvoie à une note citée.
- La personne peut ouvrir les chemins cités et retrouver le passage.
