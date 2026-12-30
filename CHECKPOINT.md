# Foyer — point de sauvegarde du 30 décembre 2026

## Demande
Appli mobile avec un calendrier commun et une liste de courses partagée, alimentée à la voix (Siri et Google).

Choix retenus : iPhone et Android, usage couple / famille, pas de store, Siri en deux temps (« Dis Siri, liste de courses », puis « du riz »).

## État
| Étape | État |
|---|---|
| Appli (courses, calendrier, comptes, invitation par code) | Faite |
| Tests base + navigateur (`npm test`) | Passent, avec Supabase simulé |
| Tables dans Supabase (`schema.sql`) | Faites et droits vérifiés dans le projet `foyer` (`wnrpoxuxymhfdbrskcxz`) le 30 décembre 2026 (migration `foyer_schema_initial`) |
| Connecteur Supabase de Claude Code | Autorisé, sur le projet `foyer` |
| `config.js` | Fait : pointe vers le projet `foyer` |
| Dépôt GitHub et mise en ligne | Fait : https://mateocaestecker2022-arch.github.io/foyer/ (dépôt public `foyer`, branche `main`) |
| Commit git | Fait, chaque envoi sur `main` met le site à jour |
| Site URL et Redirect URLs dans Supabase | **À faire** : encore sur `http://localhost:3000` (contrôlé le 30 décembre 2026) |
| Essais réels : Siri, « Dis Google, ouvre Foyer », synchro en direct | **À faire** |

## Reprendre
Ne pas créer de compte dans l'appli avant la fin de l'étape 1 : le lien de confirmation mènerait à une page morte.
1. Projet Supabase `foyer`, Authentication > URL Configuration : mettre `https://mateocaestecker2022-arch.github.io/foyer/` en Site URL et en Redirect URLs.
2. Sur chaque téléphone : ouvrir le lien, l'ajouter à l'écran d'accueil, créer un compte. La première personne crée le foyer, les autres entrent son code.
3. iPhone : créer le raccourci décrit dans Réglages. Android : cocher « Écouter dès l'ouverture ».

## Décisions techniques
- Appli web installable en JavaScript simple, sans étape de construction.
- Projet Supabase propre à Foyer (`wnrpoxuxymhfdbrskcxz`), séparé de celui de budget-spa (`pgocmfqnatzsxyihkjra`), auquel il ne faut plus toucher.
- `config.js` ne contient que la clé publique. Ne jamais y mettre la clé `service_role`.
- Session enregistrée sous `foyer-session`, car budget-spa partage le même domaine github.io.
- Siri appelle la fonction `foyer_vocal` avec un jeton personnel, qui permet d'ajouter des articles mais pas de lire la liste.
- Google : aucune méthode documentée trouvée pour envoyer du texte à une appli perso, d'où la dictée à l'ouverture.

## Points d'attention
- Après la publication, vérifier que le lien de confirmation reçu par email mène à Foyer : ajouter son adresse aux « Redirect URLs » de Supabase (Authentication > URL Configuration).
- Supabase gratuit se met en pause après environ une semaine sans activité.
- Pas de rappels ni de notifications pour le calendrier.

## Fichiers
`index.html`, `style.css`, `app.js` : l'appli · `config.js` : adresse et clé publique · `schema.sql` : base · `sw.js`, `manifest.webmanifest`, `icons/` : installation et hors connexion · `tests/` : tests
