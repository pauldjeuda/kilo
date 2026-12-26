/**
 * Les tables de Kilo, décrites une seule fois.
 * Le même modèle crée la base chiffrée du téléphone (SQLite) et celle du serveur (PostgreSQL).
 * Poids : en grammes entiers. Argent : en francs entiers. Aucun nombre à virgule.
 */
import { MIGRATION_1 } from './migration1';

export type Colonne<T> = { sql: string; genre: 'texte' | 'entier' | 'bool' | 'json'; type?: T };

const texte = <V extends string = string>(plus = ''): Colonne<V> => ({ sql: `TEXT NOT NULL${plus}`, genre: 'texte' });
const texteN = <V extends string = string>(plus = ''): Colonne<V | null> => ({ sql: `TEXT${plus}`, genre: 'texte' });
const entier = (plus = ''): Colonne<number> => ({ sql: `INTEGER NOT NULL${plus}`, genre: 'entier' });
const entierN = (plus = ''): Colonne<number | null> => ({ sql: `INTEGER${plus}`, genre: 'entier' });
const bool = (): Colonne<boolean> => ({ sql: 'INTEGER NOT NULL', genre: 'bool' });
const json = <T>(): Colonne<T> => ({ sql: 'TEXT NOT NULL', genre: 'json' });
const cle = (): Colonne<string> => ({ sql: 'TEXT PRIMARY KEY', genre: 'texte' });
const vers = (table: string) => ` REFERENCES ${table}(id)`;
const parmi = (col: string, ...v: string[]) => ` CHECK (${col} IN (${v.map((x) => `'${x}'`).join(', ')}))`;

export type Role = 'client' | 'entreprise' | 'equipe' | 'petrole' | 'admin';
export type Operateur = 'mtn' | 'orange';
export type EtatCollecte = 'demandee' | 'en_route' | 'a_confirmer' | 'versement' | 'payee' | 'close' | 'refusee' | 'annulee';
export type EtatCommande = 'recue' | 'en_route' | 'a_payer' | 'paiement' | 'payee' | 'annulee';
export type EtatPermis = 'en_attente' | 'valide' | 'refuse' | 'retire';
export type EtatLot = 'ouvert' | 'accepte' | 'remis' | 'charge' | 'recu' | 'retire';
export type EtatOffre = 'envoyee' | 'acceptee' | 'refusee';
export type Frequence = 'une_fois' | 'semaine' | 'jour';
export type EtatPaiement = 'en_attente' | 'confirme' | 'echec';

