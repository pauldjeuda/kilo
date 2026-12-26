import { Capacitor } from '@capacitor/core';
import { baseMemoire, type Base } from '../../partage/base';
import { preparer } from '../../partage/catalogue';
import { empreinte, executer, Refus, type Contexte, type Identite } from '../../partage/noyau';
import { echeances, nettoyer, personne, REGLES, type Entree, type Nom, type Sortie } from '../../partage/regles';
import type { Role, Utilisateur } from '../../partage/modele';
import { enLigne, surChangement } from './reseau';
import type { Coffre } from './sqlite';

/**
 * Une seule porte vers les données : `appeler('commander', {...})`.
 * Sans adresse de serveur, les règles s'exécutent sur le téléphone, dans sa base chiffrée.
 * Avec une adresse (VITE_API_URL), la même demande part au serveur, qui applique les mêmes règles.
 */
export const SERVEUR = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '');
export const surPlace = !SERVEUR;

let base: Base; let coffre: Coffre; let jeton: string | null = null;
const coffreWeb: Coffre = { async lire(c) { return localStorage.getItem(`kilo.${c}`); }, async ecrire(c, v) { if (v === null) localStorage.removeItem(`kilo.${c}`); else localStorage.setItem(`kilo.${c}`, v); } };
export const lireReglage = (c: string) => coffre.lire(c);
export const ecrireReglage = (c: string, v: string | null) => coffre.ecrire(c, v);

const id = () => (crypto.randomUUID ? crypto.randomUUID() : Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) => x.toString(16).padStart(2, '0')).join(''));
export const nouvelleCle = id;
/** Empreinte de l'adresse du premier administrateur : l'adresse elle-même n'est pas dans le dépôt. */
const ADMIN = import.meta.env.VITE_ADMIN_EMPREINTE || '740b4a24dc1f7b3d6468fd7c7aa852ab7bfc2a0fea22ab8f6046dfc8056eb439';
/** Sur le téléphone, la preuve sort à l'instant de Firebase : on la lit. Le serveur, lui, en contrôle la signature. */
async function verifier(preuve: string): Promise<Identite> {
  try {
    const b = atob(preuve.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')); const j = JSON.parse(new TextDecoder().decode(Uint8Array.from(b, (x) => x.charCodeAt(0)))) as { sub: string; email?: string; email_verified?: boolean; name?: string; auth_time?: number };
    if (!j.sub) throw new Error(); return { id: j.sub, email: j.email ?? '', verifie: !!j.email_verified, nom: j.name ?? '', age_s: Math.max(0, Date.now() / 1000 - (j.auth_time ?? 0)) };
  } catch { throw new Refus('interdit', 'La connexion n\'a pas été reconnue. Réessayez.'); }
}
const contexte = (): Contexte => ({
  base, maintenant: () => new Date(), id, paiementReel: false, verifier, estAdmin: (e) => empreinte(e) === ADMIN,
  payer: async () => ({ etat: 'confirme', reference: null }),
});

// ---------- changements : chaque écran ouvert se remet à jour tout seul
let version = 0; const abonnes = new Set<() => void>();
export const numeroVersion = () => version;
export const abonner = (f: () => void) => { abonnes.add(f); return () => { abonnes.delete(f); }; };
export const rafraichir = () => { version++; abonnes.forEach((f) => f()); };

// ---------- démarrage
export async function demarrer() {
  if (Capacitor.isNativePlatform()) ({ base, coffre } = await (await import('./sqlite')).ouvrirSqlite());
  else { coffre = coffreWeb; base = baseMemoire(localStorage.getItem('kilo.base') ?? undefined, (d) => { try { localStorage.setItem('kilo.base', d); } catch { console.error('Stockage du navigateur plein'); } }); }
  jeton = await coffre.lire('jeton');
  if (surPlace) {
    const m = new Date();
    await preparer(base, { stock: true, membres: [], balances: [{ numero: 'B-07', valable: `${m.getFullYear() + 1}-05-31` }] }, m.toISOString());
    await nettoyer(contexte()); await echeances(contexte());
    // compte de la version 1.0, ouvert avec un numéro : on garde sa session de côté pour le relier à un e-mail
    const u = await personne(contexte(), jeton); if (u && !u.identite) { await coffre.ecrire('ancien', jeton); jeton = null; await coffre.ecrire('jeton', null); }
  } else { attente = JSON.parse((await coffre.lire('attente')) ?? '[]'); surChangement((c) => { if (c) void envoyerAttente(); }); void envoyerAttente(); }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void reveil(); });
  window.setInterval(() => { if (document.visibilityState === 'visible') void reveil(); }, surPlace ? 60_000 : 20_000);
}
let dernierJour = new Date().toDateString();
/** Retour au premier plan, ou minute qui passe : « dans 12 minutes » avance, nouvelle journée, abonnements à préparer, nouvelles du serveur. */
async function reveil() {
  const j = new Date().toDateString();
  if (surPlace) { if (j !== dernierJour) { dernierJour = j; await enOrdre(() => echeances(contexte())); } } else await envoyerAttente();
  rafraichir();
}

