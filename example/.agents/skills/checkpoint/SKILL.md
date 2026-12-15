---
name: checkpoint
description: Écrit un point de reprise dans le cockpit du chantier en cours, ou dans la note du jour sans cockpit, pour qu'une autre session reparte sans rien réexpliquer. À lancer quand la conversation devient longue, avant une compaction ou une pause, ou quand la personne dit « fais un point de reprise », « sauvegarde où on en est », « je fais une pause ».
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Point de reprise

## Quand l'utiliser

Quand la conversation devient longue, avant qu'elle soit compactée, avant une pause ou à la fin d'une session dont le travail n'est pas fini.

## Étapes

1. Trouve où écrire. Le cockpit actif est celui du chantier travaillé dans cette conversation ; sinon, s'il n'y en a qu'un dans « Chantiers en cours » de `projects/cockpits/cockpits.md` et qu'il correspond au travail, c'est lui. Dans le doute, pose une seule question.
2. Sans cockpit actif, écris dans la note du jour `journal/YYYY-MM-DD.md`. Si elle n'existe pas, crée-la depuis `templates/day.md` et ajoute son lien wiki en haut de la section « Notes » de `journal/journal.md`.
3. Rédige la section « Reprise » avec les cinq lignes du gabarit `templates/cockpit.md`, chacune courte et vérifiable :
   - **Objectif** : ce que la session cherchait à obtenir.
   - **Décisions prises** : chaque décision avec sa raison en quelques mots.
   - **Fichiers touchés** : les chemins, relatifs au dossier de travail, créés ou modifiés.
   - **Ce qui reste** : ce qui n'est pas fait, et ce qui bloque.
   - **Prochaine action** : la première chose à faire en reprenant, assez précise pour être lancée telle quelle.
4. Remplace la section « Reprise » si elle existe déjà : elle ne garde que le dernier point. Dans la note du jour, ajoute-la à la fin si elle manque. Dans un cockpit, reporte aussi chaque nouvelle décision, datée, au journal des décisions.
5. N'écris ni secret ni donnée nominative de client, et rien que la personne n'a pas dit ou fait dans la conversation.
6. Mets `updated` à la date du jour, puis montre la section écrite et le chemin de la note.

## Ce qu'il écrit

- La section « Reprise » du cockpit actif, ou de la note du jour.

## Vérifier

- La prochaine action se lance sans relire la conversation.
- Il n'y a qu'une section « Reprise » dans la note.
