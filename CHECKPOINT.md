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
| Site URL et Redirect URLs dans Supabase | Fait : les liens de confirmation mènent à Foyer (contrôlé le 30 décembre 2026) |
| Rappels de l'agenda la veille | Codés et testés avec un envoi simulé. **À essayer sur un vrai téléphone** |
| « Dis Google, ouvre Foyer » | **Ne marche pas** : sur le téléphone Android, Foyer n'apparaît pas dans Paramètres > Applications |
| Essais réels : Siri, « Dis Google, ouvre Foyer », synchro en direct | **À faire** |

## Reprendre
1. Sur chaque téléphone : ouvrir le lien, l'ajouter à l'écran d'accueil, créer un compte. La première personne crée le foyer, les autres entrent son code.
2. iPhone : créer le raccourci décrit dans Réglages. Android : cocher « Écouter dès l'ouverture ».

## Décisions techniques
- Appli web installable en JavaScript simple, sans étape de construction.
- Projet Supabase propre à Foyer (`wnrpoxuxymhfdbrskcxz`), séparé de celui de budget-spa (`pgocmfqnatzsxyihkjra`), auquel il ne faut plus toucher.
- `config.js` ne contient que la clé publique. Ne jamais y mettre la clé `service_role`.
- Session enregistrée sous `foyer-session`, car budget-spa partage le même domaine github.io.
- Siri appelle la fonction `foyer_vocal` avec un jeton personnel, qui permet d'ajouter des articles mais pas de lire la liste.
- Google : aucune méthode documentée trouvée pour envoyer du texte à une appli perso, d'où la dictée à l'ouverture.

- Rappels : `.github/workflows/rappels.yml` lance `rappels/envoyer.mjs` à 16 h 17, 17 h 17 et 19 h 17 UTC, sans doublon. Secrets GitHub : `VAPID_PRIVEE` et `RAPPELS_SECRET` (la base ne garde que l'empreinte, table `foyer_secret`). Changer la clé VAPID oblige à réactiver les rappels sur chaque téléphone.
- Dépôt et journaux GitHub Actions publics : ne jamais y afficher de titre, d'adresse ou de prénom.

## Points d'attention
- Supabase gratuit se met en pause après environ une semaine sans activité.
- Rappels : à activer sur chaque téléphone (Réglages). iPhone : iOS 16.4 minimum, appli ouverte depuis l'écran d'accueil. L'heure d'envoi peut glisser, GitHub ne la garantit pas.

## Fichiers
`index.html`, `style.css`, `app.js` : l'appli · `config.js` : adresse et clé publique · `schema.sql` : base · `sw.js`, `manifest.webmanifest`, `icons/` : installation et hors connexion · `rappels/`, `.github/workflows/` : envoi des rappels · `tests/` : tests