// ---------- session
export const connecte = () => !!jeton;
let seance = 0;
/** La clé change avec la personne connectée : rien d'un compte ne peut apparaître dans un autre. */
export const cleDe = (nom: string | null, entree?: unknown) => `${seance}:${nom}:${JSON.stringify(entree ?? {})}`;
async function garderJeton(j: string | null) { seance++; jeton = j; await coffre.ecrire('jeton', j); caches.clear(); for (const n of GARDEES) await coffre.ecrire(`garde.${n}`, null); rafraichir(); }
/** Comptes ouverts sur ce téléphone, chacun avec son propre jeton. On passe de l'un à l'autre comme dans une messagerie. */
export type CompteOuvert = { id: string; jeton: string; nom: string; email: string; role: Role };
export const comptesOuverts = async (): Promise<CompteOuvert[]> => JSON.parse((await coffre.lire('comptes')) ?? '[]');
async function noterCompte(u: Utilisateur, j: string) { if (!u.nom) return; const l = await comptesOuverts(); const c = { id: u.id, jeton: j, nom: u.nom, email: u.email ?? '', role: u.role }; if (JSON.stringify(l.find((x) => x.id === u.id)) !== JSON.stringify(c)) await coffre.ecrire('comptes', JSON.stringify([...l.filter((x) => x.id !== u.id), c])); }
export const jetonActuel = () => jeton;
export async function ouvrirSession(j: string) { await garderJeton(j); }
export const changerDeCompte = (c: CompteOuvert) => garderJeton(c.jeton);
/** Quitter le compte affiché sans fermer sa session, pour en ouvrir un autre. */
export const mettreDeCote = () => garderJeton(null);
export async function fermerSession() { const j = jeton; if (j) await appeler('quitter', { jeton: j }).catch(() => undefined); if (jeton === j) await oublierJeton(); }
/** Session fermée ailleurs, expirée ou bloquée : le téléphone l'oublie. */
async function oublierJeton() { const j = jeton; await coffre.ecrire('comptes', JSON.stringify((await comptesOuverts()).filter((c) => c.jeton !== j))); await garderJeton(null); }

// ---------- appels
/** La base du téléphone n'accepte qu'une transaction à la fois : les demandes passent l'une après l'autre. */
let file: Promise<unknown> = Promise.resolve();
function enOrdre<T>(f: () => Promise<T>): Promise<T> { const r = file.then(f, f); file = r.catch(() => undefined); return r; }

export class SansReseau extends Error { constructor() { super('Pas de réseau. Réessayez quand la connexion revient.'); this.name = 'SansReseau'; } }
async function distant<N extends Nom>(nom: N, entree: unknown, cle: string | undefined): Promise<Sortie<N>> {
  const envoye = jeton; const ctrl = new AbortController(); const t = window.setTimeout(() => ctrl.abort(), 25_000);
  let r: Response;
  try { r = await fetch(`${SERVEUR}/api/${nom}`, { method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}), ...(cle ? { 'X-Cle': cle } : {}) }, body: JSON.stringify(entree ?? {}) }); }
  catch { if (!(await enLigne())) throw new SansReseau(); throw new Error('Kilo ne répond pas. Réessayez dans un instant.'); } finally { window.clearTimeout(t); }
  const j = (await r.json().catch(() => null)) as { valeur?: Sortie<N>; code?: Refus['code']; message?: string } | null;
  if (r.ok && j) return j.valeur as Sortie<N>;
  if (r.status === 401 && jeton && jeton === envoye) await oublierJeton();
  if (j?.code && j.message) throw new Refus(j.code, j.message);
  throw new Error(r.status === 429 ? 'Trop de demandes. Patientez une minute.' : 'Kilo ne répond pas. Réessayez dans un instant.');
}
/** Ces lectures restent disponibles sans réseau : ce dont l'équipe a besoin pour finir sa tournée. */
const GARDEES = new Set<Nom>(['moi', 'tournee', 'balances', 'catalogue']);

