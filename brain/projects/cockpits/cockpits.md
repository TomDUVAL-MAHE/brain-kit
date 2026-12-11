---
type: hub
created: __CREATED__
updated: __CREATED__
---

# Cockpits de chantier

Un cockpit est la note de pilotage d'un chantier en cours : un travail en plusieurs étapes, repris d'une session à l'autre. Il permet à l'assistant de reprendre là où tu t'étais arrêté, sans tout réexpliquer.

Une note par chantier en cours : `projects/cockpits/<chantier>.md`, créée depuis le gabarit `cockpit` de `templates/`. Elle porte :

- l'objectif du chantier ;
- le critère de fin, qui dit quand il est terminé ;
- les étapes, cochées au fur et à mesure ;
- l'état, mis à jour à chaque session ;
- la reprise, écrite par le skill `checkpoint` avant une pause ;
- le journal des décisions, daté.

Le skill `cockpit` ouvre, reprend ou ferme un cockpit.

## Chantiers en cours

<!-- Un lien wiki par cockpit ouvert, suivi de son objectif en une phrase. -->

## Chantiers fermés

<!-- Quand un chantier est fini, déplace son lien ici. -->
