import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { baseMemoire, baseSql, type Base, type Moteur } from './base';
import { MIGRATIONS, TABLES } from './modele';
import { CRENEAUX, preparer } from './catalogue';
import { comparerFrequences, fraisLivraison, jourDe, montantMatiere, prochaineLivraison, prochainsJours, telephone } from './calculs';
import { executer, verifierJournal, type Contexte } from './noyau';
import { echeances, nettoyer, paiementRecu, REGLES, type Entree, type Nom, type Sortie } from './regles';
import type { EtatPaiement, Utilisateur } from './modele';

export function banc(b: Base, depart = '2026-12-28T08:00:00.000Z') {
  let n = 0; let t = Date.parse(depart); const paiements: string[] = []; const sms: string[] = [];
  const etat = { paiement: 'confirme' as EtatPaiement };
  const c: Contexte = { base: b, maintenant: () => new Date(t), id: () => `id-${String(++n).padStart(5, '0')}`, code: () => '4821', codeSecret: true, paiementReel: false, sms: async (_x, m) => { sms.push(m); }, payer: async (d) => { paiements.push(d.cle); return { etat: etat.paiement, reference: 'REF' }; } };
  const fait = async <N extends Nom>(u: Utilisateur | null, nom: N, e?: Entree<N>, cle?: string): Promise<Sortie<N>> => {
    t += 1000; const frais = u && (await b.lire('utilisateur', u.id));
    return executer(c, frais, REGLES[nom] as never, e, cle) as Promise<Sortie<N>>;
  };
  const inscrire = async (tel: string, nom: string, profil: 'client' | 'entreprise' | 'petrole' = 'client') => {
    await fait(null, 'demanderCode', { telephone: tel, consentement: true }); const r = await fait(null, 'verifierCode', { telephone: tel, code: '4821' }); if (!('jeton' in r)) throw new Error(r.refus);
    return fait(r.utilisateur!, 'completerProfil', { nom, quartier: 'Akwa', profil, majeur: true, organisation: profil === 'client' ? undefined : { nom: `${nom} SARL`, rccm: 'RC/DLA/2026', niu: 'M0123456' } });
  };
  return { c, fait, inscrire, paiements, sms, etat, avancer: (ms: number) => { t += ms; } };
}
const PHOTO = { type: 'image/jpeg', nom: 'p.jpg', donnees: 'AAAA' };
const vente = { matiere: 'sachet', estime_g: 5000, quartier: 'Makepe', repere: 'Après le carrefour', jour: '2026-12-28', creneau: CRENEAUX[0], operateur: 'orange', telephone: '691234567' } as const;
const pesee = { balance: 'balance-1', seche: true, sansPvc: true, sansDanger: true } as const;
const achat = { adresse: { nom: 'Atelier', quartier: 'Bonabéri', repere: 'Face à la station' }, jour: '2026-12-29', creneau: CRENEAUX[0], operateur: 'mtn', telephone: '677000000' } as const;

/** Les mêmes règles sont essayées sur les trois bases : mémoire, SQLite (téléphone) et PostgreSQL (serveur). */
function moteurSql(signe: (n: number) => string, tout: (sql: string, v: never[]) => Promise<never[]>): Moteur {
  const m: Moteur = { signe, tout: tout as never, async executer(q, v) { await tout(q, v as never[]); }, async transaction(f) { await tout('BEGIN', []); try { const r = await f({ ...m, transaction: (g) => g(m) }); await tout('COMMIT', []); return r; } catch (e) { await tout('ROLLBACK', []); throw e; } } }; return m;
}
async function sqlite() {
  const { DatabaseSync } = (process as unknown as { getBuiltinModule(n: string): { DatabaseSync: new (f: string) => { exec(s: string): void; prepare(s: string): { all(...v: never[]): never[] } } } }).getBuiltinModule('node:sqlite');
  const d = new DatabaseSync(':memory:'); d.exec('PRAGMA foreign_keys = ON'); for (const q of MIGRATIONS.flat()) d.exec(q); return baseSql(moteurSql(() => '?', async (q, v) => d.prepare(q).all(...v)));
}
let pg: PGlite | undefined; afterAll(() => pg?.close());
async function postgres() { pg ??= new PGlite(); await pg.exec('DROP SCHEMA public CASCADE; CREATE SCHEMA public;'); for (const q of MIGRATIONS.flat()) await pg.query(q); return baseSql(moteurSql((n) => `$${n}`, async (q, v) => (await pg!.query(q, v)).rows as never[])); }

