# Foyer — point de sauvegarde du 30 décembre 2026

**Version 1 en période d'essai par la famille.** Premières remarques traitées et mises en ligne : événements à terminer, bouton dans la notification, icône Foyer sur Android. La suite viendra à l'usage.

## Demande
Appli mobile avec un calendrier commun et une liste de courses partagée, alimentée à la voix (Siri et Google).

Choix retenus : iPhone et Android, usage couple / famille, pas de store, Siri en deux temps (« Dis Siri, liste de courses », puis « du riz »).

## État
| Étape | État |
|---|---|
| Appli (courses, calendrier, comptes, invitation par code) | Faite |
| Tests base + navigateur (`npm test`) | Passent, avec Supabase simulé |
| Tables dans Supabase (`schema.sql`) | Faites et droits vérifiés dans le projet `foyer` (`wnrpoxuxymhfdbrskcxz`) le 30 décembre 2026 (migrations `foyer_schema_initial`, `foyer_rappels_veille` et `foyer_evenements_termines`) |
| Connecteur Supabase de Claude Code | Autorisé, sur le projet `foyer` |
| `config.js` | Fait : pointe vers le projet `foyer` |
| Dépôt GitHub et mise en ligne | Fait : https://mateocaestecker2022-arch.github.io/foyer/ (dépôt public `foyer`, branche `main`) |
| Commit git | Fait, chaque envoi sur `main` met le site à jour |
| Site URL et Redirect URLs dans Supabase | Fait : les liens de confirmation mènent à Foyer (contrôlé le 30 décembre 2026) |
| Rappels de l'agenda la veille | En ligne. Envoi lancé à la main le 30 décembre 2026 : accepté pour un iPhone et un Android. **Passages automatiques de 17 h 17 et 18 h 17 non vus ce jour-là : à surveiller**. S'ils manquent encore, lancer l'envoi autrement que par la planification GitHub |
| Événement « Terminé » | En ligne : case dans le calendrier (jour par jour) et bouton dans la notification Android. L'iPhone n'affiche pas ce bouton. Testé en simulation ; **essai réel du bouton non confirmé** |
| Icône des notifications Android | En ligne : `icons/badge.png` remplace celle du navigateur. **Résultat sur le téléphone non confirmé** ; le nom du navigateur peut rester affiché, car Foyer y est un simple raccourci |
| « Dis Google, ouvre Foyer » | **Ne marche pas** : sur le téléphone Android, Foyer n'apparaît pas dans Paramètres > Applications, même après réinstallation. Laissé en l'état |
| Essais réels : Siri, synchro en direct entre deux téléphones | **À faire** |

## Reprendre
**D'abord, finir l'essai des notifications :** fermer et rouvrir Foyer sur les deux téléphones, ajouter un événement pour demain et le garder, lancer `gh workflow run rappels.yml`, toucher « Terminé » sur Android, puis vérifier que l'événement est barré et que l'icône est celle de Foyer. Vérifier aussi les passages automatiques avec `gh run list --workflow rappels.yml` (type `schedule`).

1. Faire entrer la famille : ouvrir le lien, l'ajouter à l'écran d'accueil, créer un compte, puis entrer le code d'invitation (Réglages).
2. Sur chaque téléphone : Réglages > Rappels de l'agenda, cocher la case. Essai : ajouter un événement pour demain, puis lancer `gh workflow run rappels.yml` ou attendre le soir.
3. iPhone : créer le raccourci décrit dans Réglages. Android : cocher « Écouter dès l'ouverture ».
4. Recueillir les remarques de la famille et les trier.

## Idées en attente
- Bloquer la création de nouveaux comptes dans Supabase une fois toute la famille inscrite (proposé, pas encore décidé).
- Vraie appli Android (APK) pour « Dis Google » : **refusée pour l'instant**, Foyer doit rester privé et familial. Ne pas la relancer sans demande.

## Décisions techniques
- Appli web installable en JavaScript simple, sans étape de construction.
- Projet Supabase propre à Foyer (`wnrpoxuxymhfdbrskcxz`), séparé de celui de budget-spa (`pgocmfqnatzsxyihkjra`), auquel il ne faut plus toucher.
- `config.js` ne contient que la clé publique. Ne jamais y mettre la clé `service_role`.
- Session enregistrée sous `foyer-session`, car budget-spa partage le même domaine github.io.
- Siri appelle la fonction `foyer_vocal` avec un jeton personnel, qui permet d'ajouter des articles mais pas de lire la liste.
- Google : aucune méthode documentée trouvée pour envoyer du texte à une appli perso, d'où la dictée à l'ouverture.
- Rappels : `.github/workflows/rappels.yml` lance `rappels/envoyer.mjs` à 16 h 17, 17 h 17 et 19 h 17 UTC, sans doublon. Secrets GitHub : `VAPID_PRIVEE` et `RAPPELS_SECRET` (la base ne garde que l'empreinte, table `foyer_secret`). Changer la clé VAPID oblige à réactiver les rappels sur chaque téléphone.
- Bouton « Terminé » : `sw.js` appelle `foyer_terminer_rappel`, sans session ; l'adresse de notification du téléphone et sa clé font foi. Il ne permet que de cocher, pas de lire.
- Dépôt et journaux GitHub Actions publics : ne jamais y afficher de titre, d'adresse ou de prénom.

## Points d'attention
- Supprimer un événement avant l'envoi annule son rappel, et efface la trace d'un rappel déjà parti (table `foyer_rappels`).
- Supabase gratuit se met en pause après environ une semaine sans activité.
- Rappels : à activer sur chaque téléphone (Réglages). iPhone : iOS 16.4 minimum, appli ouverte depuis l'écran d'accueil. L'heure d'envoi peut glisser, GitHub ne la garantit pas.

## Fichiers
`index.html`, `style.css`, `app.js` : l'appli · `config.js` : adresse et clé publique · `schema.sql` : base · `sw.js`, `manifest.webmanifest`, `icons/` : installation et hors connexion · `rappels/`, `.github/workflows/` : envoi des rappels · `tests/` : tests
