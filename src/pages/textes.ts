export const RAISONS = [['client', 'sachet', 'Vendre et acheter', 'Pour moi ou ma famille'], ['entreprise', 'paillette', 'Entreprise', 'Acheter de la matière'], ['petrole', 'fut', 'Professionnel du pétrole', 'Permis demandé']] as const;
export const ENTREPRISES = { entreprise: "Ces numéros figurent sur le registre du commerce et l'attestation fiscale.", petrole: 'Le nom doit être le même que sur votre permis environnemental.' };
export const ARGENT = "Kilo n'est pas encore relié à MTN et Orange : aucun argent réel n'est envoyé ni débité.";
/** Pourquoi une collecte a une photo, ce que Kilo garde, et combien de temps. */
export const CONFIDENTIALITE: [string, string][] = [
  ['Ce que Kilo garde', "Votre numéro, votre nom, votre quartier, le repère pour vous trouver, vos ventes et vos commandes. Pour une entreprise : son nom, son RCCM, son NIU et son permis."],
  ['À quoi ça sert', "À venir chercher vos matières, vous livrer, vous payer et tenir le registre des déchets que la loi demande. Rien d'autre : pas de publicité, pas de vente de données."],
  ['Qui le voit', "Votre repère et votre numéro sont visibles seulement par l'équipe qui a accepté de venir chez vous, le temps du passage. Un avis montre votre prénom et une initiale."],
  ['Combien de temps', "Les photos sont effacées 90 jours après la collecte. Les reçus et le registre restent, comme la loi le demande, mais sans votre nom si vous supprimez votre compte."],
  ['Vos droits', "Vous pouvez recevoir une copie de vos données, les corriger, retirer votre accord pour les photos ou supprimer votre compte, dans Compte puis Mes données. La loi 2024/017 du 23 décembre 2024 protège vos données personnelles au Cameroun."],
];
export const AIDE: [string, string][] = [
  ['Que puis-je vendre ?', "Sachets d'eau, bouteilles, bidons, bouchons, feuillards, canettes, tubes et tôles en acier. Tout doit être vide, sec et trié. Le PVC et tout ce qui a contenu un produit dangereux sont refusés."],
  ['Comment le prix est-il fixé ?', "Le prix au kilo affiché au moment de votre demande est gardé jusqu'au passage de l'équipe, même s'il change entre-temps. Vous recevez ce prix multiplié par le poids mesuré."],
  ['Et si le poids me semble faux ?', "Appuyez sur « Repeser ». L'équipe pèse de nouveau devant vous. Au second désaccord, vous gardez votre matière et rien n'est facturé."],
  ['Quand est-ce que je paie une commande ?', "Après la livraison, quand vous avez vérifié ce que vous recevez."],
  ['Combien coûte la livraison ?', "1 000 F jusqu'à 50 kg, puis 10 F par kilo en plus. Une grosse livraison par semaine coûte moins cher qu'une petite chaque jour."],
  ['Pourquoi un permis pour les déchets pétroliers ?', "Les boues, huiles et eaux huileuses sont des déchets dangereux. La loi réserve leur collecte, leur transport et leur stockage aux entreprises qui ont un permis environnemental."],
];
