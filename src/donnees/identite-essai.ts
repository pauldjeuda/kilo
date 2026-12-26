import type { Service } from './identite';
/** Faux service de connexion pour les essais automatiques. `marque-essai-identite` : sa présence dans une version publiée arrête la publication. */
export const MARQUE = 'marque-essai-identite';
type C = { id: string; email: string; mdp: string | null; verifie: boolean; google: boolean; futur?: string };
const lire = (): C[] => JSON.parse(localStorage.getItem('essai.comptes') ?? '[]'), ecrire = (l: C[]) => localStorage.setItem('essai.comptes', JSON.stringify(l));
const moi = () => lire().find((c) => c.id === localStorage.getItem('essai.moi')) ?? null; const entrer = (c: C) => { localStorage.setItem('essai.moi', c.id); localStorage.setItem('essai.le', String(Date.now())); };
const changer = (f: (c: C) => void) => { const l = lire(); const c = l.find((x) => x.id === localStorage.getItem('essai.moi')); if (!c) throw new Error('user-not-found'); f(c); ecrire(l); };
const erreur = (code: string) => Object.assign(new Error(code), { code });
const choisi = () => localStorage.getItem('essai.google') ?? 'awa.google@essai.test';
export const service: Service = {
  async actuelle() { const c = moi(); return c && { email: c.email, verifie: c.verifie, google: c.google, motDePasse: !!c.mdp, neuve: true }; },
  async preuve() { const c = moi(); if (!c) throw erreur('user-not-found'); const t = (o: object) => btoa(unescape(encodeURIComponent(JSON.stringify(o)))); return `${t({ alg: 'none' })}.${t({ sub: c.id, email: c.email, email_verified: c.verifie, auth_time: Math.floor(Number(localStorage.getItem('essai.le')) / 1000), marque: MARQUE })}.x`; },
  async inscrire(email, mdp) { const l = lire(); if (l.some((c) => c.email === email.toLowerCase())) throw erreur('email-already-in-use'); const c = { id: crypto.randomUUID(), email: email.toLowerCase(), mdp, verifie: false, google: false }; ecrire([...l, c]); entrer(c); },
  async connecter(email, mdp) { const l = lire(); const c = l.find((x) => x.email === email.toLowerCase() || x.futur === email.toLowerCase()); if (!c || c.mdp !== mdp) throw erreur('invalid-credential'); entrer(c); },
  async google() { const l = lire(); let c = l.find((x) => x.email === choisi()); if (!c) { c = { id: crypto.randomUUID(), email: choisi(), mdp: null, verifie: true, google: true }; l.push(c); } c.google = true; c.verifie = true; ecrire(l); entrer(c); },
  async envoyerConfirmation() { /* l'essai confirme lui-même */ }, async oubli() { /* idem */ },
  async changerMotDePasse(m) { changer((c) => { c.mdp = m; }); }, async changerEmail(e) { changer((c) => { c.futur = e.toLowerCase(); }); }, async ajouterMotDePasse(_e, m) { changer((c) => { c.mdp = m; }); }, async ajouterGoogle() { changer((c) => { c.google = true; }); },
  async supprimer() { ecrire(lire().filter((c) => c.id !== localStorage.getItem('essai.moi'))); localStorage.removeItem('essai.moi'); }, async deconnecter() { localStorage.removeItem('essai.moi'); },
};
