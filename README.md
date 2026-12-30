# Foyer
Calendrier et liste de courses partagés, avec ajout à la voix. Appli web installable, sans étape de construction.

- `schema.sql` : à exécuter une fois dans Supabase (SQL Editor). Même projet que budget-spa, tables séparées `foyers` et `foyer_*`.
- `config.js` : adresse et clé publique Supabase.
- Siri : le raccourci appelle la fonction `foyer_vocal` avec un jeton personnel (mode d'emploi dans Réglages).
- Google : « Dis Google, ouvre Foyer », puis dictée dans l'appli.
- Tests : `npm install && npm test` (base Postgres en mémoire + navigateur, Supabase simulé).
