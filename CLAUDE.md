# Kilo : règles de travail
Répondre en français, simplement : l'utilisateur débute. Interface en français, vouvoiement, sans jargon.

- Node 22, JDK 21, Ionic React 9, React 19, react-router 7, Capacitor 8.7, Vitest 3, NestJS 11. Pas de version majeure sans le dire.
- Une règle métier s'écrit dans `partage/regles.ts`, avec son test, jamais dans un écran ni dans le serveur.
- Poids en grammes entiers, argent en francs entiers. Heure du Cameroun (UTC+1).
- `partage/modele.ts` : pour changer une table, ajouter une migration à la fin. Ne jamais modifier une migration publiée.
- Aucun paiement sans l'accord du vendeur. Aucun lot pétrolier visible sans permis vérifié et valable, contrôlé à chaque demande.
- Ne rien inventer : pas de faux avis, pas de faux chiffres, pas de fausse position. Une information absente ne s'affiche pas.
- « Pas de réseau » seulement si le téléphone le confirme.
- `IonRouterOutlet` n'accepte que des `<Route>`, jamais `false` ni `null`.
- Connexion par e-mail et Google seulement (Firebase, projet `kilo-6552b`), jamais Apple ni SMS. Firebase reconnaît la personne, `ouvrir` dans `partage/regles.ts` décide du compte et du rôle. Le numéro est une simple information.
- `identite-essai.ts` est un faux service pour les essais (`npm run build:essai`). `scripts/version-publiee.mjs` refuse une version publiée qui le contient.
- Ne jamais écrire en clair l'adresse de l'administrateur : seulement son empreinte.
- Aucun secret dans Git. La clé de signature reste dans les secrets GitHub.
- Avant de pousser : `npm run verifier`, `npm run build:essai`, puis `scripts/parcours.py` en 320, 390 et 430 px, et `scripts/cas.py` (annulations, refus, chaque bouton de chaque écran ; environ 10 minutes).
- Les règles sont testées sur trois bases : mémoire, SQLite et PostgreSQL. Un écran gardé en arrière-plan ne doit jamais déplacer la personne (`remplacerDepuis`).
- Pousser sur `main` publie une version.
