export const STEPS = [
  { id: 1, key: 'welcome', title: 'Accueil' },
  { id: 2, key: 'inventory', title: 'Inventaire du poste' },
  { id: 3, key: 'choices', title: 'Choix' },
  { id: 4, key: 'build', title: 'Construction' },
  { id: 5, key: 'reader', title: 'Lecteur de notes' },
  { id: 6, key: 'tool-settings', title: "Réglages de l'outil" },
  { id: 7, key: 'connectors', title: "Connecteurs, outils et doc d'équipe" },
  { id: 8, key: 'company-base-read', title: "Socle d'entreprise : lecture" },
  { id: 9, key: 'company-base-propose', title: "Socle d'entreprise : remontée" },
  { id: 10, key: 'who-i-am', title: 'Qui je suis' },
  { id: 11, key: 'usage', title: "Suivi d'usage" },
  { id: 12, key: 'tests', title: 'Tests' },
  { id: 13, key: 'closing', title: 'Clôture' },
];

export const STATUSES = ['todo', 'in_progress', 'ok', 'blocked', 'not_for_role'];
export const SETTLED = ['ok', 'blocked', 'not_for_role'];
export const NEEDS_REASON = ['blocked', 'not_for_role'];
export const STATUS_LABELS = {
  todo: 'à faire',
  in_progress: 'en cours',
  ok: 'ok',
  blocked: 'bloquée',
  not_for_role: 'pas pour mon métier',
};