export const TABLES = {
  organisation: { id: cle(), nom: texte(), rccm: texte(), niu: texte(), cree_le: texte() },
  utilisateur: {
    // `ancien_telephone` : numéro unique des versions 1.0.x, remplacé par l'identifiant. Le numéro n'est plus une preuve d'identité, deux personnes peuvent partager le même.
    id: cle(), ancien_telephone: texte(' UNIQUE'), telephone: texte(), email: texteN(), identite: texteN(), nom: texte(), role: texte<Role>(parmi('role', 'client', 'entreprise', 'equipe', 'petrole', 'admin')),
    organisation_id: texteN(vers('organisation')), quartier: texte(), consentement_le: texte(), partage_photos: bool(), messages_prix: bool(), actif: bool(), cree_le: texte(),
  },
  fichier: { id: cle(), proprietaire_id: texte(vers('utilisateur')), type: texte(), nom: texte(), donnees: texte(), cree_le: texte() },
  permis: {
    id: cle(), organisation_id: texte(vers('organisation')), numero: texte(), fin: texte(), fichier_id: texteN(vers('fichier')),
    etat: texte<EtatPermis>(parmi('etat', 'en_attente', 'valide', 'refuse', 'retire')), verifie_par: texteN(vers('utilisateur')), verifie_le: texteN(), second_avis: texteN(), motif: texteN(), cree_le: texte(),
  },
  matiere: { id: cle(), nom: texte(), genre: texte(), famille: texte<'plastique' | 'metal'>(), description: texte(), image: texte(), achat: entier(' CHECK (achat >= 0)'), vente: entier(' CHECK (vente >= 0)'), stock_g: entier(' CHECK (stock_g >= 0)'), collectable: bool(), rang: entier() },
  produit: { id: cle(), nom: texte(), description: texte(), prix: entier(' CHECK (prix > 0)'), plastique_g: entier(), usages: json<string[]>(), couleurs: json<{ nom: string; code: string; image: string }[]>(), image: texte(), rang: entier() },
  balance: { id: cle(), numero: texte(' UNIQUE'), portee_kg: entier(), valable: texte(), cree_le: texte() },
  collecte: {
    id: cle(), numero: texte(' UNIQUE'), vendeur_id: texte(vers('utilisateur')), matiere_id: texte(vers('matiere')), estime_g: entier(' CHECK (estime_g > 0)'), prix: entier(),
    quartier: texte(), repere: texte(), jour: texte(), creneau: texte(), photo_id: texteN(vers('fichier')), operateur: texte<Operateur>(), telephone: texte(),
    etat: texte<EtatCollecte>(parmi('etat', 'demandee', 'en_route', 'a_confirmer', 'versement', 'payee', 'close', 'refusee', 'annulee')),
    equipe_id: texteN(vers('utilisateur')), arrivee: texteN(), pese_g: entierN(), refus: entier(), motif: texteN(), montant: entierN(), cree_le: texte(), parti_le: texteN(), fini_le: texteN(),
  },
  pesee: { id: cle(), collecte_id: texte(vers('collecte')), poids_g: entier(' CHECK (poids_g > 0)'), balance_id: texte(vers('balance')), agent_id: texte(vers('utilisateur')), photo_id: texteN(vers('fichier')), reponse: texteN<'accord' | 'refus'>(), cree_le: texte() },
  abonnement: {
    id: cle(), client_id: texte(vers('utilisateur')), matiere_id: texte(vers('matiere')), quantite_g: entier(' CHECK (quantite_g > 0)'), frequence: texte<'semaine' | 'jour'>(), jour_semaine: entier(), creneau: texte(),
    adresse: texte(), quartier: texte(), repere: texte(), operateur: texte<Operateur>(), telephone: texte(), actif: bool(), prochaine: texte(), cree_le: texte(),
  },
  commande: {
    id: cle(), numero: texte(' UNIQUE'), client_id: texte(vers('utilisateur')), abonnement_id: texteN(vers('abonnement')), etat: texte<EtatCommande>(parmi('etat', 'recue', 'en_route', 'a_payer', 'paiement', 'payee', 'annulee')),
    adresse: texte(), quartier: texte(), repere: texte(), jour: texte(), creneau: texte(), livraison: entier(), total: entier(), operateur: texte<Operateur>(), telephone: texte(),
    equipe_id: texteN(vers('utilisateur')), arrivee: texteN(), probleme: texteN(), cree_le: texte(), parti_le: texteN(), livre_le: texteN(), paye_le: texteN(),
  },
  ligne: {
    id: cle(), commande_id: texte(vers('commande')), matiere_id: texteN(vers('matiere')), produit_id: texteN(vers('produit')), nom: texte(), image: texte(), couleur: texteN(),
    quantite: entier(' CHECK (quantite > 0)'), prix: entier(), montant: entier(), cout: entier(),
  },
  paiement: {
    id: cle(), cle: texte(' UNIQUE'), sens: texte<'versement' | 'encaissement'>(), montant: entier(' CHECK (montant > 0)'), operateur: texte<Operateur>(), telephone: texte(),
    etat: texte<EtatPaiement>(parmi('etat', 'en_attente', 'confirme', 'echec')), collecte_id: texteN(vers('collecte')), commande_id: texteN(vers('commande')), reference: texteN(), cree_le: texte(),
  },
  mouvement_stock: { id: cle(), matiere_id: texte(vers('matiere')), quantite_g: entier(), motif: texte(), objet: texte(), cree_le: texte() },
  avis: { id: cle(), produit_id: texte(), auteur_id: texte(vers('utilisateur')), commande_id: texte(vers('commande')), note: entier(' CHECK (note BETWEEN 1 AND 5)'), texte: texte(), cree_le: texte() },
  favori: { id: cle(), utilisateur_id: texte(vers('utilisateur')), produit: texte() },
  adresse: { id: cle(), utilisateur_id: texte(vers('utilisateur')), nom: texte(), quartier: texte(), repere: texte(), cree_le: texte() },
  lot: {
    id: cle(), numero: texte(' UNIQUE'), producteur_id: texte(vers('organisation')), auteur_id: texte(vers('utilisateur')), nature: texte<'boues' | 'huiles' | 'eaux'>(), quantite: entier(' CHECK (quantite > 0)'), unite: texte<'tonnes' | 'litres'>(),
    contenant: texte(), quartier: texte(), lieu: texte(), analyse_id: texteN(vers('fichier')), etat: texte<EtatLot>(parmi('etat', 'ouvert', 'accepte', 'remis', 'charge', 'recu', 'retire')),
    offre_id: texteN(), manifeste: texteN(), remis_le: texteN(), charge_le: texteN(), recu_le: texteN(), accepte_le: texteN(), cree_le: texte(),
  },
  offre: {
    id: cle(), lot_id: texte(vers('lot')), repreneur_id: texte(vers('organisation')), auteur_id: texte(vers('utilisateur')), sens: texte<'achat' | 'enlevement'>(), montant: entier(' CHECK (montant > 0)'), jour: texte(),
    etat: texte<EtatOffre>(parmi('etat', 'envoyee', 'acceptee', 'refusee')), cree_le: texte(),
  },
  notification: { id: cle(), utilisateur_id: texte(vers('utilisateur')), titre: texte(), texte: texte(), lien: texte(), image: texte(), lue: bool(), cree_le: texte() },
  journal: { id: cle(), rang: entier(' UNIQUE'), auteur_id: texte(), auteur: texte(), action: texte(), objet: texte(), detail: texte(), cree_le: texte(), precedente: texte(), empreinte: texte() },
  compteur: { id: cle(), valeur: entier() },
  reponse: { id: cle(), donnees: json<unknown>(), cree_le: texte() },
  session: { id: cle(), utilisateur_id: texte(vers('utilisateur')), expire_le: texte(), cree_le: texte() },
} as const;

