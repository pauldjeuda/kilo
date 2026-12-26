import { z } from 'zod';
import { action, aujourdhui, bougerStock, empreinte, iso, lecture, noter, numero, payerUneFois, prevenir, prevenirRole, Refus, verifierJournal, type Contexte } from './noyau';
import type { Collecte, Commande as Cde, Ligne, LigneCommande, Lot, Matiere, Offre, Permis, Role, Utilisateur } from './modele';
import { CRENEAUX, CONTENANTS, NATURES, QUARTIERS } from './catalogue';
import { ajouterJours, ECART_PHOTO, ecart, fraisLivraison, jourDe, jourSemaine, jourValide, lireTelephone, montantMatiere, NOM_OPERATEUR, OBJECTIF_JOUR_G, prochaineLivraison, prochainsJours, telephone } from './calculs';

// ---------- formats acceptés
const txt = (min: number, max: number, quoi: string) => z.string({ error: `Indiquez ${quoi}.` }).trim().min(min, `Indiquez ${quoi}.`).max(max, `${quoi[0].toUpperCase()}${quoi.slice(1)} : ${max} caractères au plus.`);
const zId = z.string().min(1).max(80);
const zTel = z.string({ error: 'Indiquez un numéro de téléphone.' }).transform((v, c) => { const t = telephone(v); if (!t) { c.addIssue({ code: 'custom', message: 'Ce numéro camerounais n\'est pas complet.' }); return z.NEVER; } return t; });
const zOp = z.enum(['mtn', 'orange'], { error: 'Choisissez MTN MoMo ou Orange Money.' });
const zJour = z.string({ error: 'Choisissez un jour.' }).refine(jourValide, 'Cette date n\'existe pas.');
const zQuartier = z.enum(QUARTIERS as [string, ...string[]], { error: 'Choisissez un quartier de Douala.' });
const zCreneau = z.enum(CRENEAUX as [string, ...string[]], { error: 'Choisissez une heure.' });
const zGrammes = z.number({ error: 'Indiquez un poids.' }).int().min(100, 'Le poids minimum est de 100 g.').max(2_000_000, 'Pour plus de 2 tonnes, appelez-nous.');
const zFichier = z.object({ type: z.string().regex(/^(image\/(jpeg|png|webp)|application\/pdf)$/, 'Choisissez une photo ou un PDF.'), nom: z.string().max(120), donnees: z.string().max(1_600_000, 'Ce fichier dépasse 1,2 Mo.').regex(/^[A-Za-z0-9+/=]+$/, 'Ce fichier est illisible.') });
const rien = z.object({}).loose();
const id = z.object({ id: zId });

// ---------- aides
const CLIENTS: Role[] = ['client', 'entreprise', 'petrole'];
const TERRAIN: Role[] = ['equipe', 'admin'];
const trouver = <T>(x: T | null | undefined, quoi: string): T => { if (!x) throw new Refus('introuvable', `${quoi} introuvable.`); return x; };
const kg = (g: number) => `${(g / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} kg`;
const F = (n: number) => `${n.toLocaleString('fr-FR')} F`;

async function ranger(c: Contexte, u: Utilisateur, f?: z.infer<typeof zFichier>) {
  if (!f) return null;
  const x = c.id(); await c.base.ajouter('fichier', { id: x, proprietaire_id: u.id, ...f, cree_le: iso(c) }); return x;
}
/** Une collecte ou une commande appartient à quelqu'un : on le vérifie à chaque demande, même si le bouton est caché. */
async function maCollecte(c: Contexte, u: Utilisateur, x: string) { const k = trouver(await c.base.lire('collecte', x), 'Collecte'); if (k.vendeur_id !== u.id) throw new Refus('introuvable', 'Collecte introuvable.'); return k; }
async function maCommande(c: Contexte, u: Utilisateur, x: string) { const k = trouver(await c.base.lire('commande', x), 'Commande'); if (k.client_id !== u.id) throw new Refus('introuvable', 'Commande introuvable.'); return k; }
const attendre = (etat: string, permis: string[], message: string) => { if (!permis.includes(etat)) throw new Refus('etat', message); };

/** Le permis le plus récent ; `actif` seulement s'il est vérifié ET non expiré, à l'instant de la demande. */
async function monPermis(c: Contexte, u: Utilisateur) {
  if (!u.organisation_id) return { permis: null as Permis | null, actif: false, controle: false };
  const l = await c.base.liste('permis', { organisation_id: u.organisation_id }, { tri: 'cree_le', inverse: true }); const bon = l.find((p) => p.etat === 'valide' && p.fin >= aujourdhui(c));
  // un renouvellement en cours de contrôle ne ferme pas l'accès donné par l'ancien permis
  return { permis: bon ?? l[0] ?? null, actif: !!bon, controle: l.some((p) => p.etat === 'en_attente') };
}
/** Un transport de déchets dangereux commencé engage les deux entreprises jusqu'à la réception. */
async function lotsEngages(c: Contexte, organisation: string) {
  const lots = await c.base.liste('lot', { etat: ['accepte', 'remis', 'charge'] }); const miennes = new Set((await c.base.liste('offre', { repreneur_id: organisation, etat: 'acceptee' })).map((o) => o.lot_id));
  return lots.some((l) => l.producteur_id === organisation || miennes.has(l.id));
}
/** Retire les lots en vente et les offres sans réponse d'une entreprise qui quitte cet espace. */
async function quitterPetrole(c: Contexte, organisation: string) {
  if (await lotsEngages(c, organisation)) throw new Refus('etat', 'Terminez d\'abord le lot pétrolier en cours, jusqu\'à la réception.');
  for (const l of await c.base.liste('lot', { producteur_id: organisation, etat: 'ouvert' })) { await c.base.modifier('lot', l.id, { etat: 'retire' }); await refuserOffres(c, l, null); }
  for (const o of await c.base.liste('offre', { repreneur_id: organisation, etat: 'envoyee' })) await c.base.modifier('offre', o.id, { etat: 'refusee' });
}
async function refuserOffres(c: Contexte, l: Lot, sauf: string | null) { for (const x of await c.base.liste('offre', { lot_id: l.id, etat: 'envoyee' })) if (x.id !== sauf) { await c.base.modifier('offre', x.id, { etat: 'refusee' }); await prevenir(c, x.auteur_id, 'Offre non retenue', l.numero, '/lots', NATURES[l.nature].image); } }
async function exigerPermis(c: Contexte, u: Utilisateur) { if (!(await monPermis(c, u)).actif) throw new Refus('interdit', 'Un permis environnemental vérifié et valable est nécessaire.'); }
const monOrganisation = (u: Utilisateur) => { if (!u.organisation_id) throw new Refus('interdit', 'Ajoutez votre entreprise pour continuer.'); return u.organisation_id; };

// ---------- connexion
const DUREE_SESSION = 90 * 86400_000;
const FERME = 'Ce compte est fermé. Contactez l\'équipe Kilo.';
/**
 * Ouvre Kilo après une connexion par e-mail ou Google. Firebase a vérifié la personne ; ici on retrouve ou on crée son compte.
 * `ancien` : jeton d'un compte des versions 1.0 (numéro de téléphone), relié à cet e-mail sans rien perdre.
 */
const ouvrir = action('public', z.object({ preuve: z.string().min(10).max(6000), accord: z.boolean().optional(), ancien: z.string().max(200).optional() }), async (c, e) => {
  const i = await c.verifier(e.preuve); const email = i.email.trim().toLowerCase();
  if (!email || !i.verifie) throw new Refus('etat', 'Confirmez d\'abord votre adresse e-mail.');
  let relie = false; let u = (await c.base.liste('utilisateur', { identite: i.id }))[0];
  if (u && u.email !== email) {
    // l'adresse vient d'être changée et confirmée chez Firebase
    if ((await c.base.liste('utilisateur', { email })).some((x) => x.id !== u.id)) throw new Refus('etat', 'Cette adresse appartient déjà à un autre compte.');
    await c.base.modifier('utilisateur', u.id, { email }); await noter(c, u, 'Adresse e-mail changée', '');
  }
  if (!u) {
    // compte préparé par l'administration, ou recréé chez Firebase avec la même adresse confirmée
    u = (await c.base.liste('utilisateur', { email }))[0];
    // le premier administrateur garde son rôle, même si le téléphone servait à un client
    if (!u && !c.estAdmin(email) && e.ancien) { const a = await personne(c, e.ancien); if (a && !a.identite) { u = a; relie = true; } }
    if (!u && c.estAdmin(email)) u = (await c.base.liste('utilisateur', { role: 'admin', identite: null, email: null }))[0];
    if (u) { await c.base.modifier('utilisateur', u.id, { identite: i.id, email }); await noter(c, u, 'Compte relié à une adresse e-mail', ''); }
  }
  if (u && !u.actif) throw new Refus('interdit', FERME);
  if (!u) {
    if (!e.accord) return { nouveau: true as const };
    const admin = c.estAdmin(email); const id = c.id();
    u = await c.base.ajouter('utilisateur', { id, ancien_telephone: id, telephone: '', email, identite: i.id, nom: admin ? i.nom.trim().slice(0, 60) || 'Administration Kilo' : '', role: admin ? 'admin' : 'client', organisation_id: null, quartier: admin ? 'Akwa' : '', consentement_le: iso(c), partage_photos: !admin, messages_prix: false, actif: true, cree_le: iso(c) });
    await noter(c, u, 'Compte créé', '');
  }
  const jeton = `${c.id()}${c.id()}`.replace(/-/g, '');
  await c.base.ajouter('session', { id: empreinte(jeton), utilisateur_id: u.id, expire_le: new Date(c.maintenant().getTime() + DUREE_SESSION).toISOString(), cree_le: iso(c) });
  return { nouveau: false as const, ancien: relie, jeton, utilisateur: { ...u, email, identite: i.id } };
});

