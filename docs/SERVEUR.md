# Mettre le serveur en ligne

Il faut un serveur Linux avec Docker, et un nom de domaine qui pointe vers lui.

1. `git clone https://github.com/pauldjeuda/kilo && cd kilo`
2. `cp server/.env.example server/.env`, puis remplissez `POSTGRES_PASSWORD`, `DATABASE_URL`, `ADMIN_TELEPHONE` et `DOMAINE`.
3. `docker compose -f server/compose.yml --env-file server/.env up -d --build`
4. Ouvrez `https://votre-domaine/sante` : la réponse doit être `{"etat":"ok"}`.
5. Dans GitHub, Settings, Secrets and variables, Actions, Variables : créez `KILO_API_URL` avec `https://votre-domaine`. Relancez la publication : l'application parle au serveur.

**Mode essai** (par défaut) : les codes s'affichent dans l'application, donc n'importe qui peut ouvrir un compte client avec n'importe quel numéro. À garder pour l'école. Les codes de l'administration et de l'équipe ne sortent que dans `docker compose -f server/compose.yml logs serveur`.
**Mode service** : le serveur refuse de démarrer sans SMS ni paiement réels.

Sauvegarde chaque nuit : `docker compose -f server/compose.yml exec -T base pg_dump -U kilo kilo | gzip > kilo-$(date +%F).sql.gz`, à copier ailleurs que sur ce serveur.

## Paiement et SMS
`server/src/exterieur.ts` envoie une demande simple et attend un retour signé. Chaque prestataire a son propre format : ce fichier est à adapter à sa documentation. Rien n'a été essayé avec un vrai prestataire.
