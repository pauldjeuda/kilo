import { Capacitor } from '@capacitor/core';
import { baseMemoire, type Base } from '../../partage/base';
import { preparer } from '../../partage/catalogue';
import { empreinte, executer, Refus, type Contexte } from '../../partage/noyau';
import { echeances, nettoyer, personne, REGLES, type Entree, type Nom, type Sortie } from '../../partage/regles';
import type { Utilisateur } from '../../partage/modele';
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
const contexte = (): Contexte => ({
  base, maintenant: () => new Date(), id, codeSecret: false, paiementReel: false,
  code: () => { let n: number; do n = crypto.getRandomValues(new Uint16Array(1))[0]; while (n >= 60000); return String(n % 10000).padStart(4, '0'); },
  sms: async () => undefined, payer: async () => ({ etat: 'confirme', reference: null }),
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
    await preparer(base, { stock: true, membres: [{ nom: 'Administration Kilo', telephone: '+237670000001', role: 'admin' }, { nom: 'Équipe de Bépanda', telephone: '+237670000002', role: 'equipe', quartier: 'Bépanda' }], balances: [{ numero: 'B-07', valable: `${m.getFullYear() + 1}-05-31` }] }, m.toISOString());
    await nettoyer(contexte()); await echeances(contexte());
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
export async function ouvrirSession(j: string) { await garderJeton(j); }
export async function fermerSession() { const j = jeton; if (j) await appeler('quitter', { jeton: j }).catch(() => undefined); await garderJeton(null); }
export const oublierSession = () => garderJeton(null);

/** Comptes présents sur ce téléphone. N'existe pas quand un serveur est relié. */
export async function comptesDuTelephone(): Promise<Utilisateur[]> { return surPlace ? enOrdre(() => base.liste('utilisateur', { actif: true }, { tri: 'cree_le' })) : []; }
export async function changerDeCompte(u: Utilisateur) {
  if (!surPlace) return;
  const j = `${id()}${id()}`.replace(/-/g, ''); const t = new Date();
  await enOrdre(() => base.transaction(async (b) => { await b.ajouter('session', { id: empreinte(j), utilisateur_id: u.id, expire_le: new Date(t.getTime() + 90 * 86400_000).toISOString(), cree_le: t.toISOString() }); }));
  await garderJeton(j);
}

// ---------- appels
/** La base du téléphone n'accepte qu'une transaction à la fois : les demandes passent l'une après l'autre. */
let file: Promise<unknown> = Promise.resolve();
function enOrdre<T>(f: () => Promise<T>): Promise<T> { const r = file.then(f, f); file = r.catch(() => undefined); return r; }

export class SansReseau extends Error { constructor() { super('Pas de réseau. Réessayez quand la connexion revient.'); this.name = 'SansReseau'; } }
async function distant<N extends Nom>(nom: N, entree: unknown, cle: string | undefined): Promise<Sortie<N>> {
  const ctrl = new AbortController(); const t = window.setTimeout(() => ctrl.abort(), 25_000);
  let r: Response;
  try { r = await fetch(`${SERVEUR}/api/${nom}`, { method: 'POST', signal: ctrl.signal, headers: { 'Content-Type': 'application/json', ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}), ...(cle ? { 'X-Cle': cle } : {}) }, body: JSON.stringify(entree ?? {}) }); }
  catch { if (!(await enLigne())) throw new SansReseau(); throw new Error('Kilo ne répond pas. Réessayez dans un instant.'); } finally { window.clearTimeout(t); }
  const j = (await r.json().catch(() => null)) as { valeur?: Sortie<N>; code?: Refus['code']; message?: string } | null;
  if (r.ok && j) return j.valeur as Sortie<N>;
  if (r.status === 401 && jeton) await garderJeton(null);
  if (j?.code && j.message) throw new Refus(j.code, j.message);
  throw new Error(r.status === 429 ? 'Trop de demandes. Patientez une minute.' : 'Kilo ne répond pas. Réessayez dans un instant.');
}
/** Ces lectures restent disponibles sans réseau : ce dont l'équipe a besoin pour finir sa tournée. */
const GARDEES = new Set<Nom>(['moi', 'tournee', 'balances', 'catalogue']);

/** Une demande restée sans réponse garde sa clé : si la personne réessaie, le serveur reconnaît la même et ne commande pas deux fois. */
const sansReponse = new Map<string, string>();
export async function appeler<N extends Nom>(nom: N, entree?: Entree<N>, cleVoulue?: string): Promise<Sortie<N>> {
  const ecrit = REGLES[nom].ecrit; const quoi = ecrit && !surPlace ? cleDe(nom, entree) : ''; const cle = cleVoulue ?? sansReponse.get(quoi) ?? id();
  if (surPlace) { const r = (await enOrdre(async () => { const c = contexte(); return executer(c, await personne(c, jeton), REGLES[nom] as never, entree, ecrit ? cle : undefined); })) as Sortie<N>; if (ecrit && nom !== 'quitter') { if (nom === 'completerProfil') await relireMoi(); rafraichir(); } return r; }
  try {
    const r = await distant(nom, entree, ecrit ? cle : undefined); sansReponse.delete(quoi);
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
