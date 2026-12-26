# Ce que vous seul pouvez faire

1. **Clé de signature** (5 minutes) : [CLE-DE-SIGNATURE.md](CLE-DE-SIGNATURE.md). Sans elle, chaque version oblige à désinstaller la précédente.
2. **Essayer sur votre téléphone** : connexion avec Google (surtout sur iPhone), message de confirmation, appareil photo, export d'un fichier, bouton Retour. Les essais automatiques ne remplacent pas un vrai téléphone.
3. **Hébergement** : un petit serveur et un nom de domaine, puis [SERVEUR.md](SERVEUR.md).
4. **Paiement** : un compte chez un prestataire (MTN, Orange). Il demande les papiers d'une entreprise. Il faudra adapter `server/src/exterieur.ts` à sa documentation.
5. **Valider avec les autorités** : permis environnemental de Kilo lui-même, modèle du manifeste, vérification des balances, déclaration des données personnelles.
6. **Google Play** : si vous publiez là-bas, Google signe l'application avec une autre clé. Ajoutez son empreinte SHA-1 dans Firebase (Paramètres du projet, Android), sinon la connexion Google sera refusée.
7. **Prix et stock** : ceux de l'application sont des exemples. Changez-les dans Administration, Prix et Stock.
