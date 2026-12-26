import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { Refus, type Identite } from '../../partage/noyau';

export type Verifier = (preuve: string) => Promise<Identite>;
const CLES = new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
/** Contrôle la preuve de Firebase : signée par Google, faite pour notre projet, pas périmée. Aucun mot de passe n'arrive ici. */
export function verificateur(projet: string, cles: JWTVerifyGetKey = createRemoteJWKSet(CLES)): Verifier {
  return async (preuve) => {
    let p; try { p = (await jwtVerify(preuve, cles, { algorithms: ['RS256'], audience: projet, issuer: `https://securetoken.google.com/${projet}`, requiredClaims: ['sub', 'auth_time', 'exp'], clockTolerance: 30 })).payload; }
    catch (e) {
      // les clés de Google injoignables : c'est un problème du serveur, pas une fausse preuve
      const code = (e as { code?: string }).code ?? ''; if (!code.startsWith('ERR_JW') && !code.startsWith('ERR_JOSE') || code === 'ERR_JWKS_TIMEOUT') throw e;
      throw new Refus('interdit', 'La connexion n\'a pas été reconnue. Réessayez.');
    }
    const texte = (x: unknown) => (typeof x === 'string' ? x : ''); if (!p.sub) throw new Refus('interdit', 'La connexion n\'a pas été reconnue. Réessayez.');
    return { id: p.sub, email: texte(p.email), verifie: p.email_verified === true, nom: texte(p.name), age_s: Math.max(0, Date.now() / 1000 - Number(p.auth_time)) };
  };
}
