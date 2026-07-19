export const SCHEMA_VERSION = 1;

export const STORAGE_KEYS = Object.freeze({
  library: 'balise:library:v1',
  progress: 'balise:progress:v1',
  preferences: 'balise:preferences:v1',
  session: 'balise:session:v1',
});

export const ATTRACTIONS = Object.freeze([
  { id: 'star-tours', name: 'Star Tours', shortName: 'Star Tours', color: 'var(--star-tours)' },
  { id: 'space-mountain', name: 'Space Mountain', shortName: 'Space Mountain', color: 'var(--space-mountain)' },
  { id: 'nautilus', name: 'Nautilus', shortName: 'Nautilus', color: 'var(--nautilus)' },
  { id: 'discoveryland-theatre', name: 'Discoveryland Theatre', shortName: 'DL Theatre', color: 'var(--theatre)' },
  { id: 'discoveryland', name: 'Discoveryland — général', shortName: 'Discoveryland', color: 'var(--discoveryland)' },
]);

export const CONTENT_TYPES = Object.freeze({
  information: 'Information',
  procedure: 'Procédure',
  classification: 'Classement',
  situation: 'Situation',
  visual: 'Support visuel',
});

export const REVIEW_MODES = Object.freeze({
  flashcard: 'Flashcard',
  quiz: 'Quiz',
  procedure: 'Puzzle de procédure',
  classification: 'Classement rapide',
  reflex: 'Premier réflexe',
});

export const MASTERY = Object.freeze({
  new: 'À découvrir',
  fragile: 'Fragile',
  learning: 'En cours d’acquisition',
  solid: 'Solide',
});

export const ROUTES = Object.freeze({
  accueil: 'home',
  reviser: 'review',
  bibliotheque: 'library',
  ajouter: 'add',
  progression: 'progress',
});

export const ROUTE_META = Object.freeze({
  home: { hash: 'accueil', eyebrow: 'Tableau de bord', title: 'Bonjour' },
  review: { hash: 'reviser', eyebrow: 'Composer une session', title: 'Réviser' },
  library: { hash: 'bibliotheque', eyebrow: 'Contenus personnels', title: 'Bibliothèque' },
  add: { hash: 'ajouter', eyebrow: 'Nouvelle fiche', title: 'Ajouter' },
  progress: { hash: 'progression', eyebrow: 'Repères utiles', title: 'Progression' },
  session: { hash: 'session', eyebrow: 'Session en cours', title: 'Révision' },
});

export const DEFAULT_CATEGORIES = Object.freeze([
  'Accès', 'Communication', 'Connaissances générales', 'Matériel', 'Priorités',
  'Procédures', 'Responsabilités', 'Sécurité', 'Situations particulières', 'Vocabulaire',
]);
