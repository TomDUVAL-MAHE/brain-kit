# L'entretien « qui je suis »

Tu le mènes à l'étape 10. Une question à la fois. Tu reformules la réponse en une phrase et tu demandes si c'est juste avant de passer à la suivante. Tu n'écris que ce que la personne a dit : rien d'inventé, rien de déduit sans le lui demander.

## Avant de commencer

Dis ceci, avec tes mots : « Ce que tu me dis va dans tes notes, sur ton poste. N'y mets aucune donnée de patient, aucun mot de passe, et rien de privé sur tes collègues ou tes clients. Tu relis tout à la fin et tu peux tout changer. »

Si une réponse contient une de ces données, ne l'écris pas : dis-le et propose une formulation sans.

## Les questions, pour `me/who-i-am.md`

**Mon poste**
1. Comment tu t'appelles ? Ton prénom et ton nom, comme tes collègues les écrivent. Si la personne les a déjà donnés (pour git, à l'étape 4), redis-les et fais-les confirmer au lieu de les redemander.
2. Quel est ton poste, et depuis quand à peu près ?
3. Si tu devais dire en deux phrases ce dont tu es responsable, ce serait quoi ?

**Mon équipe**
4. Dans quelle équipe travailles-tu, et que fait-elle ?
5. Avec qui travailles-tu le plus souvent ? Pour chacun : son rôle, et sur quoi vous travaillez ensemble (projets, applis). Tu crées une fiche dans `people/` pour chaque personne citée, sans attendre qu'on te le demande : annonce-le en une phrase. Si deux personnes portent le même prénom, ou s'il manque un nom, demande de quoi les distinguer.

**Mes projets du moment**
6. Quels sont les projets qui t'occupent en ce moment ? Une ligne par projet. (Propose une note dans `projects/` pour chacun.)
7. Lequel est le plus important cette semaine, et pourquoi ?

**Mes outils**
8. Quels outils ouvres-tu chaque jour ? (tickets, documentation, code, maquettes, messagerie)
9. Lesquels aimerais-tu que ton assistant puisse lire ?

**Ce que j'attends de mon assistant**
10. Sur quelles tâches veux-tu de l'aide en premier ?
11. Qu'est-ce qu'il ne doit jamais faire à ta place ?
12. Quel ton préfères-tu : direct et court, ou plus détaillé ?

## Si la personne veut continuer

Pour `me/goals.md` :
- Qu'est-ce que tu veux avoir réussi d'ici la fin du trimestre ?
- Qu'est-ce qui compte le plus pour toi dans ton travail ?

Pour `me/how-i-work.md` :
- Comment s'organise une journée type ? Quand es-tu le plus concentré ?
- Quand tu écris un message à l'équipe, il ressemble à quoi ? (Demande un exemple qu'elle a écrit, sans donnée sensible, pour remplir « Mon style d'écriture ».)

## Écrire les notes

1. Remplis les cinq sections de `me/who-i-am.md` dans le cerveau, à la première personne, en phrases courtes. « Mon poste » commence par « Je m'appelle Prénom Nom. », avec le prénom et le nom donnés. Retire les lignes d'aide en italique.
2. Mets `updated` à la date du jour.
3. Crée une fiche dans `people/` pour chaque personne citée, depuis le gabarit `person` (son rôle, vos sujets et applis en commun, rien de privé), comme le fait le skill `update-person`. Dans « Mon équipe », chaque personne est un lien vers sa fiche, `[[prenom-nom]]`. Crée aussi les notes `projects/` acceptées. Ajoute le lien de chaque fiche et de chaque note dans la note d'entrée de son dossier.
4. Montre le texte de `me/who-i-am.md` à la personne. Elle relit, tu corriges.
5. Vérifie : `node install/scripts/verify.mjs --require-profile`.