/** Retrouve la personne d'après son jeton. Seule l'empreinte du jeton est gardée dans la base. */
export async function personne(c: Contexte, jeton: string | null | undefined): Promise<Utilisateur | null> {
  if (!jeton) return null;
  const s = await c.base.lire('session', empreinte(jeton));
  if (!s || Date.parse(s.expire_le) < c.maintenant().getTime()) return null;
  const u = await c.base.lire('utilisateur', s.utilisateur_id);
  return u?.actif ? u : null;
}
const quitter = action('tous', z.object({ jeton: z.string() }), async (c, e) => { await c.base.supprimer('session', empreinte(e.jeton)); return true; });

/** Ferme Kilo partout sauf sur ce téléphone. */
const quitterAilleurs = action('tous', z.object({ jeton: z.string() }), async (c, e, u) => {
  let n = 0; for (const s of await c.base.liste('session', { utilisateur_id: u.id })) if (s.id !== empreinte(e.jeton)) { await c.base.supprimer('session', s.id); n++; }
  await noter(c, u, 'Autres appareils déconnectés', '', String(n)); return n;
});

const completerProfil = action('tous', z.object({
  nom: txt(2, 60, 'votre nom'), telephone: zTel, quartier: zQuartier, profil: z.enum(['client', 'entreprise', 'petrole']), majeur: z.literal(true, { error: 'Kilo est réservé aux personnes de 18 ans et plus.' }),
  organisation: z.object({ nom: txt(2, 80, 'le nom de l\'entreprise'), rccm: txt(4, 40, 'le numéro RCCM'), niu: txt(4, 40, 'le numéro NIU') }).optional(),
}), async (c, e, u) => {
  if (u.role === 'admin' || u.role === 'equipe') throw new Refus('interdit', 'Ce compte est géré par l\'administration.');
  if (e.profil !== 'client' && !e.organisation && !u.organisation_id) throw new Refus('invalide', 'Indiquez votre entreprise.');
  let organisation_id = u.organisation_id;
  if (u.role === 'petrole' && e.profil !== 'petrole' && organisation_id) await quitterPetrole(c, organisation_id);
  if (e.organisation && organisation_id) {
    const o = trouver(await c.base.lire('organisation', organisation_id), 'Entreprise');
    // le permis a été contrôlé pour cette entreprise-là : si elle change, il est contrôlé de nouveau
    if (o.nom !== e.organisation.nom || o.rccm !== e.organisation.rccm || o.niu !== e.organisation.niu) for (const p of await c.base.liste('permis', { organisation_id, etat: 'valide' })) { await c.base.modifier('permis', p.id, { etat: 'en_attente', second_avis: null, verifie_par: null, verifie_le: null }); await noter(c, u, 'Entreprise modifiée, permis à revoir', p.numero, `${o.nom} puis ${e.organisation.nom}`); await prevenirRole(c, 'admin', 'Permis à revoir', `${e.organisation.nom}, ${p.numero}`, `/admin/permis/${p.id}`, 'fut'); }
  }
  if (e.organisation) { if (organisation_id) await c.base.modifier('organisation', organisation_id, e.organisation); else { organisation_id = c.id(); await c.base.ajouter('organisation', { id: organisation_id, ...e.organisation, cree_le: iso(c) }); } }
  await c.base.modifier('utilisateur', u.id, { nom: e.nom, telephone: e.telephone, quartier: e.quartier, role: e.profil, organisation_id });
  await noter(c, u, 'Compte complété', '', e.profil);
  return trouver(await c.base.lire('utilisateur', u.id), 'Compte');
});

const moi = lecture('tous', rien, async (c, _e, u) => {
  const p = u.role === 'petrole' ? await monPermis(c, u) : null;
  return {
    utilisateur: u, organisation: u.organisation_id ? await c.base.lire('organisation', u.organisation_id) : null, permis: p,
    appareils: (await c.base.liste('session', { utilisateur_id: u.id })).filter((s) => s.expire_le > iso(c)).length,
    nonLues: (await c.base.liste('notification', { utilisateur_id: u.id, lue: false })).length,
    adresses: await c.base.liste('adresse', { utilisateur_id: u.id }, { tri: 'cree_le' }), favoris: (await c.base.liste('favori', { utilisateur_id: u.id })).map((f) => f.produit),
  };
});
const reglerCompte = action('tous', z.object({ nom: txt(2, 60, 'votre nom').optional(), telephone: zTel.optional(), quartier: zQuartier.optional(), partage_photos: z.boolean().optional(), messages_prix: z.boolean().optional() }), async (c, e, u) => {
  await c.base.modifier('utilisateur', u.id, e); if (e.telephone && e.telephone !== u.telephone) await noter(c, u, 'Numéro de téléphone changé', '');
  // retirer son accord pour les photos efface tout de suite celles déjà envoyées
  if (e.partage_photos === false) for (const k of await c.base.liste('collecte', { vendeur_id: u.id })) if (k.photo_id) { await c.base.modifier('collecte', k.id, { photo_id: null }); await c.base.supprimer('fichier', k.photo_id); }
  return true;
});
const ajouterAdresse = action(CLIENTS, z.object({ nom: txt(2, 60, 'un nom'), quartier: zQuartier, repere: txt(5, 200, 'un repère pour vous trouver') }), async (c, e, u) => c.base.ajouter('adresse', { id: c.id(), utilisateur_id: u.id, ...e, cree_le: iso(c) }));
const retirerAdresse = action(CLIENTS, id, async (c, e, u) => { const a = await c.base.lire('adresse', e.id); if (a?.utilisateur_id === u.id) await c.base.supprimer('adresse', a.id); return true; });
const basculerFavori = action('tous', z.object({ produit: zId }), async (c, e, u) => {
  const f = (await c.base.liste('favori', { utilisateur_id: u.id, produit: e.produit }))[0];
  if (f) await c.base.supprimer('favori', f.id); else await c.base.ajouter('favori', { id: c.id(), utilisateur_id: u.id, produit: e.produit });
  return !f;
});
const mesDonnees = lecture('tous', rien, async (c, _e, u) => ({
  compte: u, organisation: u.organisation_id ? await c.base.lire('organisation', u.organisation_id) : null, adresses: await c.base.liste('adresse', { utilisateur_id: u.id }), collectes: await c.base.liste('collecte', { vendeur_id: u.id }),
  commandes: await c.base.liste('commande', { client_id: u.id }), abonnements: await c.base.liste('abonnement', { client_id: u.id }), avis: await c.base.liste('avis', { auteur_id: u.id }), exporte_le: iso(c),
}));
/** Les reçus et le registre légal restent, mais plus rien n'y désigne la personne. */
const supprimerCompte = action([...CLIENTS], z.object({ preuve: z.string().max(6000) }), async (c, e, u) => {
  // un téléphone laissé ouvert ne suffit pas : la personne vient de se reconnecter
  const i = await c.verifier(e.preuve); if (i.id !== u.identite || i.age_s > 600) throw new Refus('interdit', 'Reconnectez-vous pour supprimer ce compte.');
  const col = await c.base.liste('collecte', { vendeur_id: u.id }); const cde = await c.base.liste('commande', { client_id: u.id });
  if (col.some((k) => ['en_route', 'a_confirmer', 'versement'].includes(k.etat)) || cde.some((k) => ['en_route', 'a_payer', 'paiement'].includes(k.etat))) throw new Refus('etat', 'Terminez d\'abord la collecte ou la livraison en cours.');
  if (u.organisation_id) await quitterPetrole(c, u.organisation_id);
  for (const k of col) { if (k.etat === 'demandee') await c.base.modifier('collecte', k.id, { etat: 'annulee' }); await c.base.modifier('collecte', k.id, { repere: '', telephone: '', photo_id: null }); }
  for (const k of cde) { if (k.etat === 'recue') await annuler(c, k, 'Compte supprimé'); await c.base.modifier('commande', k.id, { adresse: '', repere: '', telephone: '' }); }
  for (const a of await c.base.liste('abonnement', { client_id: u.id })) await c.base.modifier('abonnement', a.id, { actif: false, adresse: '', repere: '', telephone: '' });
  for (const t of ['adresse', 'favori', 'notification', 'session'] as const) for (const x of await c.base.liste(t, { utilisateur_id: u.id })) await c.base.supprimer(t, x.id);
  const p = u.organisation_id ? await c.base.liste('permis', { organisation_id: u.organisation_id }) : [];
  for (const x of p) if (x.fichier_id) await c.base.modifier('permis', x.id, { fichier_id: null });
  const lots = await c.base.liste('lot', { auteur_id: u.id }); for (const l of lots) if (l.analyse_id) await c.base.modifier('lot', l.id, { analyse_id: null });
  for (const f of await c.base.liste('fichier', { proprietaire_id: u.id })) await c.base.supprimer('fichier', f.id);
  for (const x of await c.base.liste('paiement', { collecte_id: col.map((k) => k.id) })) await c.base.modifier('paiement', x.id, { telephone: '' });
  for (const x of await c.base.liste('paiement', { commande_id: cde.map((k) => k.id) })) await c.base.modifier('paiement', x.id, { telephone: '' });
  for (const x of await c.base.liste('reponse')) if (x.id.startsWith(`${u.id}:`)) await c.base.supprimer('reponse', x.id);
  await c.base.modifier('utilisateur', u.id, { telephone: '', email: null, identite: null, nom: 'Compte supprimé', quartier: '', actif: false });
  await noter(c, null, 'Compte supprimé', u.id);
  return true;
});