export type Table = keyof typeof TABLES;
export type Ligne<T extends Table> = { -readonly [K in keyof (typeof TABLES)[T]]: (typeof TABLES)[T][K] extends Colonne<infer V> ? V : never };

export type Utilisateur = Ligne<'utilisateur'>;
export type Matiere = Ligne<'matiere'>;
export type Produit = Ligne<'produit'>;
export type Collecte = Ligne<'collecte'>;
export type Commande = Ligne<'commande'>;
export type LigneCommande = Ligne<'ligne'>;
export type Lot = Ligne<'lot'>;
export type Offre = Ligne<'offre'>;
export type Permis = Ligne<'permis'>;

/** Migrations : on ajoute une entrée à la fin, on ne modifie jamais une entrée déjà publiée. */
export const MIGRATIONS: string[][] = [
  MIGRATION_1,
  // 1.1 : connexion par e-mail et Google. Les comptes existants sont gardés et reliés à un e-mail à la prochaine ouverture.
  [
    'ALTER TABLE utilisateur RENAME COLUMN telephone TO ancien_telephone',
    "ALTER TABLE utilisateur ADD COLUMN telephone TEXT NOT NULL DEFAULT ''",
    "UPDATE utilisateur SET telephone = ancien_telephone WHERE ancien_telephone NOT LIKE 'supprime-%'",
    'UPDATE utilisateur SET ancien_telephone = id',
    'ALTER TABLE utilisateur ADD COLUMN email TEXT',
    'ALTER TABLE utilisateur ADD COLUMN identite TEXT',
    'CREATE UNIQUE INDEX u_utilisateur_email ON utilisateur (email)',
    'CREATE UNIQUE INDEX u_utilisateur_identite ON utilisateur (identite)',
    'DROP TABLE code',
  ],
];
