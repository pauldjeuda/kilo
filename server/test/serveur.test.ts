import { createHmac } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { generateKeyPair, SignJWT, type GenerateKeyPairResult } from 'jose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CRENEAUX } from '../../partage/catalogue';
import { creer } from '../src/application';
import type { Lien, Source } from '../src/base';
import { verificateur } from '../src/identite';
import { lireReglages } from '../src/reglages';

/** Un vrai PostgreSQL, chargé en mémoire. Une seule connexion : les transactions attendent leur tour. */
function source(): Source { const p = new PGlite(); let f: Promise<unknown> = Promise.resolve(); const ordre = <T>(g: () => Promise<T>) => { const r = f.then(g, g); f = r.catch(() => undefined); return r; }; const l: Lien = { query: (s, v) => p.query(s, v) as never }; return { query: (s, v) => ordre(() => l.query(s, v)), reserver: (g) => ordre(() => g(l)), fermer: () => p.close() }; }
const ENV = { DATABASE_URL: 'x', ADMIN_EMAIL: 'Chef@Essai.cm' };
let cle: GenerateKeyPairResult; let s: Awaited<ReturnType<typeof creer>>, src: Source; const env = { ...ENV, PAIEMENT_URL: 'https://paiement.invalid', PAIEMENT_JETON: 'j', PAIEMENT_SECRET: 'secret-essai' };
beforeAll(async () => { src = source(); cle = await generateKeyPair('RS256'); s = await creer(src, lireReglages(env), undefined, verificateur('kilo-6552b', async () => cle.publicKey)); await s.app.init(); }); afterAll(async () => { await s.app.close(); await src.fermer(); });
const api = (nom: string, corps: unknown = {}, jeton?: string, cle?: string) => { const r = request(s.app.getHttpServer()).post(`/api/${nom}`); if (jeton) r.set('Authorization', `Bearer ${jeton}`); if (cle) r.set('X-Cle', cle); return r.send(corps as object); };
/** La même preuve que Firebase, signée avec une clé d'essai. */
const signer = (email: string, plus: object = {}, aud = 'kilo-6552b', k = cle.privateKey, exp = '1h') => new SignJWT({ email, email_verified: true, auth_time: Math.floor(Date.now() / 1000), ...plus }).setProtectedHeader({ alg: 'RS256' }).setSubject(`fb-${email}`).setIssuer(`https://securetoken.google.com/${aud}`).setAudience(aud).setIssuedAt().setExpirationTime(exp).sign(k);
const entrer = async (email: string) => (await api('ouvrir', { preuve: await signer(email), accord: true })).body.valeur.jeton as string;

