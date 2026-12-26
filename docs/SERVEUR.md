# Mettre le serveur en ligne

Il faut un serveur Linux avec Docker, et un nom de domaine qui pointe vers lui.

1. `git clone https://github.com/pauldjeuda/kilo && cd kilo`
2. `cp server/.env.example server/.env`, puis remplissez `POSTGRES_PASSWORD`, `DATABASE_URL`, `ADMIN_EMAIL` et `DOMAINE`.
3. `docker compose -f server/compose.yml --env-file server/.env up -d --build`
4. Ouvrez `https://votre-domaine/sante` : la réponse doit être `{"etat":"ok"}`.
5. Dans GitHub, Settings, Secrets and variables, Actions, Variables : créez `KILO_API_URL` avec `https://votre-domaine`. Relancez la publication : l'application parle au serveur.

**Mode essai** (par défaut) : aucun argent réel. À garder pour l'école.
**Mode service** : le serveur refuse de démarrer sans paiement réel.

**Connexion** : le serveur contrôle la signature de Google sur chaque connexion (`server/src/identite.ts`). Il ne reçoit jamais de mot de passe. Il doit pouvoir joindre `www.googleapis.com`.

Sauvegarde chaque nuit : `docker compose -f server/compose.yml exec -T base pg_dump -U kilo kilo | gzip > kilo-$(date +%F).sql.gz`, à copier ailleurs que sur ce serveur.

## Paiement
`server/src/exterieur.ts` envoie une demande simple et attend un retour signé. Chaque prestataire a son propre format : ce fichier est à adapter à sa documentation. Rien n'a été essayé avec un vrai prestataire.
