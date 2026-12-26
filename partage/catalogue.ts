import type { Base } from './base';
import type { Ligne } from './modele';

type M = Omit<Ligne<'matiere'>, 'rang' | 'stock_g'> & { ouverture: number };
const m = (id: string, nom: string, genre: string, famille: 'plastique' | 'metal', achat: number, vente: number, ouverture: number, description: string, collectable = true): M => ({ id, nom, genre, famille, achat, vente, ouverture, description, image: id, collectable });

/** Prix de départ, modifiables dans l'espace d'administration. `ouverture` : stock de départ en kilos. */
export const MATIERES: M[] = [
  m('sachet', "Sachets d'eau", 'PEBD', 'plastique', 60, 110, 142, 'Sachets vides, secs et triés. Adaptés aux pavés écologiques.'),
  m('pet', 'Bouteilles PET', 'PET', 'plastique', 80, 130, 310, "Bouteilles triées, pesées et sans bouchon. Pour les recycleurs et les fabricants d'emballages."),
  m('bidon', 'Bidons PEHD', 'PEHD', 'plastique', 70, 120, 88, "Bidons vidés et rincés. Aucun bidon ayant contenu un produit dangereux."),
  m('canette', 'Canettes', 'Aluminium', 'metal', 80, 130, 205, 'Canettes en aluminium, entières ou écrasées, sans autre métal.'),
  m('bouchon', 'Bouchons', 'PP', 'plastique', 200, 280, 36, 'Bouchons en plastique de toutes couleurs, sans métal ni liège.'),
  m('feuillard', 'Feuillards', 'PP', 'plastique', 200, 280, 41, "Bandes de cerclage propres, enroulées, sans agrafe métallique."),
  m('ferraille', 'Tubes en acier', 'Acier', 'metal', 80, 130, 180, 'Tubes et barres en acier, même rouillés, sans béton ni peinture épaisse.'),
  m('tole', 'Tôles ondulées', 'Acier', 'metal', 80, 130, 96, 'Tôles de toiture, à plat, sans clou ni bois.'),
  m('paillette', 'Paillettes de PET', 'PET', 'plastique', 0, 260, 54, 'Bouteilles lavées et broyées, prêtes à être fondues.', false),
];

const VERT = { nom: 'Vert', code: '#1F7A46' }, BLEU = { nom: 'Bleu', code: '#1D57C9' }, NOIR = { nom: 'Noir', code: '#2A2B30' };
export const PRODUITS: Omit<Ligne<'produit'>, 'rang'>[] = [
  { id: 'bac120', nom: 'Bac 120 litres', description: 'Deux roues, couvercle fermé, prise solide. Fabriqué avec 9 kg de plastique collecté.', prix: 28000, plastique_g: 9000, usages: ['Rue', 'École'], couleurs: [{ ...VERT, image: 'bac120' }, { ...BLEU, image: 'bac120b' }, { ...NOIR, image: 'bac120n' }], image: 'bac120' },
  { id: 'bin25', nom: 'Poubelle 25 litres', description: 'Couvercle à bascule, facile à laver. Fabriquée avec 2 kg de plastique collecté.', prix: 4500, plastique_g: 2000, usages: ['Maison', 'Bureau'], couleurs: [{ ...BLEU, image: 'bin25' }], image: 'bin25' },
  { id: 'bin60', nom: 'Poubelle 60 litres', description: 'Grand volume pour une boutique ou une salle de classe. Fabriquée avec 4 kg de plastique collecté.', prix: 9000, plastique_g: 4000, usages: ['Bureau', 'École'], couleurs: [{ ...NOIR, image: 'bin60' }], image: 'bin60' },
  { id: 'tri', nom: 'Lot de tri, 3 bacs', description: 'Trois bacs de couleurs différentes pour trier au même endroit. Fabriqués avec 10 kg de plastique collecté.', prix: 24000, plastique_g: 10000, usages: ['École', 'Bureau'], couleurs: [{ nom: 'Trois couleurs', code: '#FFC91F', image: 'tri' }], image: 'tri' },
];

export const QUARTIERS = ['Akwa', 'Bali', 'Bassa', 'Bépanda', 'Bonabéri', 'Bonamoussadi', 'Bonanjo', 'Bonapriso', 'Cité des Palmiers', 'Deïdo', 'Kotto', 'Logbessou', 'Logpom', 'Makepe', 'Ndogbong', 'Ndokoti', 'New Bell', 'Nyalla', 'PK 8', 'PK 14', 'Village', 'Yassa'];
export const CRENEAUX = ['8\u00a0h à 11\u00a0h', '11\u00a0h à 14\u00a0h', '14\u00a0h à 17\u00a0h'];

export const NATURES = {
  boues: { nom: 'Boues de pétrole', court: 'Boues', image: 'fut', unite: 'tonnes' as const },
  huiles: { nom: 'Huiles usagées', court: 'Huiles', image: 'futs', unite: 'litres' as const },
  eaux: { nom: 'Eaux huileuses', court: 'Eaux', image: 'eaux', unite: 'litres' as const },
};
export const CONTENANTS = ['Citerne', 'Fûts de 200 L', 'Cuve fixe'];

export type Depart = { stock: boolean; membres: { nom: string; email: string; telephone: string; role: 'admin' | 'equipe'; quartier?: string }[]; balances?: { numero: string; valable: string }[] };

/** Remplit une base vide. Sans effet si le catalogue existe déjà. */
export async function preparer(b: Base, d: Depart, maintenant: string) {
  if ((await b.liste('matiere', {}, { limite: 1 })).length) return;
  await b.transaction(async (t) => {
    for (const [rang, x] of MATIERES.entries()) { const { ouverture, ...l } = x; await t.ajouter('matiere', { ...l, rang, stock_g: d.stock ? ouverture * 1000 : 0 }); }
    for (const [rang, p] of PRODUITS.entries()) await t.ajouter('produit', { ...p, rang });
    for (const [i, u] of d.membres.entries()) await t.ajouter('utilisateur', { id: `membre-${i + 1}`, ancien_telephone: `membre-${i + 1}`, telephone: u.telephone, email: u.email, identite: null, nom: u.nom, role: u.role, organisation_id: null, quartier: u.quartier ?? 'Akwa', consentement_le: maintenant, partage_photos: false, messages_prix: false, actif: true, cree_le: maintenant });
    for (const [i, x] of (d.balances ?? []).entries()) await t.ajouter('balance', { id: `balance-${i + 1}`, numero: x.numero, portee_kg: 150, valable: x.valable, cree_le: maintenant });
  });
}
