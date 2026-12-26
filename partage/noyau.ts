import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import type { z } from 'zod';
import type { Base } from './base';
import type { EtatPaiement, Operateur, Role, Utilisateur } from './modele';
import { jourDe } from './calculs';

/** Refus attendu, avec une phrase claire à montrer telle quelle. */
export class Refus extends Error {
  constructor(public code: 'connexion' | 'interdit' | 'introuvable' | 'invalide' | 'etat', message: string) { super(message); this.name = 'Refus'; }
}

export type DemandePaiement = { cle: string; sens: 'versement' | 'encaissement'; montant: number; operateur: Operateur; telephone: string };
/** Une personne telle que Firebase l'a reconnue. `age_s` : secondes depuis sa dernière connexion complète. */
export type Identite = { id: string; email: string; verifie: boolean; nom: string; age_s: number };
/** Ce que les règles reçoivent du monde extérieur. */
export type Contexte = {
  base: Base;
  maintenant: () => Date;
  id: () => string;
  /** Prestataire de paiement : lui seul déplace l'argent. */
  payer: (d: DemandePaiement) => Promise<{ etat: EtatPaiement; reference: string | null }>;
  /** Contrôle la preuve remise par Firebase après une connexion. Lance un `Refus` si elle est fausse ou périmée. */
  verifier: (preuve: string) => Promise<Identite>;
  /** Vrai pour l'adresse du premier administrateur. */
  estAdmin: (email: string) => boolean;
  /** Vrai seulement si un prestataire bouge du vrai argent. Affiché à l'écran sinon. */
  paiementReel: boolean;
};
export type Acteur = Utilisateur | null;

export const empreinte = (s: string) => bytesToHex(sha256(utf8ToBytes(s)));

export type Commande<Z extends z.ZodType, S> = { roles: readonly Role[] | 'tous' | 'public'; entree: Z; ecrit: boolean; faire: (c: Contexte, e: z.output<Z>, u: Utilisateur) => Promise<S> };
/** Action qui change quelque chose : exécutée dans une transaction. */
export const action = <Z extends z.ZodType, S>(roles: Commande<Z, S>['roles'], entree: Z, faire: Commande<Z, S>['faire']): Commande<Z, S> => ({ roles, entree, ecrit: true, faire });
/** Simple lecture. */
export const lecture = <Z extends z.ZodType, S>(roles: Commande<Z, S>['roles'], entree: Z, faire: Commande<Z, S>['faire']): Commande<Z, S> => ({ roles, entree, ecrit: false, faire });

export const iso = (c: Contexte) => c.maintenant().toISOString();
export const aujourdhui = (c: Contexte) => jourDe(c.maintenant());

export async function numero(c: Contexte, serie: string, prefixe: string, depart: number) {
  const x = await c.base.lire('compteur', serie);
  const n = (x?.valeur ?? depart) + 1;
  if (x) await c.base.modifier('compteur', serie, { valeur: n }); else await c.base.ajouter('compteur', { id: serie, valeur: n });
  return `${prefixe}${String(n).padStart(4, '0')}`;
}

/**
 * Le journal ne se modifie pas : chaque ligne contient l'empreinte de la précédente.
 * Changer une ligne ancienne casse toute la suite, et `verifierJournal` le voit.
 * Comme rien ne s'efface, le nom d'un client n'y entre jamais : seulement un début d'identifiant.
 */
export async function noter(c: Contexte, auteur: Pick<Utilisateur, 'id' | 'nom' | 'role'> | null, act: string, objet: string, detail = '') {
  const derniere = (await c.base.liste('journal', {}, { tri: 'rang', inverse: true, limite: 1 }))[0];
  const l = { rang: (derniere?.rang ?? 0) + 1, auteur_id: auteur?.id ?? 'kilo', auteur: !auteur ? 'Kilo' : auteur.role === 'admin' || auteur.role === 'equipe' ? auteur.nom : `Client ${auteur.id.slice(0, 6)}`, action: act, objet, detail, cree_le: iso(c), precedente: derniere?.empreinte ?? '' };
  await c.base.ajouter('journal', { id: c.id(), ...l, empreinte: empreinte(ligneJournal(l)) });
}
export const ligneJournal = (l: { rang: number; auteur_id: string; auteur: string; action: string; objet: string; detail: string; cree_le: string; precedente: string }) =>
  JSON.stringify([l.rang, l.auteur_id, l.auteur, l.action, l.objet, l.detail, l.cree_le, l.precedente]);