describe.each([['mémoire', async () => baseMemoire()], ['SQLite', sqlite], ['PostgreSQL', postgres]] as const)('règles sur %s', (_nom, ouvrir) => {
let b: Base, k: ReturnType<typeof banc>, admin: Utilisateur, equipe: Utilisateur, vendeur: Utilisateur, client: Utilisateur;
beforeEach(async () => {
  b = await ouvrir(); k = banc(b);
  await preparer(b, { stock: true, membres: [{ nom: 'Awa Admin', telephone: '+237670000001', role: 'admin' }, { nom: 'Paul Équipe', telephone: '+237670000002', role: 'equipe' }], balances: [{ numero: 'B-04', valable: '2027-03-12' }, { numero: 'B-05', valable: '2026-01-01' }] }, k.c.maintenant().toISOString());
  [admin] = await b.liste('utilisateur', { role: 'admin' }); [equipe] = await b.liste('utilisateur', { role: 'equipe' });
  vendeur = await k.inscrire('691234567', 'Mireille Ekambi'); client = await k.inscrire('677000000', 'Simon Pavés', 'entreprise');
});

describe('calculs', () => {
  it('compte en francs entiers', () => { expect(montantMatiere(5400, 60)).toBe(324); expect(fraisLivraison(5000)).toBe(1000); expect(fraisLivraison(50_001)).toBe(1010); });
  it('montre l\'économie d\'une livraison groupée', () => { expect(comparerFrequences(5000, 110)).toEqual({ jour: 9300, semaine: 4300, economie: 5000 }); });
  it('ne passe pas le dimanche', () => { expect(prochainsJours('2026-12-26', 3)).toEqual(['2026-12-26', '2026-12-28', '2026-12-29']); expect(prochaineLivraison('2026-12-26', 'jour', 6)).toBe('2026-12-28'); expect(prochaineLivraison('2026-12-28', 'semaine', 1)).toBe('2027-01-04'); });
  it('lit les numéros camerounais', () => { expect(telephone('6 91 23 45 67')).toBe('+237691234567'); expect(telephone('+237 677000000')).toBe('+237677000000'); expect(telephone('0691234567')).toBeNull(); });
  it('compte les jours à l\'heure du Cameroun', () => { expect(jourDe(new Date('2026-12-27T23:30:00Z'))).toBe('2026-12-28'); });
});

describe('connexion', () => {
  it('bloque après cinq mauvais codes et impose une minute entre deux envois', async () => {
    await k.fait(null, 'demanderCode', { telephone: '699999999', consentement: true });
    await expect(k.fait(null, 'demanderCode', { telephone: '699999999', consentement: true })).rejects.toThrow(/Attendez/);
    for (let i = 0; i < 5; i++) expect(await k.fait(null, 'verifierCode', { telephone: '699999999', code: '0000' })).toHaveProperty('refus');
    expect(await k.fait(null, 'verifierCode', { telephone: '699999999', code: '4821' })).toMatchObject({ refus: expect.stringContaining('Trop') });
  });
  it('refuse un code trop vieux et ne le garde pas en clair', async () => {
    const r = await k.fait(null, 'demanderCode', { telephone: '699999999', consentement: true }); expect(r.code).toBeNull();
    expect(JSON.stringify(await b.liste('code'))).not.toContain('4821'); k.avancer(11 * 60_000);
    expect(await k.fait(null, 'verifierCode', { telephone: '699999999', code: '4821' })).toHaveProperty('refus');
  });
  it('exige l\'accord et la majorité', async () => {
    await expect(k.fait(null, 'demanderCode', { telephone: '699999999', consentement: false as true })).rejects.toThrow(/accord/);
    await expect(k.fait(vendeur, 'completerProfil', { nom: 'Léa', quartier: 'Akwa', profil: 'client', majeur: false as true })).rejects.toThrow(/18 ans/);
  });
  it('n\'accepte pas de rôle réservé', async () => { await expect(k.fait(vendeur, 'completerProfil', { nom: 'Léa', quartier: 'Akwa', profil: 'admin' as 'client', majeur: true })).rejects.toThrow(); });
});

describe('vendre', () => {
  const jusquaPesee = async (g = 5400) => { const c = await k.fait(vendeur, 'declarerCollecte', vente); await k.fait(equipe, 'accepterCollecte', { id: c.id, minutes: 25 }); await k.fait(equipe, 'peser', { id: c.id, poids_g: g, ...pesee }); return c; };
  it('paie le poids confirmé au prix du jour de la demande', async () => {
    const c = await k.fait(vendeur, 'declarerCollecte', vente);
    await k.fait(admin, 'fixerPrix', { prix: [{ id: 'sachet', achat: 40, vente: 100 }] });
    await k.fait(equipe, 'accepterCollecte', { id: c.id, minutes: 25 }); await k.fait(equipe, 'peser', { id: c.id, poids_g: 5400, ...pesee });
    expect(k.paiements).toHaveLength(0);
    expect(await k.fait(vendeur, 'repondrePesee', { id: c.id, accord: true })).toEqual({ etat: 'payee' });
    expect((await b.lire('collecte', c.id))!.montant).toBe(324); expect((await b.lire('matiere', 'sachet'))!.stock_g).toBe(147_400); expect(k.paiements).toEqual([`collecte-${c.id}`]);
    await expect(k.fait(vendeur, 'repondrePesee', { id: c.id, accord: true })).rejects.toThrow(); expect(k.paiements).toHaveLength(1);
  });
  it('repèse au premier refus, rend la matière au second', async () => {
    const c = await jusquaPesee(); expect(await k.fait(vendeur, 'repondrePesee', { id: c.id, accord: false })).toEqual({ etat: 'en_route' });
    await k.fait(equipe, 'peser', { id: c.id, poids_g: 5500, ...pesee }); expect(await k.fait(vendeur, 'repondrePesee', { id: c.id, accord: false })).toEqual({ etat: 'close' });
    expect(k.paiements).toHaveLength(0); expect((await b.lire('matiere', 'sachet'))!.stock_g).toBe(142_000);
  });
  it('bloque une balance expirée et demande une photo au-delà de 30 % d\'écart', async () => {
    const c = await k.fait(vendeur, 'declarerCollecte', vente); await k.fait(equipe, 'accepterCollecte', { id: c.id, minutes: 25 });
    await expect(k.fait(equipe, 'peser', { id: c.id, poids_g: 5000, ...pesee, balance: 'balance-2' })).rejects.toThrow(/expiré/);
    await expect(k.fait(equipe, 'peser', { id: c.id, poids_g: 7000, ...pesee })).rejects.toThrow(/photo/); await k.fait(equipe, 'peser', { id: c.id, poids_g: 7000, ...pesee, photo: PHOTO });
  });
  it('cache l\'adresse aux équipes qui n\'ont pas l\'arrêt, et la collecte aux autres vendeurs', async () => {
    const c = await k.fait(vendeur, 'declarerCollecte', vente); let a = (await k.fait(equipe, 'tournee')).arrets[0]; expect([a.repere, a.vendeur!.telephone, a.vendeur!.nom]).toEqual(['', '', 'Mireille E.']);
    await k.fait(equipe, 'accepterCollecte', { id: c.id, minutes: 25 }); a = (await k.fait(equipe, 'tournee')).arrets[0]; expect(a.vendeur!.telephone).toBe('+237691234567');
    await expect(k.fait(client, 'collecte', { id: c.id })).rejects.toThrow(/introuvable/); await expect(k.fait(vendeur, 'tournee')).rejects.toThrow(/accès/);
  });
  it('n\'enregistre qu\'une pesée si l\'envoi est répété', async () => {
    const c = await k.fait(vendeur, 'declarerCollecte', vente); await k.fait(equipe, 'accepterCollecte', { id: c.id, minutes: 25 });
    await k.fait(equipe, 'peser', { id: c.id, poids_g: 5400, ...pesee }, 'p1'); await k.fait(equipe, 'peser', { id: c.id, poids_g: 5400, ...pesee }, 'p1'); expect(await b.liste('pesee')).toHaveLength(1);
  });
  it('attend la réponse du prestataire, puis solde une seule fois', async () => {
    k.etat.paiement = 'en_attente'; const c = await jusquaPesee(); expect(await k.fait(vendeur, 'repondrePesee', { id: c.id, accord: true })).toEqual({ etat: 'versement' });
    const r = { cle: `collecte-${c.id}`, etat: 'confirme' as const, reference: 'X' }; await paiementRecu(k.c, r); await paiementRecu(k.c, r);
    expect((await b.lire('collecte', c.id))!.etat).toBe('payee'); expect((await b.lire('matiere', 'sachet'))!.stock_g).toBe(147_400);
  });
  it('rend la main si le versement échoue', async () => {
    k.etat.paiement = 'en_attente'; const c = await jusquaPesee(); await k.fait(vendeur, 'repondrePesee', { id: c.id, accord: true }); await paiementRecu(k.c, { cle: `collecte-${c.id}`, etat: 'echec', reference: null });
    expect((await b.lire('collecte', c.id))!.etat).toBe('a_confirmer'); k.etat.paiement = 'confirme'; expect(await k.fait(vendeur, 'repondrePesee', { id: c.id, accord: true })).toEqual({ etat: 'payee' });
  });
});

describe('acheter', () => {
  it('réserve le stock, livre, encaisse après réception', async () => {
    const c = await k.fait(client, 'commander', { ...achat, frequence: 'une_fois', lignes: [{ type: 'matiere', ref: 'sachet', quantite: 5000 }, { type: 'produit', ref: 'bac120', quantite: 1, couleur: 'Bleu' }] });
    expect(c.total).toBe(550 + 28000 + 1000); expect((await b.lire('matiere', 'sachet'))!.stock_g).toBe(137_000);
    await expect(k.fait(client, 'payerCommande', { id: c.id, operateur: 'mtn', telephone: '677000000' })).rejects.toThrow(/après la livraison/);
    await k.fait(equipe, 'partirLivrer', { id: c.id, minutes: 20 }); await k.fait(equipe, 'livrer', { id: c.id });
    expect(await k.fait(client, 'payerCommande', { id: c.id, operateur: 'mtn', telephone: '677000000' })).toEqual({ etat: 'payee' });
    await k.fait(client, 'donnerAvis', { commande: c.id, produit: 'bac120', note: 5, texte: 'Solide' }); await expect(k.fait(client, 'donnerAvis', { commande: c.id, produit: 'bac120', note: 5, texte: '' })).rejects.toThrow(/déjà/);
    expect((await k.fait(client, 'catalogue')).notes.bac120).toEqual({ note: 5, nombre: 1 });
  });
  it('refuse plus que le stock sans rien garder, et rend le stock à l\'annulation', async () => {
    await expect(k.fait(client, 'commander', { ...achat, frequence: 'une_fois', lignes: [{ type: 'matiere', ref: 'pet', quantite: 1000 }, { type: 'matiere', ref: 'sachet', quantite: 500_000 }] })).rejects.toThrow(/ne reste que/);
    expect((await b.lire('matiere', 'pet'))!.stock_g).toBe(310_000); expect(await b.liste('commande')).toHaveLength(0);
    const c = await k.fait(client, 'commander', { ...achat, frequence: 'une_fois', lignes: [{ type: 'matiere', ref: 'sachet', quantite: 5000 }] }); await k.fait(client, 'annulerCommande', { id: c.id }); expect((await b.lire('matiere', 'sachet'))!.stock_g).toBe(142_000);
  });
  it('prépare les livraisons d\'un abonnement et suspend en cas d\'impayé', async () => {
    const c = await k.fait(client, 'commander', { ...achat, frequence: 'jour', lignes: [{ type: 'matiere', ref: 'sachet', quantite: 5000 }] });
    await k.fait(equipe, 'partirLivrer', { id: c.id, minutes: 20 }); await k.fait(equipe, 'livrer', { id: c.id });
    k.avancer(86400_000); await echeances(k.c); expect(await b.liste('commande')).toHaveLength(1);
    await k.fait(client, 'payerCommande', { id: c.id, operateur: 'mtn', telephone: '677000000' }); k.avancer(86400_000); await echeances(k.c); await echeances(k.c); expect(await b.liste('commande')).toHaveLength(2);
  });
});

describe('déchets pétroliers', () => {
  let prod: Utilisateur, rep: Utilisateur;
  const lotE = { nature: 'boues', quantite: 12, contenant: 'Citerne', quartier: 'Bonabéri', lieu: 'Quai 3, porte B', ferme: true } as const;
  const ouvrir = async (fin = '2027-06-01') => { const p = await k.fait(rep, 'envoyerPermis', { numero: 'MINEPDED-118', fin, fichier: PHOTO }); await k.fait(admin, 'verifierPermis', { id: p.id, accord: true, numeroConfirme: true, nomConfirme: true, second_avis: 'Jean Mbarga' }); };
  beforeEach(async () => { prod = await k.inscrire('699000001', 'Dépôt', 'petrole'); rep = await k.inscrire('699000002', 'Recycleur', 'petrole'); });
  it('n\'ouvre jamais la section à un particulier', async () => { for (const n of ['lots', 'mesLots'] as const) await expect(k.fait(vendeur, n)).rejects.toThrow(/accès/); });
  it('exige un permis vérifié par deux personnes et encore valable', async () => {
    const l = await k.fait(prod, 'publierLot', lotE); expect((await k.fait(rep, 'lots')).ouvert).toBe(false); await expect(k.fait(rep, 'lot', { id: l.id })).rejects.toThrow(/permis/i);
    const p = await k.fait(rep, 'envoyerPermis', { numero: 'MINEPDED-118', fin: '2026-12-30', fichier: PHOTO }); await expect(k.fait(admin, 'verifierPermis', { id: p.id, accord: true, numeroConfirme: true, nomConfirme: true, second_avis: 'awa admin' })).rejects.toThrow(/autre personne/);
    await k.fait(admin, 'verifierPermis', { id: p.id, accord: true, numeroConfirme: true, nomConfirme: true, second_avis: 'Jean Mbarga' }); const v = await k.fait(rep, 'lots'); expect(v.lots[0]).toMatchObject({ lieu: '', producteur: 'Dépôt SARL' });
    k.avancer(5 * 86400_000); expect((await k.fait(rep, 'lots')).ouvert).toBe(false);
  });
  it('ne laisse rien partir sans numéro de manifeste, puis fait signer chacun à son tour', async () => {
    await ouvrir(); const l = await k.fait(prod, 'publierLot', lotE); const o = await k.fait(rep, 'offrir', { lot: l.id, sens: 'enlevement', montant: 400_000, jour: '2027-01-05' });
    await expect(k.fait(rep, 'repondreOffre', { id: o.id, accord: true })).rejects.toThrow(); await k.fait(prod, 'repondreOffre', { id: o.id, accord: true });
    await expect(k.fait(prod, 'signer', { id: l.id })).rejects.toThrow(/manifeste/); await k.fait(prod, 'saisirManifeste', { id: l.id, numero: 'MAN-2026-77' }); await expect(k.fait(rep, 'signer', { id: l.id })).rejects.toThrow(/producteur/);
    await k.fait(prod, 'signer', { id: l.id }); await expect(k.fait(prod, 'signer', { id: l.id })).rejects.toThrow(/repreneur/); await k.fait(rep, 'signer', { id: l.id }); await k.fait(rep, 'signer', { id: l.id }); expect((await b.lire('lot', l.id))!.etat).toBe('recu');
  });
});

describe('contrôle', () => {
  it('voit la moindre retouche du journal', async () => { expect((await verifierJournal(b)).intact).toBe(true); const l = (await b.liste('journal', {}, { tri: 'rang' }))[1]; await b.modifier('journal', l.id, { detail: 'faux' }); expect(await verifierJournal(b)).toMatchObject({ intact: false, rang: 2 }); });
  it('efface ce qui désigne la personne', async () => {
    await k.fait(vendeur, 'declarerCollecte', { ...vente, photo: PHOTO }); await k.fait(vendeur, 'supprimerCompte'); const tout = JSON.stringify([await b.liste('utilisateur'), await b.liste('collecte'), await b.liste('fichier'), await b.liste('journal')]);
    expect(tout).not.toContain('691234567'); expect(tout).not.toContain('Ekambi'); expect(tout).not.toContain('Après le carrefour'); expect(await b.liste('fichier')).toHaveLength(0); await expect(k.fait(vendeur, 'moi')).rejects.toThrow(/Connectez/);
  });
  it('sort le registre et l\'activité', async () => {
    const c = await k.fait(vendeur, 'declarerCollecte', vente); await k.fait(equipe, 'accepterCollecte', { id: c.id, minutes: 25 }); await k.fait(equipe, 'peser', { id: c.id, poids_g: 5400, ...pesee }); await k.fait(vendeur, 'repondrePesee', { id: c.id, accord: true });
    expect(await k.fait(admin, 'registre', { du: '2026-12-01', au: '2026-12-31' })).toMatchObject([{ sens: 'Entrée', quantite_kg: 5.4 }]); expect((await k.fait(admin, 'activite')).verse).toBe(324); k.avancer(91 * 86400_000); await nettoyer(k.c);
  });
  it('ferme l\'administration à tous les autres', async () => { for (const u of [vendeur, client, equipe]) for (const n of ['activite', 'permisListe', 'journal', 'membres'] as const) await expect(k.fait(u, n)).rejects.toThrow(/accès/); });
});

describe('relecture', () => {
  const payer = async (cle?: string) => { const c = await k.fait(vendeur, 'declarerCollecte', { ...vente, photo: PHOTO }, cle); await k.fait(equipe, 'accepterCollecte', { id: c.id, minutes: 25 }); await k.fait(equipe, 'peser', { id: c.id, poids_g: 5400, ...pesee, photo: PHOTO }); await k.fait(vendeur, 'repondrePesee', { id: c.id, accord: true }); return c; };
  const lotE = { nature: 'boues', quantite: 12, contenant: 'Citerne', quartier: 'Bonabéri', lieu: 'Quai 3, porte B', ferme: true } as const;
  const permis = async (u: Utilisateur, numero = 'MINEPDED-118') => { const p = await k.fait(u, 'envoyerPermis', { numero, fin: '2027-06-01', fichier: PHOTO }); await k.fait(admin, 'verifierPermis', { id: p.id, accord: true, numeroConfirme: true, nomConfirme: true, second_avis: 'Jean Mbarga' }); };
  it('compte supprimé : le numéro ne reste nulle part', async () => {
    await payer('cle-9'); await k.fait(vendeur, 'reglerCompte', { nom: 'Mireille Ekambi' }); await k.fait(null, 'demanderCode', { telephone: '691234567', consentement: true }); await k.fait(vendeur, 'supprimerCompte');
    for (const t of Object.keys(TABLES) as (keyof typeof TABLES)[]) { const x = JSON.stringify(await b.liste(t)); expect(x, t).not.toContain('691234567'); expect(x, t).not.toContain('Ekambi'); expect(x, t).not.toContain('Après le carrefour'); }
  });
  it('photos effacées après 90 jours, celle de la balance aussi', async () => { await payer(); expect(await b.liste('fichier')).toHaveLength(2); k.avancer(91 * 86400_000); await nettoyer(k.c); expect(await b.liste('fichier')).toHaveLength(0); });
  it('refus avec photo : celle du vendeur ne reste pas oubliée', async () => { const c = await k.fait(vendeur, 'declarerCollecte', { ...vente, photo: PHOTO }); await k.fait(equipe, 'accepterCollecte', { id: c.id, minutes: 25 }); await k.fait(equipe, 'refuserMatiere', { id: c.id, motif: 'Mouillé', photo: PHOTO }); expect(await b.liste('fichier')).toHaveLength(1); });
  it('renouveler son permis ne ferme pas l\'accès de l\'ancien', async () => {
    const r = await k.inscrire('699000002', 'Recycleur', 'petrole'); await permis(r); expect((await k.fait(r, 'lots')).ouvert).toBe(true);
    const n = await k.fait(r, 'envoyerPermis', { numero: 'MINEPDED-200', fin: '2028-06-01', fichier: PHOTO }); expect((await k.fait(r, 'lots')).ouvert).toBe(true); await k.fait(admin, 'verifierPermis', { id: n.id, accord: false, motif: 'Illisible' }); expect((await k.fait(r, 'lots')).ouvert).toBe(true);
  });
  it('changer d\'entreprise après le contrôle referme l\'accès', async () => { const r = await k.inscrire('699000002', 'Recycleur', 'petrole'); await permis(r); await k.fait(r, 'completerProfil', { nom: 'Rose', quartier: 'Akwa', profil: 'petrole', majeur: true, organisation: { nom: 'Autre société', rccm: 'RC/AUTRE', niu: 'M999999' } }); expect((await k.fait(r, 'lots')).ouvert).toBe(false); });
  it('ne quitte pas un transport dangereux en cours', async () => {
    const p = await k.inscrire('699000001', 'Dépôt', 'petrole'), r = await k.inscrire('699000002', 'Recycleur', 'petrole'); await permis(r); const l = await k.fait(p, 'publierLot', lotE); const o = await k.fait(r, 'offrir', { lot: l.id, sens: 'achat', montant: 1000, jour: '2027-01-05' }); await k.fait(p, 'repondreOffre', { id: o.id, accord: true });
    await expect(k.fait(p, 'supprimerCompte')).rejects.toThrow(/lot/); await expect(k.fait(r, 'supprimerCompte')).rejects.toThrow(/lot/); await expect(k.fait(r, 'completerProfil', { nom: 'Rose', quartier: 'Akwa', profil: 'client', majeur: true })).rejects.toThrow(/lot/);
  });
  it('client absent : la livraison revient au dépôt et le stock est rendu', async () => { const c = await k.fait(client, 'commander', { ...achat, frequence: 'une_fois', lignes: [{ type: 'matiere', ref: 'sachet', quantite: 5000 }] }); await k.fait(equipe, 'partirLivrer', { id: c.id, minutes: 20 }); await k.fait(equipe, 'rapporter', { id: c.id, motif: 'Client absent' }); expect((await b.lire('commande', c.id))!.etat).toBe('annulee'); expect((await b.lire('matiere', 'sachet'))!.stock_g).toBe(142_000); });
  it('membre désactivé : ses arrêts repartent à l\'équipe', async () => { const c = await k.fait(vendeur, 'declarerCollecte', vente); await k.fait(equipe, 'accepterCollecte', { id: c.id, minutes: 25 }); await k.fait(admin, 'activerMembre', { id: equipe.id, actif: false }); expect(await b.lire('collecte', c.id)).toMatchObject({ etat: 'demandee', equipe_id: null }); });
  it('gros poids : pesée en plusieurs fois possible, avec photo', async () => { const c = await k.fait(vendeur, 'declarerCollecte', { ...vente, estime_g: 400_000 }); await k.fait(equipe, 'accepterCollecte', { id: c.id, minutes: 25 }); await expect(k.fait(equipe, 'peser', { id: c.id, poids_g: 400_000, ...pesee })).rejects.toThrow(/photo/); await k.fait(equipe, 'peser', { id: c.id, poids_g: 400_000, ...pesee, photo: PHOTO }); });
  it('refuse un prix d\'achat vidé par erreur', async () => { await expect(k.fait(admin, 'fixerPrix', { prix: [{ id: 'sachet', achat: 0, vente: 110 }] })).rejects.toThrow(/prix d'achat/); });
  it('limite les codes demandés pour un même numéro dans la journée', async () => { let n = 0; for (let i = 0; i < 25; i++) { k.avancer(61_000); await k.fait(null, 'demanderCode', { telephone: '699999999', consentement: true }).then(() => n++, () => undefined); } expect(n).toBeLessThanOrEqual(20); });
  it('paiement refusé puis accepté : la seconde demande a sa propre clé', async () => {
    k.etat.paiement = 'en_attente'; const c = await k.fait(vendeur, 'declarerCollecte', vente); await k.fait(equipe, 'accepterCollecte', { id: c.id, minutes: 25 }); await k.fait(equipe, 'peser', { id: c.id, poids_g: 5400, ...pesee }); await k.fait(vendeur, 'repondrePesee', { id: c.id, accord: true }); await paiementRecu(k.c, { cle: k.paiements[0], etat: 'echec', reference: null }); await k.fait(vendeur, 'repondrePesee', { id: c.id, accord: true }); expect(new Set(k.paiements).size).toBe(2);
  });
});
});
