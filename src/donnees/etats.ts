import { creerEtat } from './crochets';
import type { Entree } from '../../partage/regles';
import type { Frequence, Operateur } from '../../partage/modele';

/** quantite : en grammes pour une matière, en pièces pour un produit. */
export type ArticlePanier = { cle: string; type: 'matiere' | 'produit'; ref: string; quantite: number; couleur?: string };
export const panier = creerEtat<{ articles: ArticlePanier[] }>({ articles: [] }, 'panier');
export function ajouterAuPanier(a: Omit<ArticlePanier, 'cle'>, maximum: number) {
  const cle = `${a.ref}:${a.couleur ?? ''}`;
  panier.mettre((p) => { const d = p.articles.find((x) => x.cle === cle); return { articles: d ? p.articles.map((x) => (x.cle === cle ? { ...x, quantite: Math.min(maximum, x.quantite + a.quantite) } : x)) : [...p.articles, { ...a, cle }] }; });
}
export const paiement = creerEtat<{ operateur: Operateur | null; mtn: string; orange: string }>({ operateur: null, mtn: '', orange: '' }, 'paiement');
export const recherches = creerEtat<{ liste: string[] }>({ liste: [] }, 'recherches');
export const accueil = creerEtat<{ vu: boolean }>({ vu: false }, 'decouverte');
export const vente = creerEtat<{ matiere: string; kg: number; photo?: Entree<'declarerCollecte'>['photo']; quartier: string; repere: string; jour: string; creneau: string }>({ matiere: '', kg: 5, quartier: '', repere: '', jour: '', creneau: '' });
export const achat = creerEtat<{ adresse: string; frequence: Frequence; jour: string; creneau: string }>({ adresse: '', frequence: 'une_fois', jour: '', creneau: '' });
export const connexion = creerEtat<{ telephone: string; code: string | null; envoye: number }>({ telephone: '', code: null, envoye: 0 });
export const charger = () => Promise.all([panier, paiement, recherches, accueil].map((e) => e.charger()));