export async function verifierJournal(b: Base): Promise<{ intact: boolean; lignes: number; rang: number | null }> {
  const l = await b.liste('journal', {}, { tri: 'rang' });
  let prec = '';
  for (const [i, x] of l.entries()) { if (x.rang !== i + 1 || x.precedente !== prec || x.empreinte !== empreinte(ligneJournal(x))) return { intact: false, lignes: l.length, rang: i + 1 }; prec = x.empreinte; }
  return { intact: true, lignes: l.length, rang: null };
}

export async function prevenir(c: Contexte, utilisateur_id: string, titre: string, texte: string, lien: string, image = '') {
  await c.base.ajouter('notification', { id: c.id(), utilisateur_id, titre, texte, lien, image, lue: false, cree_le: iso(c) });
}
export async function prevenirRole(c: Contexte, role: Role, titre: string, texte: string, lien: string, image = '') {
  for (const u of await c.base.liste('utilisateur', { role, actif: true })) await prevenir(c, u.id, titre, texte, lien, image);
}

export async function bougerStock(c: Contexte, matiere_id: string, quantite_g: number, motif: string, objet: string) {
  const m = await c.base.lire('matiere', matiere_id);
  if (!m) throw new Refus('introuvable', 'Cette matière n\'existe pas.');
  const stock_g = m.stock_g + quantite_g;
  if (stock_g < 0) throw new Refus('etat', `Il ne reste que ${(m.stock_g / 1000).toLocaleString('fr-FR')} kg de ${m.nom.toLowerCase()}.`);
  await c.base.modifier('matiere', matiere_id, { stock_g });
  await c.base.ajouter('mouvement_stock', { id: c.id(), matiere_id, quantite_g, motif, objet, cree_le: iso(c) });
}

/** Demande un paiement une seule fois : la même clé rend toujours le même paiement. */
export async function payerUneFois(c: Contexte, d: DemandePaiement & { collecte_id?: string; commande_id?: string }) {
  const avant = await c.base.liste('paiement', d.collecte_id ? { collecte_id: d.collecte_id } : { commande_id: d.commande_id });
  const deja = avant.find((p) => p.etat !== 'echec'); if (deja) return deja.etat;
  // après un refus, nouvelle tentative, nouvelle clé : le prestataire répondrait sinon par l'ancien refus
  const cle = avant.length ? `${d.cle}-${avant.length + 1}` : d.cle;
  const r = await c.payer({ cle, sens: d.sens, montant: d.montant, operateur: d.operateur, telephone: d.telephone });
  await c.base.ajouter('paiement', { id: c.id(), cle, sens: d.sens, montant: d.montant, operateur: d.operateur, telephone: d.telephone, etat: r.etat, reference: r.reference, collecte_id: d.collecte_id ?? null, commande_id: d.commande_id ?? null, cree_le: iso(c) });
  return r.etat;
}

/** Point d'entrée unique : vérifie le rôle, l'entrée, puis exécute. Le téléphone et le serveur passent tous les deux par ici. */
export async function executer<Z extends z.ZodType, S>(c: Contexte, u: Acteur, cmd: Commande<Z, S>, brut: unknown, cle?: string): Promise<S> {
  if (cmd.roles !== 'public') {
    if (!u || !u.actif) throw new Refus('connexion', 'Connectez-vous pour continuer.');
    if (cmd.roles !== 'tous' && !cmd.roles.includes(u.role)) throw new Refus('interdit', "Votre compte n'a pas accès à cette action.");
  }
  const e = cmd.entree.safeParse(brut ?? {});
  if (!e.success) throw new Refus('invalide', e.error.issues[0]?.message ?? 'Vérifiez les informations saisies.');
  if (!cmd.ecrit) return cmd.faire(c, e.data, u as Utilisateur);
  return c.base.transaction(async (base) => {
    const t = { ...c, base };
    // une réponse publique peut contenir un jeton : elle n'est jamais gardée
    const id = cle && u && cmd.roles !== 'public' ? `${u.id}:${cle}` : null;
    if (id) { const deja = await base.lire('reponse', id); if (deja) return deja.donnees as S; }
    const s = await cmd.faire(t, e.data, u as Utilisateur);
    if (id) await base.ajouter('reponse', { id, donnees: (s ?? null) as unknown, cree_le: iso(c) });
    return s;
  });
}