/** Une demande restée sans réponse garde sa clé : si la personne réessaie, le serveur reconnaît la même et ne commande pas deux fois. */
const sansReponse = new Map<string, string>();
export async function appeler<N extends Nom>(nom: N, entree?: Entree<N>, cleVoulue?: string): Promise<Sortie<N>> {
  const ecrit = REGLES[nom].ecrit; const quoi = ecrit && !surPlace ? cleDe(nom, entree) : ''; const cle = cleVoulue ?? sansReponse.get(quoi) ?? id();
  if (surPlace) { const r = (await enOrdre(async () => { const c = contexte(); const j = jeton; const u = await personne(c, j); if (j && !u && jeton === j) await oublierJeton(); const s = await executer(c, u, REGLES[nom] as never, entree, ecrit ? cle : undefined); if (nom === 'moi' && j) await noterCompte(u!, j); return s; })) as Sortie<N>; if (ecrit && nom !== 'quitter') { if (nom === 'completerProfil') await relireMoi(); rafraichir(); } return r; }
  try {
    const j = jeton; const r = await distant(nom, entree, ecrit ? cle : undefined); sansReponse.delete(quoi); if (nom === 'moi' && j) await noterCompte((r as Sortie<'moi'>).utilisateur, j);
    if (ecrit && nom !== 'quitter') { if (nom === 'completerProfil') await relireMoi(); rafraichir(); } else if (GARDEES.has(nom)) await coffre.ecrire(`garde.${nom}`, JSON.stringify(r));
    return r;
  } catch (e) {
    if (quoi) { if (e instanceof Refus) sansReponse.delete(quoi); else sansReponse.set(quoi, cle); }
    if (e instanceof SansReseau && GARDEES.has(nom)) { const g = await coffre.lire(`garde.${nom}`); if (g) return JSON.parse(g) as Sortie<N>; }
    throw e;
  }
}

/** Après l'inscription, l'écran suivant doit déjà connaître le nom et le rôle. */
async function relireMoi() { caches.set(cleDe('moi'), await appeler('moi')); }

// ---------- pesées faites sans réseau (serveur relié seulement)
export type EnAttente = { cle: string; entree: Entree<'peser'>; vendeur: string; matiere: string; image: string; refus?: string };
let attente: EnAttente[] = [];
export const pesesEnAttente = () => attente;
const garderAttente = async () => { await coffre.ecrire('attente', JSON.stringify(attente)); rafraichir(); };
export async function peserMemeSansReseau(entree: Entree<'peser'>, v: Omit<EnAttente, 'cle' | 'entree'>): Promise<'envoyee' | 'gardee'> {
  const cle = id();
  try { await appeler('peser', entree, cle); return 'envoyee'; } catch (e) { if (!(e instanceof SansReseau)) throw e; attente = [...attente.filter((a) => a.entree.id !== entree.id), { cle, entree, ...v }]; await garderAttente(); return 'gardee'; }
}
export async function retirerAttente(cle: string) { attente = attente.filter((a) => a.cle !== cle); await garderAttente(); }
let envoi = false;
async function envoyerAttente() {
  if (envoi || !attente.some((a) => !a.refus)) return; envoi = true;
  try { for (const a of [...attente]) { if (a.refus) continue; try { await distant('peser', a.entree, a.cle); attente = attente.filter((x) => x.cle !== a.cle); } catch (e) { if (!(e instanceof Refus)) break; attente = attente.map((x) => (x.cle === a.cle ? { ...x, refus: (e as Error).message } : x)); } } await garderAttente(); } finally { envoi = false; }
}

/** Dernières réponses, pour montrer l'écran tout de suite pendant la mise à jour. */
export const caches = new Map<string, unknown>();
