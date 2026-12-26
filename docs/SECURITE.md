# Sécurité : ce qui est protégé, et comment

| Risque | Protection |
|---|---|
| Téléphone volé | Base chiffrée, clé tirée au hasard dans le coffre du système. Pas de copie automatique dans le nuage. |
| Deviner un code | 5 essais, 10 minutes, une minute entre deux envois, limite par adresse internet. Le code n'est gardé que sous forme d'empreinte. |
| Voir les données d'un autre | Le propriétaire est vérifié à chaque demande, dans les règles, pas dans l'écran. |
| Particulier qui accède au pétrole | Rôle et permis valable revérifiés à chaque action. |
| Payer deux fois | Une clé unique par paiement et par action répétée. |
| Faux retour de paiement | Signature vérifiée, sans effet s'il arrive deux fois. |
| Balance faussée | Balance vérifiée obligatoire, photo au-delà de 30 % d'écart, accord du vendeur. |
| Journal modifié | Chaque ligne contient l'empreinte de la précédente. Il ne contient aucun nom de client. |
| Fausse mise à jour | Fichier refusé si son empreinte n'est pas celle publiée. |

**Limites connues** : sans serveur, tous les comptes sont sur un seul téléphone, donc ces barrières y servent à montrer le fonctionnement. Un administrateur de la base pourrait recalculer tout le journal : il faudrait en publier l'empreinte ailleurs. Aucun audit extérieur n'a été fait.
