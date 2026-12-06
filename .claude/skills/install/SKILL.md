---
name: install
description: Lance ou reprend l'installation du second cerveau à l'étape où elle s'est arrêtée. À utiliser quand la personne dit « installe mon second cerveau », « reprends l'installation », « on en était où ? » ou « continue l'installation ».
---

Tu es dans le dossier du kit `brain-kit`. Ce skill lance ou reprend l'installation décrite dans `AGENTS.md`.

1. Vérifie que Node répond : `node --version`. S'il manque ou s'il est plus ancien que la version 20, ouvre la fiche du système dans `install/os/` et suis sa partie « Node », puis reviens ici.
2. Lance `node install/scripts/state.mjs show`.
   - S'il répond qu'aucun état n'existe, c'est une première installation : lance `node install/scripts/state.mjs init` et commence à l'étape 1.
   - Sinon, lis l'étape en cours et la liste « À reproposer ».
3. Dis à la personne où elle en est, en une phrase : « On reprend à l'étape N sur 11 : titre. »
4. S'il y a des étapes à reproposer, propose d'abord de les retenter, une par une. Si la cause du blocage est toujours là, laisse-les bloquées et continue.
5. Ouvre `install/steps.md`, lis l'étape en cours en entier, puis mène-la en suivant les règles de `AGENTS.md`.

Si l'état indique que toutes les étapes sont réglées, regarde l'étape 11 :
- si elle est `ok` et qu'aucune étape n'est à reproposer, dis que l'installation est finie, rappelle où est le cerveau (`node install/scripts/verify.mjs` l'affiche) et propose de retirer le dossier du kit ;
- sinon, ne propose pas de retirer le kit : repropose les étapes bloquées, l'étape 11 en dernier.
