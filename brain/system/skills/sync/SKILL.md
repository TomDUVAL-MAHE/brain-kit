---
name: sync
description: Recopie les skills de system/skills vers les dossiers que chaque outil lit, dans le cerveau et dans le compte, et réécrit le bloc d'instructions du compte. À lancer après une création ou une modification de skill, ou quand la personne dit « synchronise les skills », « mon skill n'apparaît pas », « lance sync ».
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Synchronisation des skills

## Quand l'utiliser

- Après chaque création, modification ou suppression d'un skill dans `system/skills/`.
- Quand un skill ne s'affiche pas dans l'outil.

## Ce que fait le script

Le script `system/scripts/sync-skills.mjs` :

- recopie `system/skills/` vers `.claude/skills` et `.agents/skills` du cerveau ;
- recopie les skills vers les dossiers de skills du compte, pour qu'ils marchent depuis n'importe quel dossier ;
- réécrit le bloc d'instructions du compte, qui donne le chemin du cerveau.

La source reste `system/skills/` : ne modifie jamais les copies.

## Étapes

1. Place-toi dans le cerveau.
2. Lance `node system/scripts/sync-skills.mjs`.
3. Si la personne ne veut pas toucher à son compte, lance plutôt `node system/scripts/sync-skills.mjs --project-only` : seules les copies du cerveau sont mises à jour.
4. Lis la sortie du script et résume-la en quelques lignes : skills copiés, dossiers mis à jour, avertissements ou erreurs.
5. En cas d'erreur, montre le message exact et propose une correction ; ne contourne pas le script en copiant à la main.

## Ce qu'il écrit

- Les copies des skills dans `.claude/skills` et `.agents/skills` du cerveau.
- Sans `--project-only` : les copies dans les dossiers du compte et le bloc d'instructions du compte.

## Vérifier

- Le résumé liste le skill créé ou modifié.
- Dans une nouvelle session, le skill apparaît dans la liste des skills de l'outil.