// ---------- boutique
async function notes(c: Contexte) {
  const r: Record<string, { note: number; nombre: number }> = {};
  for (const a of await c.base.liste('avis')) { const x = (r[a.produit_id] ??= { note: 0, nombre: 0 }); x.note += a.note; x.nombre++; }
  for (const x of Object.values(r)) x.note = Math.round((x.note / x.nombre) * 10) / 10;
  return r;
}
const catalogue = lecture('public', rien, async (c) => ({ matieres: await c.base.liste('matiere', {}, { tri: 'rang' }), produits: await c.base.liste('produit', {}, { tri: 'rang' }), notes: await notes(c), paiementReel: c.paiementReel }));
const avisDe = lecture('public', z.object({ produit: zId }), async (c, e) => Promise.all((await c.base.liste('avis', { produit_id: e.produit }, { tri: 'cree_le', inverse: true })).map(async (a) => ({ id: a.id, note: a.note, texte: a.texte, cree_le: a.cree_le, auteur: prenom((await c.base.lire('utilisateur', a.auteur_id))?.nom) }))));
/** « Mireille Ekambi » devient « Mireille E. » : un avis public ne montre pas le nom entier. */
const prenom = (n?: string) => { const p = (!n || n === 'Compte supprimé' ? 'Client' : n).split(/\s+/); return p.length > 1 ? `${p[0]} ${p[1][0]}.` : p[0]; };

// ---------- vendre
const declarerCollecte = action(CLIENTS, z.object({ matiere: zId, estime_g: zGrammes, quartier: zQuartier, repere: txt(5, 200, 'un repère pour vous trouver'), jour: zJour, creneau: zCreneau, photo: zFichier.optional(), operateur: zOp, telephone: zTel }), async (c, e, u) => {
  const m = trouver(await c.base.lire('matiere', e.matiere), 'Matière'); if (!m.collectable) throw new Refus('invalide', 'Nous ne collectons pas cette matière.');
  if (!prochainsJours(aujourdhui(c), 14).includes(e.jour)) throw new Refus('invalide', 'Choisissez un jour de passage dans les deux semaines.');
  const k: Collecte = {
    id: c.id(), numero: await numero(c, 'collecte', 'C-', 0), vendeur_id: u.id, matiere_id: m.id, estime_g: e.estime_g, prix: m.achat, quartier: e.quartier, repere: e.repere, jour: e.jour, creneau: e.creneau,
    photo_id: u.partage_photos ? await ranger(c, u, e.photo) : null, operateur: e.operateur, telephone: e.telephone, etat: 'demandee', equipe_id: null, arrivee: null, pese_g: null, refus: 0, motif: null, montant: null, cree_le: iso(c), parti_le: null, fini_le: null,
  };
  await c.base.ajouter('collecte', k); await noter(c, u, 'Collecte demandée', k.numero, `${kg(k.estime_g)}, ${m.nom}, ${k.quartier}`);
  await prevenirRole(c, 'equipe', `Nouvel arrêt à ${k.quartier}`, `${m.nom}, environ ${kg(k.estime_g)}`, `/arret/${k.id}`, m.image);
  return k;
});
const annulerCollecte = action(CLIENTS, id, async (c, e, u) => {
  const k = await maCollecte(c, u, e.id); attendre(k.etat, ['demandee'], 'L\'équipe est déjà en route. Appelez-la pour annuler.');
  await c.base.modifier('collecte', k.id, { etat: 'annulee', fini_le: iso(c) }); await noter(c, u, 'Collecte annulée', k.numero); return true;
});
export type CollecteVue = Collecte & { matiere: Matiere; equipe: { nom: string; telephone: string } | null; vendeur: { nom: string; telephone: string } | null };
async function vueCollecte(c: Contexte, k: Collecte): Promise<CollecteVue> {
  const eq = k.equipe_id && ['en_route', 'a_confirmer'].includes(k.etat) ? await c.base.lire('utilisateur', k.equipe_id) : null;
  return { ...k, matiere: trouver(await c.base.lire('matiere', k.matiere_id), 'Matière'), equipe: eq && { nom: eq.nom, telephone: eq.telephone }, vendeur: null };
}
const mesCollectes = lecture(CLIENTS, rien, async (c, _e, u) => Promise.all((await c.base.liste('collecte', { vendeur_id: u.id }, { tri: 'cree_le', inverse: true })).map((k) => vueCollecte(c, k))));
const collecte = lecture(CLIENTS, id, async (c, e, u) => vueCollecte(c, await maCollecte(c, u, e.id)));

/** L'argent ne part qu'avec l'accord du vendeur. Au second désaccord, il garde sa matière et rien n'est dû. */
const repondrePesee = action(CLIENTS, z.object({ id: zId, accord: z.boolean(), motif: z.string().trim().max(200).optional() }), async (c, e, u) => {
  const k = await maCollecte(c, u, e.id); attendre(k.etat, ['a_confirmer'], 'Il n\'y a pas de poids à confirmer.');
  const p = (await c.base.liste('pesee', { collecte_id: k.id }, { tri: 'cree_le', inverse: true, limite: 1 }))[0]; if (p) await c.base.modifier('pesee', p.id, { reponse: e.accord ? 'accord' : 'refus' });
  if (!e.accord) {
    const refus = k.refus + 1; const fin = refus >= 2;
    await c.base.modifier('collecte', k.id, { refus, motif: e.motif || 'Poids contesté', etat: fin ? 'close' : 'en_route', ...(fin ? { fini_le: iso(c) } : {}) });
    await noter(c, u, fin ? 'Second désaccord, matière rendue' : 'Poids contesté', k.numero, e.motif ?? '');
    if (k.equipe_id) await prevenir(c, k.equipe_id, fin ? 'Collecte close' : 'Poids contesté', fin ? `${k.numero} : rendez la matière au vendeur` : `${k.numero} : pesez de nouveau devant le vendeur`, `/arret/${k.id}`, 'balance');
    return { etat: fin ? 'close' as const : 'en_route' as const };
  }
  await noter(c, u, 'Poids confirmé', k.numero, kg(k.pese_g!));
  const etat = await payerUneFois(c, { cle: `collecte-${k.id}`, sens: 'versement', montant: k.montant!, operateur: k.operateur, telephone: k.telephone, collecte_id: k.id });
  if (etat === 'echec') throw new Refus('etat', `${NOM_OPERATEUR[k.operateur]} a refusé le versement. Vérifiez le numéro puis réessayez.`);
  await c.base.modifier('collecte', k.id, { etat: 'versement' });
  if (etat === 'confirme') await solderCollecte(c, k);
  return { etat: etat === 'confirme' ? 'payee' as const : 'versement' as const };
});
async function solderCollecte(c: Contexte, k: Collecte) {
  await c.base.modifier('collecte', k.id, { etat: 'payee', fini_le: iso(c) });
  await bougerStock(c, k.matiere_id, k.pese_g!, 'Collecte', k.numero);
  await noter(c, null, 'Versement', k.numero, `${F(k.montant!)} sur ${NOM_OPERATEUR[k.operateur]}`);
  await prevenir(c, k.vendeur_id, `${F(k.montant!)} reçus`, `${kg(k.pese_g!)} sur ${NOM_OPERATEUR[k.operateur]}`, `/recu/${k.id}`, k.matiere_id);
  if (k.equipe_id) await prevenir(c, k.equipe_id, 'Poids accepté', `${k.numero} : le vendeur est payé, chargez la matière`, '/tournee', 'balance');
}

// ---------- équipe
const tournee = lecture(TERRAIN, rien, async (c, _e, u) => {
  const j = aujourdhui(c); const l = await c.base.liste('collecte', { etat: ['demandee', 'en_route', 'a_confirmer', 'versement'] }, { tri: 'jour' });
  const faites = (await c.base.liste('collecte', { etat: 'payee', equipe_id: u.id })).filter((k) => k.fini_le && jourDe(new Date(k.fini_le)) === j);
  const arrets = await Promise.all(l.filter((k) => !k.equipe_id || k.equipe_id === u.id).map(async (k) => {
    // le repère et le numéro ne sont montrés qu'à l'équipe qui a accepté l'arrêt
    const mien = k.equipe_id === u.id; const v = trouver(await c.base.lire('utilisateur', k.vendeur_id), 'Vendeur');
    return { ...(await vueCollecte(c, k)), repere: mien ? k.repere : '', telephone: '', photo_id: mien ? k.photo_id : null, vendeur: { nom: mien ? v.nom : prenom(v.nom), telephone: mien ? v.telephone : '' } };
  }));
  return { arrets, collecte_g: faites.reduce((s, k) => s + (k.pese_g ?? 0), 0), objectif_g: OBJECTIF_JOUR_G };
});
async function monArret(c: Contexte, u: Utilisateur, x: string) { const k = trouver(await c.base.lire('collecte', x), 'Collecte'); if (k.equipe_id !== u.id) throw new Refus('interdit', 'Cet arrêt est confié à une autre équipe.'); return k; }
const accepterCollecte = action(TERRAIN, z.object({ id: zId, minutes: z.number().int().min(5).max(240) }), async (c, e, u) => {
  const k = trouver(await c.base.lire('collecte', e.id), 'Collecte'); attendre(k.etat, ['demandee'], 'Cet arrêt est déjà pris.');
  if (k.vendeur_id === u.id) throw new Refus('interdit', 'On ne peut pas peser sa propre collecte.');
  await c.base.modifier('collecte', k.id, { etat: 'en_route', equipe_id: u.id, parti_le: iso(c), arrivee: new Date(c.maintenant().getTime() + e.minutes * 60_000).toISOString() });
  await noter(c, u, 'Départ vers le vendeur', k.numero); await prevenir(c, k.vendeur_id, 'L\'équipe est en route', `${u.nom} arrive dans environ ${e.minutes} minutes`, `/collecte/${k.id}`, k.matiere_id); return true;
});
const refuserMatiere = action(TERRAIN, z.object({ id: zId, motif: txt(4, 200, 'la raison'), photo: zFichier.optional() }), async (c, e, u) => {
  const k = await monArret(c, u, e.id); attendre(k.etat, ['en_route'], 'Cette collecte ne peut plus être refusée.');
  await c.base.modifier('collecte', k.id, { etat: 'refusee', motif: e.motif, fini_le: iso(c), ...(e.photo ? { photo_id: await ranger(c, u, e.photo) } : {}) });
  if (e.photo && k.photo_id) await c.base.supprimer('fichier', k.photo_id);
  await noter(c, u, 'Matière refusée', k.numero, e.motif); await prevenir(c, k.vendeur_id, 'Matière refusée', e.motif, `/collecte/${k.id}`, k.matiere_id); return true;
});
const peser = action(TERRAIN, z.object({ id: zId, poids_g: zGrammes, balance: zId, seche: z.literal(true, { error: 'La matière doit être sèche.' }), sansPvc: z.literal(true, { error: 'Le PVC est refusé.' }), sansDanger: z.literal(true, { error: 'Aucun produit dangereux ne peut être collecté.' }), photo: zFichier.optional() }), async (c, e, u) => {
  const k = await monArret(c, u, e.id); attendre(k.etat, ['en_route'], 'Cette collecte n\'attend pas de pesée.');
  const b = trouver(await c.base.lire('balance', e.balance), 'Balance');
  if (b.valable < aujourdhui(c)) throw new Refus('etat', `La vérification de la balance ${b.numero} a expiré. Prenez-en une autre.`);
  if (e.poids_g > b.portee_kg * 1000 && !e.photo) throw new Refus('invalide', `La balance ${b.numero} mesure ${b.portee_kg} kg au plus. Pesez en plusieurs fois, entrez le total et ajoutez une photo.`);
  const x = ecart(k.estime_g, e.poids_g); if (x > ECART_PHOTO && !e.photo) throw new Refus('invalide', `Le poids s'écarte de ${x} % de l'estimation : ajoutez une photo de la balance.`);
  const montant = montantMatiere(e.poids_g, k.prix); if (montant < 1) throw new Refus('invalide', 'Ce poids est trop faible pour être payé.');
  await c.base.ajouter('pesee', { id: c.id(), collecte_id: k.id, poids_g: e.poids_g, balance_id: b.id, agent_id: u.id, photo_id: await ranger(c, u, e.photo), reponse: null, cree_le: iso(c) });
  await c.base.modifier('collecte', k.id, { etat: 'a_confirmer', pese_g: e.poids_g, montant });
  await noter(c, u, 'Pesée', k.numero, `${kg(e.poids_g)}, balance ${b.numero}`); await prevenir(c, k.vendeur_id, `${kg(e.poids_g)} à confirmer`, `Vous recevrez ${F(montant)}`, `/confirmer/${k.id}`, 'balance');
  return { montant };
});
const balances = lecture(TERRAIN, rien, async (c) => c.base.liste('balance', {}, { tri: 'numero' }));

