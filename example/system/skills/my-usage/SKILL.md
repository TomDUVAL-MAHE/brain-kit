---
name: my-usage
description: Résume l'usage de l'assistant sur le poste (sessions, tokens, outils, erreurs) à partir des journaux de session locaux, sans rien envoyer. À lancer quand la personne dit « mon usage », « combien j'utilise l'assistant », « montre mes statistiques », « qu'est-ce que j'ai fait avec toi cette semaine ».
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Mon usage

## Quand l'utiliser

Quand la personne veut voir comment elle utilise l'assistant : nombre de sessions, volume de tokens, outils appelés, erreurs.

## Étapes

1. Lis le fichier `.brain-kit/telemetry.json` du dossier personnel (`~/.brain-kit/telemetry.json`). S'il existe et que `enabled` vaut `true`, le plugin de télémétrie est installé : passe la main au skill `my-usage` fourni par ce plugin et ne calcule rien toi-même. Arrête ce skill ici.
2. Sinon, place-toi dans le cerveau et lance `node system/scripts/usage.mjs --days 7`.
   - `--days <n>` change la période.
   - `--json` rend le résultat en JSON, utile pour le relire ou le comparer.
3. Le script lit les journaux de session que l'outil garde sur le poste et rend le nombre de sessions, les tokens, les outils les plus appelés et les erreurs.
4. Montre le résultat, puis commente-le en trois points au plus : ce qui ressort, ce qui surprend, une piste d'amélioration (par exemple un skill à créer pour une tâche répétée).
5. Si le script échoue ou ne trouve aucun journal, montre le message exact et dis ce qui manque.

## Confidentialité

Rien ne quitte le poste : le script lit des fichiers locaux et n'envoie rien. N'écris pas le contenu des sessions dans une note, seulement des chiffres.

## Ce qu'il écrit

Rien. Le résultat reste dans la conversation, sauf si la personne demande de le garder (skill `capture`).

## Vérifier

- La période affichée correspond à celle demandée.
- Chaque commentaire s'appuie sur un chiffre du résultat.
