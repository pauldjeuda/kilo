# Sécurité : ce qui est protégé, et comment

| Risque | Protection |
|---|---|
| Téléphone volé | Base chiffrée, clé tirée au hasard dans le coffre du système. Pas de copie automatique dans le nuage. |
| Mot de passe volé ou deviné | Kilo ne voit jamais le mot de passe : Firebase (Google) le garde et bloque les essais répétés. L'adresse e-mail doit être confirmée. |
| Fausse connexion | Le serveur vérifie la signature de Google, le projet et la date. |
| Téléphone laissé ouvert | Changer de mot de passe ou d'adresse, relier Google et supprimer le compte demandent de prouver de nouveau que c'est vous. |
| Compte ouvert ailleurs | « Déconnecter les autres appareils » dans Connexion et sécurité ; un nouveau mot de passe le fait aussi. |
| Devenir administrateur | Seule l'adresse prévue ouvre le premier compte d'administration. Le dépôt n'en contient que l'empreinte. Les autres membres sont ajoutés par e-mail. |
| Voir les données d'un autre | Le propriétaire est vérifié à chaque demande, dans les règles, pas dans l'écran. |
| Particulier qui accède au pétrole | Rôle et permis valable revérifiés à chaque action. |
| Payer deux fois | Une clé unique par paiement et par action répétée. |
| Faux retour de paiement | Signature vérifiée, sans effet s'il arrive deux fois. |
| Balance faussée | Balance vérifiée obligatoire, photo au-delà de 30 % d'écart, accord du vendeur. |
| Journal modifié | Chaque ligne contient l'empreinte de la précédente. Il ne contient aucun nom de client. |
| Fausse mise à jour | Fichier refusé si son empreinte n'est pas celle publiée. |

**Réglages Firebase dans le dépôt** : `google-services.json`, `GoogleService-Info.plist` et la clé dans `identite.ts` sont publics par nature, chaque application livrée les contient. Ils désignent le projet et n'ouvrent aucun compte.

**Limites connues** : sans serveur, tous les comptes sont sur un seul téléphone, donc ces barrières y servent à montrer le fonctionnement. Un administrateur de la base pourrait recalculer tout le journal : il faudrait en publier l'empreinte ailleurs. Aucun audit extérieur n'a été fait.