// ---------- acheter
const zLigne = z.discriminatedUnion('type', [
  z.object({ type: z.literal('matiere'), ref: zId, quantite: z.number().int().min(1000, 'La quantité minimum est de 1 kg.').max(20_000_000) }),
  z.object({ type: z.literal('produit'), ref: zId, quantite: z.number().int().min(1).max(200), couleur: z.string().max(40) }),
]);
const zAdresse = z.object({ nom: txt(2, 60, 'un nom d\'adresse'), quartier: zQuartier, repere: txt(5, 200, 'un repère pour vous trouver') });

async function creerCommande(c: Contexte, client: string, x: { lignes: z.infer<typeof zLigne>[]; adresse: z.infer<typeof zAdresse>; jour: string; creneau: string; operateur: 'mtn' | 'orange'; telephone: string; abonnement_id: string | null }) {
  const cid = c.id(); const num = await numero(c, 'commande', '', 2000); const lignes: LigneCommande[] = []; let poids = 0;
  for (const l of x.lignes) {
    if (l.type === 'matiere') {
      const m = trouver(await c.base.lire('matiere', l.ref), 'Matière'); poids += l.quantite;
      await bougerStock(c, m.id, -l.quantite, 'Commande', num);
      lignes.push({ id: c.id(), commande_id: cid, matiere_id: m.id, produit_id: null, nom: m.nom, image: m.image, couleur: null, quantite: l.quantite, prix: m.vente, montant: montantMatiere(l.quantite, m.vente), cout: montantMatiere(l.quantite, m.achat) });
    } else {
      const p = trouver(await c.base.lire('produit', l.ref), 'Produit'); const k = p.couleurs.find((y) => y.nom === l.couleur) ?? p.couleurs[0]; poids += p.plastique_g * l.quantite;
      lignes.push({ id: c.id(), commande_id: cid, matiere_id: null, produit_id: p.id, nom: p.nom, image: k.image, couleur: k.nom, quantite: l.quantite, prix: p.prix, montant: p.prix * l.quantite, cout: 0 });
    }
  }
  const livraison = fraisLivraison(poids);
  const k: Cde = { id: cid, numero: num, client_id: client, abonnement_id: x.abonnement_id, etat: 'recue', adresse: x.adresse.nom, quartier: x.adresse.quartier, repere: x.adresse.repere, jour: x.jour, creneau: x.creneau, livraison, total: livraison + lignes.reduce((s, l) => s + l.montant, 0), operateur: x.operateur, telephone: x.telephone, equipe_id: null, arrivee: null, probleme: null, cree_le: iso(c), parti_le: null, livre_le: null, paye_le: null };
  await c.base.ajouter('commande', k); for (const l of lignes) await c.base.ajouter('ligne', l);
  return { ...k, lignes };
}
const resume = (l: LigneCommande[]) => l.map((x) => (x.matiere_id ? `${kg(x.quantite)} de ${x.nom.toLowerCase()}` : `${x.quantite} ${x.nom.toLowerCase()}`)).join(', ');

const commander = action(CLIENTS, z.object({ lignes: z.array(zLigne).min(1, 'Votre panier est vide.').max(20), adresse: zAdresse, frequence: z.enum(['une_fois', 'semaine', 'jour']), jour: zJour, creneau: zCreneau, operateur: zOp, telephone: zTel }), async (c, e, u) => {
  if (!prochainsJours(aujourdhui(c), 14).includes(e.jour)) throw new Refus('invalide', 'Choisissez un jour de livraison dans les deux semaines.');
  const mat = e.lignes.filter((l) => l.type === 'matiere');
  if (e.frequence !== 'une_fois' && mat.length !== 1) throw new Refus('invalide', 'Un abonnement concerne une seule matière. Commandez les autres articles à part.');
  let abonnement_id: string | null = null;
  if (e.frequence !== 'une_fois') {
    abonnement_id = c.id(); const js = jourSemaine(e.jour);
    await c.base.ajouter('abonnement', { id: abonnement_id, client_id: u.id, matiere_id: mat[0].ref, quantite_g: mat[0].quantite, frequence: e.frequence, jour_semaine: js, creneau: e.creneau, adresse: e.adresse.nom, quartier: e.adresse.quartier, repere: e.adresse.repere, operateur: e.operateur, telephone: e.telephone, actif: true, prochaine: prochaineLivraison(e.jour, e.frequence, js), cree_le: iso(c) });
  }
  const k = await creerCommande(c, u.id, { ...e, abonnement_id });
  await noter(c, u, 'Commande', k.numero, `${resume(k.lignes)}, ${F(k.total)}`); await prevenirRole(c, 'equipe', `Commande ${k.numero}`, `${resume(k.lignes)}, ${k.quartier}`, '/livraisons', k.lignes[0].image);
  return k;
});
async function annuler(c: Contexte, k: Cde, motif: string) {
  for (const l of await c.base.liste('ligne', { commande_id: k.id })) if (l.matiere_id) await bougerStock(c, l.matiere_id, l.quantite, 'Annulation', k.numero);
  await c.base.modifier('commande', k.id, { etat: 'annulee', probleme: motif });
}
const annulerCommande = action(CLIENTS, id, async (c, e, u) => { const k = await maCommande(c, u, e.id); attendre(k.etat, ['recue'], 'Cette commande est déjà partie.'); await annuler(c, k, 'Annulée par le client'); await noter(c, u, 'Commande annulée', k.numero); return true; });
export type CommandeVue = Cde & { lignes: LigneCommande[]; equipe: { nom: string; telephone: string } | null; client: { nom: string; telephone: string } | null };
async function vueCommande(c: Contexte, k: Cde): Promise<CommandeVue> {
  const eq = k.equipe_id && ['en_route', 'a_payer'].includes(k.etat) ? await c.base.lire('utilisateur', k.equipe_id) : null;
  return { ...k, lignes: await c.base.liste('ligne', { commande_id: k.id }), equipe: eq && { nom: eq.nom, telephone: eq.telephone }, client: null };
}
const mesCommandes = lecture(CLIENTS, rien, async (c, _e, u) => Promise.all((await c.base.liste('commande', { client_id: u.id }, { tri: 'cree_le', inverse: true })).map((k) => vueCommande(c, k))));
const commande = lecture(CLIENTS, id, async (c, e, u) => vueCommande(c, await maCommande(c, u, e.id)));
const payerCommande = action(CLIENTS, z.object({ id: zId, operateur: zOp, telephone: zTel }), async (c, e, u) => {
  const k = await maCommande(c, u, e.id); attendre(k.etat, ['a_payer'], k.etat === 'payee' ? 'Cette commande est déjà payée.' : 'Le paiement se fait après la livraison.');
  const etat = await payerUneFois(c, { cle: `commande-${k.id}`, sens: 'encaissement', montant: k.total, operateur: e.operateur, telephone: e.telephone, commande_id: k.id });
  if (etat === 'echec') throw new Refus('etat', `${NOM_OPERATEUR[e.operateur]} a refusé le paiement. Vérifiez votre solde ou changez de numéro.`);
  await c.base.modifier('commande', k.id, { etat: 'paiement', operateur: e.operateur, telephone: e.telephone, probleme: null });
  if (etat === 'confirme') await solderCommande(c, { ...k, operateur: e.operateur });
  return { etat: etat === 'confirme' ? 'payee' as const : 'paiement' as const };
});
async function solderCommande(c: Contexte, k: Cde) {
  await c.base.modifier('commande', k.id, { etat: 'payee', paye_le: iso(c) });
  await noter(c, null, 'Encaissement', k.numero, `${F(k.total)} sur ${NOM_OPERATEUR[k.operateur]}`); await prevenir(c, k.client_id, `${F(k.total)} payés`, `Commande ${k.numero}, merci`, `/commande/${k.id}`, 'bac120');
  if (k.equipe_id) await prevenir(c, k.equipe_id, 'Paiement reçu', `Commande ${k.numero} : ${F(k.total)}`, '/livraisons', 'bac120');
}
const signalerProbleme = action(CLIENTS, z.object({ id: zId, texte: txt(4, 300, 'le problème') }), async (c, e, u) => {
  const k = await maCommande(c, u, e.id); attendre(k.etat, ['en_route', 'a_payer'], 'Cette commande n\'est pas en cours de livraison.');
  await c.base.modifier('commande', k.id, { probleme: e.texte }); await noter(c, u, 'Problème signalé', k.numero, e.texte); await prevenirRole(c, 'admin', `Problème, commande ${k.numero}`, e.texte, '/admin/activite', 'bac120'); if (k.equipe_id) await prevenir(c, k.equipe_id, `Problème, commande ${k.numero}`, e.texte, '/livraisons', 'bac120'); return true;
});
const donnerAvis = action(CLIENTS, z.object({ commande: zId, produit: zId, note: z.number().int().min(1, 'Choisissez une note.').max(5), texte: z.string().trim().max(400) }), async (c, e, u) => {
  const k = await maCommande(c, u, e.commande); attendre(k.etat, ['payee'], 'Vous pourrez donner votre avis après la livraison.');
  if (!(await c.base.liste('ligne', { commande_id: k.id })).some((l) => l.produit_id === e.produit || l.matiere_id === e.produit)) throw new Refus('invalide', 'Cet article n\'est pas dans la commande.');
  if ((await c.base.liste('avis', { commande_id: k.id, produit_id: e.produit })).length) throw new Refus('etat', 'Vous avez déjà donné votre avis.');
  await c.base.ajouter('avis', { id: c.id(), produit_id: e.produit, auteur_id: u.id, commande_id: k.id, note: e.note, texte: e.texte, cree_le: iso(c) }); return true;
});

