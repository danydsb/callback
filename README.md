# callback

App web pour suivre les specials de stand-up américains.

- `scripts/update.mjs` met à jour `data/specials.json` chaque nuit à minuit, heure de Paris (secret `TMDB_TOKEN`).
- `scripts/notify.mjs` envoie les notifications à 9 h (secret `PUSH_CODE`, le code copié depuis l'app).
- `data/config.json` : comédiens préférés, top et mot d'accueil. `data/manual.json` : annonces ajoutées à la main.

Données et images : TMDB. Ce produit utilise l'API de TMDB mais n'est ni approuvé ni certifié par TMDB.