describe('serveur', () => {
  it('fait une vente complète sur PostgreSQL et ne croit que les retours signés', async () => {
    const admin = await entrer('chef@essai.cm'), v = await entrer('awa@essai.cm');
    await api('completerProfil', { nom: 'Awa Ngono', telephone: '691234567', quartier: 'Bépanda', profil: 'client', majeur: true }, v); expect((await api('ajouterMembre', { nom: 'Serge', email: 'serge@essai.cm', telephone: '670000002', role: 'equipe' }, admin)).status).toBe(200); await api('enregistrerBalance', { numero: 'B-07', portee_kg: 150, valable: '2099-01-01' }, admin);
    const e = await entrer('serge@essai.cm'); const jour = (d = 0): string => { const x = new Date(Date.now() + 3600_000 + d * 86400_000); return x.getUTCDay() ? x.toISOString().slice(0, 10) : jour(d + 1); };
    const vente = { matiere: 'sachet', estime_g: 5000, quartier: 'Bépanda', repere: 'Portail vert', jour: jour(), creneau: CRENEAUX[0], operateur: 'orange', telephone: '691234567' };
    const c = (await api('declarerCollecte', vente, v, 'cle-1')).body.valeur; expect((await api('declarerCollecte', vente, v, 'cle-1')).body.valeur.id).toBe(c.id); expect((await api('mesCollectes', {}, v)).body.valeur).toHaveLength(1);
    await api('accepterCollecte', { id: c.id, minutes: 20 }, e); const b = (await api('balances', {}, e)).body.valeur[0].id; await api('peser', { id: c.id, poids_g: 4800, balance: b, seche: true, sansPvc: true, sansDanger: true }, e);
    expect((await api('repondrePesee', { id: c.id, accord: true }, v)).body.valeur.etat).toBe('versement');
    const corps = JSON.stringify({ key: `collecte-${c.id}`, status: 'success', reference: 'R1' }); const retour = (sig: string) => request(s.app.getHttpServer()).post('/paiement/retour').set('Content-Type', 'application/json').set('X-Signature', sig).send(corps);
    expect((await retour('faux')).status).toBe(403); const bon = createHmac('sha256', env.PAIEMENT_SECRET).update(corps).digest('hex'); expect((await retour(bon)).status).toBe(200); await retour(bon);
    expect((await api('collecte', { id: c.id }, v)).body.valeur).toMatchObject({ etat: 'payee', montant: 288 }); expect((await api('catalogue')).body.valeur.matieres.find((m: { id: string }) => m.id === 'sachet').stock_g).toBe(4800); expect((await api('journal', {}, admin)).body.valeur.controle.intact).toBe(true);
  });
  it('tient les écritures en même temps : numéros sans doublon, stock jamais négatif', async () => {
    const v = await entrer('simon@essai.cm'); await api('completerProfil', { nom: 'Simon', telephone: '677000003', quartier: 'Akwa', profil: 'client', majeur: true }, v); const j = new Date(Date.now() + 3600_000 + 86400_000); if (!j.getUTCDay()) j.setUTCDate(j.getUTCDate() + 1);
    const r = await Promise.all(Array.from({ length: 6 }, () => api('commander', { lignes: [{ type: 'matiere', ref: 'sachet', quantite: 1000 }], adresse: { nom: 'Atelier', quartier: 'Akwa', repere: 'Face au marché' }, frequence: 'une_fois', jour: j.toISOString().slice(0, 10), creneau: CRENEAUX[0], operateur: 'mtn', telephone: '677000003' }, v)));
    const ok = r.filter((x) => x.status === 200); expect(ok).toHaveLength(4); expect(new Set(ok.map((x) => x.body.valeur.numero)).size).toBe(4); expect(r.filter((x) => x.status === 409)).toHaveLength(2);
  });
  it('refuse sans compte, sans droit, sans action, et ne montre aucun détail interne', async () => {
    expect((await api('moi')).status).toBe(401); expect((await api('constructor')).status).toBe(404); expect((await api('__proto__')).status).toBe(404);
    const mauvais = await request(s.app.getHttpServer()).post('/api/moi').set('Content-Type', 'application/json').send('{'); expect(mauvais.status).toBe(400); expect(JSON.stringify(mauvais.body)).not.toMatch(/JSON|position|stack/);
    const p = await request(s.app.getHttpServer()).get('/sante').set('Origin', 'https://pirate.example'); expect(p.headers['access-control-allow-origin']).toBeUndefined(); expect(p.headers['x-powered-by']).toBeUndefined();
  });
  it('ne croit que les preuves signées par Google pour ce projet', async () => {
    const autre = await generateKeyPair('RS256'); const refus = async (preuve: string) => (await api('ouvrir', { preuve, accord: true })).status;
    expect(await refus(await signer('chef@essai.cm', {}, 'kilo-6552b', autre.privateKey))).toBe(403); expect(await refus(await signer('chef@essai.cm', {}, 'autre-projet'))).toBe(403); expect(await refus(await signer('chef@essai.cm', {}, 'kilo-6552b', cle.privateKey, '-5m'))).toBe(403);
    const [, corps] = (await signer('chef@essai.cm')).split('.'); expect(await refus(`${Buffer.from('{"alg":"none"}').toString('base64url')}.${corps}.`)).toBe(403); expect(await refus(await signer('chef@essai.cm', { email_verified: false }))).toBe(409);
  });
  it('déconnecte les autres appareils et ferme l\'accès d\'un client bloqué', async () => {
    const admin = await entrer('chef@essai.cm'), a = await entrer('lea@essai.cm'), b = await entrer('lea@essai.cm'); await api('completerProfil', { nom: 'Léa', telephone: '691000009', quartier: 'Akwa', profil: 'client', majeur: true }, a);
    expect((await api('quitterAilleurs', { jeton: a }, a)).body.valeur).toBe(1); expect((await api('moi', {}, b)).status).toBe(401); expect((await api('clients', {}, a)).status).toBe(403);
    const id = (await api('clients', { mot: 'léa' }, admin)).body.valeur[0].id; expect((await api('bloquerClient', { id, actif: false, motif: 'Fraude' }, admin)).status).toBe(200); expect((await api('moi', {}, a)).status).toBe(401); expect((await api('ouvrir', { preuve: await signer('lea@essai.cm') })).body.message).toMatch(/fermé/);
  });
  it('limite les ouvertures de compte', async () => { let n = 0; for (let i = 0; i < 130; i++) if ((await api('ouvrir', { preuve: 'fausse-preuve' })).status === 429) n++; expect(n).toBeGreaterThan(0); });
  it('ne démarre pas en service sans paiement', () => { expect(() => lireReglages({ ...ENV, KILO_MODE: 'service' })).toThrow(/PAIEMENT_URL.*PAIEMENT_SECRET/); expect(() => lireReglages({})).toThrow(/ADMIN_EMAIL.*DATABASE_URL/); });
});