// ---------- abonnements
const mesAbonnements = lecture(CLIENTS, rien, async (c, _e, u) => Promise.all((await c.base.liste('abonnement', { client_id: u.id, actif: true }, { tri: 'cree_le', inverse: true })).map(async (a) => {
  const m = trouver(await c.base.lire('matiere', a.matiere_id), 'Matière'); const dates = [a.prochaine]; while (dates.length < 4) dates.push(prochaineLivraison(dates[dates.length - 1], a.frequence, a.jour_semaine));
  const matiere = montantMatiere(a.quantite_g, m.vente); const livraison = fraisLivraison(a.quantite_g); return { ...a, matiere: m, dates, montant: matiere, livraison, total: matiere + livraison };
})));
const reglerAbonnement = action(CLIENTS, z.object({ id: zId, quantite_g: zGrammes.optional(), jour_semaine: z.number().int().min(1).max(6).optional(), creneau: zCreneau.optional(), sauter: z.boolean().optional(), arreter: z.boolean().optional() }), async (c, e, u) => {
  const a = await c.base.lire('abonnement', e.id); if (!a || a.client_id !== u.id || !a.actif) throw new Refus('introuvable', 'Abonnement introuvable.');
  if (e.arreter) { await c.base.modifier('abonnement', a.id, { actif: false }); await noter(c, u, 'Abonnement arrêté', a.id); return true; }
  const js = e.jour_semaine ?? a.jour_semaine; let prochaine = a.prochaine;
  if (e.jour_semaine) prochaine = prochaineLivraison(aujourdhui(c), a.frequence, js);
  if (e.sauter) prochaine = prochaineLivraison(a.prochaine, a.frequence, js);
  await c.base.modifier('abonnement', a.id, { quantite_g: e.quantite_g, jour_semaine: js, creneau: e.creneau, prochaine }); return true;
});
/** Prépare la veille les livraisons des abonnements. Lancé à l'ouverture de l'application et, sur le serveur, toutes les dix minutes. */
export async function echeances(c: Contexte) {
  const demain = ajouterJours(aujourdhui(c), 1);
  for (const { id: x } of (await c.base.liste('abonnement', { actif: true })).filter((a) => a.prochaine <= demain)) await c.base.transaction(async (base) => {
    const t = { ...c, base }; const a = await base.lire('abonnement', x); if (!a?.actif || a.prochaine > demain) return;
    const m = trouver(await base.lire('matiere', a.matiere_id), 'Matière'); const jour = a.prochaine < aujourdhui(c) ? prochainsJours(aujourdhui(c), 1)[0] : a.prochaine;
    const suite = prochaineLivraison(jour, a.frequence, a.jour_semaine);
    const impayee = (await base.liste('commande', { abonnement_id: a.id, etat: 'a_payer' })).length > 0;
    if (impayee || m.stock_g < a.quantite_g) {
      await base.modifier('abonnement', a.id, { prochaine: suite });
      await prevenir(t, a.client_id, 'Livraison reportée', impayee ? 'Réglez la livraison précédente pour recevoir la suivante' : `Il n'y a pas assez de ${m.nom.toLowerCase()} en stock`, impayee ? '/commandes' : '/abonnements', m.image); return;
    }
    const k = await creerCommande(t, a.client_id, { lignes: [{ type: 'matiere', ref: m.id, quantite: a.quantite_g }], adresse: { nom: a.adresse, quartier: a.quartier, repere: a.repere }, jour, creneau: a.creneau, operateur: a.operateur, telephone: a.telephone, abonnement_id: a.id });
    await base.modifier('abonnement', a.id, { prochaine: suite }); await noter(t, null, 'Commande d\'abonnement', k.numero, resume(k.lignes)); await prevenir(t, a.client_id, `Commande ${k.numero} préparée`, `${resume(k.lignes)}, ${a.creneau}`, `/commande/${k.id}`, m.image);
  });
}

// ---------- livraisons
const livraisons = lecture(TERRAIN, rien, async (c, _e, u) => Promise.all((await c.base.liste('commande', { etat: ['recue', 'en_route', 'a_payer', 'paiement', 'payee'] }, { tri: 'jour' })).filter((k) => !k.equipe_id || k.equipe_id === u.id).map(async (k) => {
  const mien = k.equipe_id === u.id && k.etat !== 'payee'; const cl = trouver(await c.base.lire('utilisateur', k.client_id), 'Client'); const o = cl.organisation_id ? await c.base.lire('organisation', cl.organisation_id) : null;
  return { ...(await vueCommande(c, k)), adresse: mien ? k.adresse : '', repere: mien ? k.repere : '', telephone: '', client: { nom: o?.nom ?? (mien ? cl.nom : prenom(cl.nom)), telephone: mien ? cl.telephone : '' } };
})));
const partirLivrer = action(TERRAIN, z.object({ id: zId, minutes: z.number().int().min(5).max(240) }), async (c, e, u) => {
  const k = trouver(await c.base.lire('commande', e.id), 'Commande'); attendre(k.etat, ['recue'], 'Cette commande est déjà partie.');
  await c.base.modifier('commande', k.id, { etat: 'en_route', equipe_id: u.id, parti_le: iso(c), arrivee: new Date(c.maintenant().getTime() + e.minutes * 60_000).toISOString() });
  await noter(c, u, 'Départ en livraison', k.numero); await prevenir(c, k.client_id, `Commande ${k.numero} en route`, `Arrivée dans environ ${e.minutes} minutes`, `/commande/${k.id}`, 'bac120'); return true;
});
const livrer = action(TERRAIN, id, async (c, e, u) => {
  const k = trouver(await c.base.lire('commande', e.id), 'Commande'); if (k.equipe_id !== u.id) throw new Refus('interdit', 'Cette livraison est confiée à une autre équipe.'); attendre(k.etat, ['en_route'], 'Cette commande n\'est pas en route.');
  await c.base.modifier('commande', k.id, { etat: 'a_payer', livre_le: iso(c) }); await noter(c, u, 'Remise au client', k.numero); await prevenir(c, k.client_id, 'Vérifiez votre livraison', `Puis payez ${F(k.total)}`, `/reception/${k.id}`, 'balance'); return true;
});

/** Client absent, refus ou colis abîmé : tout revient au dépôt et rien n'est dû. */
const rapporter = action(TERRAIN, z.object({ id: zId, motif: txt(4, 200, 'la raison') }), async (c, e, u) => {
  const k = trouver(await c.base.lire('commande', e.id), 'Commande'); if (k.equipe_id !== u.id) throw new Refus('interdit', 'Cette livraison est confiée à une autre équipe.'); attendre(k.etat, ['en_route', 'a_payer'], 'Cette commande ne peut plus revenir au dépôt.');
  await annuler(c, k, e.motif); await noter(c, u, 'Livraison rapportée', k.numero, e.motif); await prevenir(c, k.client_id, `Commande ${k.numero} annulée`, e.motif, `/commande/${k.id}`, 'bac120'); await prevenirRole(c, 'admin', `Livraison rapportée, ${k.numero}`, e.motif, '/admin/activite', 'bac120'); return true;
});

