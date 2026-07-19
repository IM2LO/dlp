# Schéma de données Balise — version 1

Un export possède cette enveloppe :

```json
{
  "schemaVersion": 1,
  "exportedAt": "2026-07-19T12:00:00.000Z",
  "exportType": "complete",
  "contents": [],
  "progress": { "schemaVersion": 1, "records": {}, "history": [] },
  "preferences": { "schemaVersion": 1, "theme": "system" }
}
```

`exportType` vaut `complete` ou `library`. La progression et les préférences sont absentes d’un export de bibliothèque seule.

## Champs communs

Tous les contenus possèdent :

| Champ | Type | Rôle |
|---|---|---|
| `id` | chaîne | identifiant stable, indépendant du titre et de la position |
| `type` | chaîne | `information`, `procedure`, `classification`, `situation` ou `visual` |
| `title` | chaîne | titre affiché |
| `attractionIds` | tableau de chaînes | une ou plusieurs portées connues |
| `category` | chaîne | catégorie personnelle |
| `tags` | tableau de chaînes | libellés de recherche |
| `enabled` | booléen | disponibilité dans les sessions |
| `flagged` | booléen | contenu marqué à revérifier |
| `createdAt`, `updatedAt` | date ISO 8601 | dates techniques |

Les champs communs facultatifs sont `source`, `verifiedAt`, `importance`, `difficulty` et `note`.

## Exemple fictif d’information

Cet exemple est volontairement abstrait et ne décrit aucune procédure réelle :

```json
{
  "id": "cnt_exemple-fictif",
  "type": "information",
  "title": "Exemple fictif — quel code correspond au module imaginaire Aurore ?",
  "question": "Exemple fictif — quel code correspond au module imaginaire Aurore ?",
  "answer": "Code fictif ALPHA-7",
  "explanation": "Donnée inventée uniquement pour illustrer le schéma.",
  "alternatives": ["ALPHA 7"],
  "attractionIds": ["discoveryland"],
  "category": "Exemple fictif",
  "tags": ["démonstration", "fictif"],
  "enabled": true,
  "flagged": false,
  "createdAt": "2026-07-19T12:00:00.000Z",
  "updatedAt": "2026-07-19T12:00:00.000Z"
}
```

## Champs spécifiques

- **Information** : `question`, `answer`, `explanation`, `alternatives[]`.
- **Procédure** : `steps[]`, `decoys[]`, `variants[]`, `conditions[]`, `flowVersion`. Chaque étape possède `id`, `text`, `explanation`, `importance`, `critical`, `hint`, `order`. `flowVersion` prépare l’ajout futur d’embranchements sans migration destructive.
- **Classement** : `groups[]`, `items[]`, `shuffle`. Chaque élément possède `id`, `text`, `group`, `explanation`.
- **Situation** : `context`, `expectedAction`, `firstAction`, `importantInformation[]`, `distractorInformation[]`, `errorsToAvoid[]`, `explanation`, `phases[]`.
- **Support visuel** : `description`, `asset` (réservé, actuellement `null`) et `zones[]` (réservé).

## Progression

`records` est un objet indexé par identifiant de contenu. Un enregistrement conserve notamment `presentations`, `successes`, `failures`, `lastReviewedAt`, `recentResult`, `confidence`, `lastErrorType`, `nextReviewAt`, `mastery` et `highConfidenceError`.

`mastery` vaut `new`, `fragile`, `learning` ou `solid`. `history` contient au plus 500 événements récents afin de garder un stockage léger.
