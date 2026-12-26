import { Capacitor } from '@capacitor/core';

/**
 * La connexion elle-même, confiée à Firebase : lui seul voit le mot de passe. Kilo reçoit une preuve signée, valable une heure.
 * Dans les essais automatiques (VITE_IDENTITE=essai), un faux service répond à la place ; il n'existe pas dans l'application publiée.
 */
export type Personne = { email: string; verifie: boolean; google: boolean; motDePasse: boolean; /** Ouverte il y a moins de dix minutes. */ neuve: boolean };
export type Service = {
  actuelle(): Promise<Personne | null>;
  preuve(): Promise<string>;
  inscrire(email: string, mdp: string): Promise<void>;
  connecter(email: string, mdp: string): Promise<void>;
  google(): Promise<void>;
  envoyerConfirmation(): Promise<void>;
  oubli(email: string): Promise<void>;
  changerMotDePasse(mdp: string): Promise<void>;
  changerEmail(email: string): Promise<void>;
  ajouterMotDePasse(email: string, mdp: string): Promise<void>;
  ajouterGoogle(): Promise<void>;
  supprimer(): Promise<void>;
  deconnecter(): Promise<void>;
};
/** Fermer la fenêtre de Google n'est pas une erreur : il n'y a rien à dire. */
export class Annule extends Error {}

const REGLAGES = { apiKey: 'AIzaSyD7odS6T868WtefCcd45oABmycY6bjzPLE', authDomain: 'kilo-6552b.firebaseapp.com', projectId: 'kilo-6552b', appId: '1:215794852746:android:44a55e677e58bb558e1e73' };
let service: Promise<Service> | null = null;
/** Un module Capacitor répond à n'importe quel nom de méthode, `then` compris : ne jamais le renvoyer directement d'une fonction `async`. */
async function firebase(): Promise<Service> {
  const { FirebaseAuthentication: f } = await import('@capacitor-firebase/authentication');
  if (!Capacitor.isNativePlatform()) { const { getApps, initializeApp } = await import('firebase/app'); if (!getApps().length) initializeApp(REGLAGES); }
  await f.setLanguageCode({ languageCode: 'fr' }).catch(() => undefined);
  const fenetre = async (m: 'signInWithGoogle' | 'linkWithGoogle') => {
    try { await f[m](); } catch (e) {
      // certains téléphones n'ont pas la fenêtre récente de Google : on ouvre l'ancienne
      if (Capacitor.getPlatform() !== 'android' || annule(e) || /network|already|in-use/i.test(String((e as Error).message))) throw e;
      await f[m]({ useCredentialManager: false });
    }
  };
  return {
    async actuelle() { await f.reload().catch(() => undefined); const { user: u } = await f.getCurrentUser(); return u && { email: u.email ?? '', verifie: u.emailVerified, google: u.providerData.some((p) => p.providerId === 'google.com'), motDePasse: u.providerData.some((p) => p.providerId === 'password'), neuve: Date.now() - (u.metadata.creationTime ?? 0) < 600_000 }; },
    async preuve() { return (await f.getIdToken({ forceRefresh: true })).token; },
    async inscrire(email, password) { await f.createUserWithEmailAndPassword({ email, password }); await f.sendEmailVerification(); },
    async connecter(email, password) { await f.signInWithEmailAndPassword({ email, password }); },
    google: () => fenetre('signInWithGoogle'), ajouterGoogle: () => fenetre('linkWithGoogle'),
    envoyerConfirmation: () => f.sendEmailVerification(), oubli: (email) => f.sendPasswordResetEmail({ email }),
    changerMotDePasse: (newPassword) => f.updatePassword({ newPassword }), changerEmail: (newEmail) => f.verifyBeforeUpdateEmail({ newEmail }),
    async ajouterMotDePasse(email, password) { await f.linkWithEmailAndPassword({ email, password }); }, supprimer: () => f.deleteUser(), deconnecter: () => f.signOut(),
  };
}
const charger = () => (service ??= (import.meta.env.VITE_IDENTITE === 'essai' ? import('./identite-essai').then((m) => m.service) : firebase()).catch((e) => { service = null; throw e; }));
const annule = (e: unknown) => /cancel|canceled|12501|popup-closed|dismiss/i.test(`${(e as { code?: string }).code ?? ''} ${(e as Error).message ?? ''}`);

/** Les erreurs de Firebase, en phrases simples. */
export function phrase(e: unknown): string {
  const x = `${(e as { code?: string }).code ?? ''} ${(e as Error).message ?? e}`; const si = (r: RegExp) => r.test(x);
  if (si(/network|unable to resolve|unavailable|timeout|délai/i)) return 'Pas de réponse. Vérifiez votre connexion internet et réessayez.';
  if (si(/email-already|already in use|email_exists/i)) return 'Cette adresse a déjà un compte. Connectez-vous.';
  if (si(/credential-already|already linked|already-linked|already associated/i)) return 'Ce compte Google est déjà utilisé par un autre compte Kilo.';
  if (si(/requires-recent|recent authentication|credential_too_old/i)) return 'Reconnectez-vous, puis recommencez.';
  if (si(/weak-password|password.*(short|characters|requirements)/i)) return 'Choisissez un mot de passe plus long.';
  if (si(/invalid-credential|wrong-password|user-not-found|invalid_login|credential is (incorrect|malformed)|no user record|password is invalid/i)) return 'Adresse ou mot de passe incorrect.';
  if (si(/invalid-email|badly formatted/i)) return 'Cette adresse e-mail n\'est pas complète.';
  if (si(/too-many|unusual activity|quota/i)) return 'Trop d\'essais. Patientez quelques minutes.';
  if (si(/user-disabled|disabled by an admin/i)) return 'Ce compte est fermé.';
  if (si(/no credential|nocredential|no matching/i)) return 'Aucun compte Google sur ce téléphone. Ajoutez-en un dans les réglages, ou utilisez votre e-mail.';
  if (si(/developer.?error|\b10:|app-not-authorized|api.?key|configuration/i)) return 'La connexion est refusée pour cette version de Kilo. Installez la version publiée.';
  return 'La connexion n\'a pas abouti. Réessayez.';
}
/** Appelle le service. Une demande sans réponse est abandonnée : l'écran ne reste jamais bloqué. */
export async function identite<T>(f: (s: Service) => Promise<T>, secondes = 30): Promise<T> {
  let t: number | undefined; const fin = new Promise<never>((_, non) => { t = window.setTimeout(() => non(new Error('timeout')), secondes * 1000); });
  try { return await Promise.race([charger().then(f), fin]); } catch (e) { if (annule(e)) throw new Annule(); console.warn('Connexion', (e as { code?: string }).code ?? (e as Error).message); throw new Error(phrase(e)); } finally { window.clearTimeout(t); }
}
export const LONGUEUR = 8;
/** Renvoie ce qui ne va pas, ou une phrase vide. */
export function verifierSaisie(email: string, mdp?: string): string {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return 'Tapez une adresse e-mail complète.';
  if (mdp === undefined) return ''; if (mdp.length < LONGUEUR) return `Le mot de passe a ${LONGUEUR} caractères au moins.`;
  if (/^(.)\1+$/.test(mdp) || ['12345678', '123456789', 'password', 'motdepasse', 'azertyui', 'kilokilo'].includes(mdp.toLowerCase()) || mdp.toLowerCase() === email.trim().toLowerCase()) return 'Ce mot de passe est trop facile à deviner.';
  return '';
}