// ---------- déchets pétroliers
const PETROLE: Role[] = ['petrole'];
const envoyerPermis = action(PETROLE, z.object({ numero: txt(4, 40, 'le numéro du permis'), fin: zJour, fichier: zFichier }), async (c, e, u) => {
  const organisation_id = monOrganisation(u); if (e.fin < aujourdhui(c)) throw new Refus('invalide', 'Ce permis a expiré. Renouvelez-le avant de continuer.');
  if ((await c.base.liste('permis', { organisation_id, etat: 'en_attente' })).length) throw new Refus('etat', 'Votre permis est déjà en cours de contrôle.');
  const o = trouver(await c.base.lire('organisation', organisation_id), 'Entreprise');
  const p = await c.base.ajouter('permis', { id: c.id(), organisation_id, numero: e.numero, fin: e.fin, fichier_id: await ranger(c, u, e.fichier), etat: 'en_attente', verifie_par: null, verifie_le: null, second_avis: null, motif: null, cree_le: iso(c) });
  await noter(c, u, 'Permis envoyé', p.numero, o.nom); await prevenirRole(c, 'admin', 'Permis à vérifier', `${o.nom}, ${p.numero}`, `/admin/permis/${p.id}`, 'fut'); return p;
});
export type LotVue = Lot & { producteur: string; aMoi: boolean; offre: Offre | null; repreneur: string | null; offres: (Offre & { repreneur: string })[] };
async function vueLot(c: Contexte, u: Utilisateur, l: Lot): Promise<LotVue> {
  const aMoi = l.producteur_id === u.organisation_id; const nomDe = async (x: string) => (await c.base.lire('organisation', x))?.nom ?? '';
  const toutes = await c.base.liste('offre', { lot_id: l.id }, { tri: 'cree_le', inverse: true });
  const acceptee = toutes.find((o) => o.id === l.offre_id) ?? null; const partie = aMoi || acceptee?.repreneur_id === u.organisation_id;
  // un repreneur ne voit que ses propres offres ; l'adresse exacte n'apparaît qu'aux deux entreprises concernées
  return { ...l, lieu: partie ? l.lieu : '', manifeste: partie ? l.manifeste : null, producteur: await nomDe(l.producteur_id), aMoi, offre: aMoi ? acceptee : toutes.find((o) => o.repreneur_id === u.organisation_id) ?? null, repreneur: partie && acceptee ? await nomDe(acceptee.repreneur_id) : null, offres: aMoi ? await Promise.all(toutes.map(async (o) => ({ ...o, repreneur: await nomDe(o.repreneur_id) }))) : [] };
}
const lots = lecture(PETROLE, rien, async (c, _e, u) => {
  const { actif } = await monPermis(c, u); if (!actif) return { ouvert: false, lots: [] as LotVue[] };
  const l = await c.base.liste('lot', { etat: 'ouvert' }, { tri: 'cree_le', inverse: true });
  return { ouvert: true, lots: await Promise.all(l.filter((x) => x.producteur_id !== u.organisation_id).map((x) => vueLot(c, u, x))) };
});
/** Mes lots à céder et ceux que je reprends. */
const mesLots = lecture(PETROLE, rien, async (c, _e, u) => {
  if (!u.organisation_id) return []; const offres = await c.base.liste('offre', { repreneur_id: u.organisation_id }); const l = await c.base.liste('lot', {}, { tri: 'cree_le', inverse: true });
  return Promise.all(l.filter((x) => x.producteur_id === u.organisation_id || offres.some((o) => o.lot_id === x.id)).map((x) => vueLot(c, u, x)));
});
async function lotVisible(c: Contexte, u: Utilisateur, x: string) {
  const l = trouver(await c.base.lire('lot', x), 'Lot'); if (l.producteur_id !== u.organisation_id) await exigerPermis(c, u);
  const partie = l.producteur_id === u.organisation_id || (await c.base.liste('offre', { lot_id: l.id, repreneur_id: u.organisation_id ?? '' })).length > 0;
  if (l.etat !== 'ouvert' && !partie) throw new Refus('introuvable', 'Lot introuvable.'); return l;
}
const lot = lecture(PETROLE, id, async (c, e, u) => vueLot(c, u, await lotVisible(c, u, e.id)));
const publierLot = action(PETROLE, z.object({ nature: z.enum(['boues', 'huiles', 'eaux']), quantite: z.number({ error: 'Indiquez une quantité.' }).int('Indiquez un nombre entier.').min(1, 'Indiquez une quantité.').max(1_000_000), contenant: z.enum(CONTENANTS as [string, ...string[]]), quartier: zQuartier, lieu: txt(4, 200, 'le lieu précis'), analyse: zFichier.optional(), ferme: z.literal(true, { error: 'Les contenants doivent être fermés et étiquetés.' }) }), async (c, e, u) => {
  const n = NATURES[e.nature];
  const l = await c.base.ajouter('lot', { id: c.id(), numero: await numero(c, 'lot', 'L-', 0), producteur_id: monOrganisation(u), auteur_id: u.id, nature: e.nature, quantite: e.quantite, unite: n.unite, contenant: e.contenant, quartier: e.quartier, lieu: e.lieu, analyse_id: await ranger(c, u, e.analyse), etat: 'ouvert', offre_id: null, manifeste: null, remis_le: null, charge_le: null, recu_le: null, accepte_le: null, cree_le: iso(c) });
  await noter(c, u, 'Lot publié', l.numero, `${e.quantite} ${n.unite}, ${n.nom}`); return l;
});
const retirerLot = action(PETROLE, id, async (c, e, u) => { const l = trouver(await c.base.lire('lot', e.id), 'Lot'); if (l.producteur_id !== u.organisation_id) throw new Refus('introuvable', 'Lot introuvable.'); attendre(l.etat, ['ouvert'], 'Ce lot a déjà un repreneur.'); await c.base.modifier('lot', l.id, { etat: 'retire' }); await refuserOffres(c, l, null); await noter(c, u, 'Lot retiré', l.numero); return true; });
const offrir = action(PETROLE, z.object({ lot: zId, sens: z.enum(['achat', 'enlevement']), montant: z.number({ error: 'Indiquez un montant.' }).int().min(1, 'Indiquez un montant.').max(1_000_000_000), jour: zJour }), async (c, e, u) => {
  await exigerPermis(c, u); const o = monOrganisation(u); const l = trouver(await c.base.lire('lot', e.lot), 'Lot'); attendre(l.etat, ['ouvert'], 'Ce lot n\'accepte plus d\'offre.');
  if (l.producteur_id === o) throw new Refus('interdit', 'Vous ne pouvez pas faire d\'offre sur votre propre lot.'); if (e.jour < aujourdhui(c)) throw new Refus('invalide', 'Choisissez une date à venir.');
  if ((await c.base.liste('offre', { lot_id: l.id, repreneur_id: o, etat: 'envoyee' })).length) throw new Refus('etat', 'Votre offre est déjà envoyée.');
  const x = await c.base.ajouter('offre', { id: c.id(), lot_id: l.id, repreneur_id: o, auteur_id: u.id, sens: e.sens, montant: e.montant, jour: e.jour, etat: 'envoyee', cree_le: iso(c) });
  await noter(c, u, 'Offre envoyée', l.numero, F(e.montant)); await prevenir(c, l.auteur_id, 'Nouvelle offre', `${l.numero} : ${F(e.montant)}`, `/lot/${l.id}`, NATURES[l.nature].image); return x;
});
const repondreOffre = action(PETROLE, z.object({ id: zId, accord: z.boolean() }), async (c, e, u) => {
  const o = trouver(await c.base.lire('offre', e.id), 'Offre'); const l = trouver(await c.base.lire('lot', o.lot_id), 'Lot'); if (l.producteur_id !== u.organisation_id) throw new Refus('introuvable', 'Offre introuvable.');
  attendre(l.etat, ['ouvert'], 'Ce lot a déjà un repreneur.'); attendre(o.etat, ['envoyee'], 'Cette offre a déjà une réponse.');
  if (e.accord) {
    if (!(await c.base.liste('permis', { organisation_id: o.repreneur_id, etat: 'valide' })).some((p) => p.fin >= aujourdhui(c))) throw new Refus('etat', 'Le permis de ce repreneur n\'est plus valable.');
    await c.base.modifier('lot', l.id, { etat: 'accepte', offre_id: o.id, accepte_le: iso(c) });
    await refuserOffres(c, l, o.id);
  }
  await c.base.modifier('offre', o.id, { etat: e.accord ? 'acceptee' : 'refusee' }); await noter(c, u, e.accord ? 'Offre acceptée' : 'Offre refusée', l.numero, F(o.montant));
  await prevenir(c, o.auteur_id, e.accord ? 'Offre acceptée' : 'Offre non retenue', l.numero, e.accord ? `/manifeste/${l.id}` : '/lots', NATURES[l.nature].image); return true;
});
async function parties(c: Contexte, u: Utilisateur, x: string) {
  const l = trouver(await c.base.lire('lot', x), 'Lot'); const o = l.offre_id ? await c.base.lire('offre', l.offre_id) : null; const producteur = l.producteur_id === u.organisation_id; const repreneur = !!o && o.repreneur_id === u.organisation_id;
  if (!producteur && !repreneur) throw new Refus('introuvable', 'Lot introuvable.'); return { l, o: trouver(o, 'Offre'), producteur, repreneur };
}
const saisirManifeste = action(PETROLE, z.object({ id: zId, numero: txt(4, 60, 'le numéro du manifeste') }), async (c, e, u) => { const { l } = await parties(c, u, e.id); attendre(l.etat, ['accepte'], 'Le numéro ne peut plus être changé.'); await c.base.modifier('lot', l.id, { manifeste: e.numero }); await noter(c, u, 'Numéro de manifeste', l.numero, e.numero); return true; });
/** Chacun signe à son tour : le producteur remet, le repreneur charge puis reçoit. */
const signer = action(PETROLE, id, async (c, e, u) => {
  const { l, o, producteur, repreneur } = await parties(c, u, e.id); const im = NATURES[l.nature].image;
  if (l.etat === 'accepte') {
    if (!producteur) throw new Refus('interdit', 'Le producteur signe la remise en premier.'); if (!l.manifeste) throw new Refus('etat', 'Sans manifeste officiel, le lot ne peut pas partir. Indiquez son numéro.');
    await c.base.modifier('lot', l.id, { etat: 'remis', remis_le: iso(c) }); await noter(c, u, 'Remise signée', l.numero, l.manifeste); await prevenir(c, o.auteur_id, 'Remise signée', `${l.numero} : signez le chargement`, `/manifeste/${l.id}`, im);
  } else if (l.etat === 'remis' || l.etat === 'charge') {
    if (!repreneur) throw new Refus('interdit', 'C\'est au repreneur de signer.'); await exigerPermis(c, u); const ch = l.etat === 'remis';
    await c.base.modifier('lot', l.id, ch ? { etat: 'charge', charge_le: iso(c) } : { etat: 'recu', recu_le: iso(c) }); await noter(c, u, ch ? 'Chargement signé' : 'Réception signée', l.numero, l.manifeste ?? ''); await prevenir(c, l.auteur_id, ch ? 'Chargement signé' : 'Lot reçu', l.numero, `/manifeste/${l.id}`, im);
  } else throw new Refus('etat', 'Il n\'y a rien à signer.');
  return true;
});

