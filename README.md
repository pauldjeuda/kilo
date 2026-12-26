# Kilo

Vendre ses déchets au kilo, acheter de la matière recyclée livrée, commander des poubelles recyclées et céder des déchets pétroliers entre entreprises autorisées. Douala, Cameroun. Projet intégrateur.

- **Installer** : page [Releases](https://github.com/pauldjeuda/kilo/releases), fichier `.apk` (Android). iPhone : [docs/IPHONE.md](docs/IPHONE.md).
- **Présenter** : [docs/PRESENTATION.md](docs/PRESENTATION.md), le parcours complet sur un seul téléphone.
- **Mettre le serveur en ligne** : [docs/SERVEUR.md](docs/SERVEUR.md).
- **Ce qu'il vous reste à faire** : [docs/A-FAIRE.md](docs/A-FAIRE.md).

## Les dossiers
| Dossier | Rôle |
|---|---|
| `partage/` | Les règles de Kilo : prix, pesée, stock, permis, paiements. Écrites une fois, utilisées par le téléphone et par le serveur. |
| `src/` | L'application (Ionic React, Capacitor). |
| `server/` | Le serveur (NestJS, PostgreSQL, Docker). |
| `android/`, `ios/` | Les projets natifs. |
| `scripts/` | Contrôles automatiques et parcours d'essai. |

## Lancer
```
npm ci && npm run dev          # l'application dans le navigateur
npm run verifier               # textes interdits, tests, construction
cd server && npm ci && npm test # le serveur
```
Node 22 et JDK 21.
