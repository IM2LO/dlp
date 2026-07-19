# Balise

Balise est une application web personnelle de révision pour un opérateur de Discoveryland. Elle fonctionne entièrement dans le navigateur, sans compte, base de données, service distant, ressource externe ni transmission réseau.

> La bibliothèque démarre vide. Aucune procédure opérationnelle réelle ou fictive présentée comme réelle n’est préchargée.

## Lancer l’application

Le plus simple est de servir le dossier avec un serveur statique :

```bash
python -m http.server 8000
```

Puis ouvrir <http://localhost:8000>. Une fois les fichiers mis en cache par le service worker, l’application peut continuer à s’ouvrir hors ligne. Un double-clic sur `index.html` permet aussi d’utiliser les fonctions principales, mais le cache hors ligne et les modules JavaScript sont plus fiables via HTTP.

Pour GitHub Pages, publier la branche `main` depuis la racine du dépôt. Tous les chemins sont relatifs et compatibles avec une URL de projet (`/dlp/`).

## Fonctions principales

- ajout, modification, duplication, activation et suppression de contenus ;
- informations, procédures, classements, situations et modèle préparatoire de support visuel ;
- bibliothèque avec recherche et filtres par attraction, type, catégorie et tag ;
- flashcards, quiz à distracteurs issus uniquement d’autres réponses réelles de la bibliothèque, puzzles ordonnables, classements et premier réflexe ;
- sessions express, sessions ciblées et reprise après rafraîchissement ;
- progression locale avec quatre états de maîtrise et répétition espacée simple ;
- export complet ou bibliothèque seule, prévisualisation d’import, fusion et remplacement confirmé ;
- thème système, clair et sombre, navigation mobile basse et alternatives clavier/tactile.

## Stockage et sauvegardes

Les données sont réparties dans quatre clés `localStorage` préfixées et versionnées :

- `balise:library:v1`
- `balise:progress:v1`
- `balise:preferences:v1`
- `balise:session:v1`

Toutes les lectures et écritures passent par `js/storage.js`. Si une zone est corrompue ou d’une version inconnue, sa valeur brute n’est pas effacée : Balise propose de l’exporter avant une réinitialisation explicite.

Utiliser **Données et sauvegardes** pour créer régulièrement une sauvegarde JSON complète. Un import est validé et résumé avant modification. La fusion résout les identifiants en conservant, remplaçant ou dupliquant ; le remplacement exige une confirmation et propose d’abord un export.

## Organisation

- `index.html` — structure sémantique et écrans ;
- `css/styles.css` — variables, thèmes et responsive ;
- `js/storage.js` — couche de persistance centralisée ;
- `js/models.js` — normalisation et validation ;
- `js/content-form.js` — formulaires et éditeur d’étapes ;
- `js/library-view.js` — bibliothèque et actions CRUD ;
- `js/review-engine.js` — sélection et compatibilité des exercices ;
- `js/session-runner.js` — interactions des cinq modes de révision ;
- `js/progress.js` — maîtrise et répétition espacée ;
- `js/data-transfer.js` — import et export JSON ;
- `js/import-utils.js` — fusion et nettoyage des sauvegardes importées ;
- `js/app.js` — navigation et coordination des vues ;
- `SCHEMA.md` — schéma JSON documenté ;
- `sw.js` — cache statique hors ligne.

## Sécurité

Les saisies et imports sont normalisés, bornés et rendus avec `textContent` ou des nœuds DOM. L’application n’utilise ni `innerHTML`, ni `eval`, ni exécution dynamique. Les suppressions et remplacements demandent une confirmation explicite.