// ---------- administration
const ADMIN: Role[] = ['admin'];
const permisListe = lecture(ADMIN, rien, async (c) => Promise.all((await c.base.liste('permis', {}, { tri: 'cree_le', inverse: true })).map(async (p) => ({ ...p, organisation: trouver(await c.base.lire('organisation', p.organisation_id), 'Entreprise') }))));
const verifierPermis = action(ADMIN, z.object({ id: zId, accord: z.boolean(), numeroConfirme: z.boolean().optional(), nomConfirme: z.boolean().optional(), second_avis: z.string().trim().max(60).optional(), motif: z.string().trim().max(200).optional() }), async (c, e, u) => {
  const p = trouver(await c.base.lire('permis', e.id), 'Permis'); const o = trouver(await c.base.lire('organisation', p.organisation_id), 'Entreprise'); const retrait = p.etat === 'valide' && !e.accord;
  if (!retrait) attendre(p.etat, ['en_attente'], 'Ce permis a déjà une réponse.');
  if (e.accord) {
    if (p.fin < aujourdhui(c)) throw new Refus('etat', 'Ce permis a expiré.'); if (!e.numeroConfirme || !e.nomConfirme) throw new Refus('invalide', 'Confirmez le numéro et le nom avant d\'ouvrir l\'accès.');
    if (!e.second_avis || e.second_avis.length < 3) throw new Refus('invalide', 'Indiquez le nom du second responsable.'); if (e.second_avis.toLowerCase() === u.nom.toLowerCase()) throw new Refus('invalide', 'Le second responsable doit être une autre personne.');
  } else if (!e.motif || e.motif.length < 4) throw new Refus('invalide', 'Indiquez la raison du refus.');
  await c.base.modifier('permis', p.id, { etat: e.accord ? 'valide' : retrait ? 'retire' : 'refuse', verifie_par: u.id, verifie_le: iso(c), second_avis: e.second_avis ?? null, motif: e.motif ?? null });
  await noter(c, u, e.accord ? 'Permis validé' : retrait ? 'Permis retiré' : 'Permis refusé', p.numero, `${o.nom}${e.second_avis ? `, second avis : ${e.second_avis}` : ''}${e.motif ? `, ${e.motif}` : ''}`);
  for (const x of await c.base.liste('utilisateur', { organisation_id: o.id, actif: true })) await prevenir(c, x.id, e.accord ? 'Permis vérifié' : 'Permis non accepté', e.accord ? 'Les lots pétroliers vous sont ouverts' : e.motif!, e.accord ? '/lots' : '/permis', 'fut');
  return true;
});
const fixerPrix = action(ADMIN, z.object({ prix: z.array(z.object({ id: zId, achat: z.number().int().min(0).max(100_000), vente: z.number().int().min(1).max(100_000) })).max(50) }), async (c, e, u) => {
  for (const p of e.prix) {
    const m = trouver(await c.base.lire('matiere', p.id), 'Matière'); if (m.achat === p.achat && m.vente === p.vente) continue; if (m.collectable && p.achat < 1) throw new Refus('invalide', `${m.nom} : indiquez le prix d'achat.`); if (p.vente <= p.achat) throw new Refus('invalide', `${m.nom} : le prix de vente doit dépasser le prix d'achat.`);
    await c.base.modifier('matiere', m.id, { achat: p.achat, vente: p.vente }); await noter(c, u, 'Prix modifié', m.nom, `achat ${m.achat} puis ${p.achat}, vente ${m.vente} puis ${p.vente}`);
    if (p.achat !== m.achat && m.collectable) for (const x of await c.base.liste('utilisateur', { messages_prix: true, actif: true })) await prevenir(c, x.id, `${m.nom} : ${p.achat > m.achat ? 'le prix monte' : 'le prix baisse'}`, `${F(p.achat)} le kilo`, '/vendre', m.image);
  }
  return true;
});
const ajusterStock = action(ADMIN, z.object({ matiere: zId, stock_g: z.number().int().min(0).max(1_000_000_000), motif: txt(4, 120, 'la raison') }), async (c, e, u) => { const m = trouver(await c.base.lire('matiere', e.matiere), 'Matière'); const d = e.stock_g - m.stock_g; if (!d) return true; await bougerStock(c, m.id, d, e.motif, 'Inventaire'); await noter(c, u, 'Inventaire', m.nom, `${kg(m.stock_g)} puis ${kg(e.stock_g)}, ${e.motif}`); return true; });
const enregistrerBalance = action(ADMIN, z.object({ id: zId.optional(), numero: txt(2, 20, 'le numéro'), portee_kg: z.number().int().min(1).max(5000), valable: zJour }), async (c, e, u) => {
  if (e.id) await c.base.modifier('balance', e.id, { numero: e.numero, portee_kg: e.portee_kg, valable: e.valable }); else { if ((await c.base.liste('balance', { numero: e.numero })).length) throw new Refus('invalide', 'Ce numéro existe déjà.'); await c.base.ajouter('balance', { id: c.id(), numero: e.numero, portee_kg: e.portee_kg, valable: e.valable, cree_le: iso(c) }); }
  await noter(c, u, 'Balance enregistrée', e.numero, `valable jusqu'au ${e.valable}`); return true;
});
const membres = lecture(ADMIN, rien, async (c) => c.base.liste('utilisateur', { role: ['admin', 'equipe'] }, { tri: 'nom' }));
const zEmail = z.string({ error: 'Indiquez une adresse e-mail.' }).trim().toLowerCase().max(200).regex(/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/, 'Cette adresse e-mail n\'est pas complète.');
const ajouterMembre = action(ADMIN, z.object({ nom: txt(2, 60, 'un nom'), email: zEmail, telephone: zTel, role: z.enum(['equipe', 'admin']) }), async (c, e, u) => {
  if ((await c.base.liste('utilisateur', { email: e.email })).length) throw new Refus('invalide', 'Cette adresse a déjà un compte.');
  const id = c.id(); await c.base.ajouter('utilisateur', { id, ancien_telephone: id, telephone: e.telephone, email: e.email, identite: null, nom: e.nom, role: e.role, organisation_id: null, quartier: 'Akwa', consentement_le: iso(c), partage_photos: false, messages_prix: false, actif: true, cree_le: iso(c) }); await noter(c, u, 'Membre ajouté', e.nom, e.role); return true;
});
const activerMembre = action(ADMIN, z.object({ id: zId, actif: z.boolean() }), async (c, e, u) => { if (e.id === u.id) throw new Refus('interdit', 'Vous ne pouvez pas fermer votre propre compte.'); const m = trouver(await c.base.lire('utilisateur', e.id), 'Membre'); if (!['admin', 'equipe'].includes(m.role)) throw new Refus('interdit', 'Ce compte n\'est pas un membre de l\'équipe.'); await c.base.modifier('utilisateur', m.id, { actif: e.actif }); if (!e.actif) await liberer(c, m.id); if (!e.actif) for (const s of await c.base.liste('session', { utilisateur_id: m.id })) await c.base.supprimer('session', s.id); await noter(c, u, e.actif ? 'Accès ouvert' : 'Accès fermé', m.nom); return true; });
const clients = lecture(ADMIN, z.object({ mot: z.string().max(60).optional() }), async (c, e) => {
  const m = (e.mot ?? '').trim().toLowerCase(); const l = (await c.base.liste('utilisateur', { role: CLIENTS }, { tri: 'cree_le', inverse: true })).filter((u) => u.nom && u.nom !== 'Compte supprimé');
  return l.filter((u) => !m || [u.nom, u.email ?? '', u.telephone].some((x) => x.toLowerCase().includes(m))).slice(0, 100).map((u) => ({ id: u.id, nom: u.nom, email: u.email, telephone: u.telephone, role: u.role, actif: u.actif, cree_le: u.cree_le }));
});
const bloquerClient = action(ADMIN, z.object({ id: zId, actif: z.boolean(), motif: z.string().trim().max(200).optional() }), async (c, e, u) => {
  const x = trouver(await c.base.lire('utilisateur', e.id), 'Client'); if (!CLIENTS.includes(x.role) || (!x.actif && !x.identite && !x.email && !x.telephone)) throw new Refus('introuvable', 'Client introuvable.');
  if (!e.actif && (e.motif ?? '').length < 4) throw new Refus('invalide', 'Indiquez la raison.');
  await c.base.modifier('utilisateur', x.id, { actif: e.actif }); if (!e.actif) {
    for (const s of await c.base.liste('session', { utilisateur_id: x.id })) await c.base.supprimer('session', s.id);
    for (const k of await c.base.liste('collecte', { vendeur_id: x.id, etat: 'demandee' })) await c.base.modifier('collecte', k.id, { etat: 'annulee', motif: 'Compte fermé' });
    for (const k of await c.base.liste('commande', { client_id: x.id, etat: 'recue' })) await annuler(c, k, 'Compte fermé');
    for (const a of await c.base.liste('abonnement', { client_id: x.id, actif: true })) await c.base.modifier('abonnement', a.id, { actif: false });
  }
  await noter(c, u, e.actif ? 'Client rouvert' : 'Client bloqué', `Client ${x.id.slice(0, 6)}`, e.motif ?? ''); return true;
});
/** Ce que ce membre avait commencé redevient disponible pour les autres : aucun client ne reste sans équipe. */
async function liberer(c: Contexte, equipe_id: string) {
  for (const k of await c.base.liste('collecte', { equipe_id, etat: ['en_route', 'a_confirmer'] })) await c.base.modifier('collecte', k.id, { etat: 'demandee', equipe_id: null, arrivee: null, parti_le: null, pese_g: null, montant: null });
  for (const k of await c.base.liste('commande', { equipe_id, etat: 'en_route' })) await c.base.modifier('commande', k.id, { etat: 'recue', equipe_id: null, arrivee: null, parti_le: null });
}
const activite = lecture(ADMIN, rien, async (c) => {
  const j = aujourdhui(c); const payees = (await c.base.liste('collecte', { etat: 'payee' })).map((k) => ({ ...k, le: jourDe(new Date(k.fini_le!)) })); const soldees = (await c.base.liste('commande', { etat: 'payee' })).filter((k) => jourDe(new Date(k.paye_le!)) === j);
  const jours: { jour: string; g: number }[] = []; for (let i = 7; i >= 0 && jours.length < 7; i--) { const d = ajouterJours(j, -i); if (jourSemaine(d) !== 7 || d === j) jours.push({ jour: d, g: payees.filter((k) => k.le === d).reduce((s, k) => s + k.pese_g!, 0) }); }
  const contestees = await c.base.liste('collecte', { etat: 'en_route' }); const problemes = (await c.base.liste('commande', { etat: ['en_route', 'a_payer'] })).filter((k) => k.probleme);
  return { jours, objectif_g: OBJECTIF_JOUR_G, verse: payees.filter((k) => k.le === j).reduce((s, k) => s + k.montant!, 0), encaisse: soldees.reduce((s, k) => s + k.total, 0), permis: (await c.base.liste('permis', { etat: 'en_attente' })).length, contestees: contestees.filter((k) => k.refus > 0).map((k) => ({ id: k.id, numero: k.numero, motif: k.motif })), problemes: problemes.map((k) => ({ id: k.id, numero: k.numero, texte: k.probleme! })), balances: (await c.base.liste('balance')).filter((b) => b.valable < ajouterJours(j, 30)), stock: await c.base.liste('matiere', {}, { tri: 'rang' }) };
});
/** Registre demandé par le décret 2012/2809 : ce qui est entré et sorti, avec sa provenance et sa destination. */
const registre = lecture(ADMIN, z.object({ du: zJour, au: zJour }), async (c, e) => {
  const dans = (x: string | null) => !!x && jourDe(new Date(x)) >= e.du && jourDe(new Date(x)) <= e.au; const mat = Object.fromEntries((await c.base.liste('matiere')).map((m) => [m.id, m]));
  const entrees = (await c.base.liste('collecte', { etat: 'payee' }, { tri: 'fini_le' })).filter((k) => dans(k.fini_le)).map((k) => ({ sens: 'Entrée', date: jourDe(new Date(k.fini_le!)), numero: k.numero, nature: mat[k.matiere_id].nom, type: mat[k.matiere_id].genre, quantite_kg: k.pese_g! / 1000, provenance_destination: k.quartier, montant: k.montant! }));
  const sorties: typeof entrees = []; for (const k of (await c.base.liste('commande', { etat: ['a_payer', 'paiement', 'payee'] }, { tri: 'livre_le' })).filter((x) => dans(x.livre_le))) for (const l of await c.base.liste('ligne', { commande_id: k.id })) if (l.matiere_id) sorties.push({ sens: 'Sortie', date: jourDe(new Date(k.livre_le!)), numero: k.numero, nature: l.nom, type: mat[l.matiere_id].genre, quantite_kg: l.quantite / 1000, provenance_destination: k.quartier, montant: l.montant });
  return [...entrees, ...sorties];
});
const journal = lecture(ADMIN, rien, async (c) => ({ controle: await verifierJournal(c.base), lignes: await c.base.liste('journal', {}, { tri: 'rang', inverse: true, limite: 100 }) }));

