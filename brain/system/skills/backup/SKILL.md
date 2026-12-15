---
name: backup
description: Sauvegarde le cerveau dans le dossier choisi (un fichier git bundle, tout l'historique), dit où en sont les sauvegardes, règle ou retire la sauvegarde quotidienne, ou restaure le cerveau depuis une sauvegarde. À lancer quand la personne dit « sauvegarde mon cerveau », « où sont mes sauvegardes », « la sauvegarde a marché ? », « arrête la sauvegarde », « restaure mon cerveau ».
---

Le cerveau est le dossier dont le chemin est donné dans les instructions de ton compte ; si tu es déjà dedans, c'est le dossier courant.

# Sauvegarde

## Ce que fait le script

Le script `system/scripts/backup.mjs` :

- valide d'abord les notes en attente par un commit local, même sans identité git réglée ;
- écrit un fichier `cerveau-AAAA-MM-JJ-HHMM.bundle` (tout l'historique du cerveau, en un fichier) dans le dossier de sauvegarde, souvent dans le drive de la personne ;
- garde les 7 plus récents et supprime les plus anciens, rien d'autre ;
- sous Windows, peut être lancé chaque jour par une tâche planifiée, sans fenêtre et sans droits d'administrateur.

Le cerveau lui-même reste hors du drive : seule la sauvegarde y va.

## Étapes

Place-toi dans le cerveau, puis selon la demande :

- **Où en est la sauvegarde** : `node system/scripts/backup.mjs status`. Dis le dossier, la date de la dernière sauvegarde et si elle a réussi. Si elle a échoué, lis l'erreur et explique-la.
- **Sauvegarder maintenant** : `node system/scripts/backup.mjs run`. Dis le chemin du fichier écrit.
- **Régler la sauvegarde quotidienne** : montre d'abord `node system/scripts/backup.mjs schedule --dry-run`, puis, avec l'accord de la personne, `node system/scripts/backup.mjs schedule` (ajoute `--to "<dossier>"` pour un autre dossier que celui proposé).
- **Arrêter la sauvegarde quotidienne** : avec l'accord de la personne, `node system/scripts/backup.mjs unschedule`. Les sauvegardes déjà faites restent.
- **Restaurer** : choisis le fichier le plus récent du dossier de sauvegarde, puis `node system/scripts/backup.mjs restore --from "<fichier>" --to "<nouveau dossier>"`. Le nouveau dossier doit être vide ou absent, et hors du drive. Suis ensuite les étapes que le script affiche.

## Ce qu'il écrit

- Un commit local si des notes étaient en attente.
- Un fichier `.bundle` dans le dossier de sauvegarde.
- Le réglage et le résultat de la dernière sauvegarde dans `.brain-kit/backup.json`, dans le dossier personnel.

## Vérifier

- `status` affiche une dernière sauvegarde réussie, avec sa date.
