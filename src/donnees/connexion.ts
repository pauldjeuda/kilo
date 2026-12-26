import type { Sortie } from '../../partage/regles';
import { appeler, ecrireReglage, lireReglage, ouvrirSession } from './client';
import { creerEtat } from './crochets';
import { identite } from './identite';

/** L'accord donné à l'inscription, gardé jusqu'à ce que l'adresse soit confirmée. Une adresse seule : jamais le mot de passe. */
export const inscription = creerEtat<{ accord: string; refaire: string }>({ accord: '', refaire: '' }, 'inscription');
export type Suite = { vers: '/confirmer-email' | '/accord' } | { utilisateur: Exclude<Sortie<'ouvrir'>, { nouveau: true }>['utilisateur'] };
/** Après Firebase, ouvre le compte Kilo. Dit quel écran montrer s'il manque la confirmation de l'adresse ou l'accord. */
export async function entrer(accord = false): Promise<Suite> {
  const p = await identite((s) => s.actuelle()); if (!p) throw new Error('Reconnectez-vous.'); if (!p.verifie) return { vers: '/confirmer-email' };
  const ancien = await lireReglage('ancien'); const preuve = await identite((s) => s.preuve());
  try {
    const r = await appeler('ouvrir', { preuve, accord: accord || inscription.lire().accord === p.email.toLowerCase(), ancien: ancien ?? undefined }); if (r.nouveau) return { vers: '/accord' };
    if (r.ancien) await ecrireReglage('ancien', null); inscription.vider(); await ouvrirSession(r.jeton); return { utilisateur: r.utilisateur };
  } catch (e) { if (/fermé/.test((e as Error).message)) await quitterIdentite(); throw e; }
}
export const quitterIdentite = () => identite((s) => s.deconnecter()).catch(() => undefined);
/** La personne vient de se reconnecter : on vérifie que c'est bien le compte ouvert ici, et pas un autre. */
export async function memePersonne(attendue: string | null) {
  const p = await identite((s) => s.preuve()); const { sub } = JSON.parse(atob(p.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')).replace(/[^\x20-\x7e]/g, '?')) as { sub: string };
  if (sub !== attendue) { await quitterIdentite(); throw new Error('Ce n\'est pas le compte ouvert ici.'); } return p;
}
