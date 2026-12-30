# Foyer
Calendrier et liste de courses partagés, avec ajout à la voix. Appli web installable, sans étape de construction.

- `schema.sql` : à exécuter une fois dans Supabase (SQL Editor). Projet Supabase propre à Foyer.
- `config.js` : adresse et clé publique Supabase.
- Siri : le raccourci appelle la fonction `foyer_vocal` avec un jeton personnel (mode d'emploi dans Réglages).
- Google : « Dis Google, ouvre Foyer », puis dictée dans l'appli.
- Rappels la veille : `rappels/envoyer.mjs`, lancé chaque soir par GitHub Actions.
- Tests : `npm install && npm test` (base Postgres en mémoire + navigateur, Supabase simulé).