// ---------- notifications, fichiers, paiements reçus
const notifications = lecture('tous', rien, async (c, _e, u) => c.base.liste('notification', { utilisateur_id: u.id }, { tri: 'cree_le', inverse: true, limite: 60 }));
const toutLire = action('tous', rien, async (c, _e, u) => { for (const n of await c.base.liste('notification', { utilisateur_id: u.id, lue: false })) await c.base.modifier('notification', n.id, { lue: true }); return true; });
/** Qui peut ouvrir quel fichier : son propriétaire, l'équipe pour ses arrêts, l'administration, et les entreprises autorisées pour l'analyse d'un lot. */
const fichier = lecture('tous', id, async (c, e, u) => {
  const f = trouver(await c.base.lire('fichier', e.id), 'Fichier'); const ok = f.proprietaire_id === u.id || u.role === 'admin' || (u.role === 'equipe' && (await c.base.liste('collecte', { photo_id: f.id, equipe_id: u.id })).length > 0) || (u.role === 'petrole' && (await c.base.liste('lot', { analyse_id: f.id })).length > 0 && (await monPermis(c, u)).actif) || (await photoDeMaCollecte(c, u, f.id));
  if (!ok) throw new Refus('introuvable', 'Fichier introuvable.'); return { type: f.type, nom: f.nom, donnees: f.donnees };
});
async function photoDeMaCollecte(c: Contexte, u: Utilisateur, f: string) { if ((await c.base.liste('collecte', { photo_id: f, vendeur_id: u.id })).length) return true; const p = (await c.base.liste('pesee', { photo_id: f }))[0]; return !!p && (await c.base.lire('collecte', p.collecte_id))?.vendeur_id === u.id; }
/** Réponse du prestataire de paiement. Sans effet si elle arrive deux fois. */
export async function paiementRecu(c: Contexte, r: { cle: string; etat: 'confirme' | 'echec'; reference: string | null }) {
  await c.base.transaction(async (base) => {
    const t = { ...c, base }; const p = (await base.liste('paiement', { cle: r.cle }))[0]; if (!p || p.etat !== 'en_attente') return;
    await base.modifier('paiement', p.id, { etat: r.etat, reference: r.reference });
    if (p.collecte_id) { const k = await base.lire('collecte', p.collecte_id); if (k?.etat === 'versement') { if (r.etat === 'confirme') await solderCollecte(t, k); else { await base.modifier('collecte', k.id, { etat: 'a_confirmer' }); await prevenir(t, k.vendeur_id, 'Versement refusé', 'Vérifiez votre numéro puis confirmez de nouveau', `/confirmer/${k.id}`, 'balance'); } } }
    if (p.commande_id) { const k = await base.lire('commande', p.commande_id); if (k?.etat === 'paiement') { if (r.etat === 'confirme') await solderCommande(t, k); else { await base.modifier('commande', k.id, { etat: 'a_payer' }); await prevenir(t, k.client_id, 'Paiement refusé', 'Vérifiez votre solde ou changez de numéro', `/reception/${k.id}`, 'bac120'); } } }
  });
}
/** Photos des collectes effacées après 90 jours. */
export async function nettoyer(c: Contexte) {
  const avant = new Date(c.maintenant().getTime() - 90 * 86400_000).toISOString();
  for (const k of await c.base.liste('collecte')) if (k.photo_id && k.fini_le && k.fini_le < avant) { await c.base.modifier('collecte', k.id, { photo_id: null }); await c.base.supprimer('fichier', k.photo_id); }
  for (const p of await c.base.liste('pesee')) if (p.photo_id && p.cree_le < avant) { await c.base.modifier('pesee', p.id, { photo_id: null }); await c.base.supprimer('fichier', p.photo_id); }
  const semaine = new Date(c.maintenant().getTime() - 7 * 86400_000).toISOString(); for (const x of await c.base.liste('reponse')) if (x.cree_le < semaine) await c.base.supprimer('reponse', x.id);
  for (const x of await c.base.liste('compteur')) if (x.id.startsWith('code:')) await c.base.supprimer('compteur', x.id);
  for (const s of await c.base.liste('session')) if (s.expire_le < iso(c)) await c.base.supprimer('session', s.id);
}

export const REGLES = {
  ouvrir, quitter, quitterAilleurs, completerProfil, moi, reglerCompte, ajouterAdresse, retirerAdresse, basculerFavori, mesDonnees, supprimerCompte, catalogue, avisDe,
  declarerCollecte, annulerCollecte, mesCollectes, collecte, repondrePesee, tournee, accepterCollecte, refuserMatiere, peser, balances,
  commander, annulerCommande, mesCommandes, commande, payerCommande, signalerProbleme, donnerAvis, mesAbonnements, reglerAbonnement, livraisons, partirLivrer, livrer, rapporter,
  envoyerPermis, lots, mesLots, lot, publierLot, retirerLot, offrir, repondreOffre, saisirManifeste, signer,
  permisListe, verifierPermis, fixerPrix, ajusterStock, enregistrerBalance, membres, ajouterMembre, activerMembre, clients, bloquerClient, activite, registre, journal, notifications, toutLire, fichier,
};
export type Regles = typeof REGLES;
export type Nom = keyof Regles;
export type Entree<N extends Nom> = z.input<Regles[N]['entree']>;
export type Sortie<N extends Nom> = Awaited<ReturnType<Regles[N]['faire']>>;
export { lireTelephone };
export type LigneStock = Ligne<'mouvement_stock'>;
