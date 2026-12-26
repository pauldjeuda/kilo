import { useEffect, useState } from 'react';
import { lireTelephone } from '../../partage/calculs';
import { jourDe } from '../../partage/calculs';
import { appeler, comptesOuverts, fermerSession, jetonActuel, mettreDeCote, pesesEnAttente, surPlace, type CompteOuvert } from '../donnees/client';
import { inscription, memePersonne, quitterIdentite } from '../donnees/connexion';
import { Annule, identite, LONGUEUR, verifierSaisie, type Personne } from '../donnees/identite';
import { useLire, useMoi } from '../donnees/crochets';
import { panier } from '../donnees/etats';
import { donnerFichier } from '../donnees/fichiers';
import { installerMaj, useMaj, versionInstallee } from '../donnees/maj';
import { accueilDe, Aller, useAller } from '../ui/navigation';
import { Attente, Bouton, Champ, Feuille, Interrupteur, Nav, Page, tenter, Vide, Vignette } from '../ui/composants';
import { auj, quand } from '../ui/formats';
import { Ic, type NomIcone } from '../ui/icones';
import { dire } from '../ui/message';
import { ListeComptes, ROLES } from './demarrage';
import { AIDE, CONFIDENTIALITE } from './textes';

export function Compte() {
  const moi = useMoi(); const u = moi?.utilisateur; const aller = useAller(); const [f, setF] = useState(false); const maj = useMaj(); const equipe = u && ['equipe', 'admin'].includes(u.role); const [v, setV] = useState(''); useEffect(() => { void versionInstallee().then((x) => setV(x.nom)); }, []);
  const l: [NomIcone, string, string][] = [...(equipe ? [] : ([['scale', 'Mes gains', '/gains'], ['bag', 'Mes commandes', '/commandes'], ['cal', 'Mes abonnements', '/abonnements'], ['heart', 'Favoris', '/favoris'], ['pin', 'Adresses', '/adresses'], ['phone', 'Moyens de paiement', '/moyens'], ...(u?.role === 'petrole' ? [['doc', 'Déchets pétroliers', '/lots']] : []), ['user', 'Mes informations', `/informations/${u?.role ?? 'client'}`]] as [NomIcone, string, string][])), ['shield', 'Connexion et sécurité', '/securite'], ['doc', 'Mes données', '/donnees'], ['user', 'Changer de compte', '/comptes'], ['chat', 'Aide', '/aide']];
  return <Page menu="moi" entete={<header className="rang" style={{ padding: '26px 20px 8px', gap: 16, flex: 'none' }}><span className="jaune" style={{ width: 72, height: 72, borderRadius: 36, display: 'grid', placeItems: 'center', fontSize: 28, fontWeight: 800, flex: 'none' }}>{u?.nom[0]?.toUpperCase()}</span><div className="pousse"><h1 className="t1 couper" style={{ fontSize: 25 }}>{u?.nom}</h1><p className="doux couper">{u?.email ?? (u && lireTelephone(u.telephone))}</p><p className="doux petit">{moi?.organisation?.nom ?? (u && ROLES[u.role])}</p></div></header>}
    feuille={f && <Feuille titre="Se déconnecter ?" fermer={() => setF(false)}><p className="doux">{pesesEnAttente().length ? 'Des pesées attendent le réseau sur ce téléphone. Attendez leur envoi avant de vous déconnecter, sinon les vendeurs ne seraient pas payés.' : surPlace ? 'Vos informations restent sur ce téléphone. Reconnectez-vous avec la même adresse.' : 'Vous pourrez revenir avec la même adresse.'}</p><div className="rang"><Bouton genre="g" faire={() => setF(false)}>Rester</Bouton><Bouton bloque={pesesEnAttente().length > 0} faire={async () => { panier.vider(); await fermerSession(); await quitterIdentite(); aller.repartir('/connexion'); }}>Se déconnecter</Bouton></div></Feuille>}>
    {maj.info && <div className="bloc jaune"><p className="t3">Nouvelle version {maj.info.version}</p><p className="petit">{maj.etat ?? `Elle remplace celle-ci, sans rien effacer${maj.info.taille ? ` (${(maj.info.taille / 1048576).toFixed(1).replace('.', ',')} Mo)` : ''}.`}</p><Bouton plein faire={installerMaj}>{maj.pct === null ? 'Installer' : `${maj.pct} %`}</Bouton></div>}
    <div>{l.map(([i, t, h]) => <Aller key={t} vers={h} className="rang" style={{ minHeight: 60, gap: 16, borderBottom: '1px solid var(--trait)' }}><Ic n={i} t={24} /><span className="pousse" style={{ fontSize: 17, fontWeight: 600 }}>{t}</span><span style={{ color: 'var(--gris)' }}><Ic n="right" t={19} /></span></Aller>)}</div><Bouton plein genre="g" faire={() => setF(true)}>Se déconnecter</Bouton>{v && <p className="doux petit centre">Version {v}</p>}
  </Page>;
}
/** Plusieurs comptes ouverts sur le même téléphone : on passe de l'un à l'autre sans retaper de mot de passe. */
export function Comptes() {
  const moi = useMoi(); const aller = useAller(); const [l, setL] = useState<CompteOuvert[]>([]); useEffect(() => { void comptesOuverts().then(setL); }, [moi]);
  return <Page titre="Changer de compte" retour="/compte"><p className="doux">Les comptes ouverts sur ce téléphone. {surPlace ? 'Kilo n\'est pas encore relié à un serveur : chacun garde ses données ici.' : 'Déconnectez un compte pour le retirer d\'ici.'}</p><ListeComptes l={l} ici={moi?.utilisateur.id} /><Bouton plein genre="g" icone="plus" faire={async () => { panier.vider(); await quitterIdentite(); await mettreDeCote(); aller.repartir('/connexion'); }}>Ouvrir un autre compte</Bouton></Page>;
}
type Geste = 'mdp' | 'email' | 'google' | 'supprimer';
const GESTES: Record<Geste, string> = { mdp: 'Mot de passe', email: 'Adresse e-mail', google: 'Relier Google', supprimer: 'Supprimer votre compte ?' };
/** Avant un changement important, la personne prouve que c'est elle : un téléphone laissé ouvert ne suffit pas. */
function Preuve({ geste, fermer, fait }: { geste: Geste; fermer: () => void; fait: (p: Personne, preuve: string) => unknown }) {
  const u = useMoi()?.utilisateur; const [m, setM] = useState(''); const [faute, setF] = useState('');
  const essayer = async (f: () => Promise<void>) => { try { await f(); const preuve = await memePersonne(u!.identite); const p = await identite((s) => s.actuelle()); if (p) await fait(p, preuve); } catch (e) { if (!(e instanceof Annule)) setF((e as Error).message); } };
  const parMdp = () => (m ? essayer(() => identite((s) => s.connecter(u!.email!, m))) : setF('Tapez votre mot de passe.'));
  return <Feuille titre={GESTES[geste]} fermer={fermer}><p className="doux">{geste === 'supprimer' ? 'Votre adresse, votre numéro, votre nom, vos photos et vos favoris sont effacés tout de suite. Les reçus restent dans le registre, sans votre nom. Personne ne peut revenir en arrière. ' : ''}Montrez d'abord que c'est vous.</p><Champ nom="Votre mot de passe actuel" type="mdp" v={m} changer={(v) => { setM(v); setF(''); }} faute={faute} max={128} valider={parMdp} /><Bouton plein genre={geste === 'supprimer' ? 'r' : 'k'} faire={parMdp}>{geste === 'supprimer' ? 'Supprimer mon compte' : 'Continuer'}</Bouton><Bouton plein genre={geste === 'supprimer' ? 'r' : 'g'} faire={() => essayer(() => identite((s) => s.google(), 180))}>{geste === 'supprimer' ? 'Confirmer avec Google et supprimer' : 'Confirmer avec Google'}</Bouton></Feuille>;
}
export function Securite() {
  const moi = useMoi(); const u = moi?.utilisateur; const aller = useAller(); const [g, setG] = useState<Geste | null>(null); const [p, setP] = useState<Personne | null>(null); const [v, setV] = useState(''); const [faute, setF] = useState(''); const [parti, setParti] = useState('');
  const fermer = () => { setG(null); setP(null); setV(''); setF(''); };
  const faire = async (f: () => Promise<unknown>, m: string) => { try { await f(); dire(m); fermer(); return true; } catch (e) { if (!(e instanceof Annule)) setF((e as Error).message); return false; } };
  const mdp = () => { const x = verifierSaisie(u!.email!, v); if (x) return setF(x); return faire(async () => { await identite((s) => (p!.motDePasse ? s.changerMotDePasse(v) : s.ajouterMotDePasse(u!.email!, v))); await appeler('quitterAilleurs', { jeton: jetonActuel()! }); }, 'Mot de passe enregistré, autres appareils déconnectés'); };
  const email = async () => { const x = verifierSaisie(v) || (v.trim().toLowerCase() === u!.email ? 'C\'est déjà votre adresse.' : ''); if (x) return setF(x); const n = v.trim(); if (await faire(() => identite((s) => s.changerEmail(n)), 'Message envoyé')) setParti(n); };
  const prouve = async (x: Personne) => { if (g === 'google' && x.google) { dire('Google est déjà relié à ce compte'); return fermer(); } setP(x); };
  const autres = Math.max(0, (moi?.appareils ?? 1) - 1);
  const suite = p && g && <Feuille titre={g === 'mdp' && !p.motDePasse ? 'Créer un mot de passe' : GESTES[g]} fermer={fermer}>
    {g === 'mdp' && <><Champ nom="Nouveau mot de passe" type="nouveau" v={v} changer={(x) => { setV(x); setF(''); }} aide={`${LONGUEUR} caractères au moins`} faute={faute} max={128} valider={mdp} /><Bouton plein faire={mdp}>Enregistrer</Bouton></>}
    {g === 'email' && <><p className="doux">Un message part à la nouvelle adresse. Le changement se fait quand vous appuyez sur le lien.</p><Champ nom="Nouvelle adresse e-mail" type="email" v={v} changer={(x) => { setV(x); setF(''); }} faute={faute} max={200} valider={email} /><Bouton plein faire={email}>Envoyer le lien</Bouton></>}
    {g === 'google' && <><p className="doux">Vous pourrez ouvrir ce compte avec Google ou avec votre mot de passe.</p>{faute && <p style={{ color: 'var(--alerte)', fontWeight: 600 }}>{faute}</p>}<Bouton plein faire={() => faire(() => identite((s) => s.ajouterGoogle(), 180), 'Google est relié')}>Choisir mon compte Google</Bouton></>}
  </Feuille>;
  return <Page titre="Connexion et sécurité" retour="/compte" feuille={suite || (g && <Preuve geste={g} fermer={fermer} fait={prouve} />)}>
    {parti && <div className="bloc jaune" role="status"><p className="t3">Confirmez la nouvelle adresse</p><p className="petit" style={{ overflowWrap: 'anywhere' }}>Ouvrez le message envoyé à {parti}. Ensuite, déconnectez-vous et reconnectez-vous avec cette adresse.</p></div>}
    <div className="bloc"><p className="doux petit">Votre adresse e-mail</p><p className="t3" style={{ overflowWrap: 'anywhere' }}>{u?.email}</p></div>
    <div className="col" style={{ gap: 10 }}><Nav i="shield" titre="Mot de passe" sous="Le changer, ou en créer un" faire={() => setG('mdp')} /><Nav i="chat" titre="Changer d'adresse e-mail" sous="Un lien confirme la nouvelle" faire={() => setG('email')} /><Nav i="user" titre="Relier Google" sous="Pour entrer sans mot de passe" faire={() => setG('google')} /></div>
    <h2 className="t2">Appareils</h2><p className="doux">{autres ? `Votre compte est aussi ouvert ${autres > 1 ? `dans ${autres} autres endroits` : 'dans un autre endroit'}.` : 'Votre compte est ouvert seulement ici.'}</p>
    {autres > 0 && <Bouton plein genre="g" faire={async () => { await tenter(() => appeler('quitterAilleurs', { jeton: jetonActuel()! }), 'Déconnecté partout ailleurs'); }}>Déconnecter les autres appareils</Bouton>}
    {u && !['equipe', 'admin'].includes(u.role) && <Lien2 faire={() => aller('/donnees')} />}
  </Page>;
}
const Lien2 = ({ faire }: { faire: () => void }) => <button type="button" className="lien" style={{ alignSelf: 'flex-start', textDecoration: 'underline', minHeight: 44 }} onClick={faire}>Supprimer mon compte</button>;
export function Notifications() {
  const q = useLire('notifications'); const moi = useMoi(); const aller = useAller(); const [nouv, setN] = useState<Set<string>>(new Set());
  useEffect(() => { const x = q.d?.filter((n) => !n.lue).map((n) => n.id) ?? []; if (x.length) { setN((s) => new Set([...s, ...x])); void appeler('toutLire').catch(() => undefined); } }, [q.d]);
  const bloc = (t: string, l: NonNullable<typeof q.d>) => l.length > 0 && <><h2 className="t2">{t}</h2><div className="col" style={{ gap: 18 }}>{l.map((n) => <button key={n.id} type="button" className="rang" style={{ border: 0, background: 'none', padding: 0, textAlign: 'left', gap: 14 }} onClick={() => aller(n.lien)}><Vignette n={n.image || 'balance'} t={60} /><span className="pousse"><span className="t3" style={{ display: 'block' }}>{n.titre}</span><span className="doux petit couper">{n.texte}</span></span><span className="doux un" style={{ fontSize: 13, fontWeight: 600 }}>{quand(n.cree_le)}</span>{nouv.has(n.id) && <span aria-label="Nouveau" style={{ width: 10, height: 10, borderRadius: 5, background: 'var(--jaune)', flex: 'none' }} />}</button>)}</div></>;
  return <Page titre="Notifications" retour={accueilDe(moi?.utilisateur.role)} menu="moi"><Attente q={q}>{(l) => (l.length ? <>{bloc("Aujourd'hui", l.filter((n) => jourDe(new Date(n.cree_le)) === auj()))}{bloc('Avant', l.filter((n) => jourDe(new Date(n.cree_le)) !== auj()))}</> : <Vide image="balance" titre="Rien de nouveau" texte="Les passages, les poids à confirmer et les livraisons s'affichent ici." />)}</Attente></Page>;
}
export function Donnees() {
  const moi = useMoi(); const u = moi?.utilisateur; const aller = useAller(); const [f, setF] = useState(false); const regler = (e: { partage_photos?: boolean; messages_prix?: boolean }, m: string) => void tenter(() => appeler('reglerCompte', e), m); const client = u && !['equipe', 'admin'].includes(u.role);
  const supprimer = async (p: Personne, preuve: string) => {
    if ((await tenter(() => appeler('supprimerCompte', { preuve }))) === undefined) return;
    // l'adresse est aussi retirée du service de connexion ; si le réseau coupe là, on le dit et on propose de finir
    const reste = await identite((s) => s.supprimer()).then(() => false, () => true); if (reste) inscription.mettre({ refaire: p.email }); panier.vider(); await fermerSession(); await quitterIdentite();
    dire(reste ? 'Compte supprimé. Votre adresse reste à retirer : reconnectez-vous, puis « Ne pas créer de compte ».' : 'Compte supprimé', reste); aller.repartir('/connexion');
  };
  return <Page titre="Mes données" retour="/compte" feuille={f && <Preuve geste="supprimer" fermer={() => setF(false)} fait={supprimer} />}>
    <h1 className="t1">Vous décidez de ce que vous partagez</h1>{u && client && <div className="col" style={{ gap: 22 }}><Interrupteur titre="Photos des collectes" sous="Effacées après 90 jours" on={u.partage_photos} changer={(partage_photos) => regler({ partage_photos }, partage_photos ? 'Photos partagées' : 'Photos effacées')} /><Interrupteur titre="Messages sur les prix" sous="Quand un prix d'achat change" on={u.messages_prix} changer={(messages_prix) => regler({ messages_prix }, 'Choix enregistré')} /></div>}
    <div className="bloc"><p style={{ fontSize: 15, lineHeight: 1.45 }}>Votre repère et votre numéro sont visibles seulement par l'équipe qui vient chez vous, le temps du passage.</p></div><Nav i="shield" titre="Confidentialité" sous="Ce que Kilo garde, et pourquoi" vers="/confidentialite" /><Bouton plein genre="g" faire={() => tenter(async () => { const d = await appeler('mesDonnees'); await donnerFichier('mes-donnees-kilo.json', 'application/json', { texte: JSON.stringify(d, null, 2) }); })}>Recevoir une copie de mes données</Bouton>{client && <Bouton plein genre="r" faire={() => setF(true)}>Supprimer mon compte</Bouton>}
  </Page>;
}
const fr = (s: string) => s.replace(/ ([?!:»])/g, '\u00a0$1').replace(/« /g, '«\u00a0').replace(/(\d) (?=\d{3}|F|kg)/g, '$1\u00a0');
const Textes = ({ titre, retour, l }: { titre: string; retour: string; l: [string, string][] }) => <Page titre={titre} retour={retour}>{l.map(([a, b]) => <section key={a} className="col" style={{ gap: 6 }}><h2 className="t2">{fr(a)}</h2><p className="doux">{fr(b)}</p></section>)}</Page>;
export const Aide = () => <Textes titre="Aide" retour="/compte" l={AIDE} />;
export const Confidentialite = () => <Textes titre="Confidentialité" retour="/connexion" l={[...CONFIDENTIALITE, surPlace ? ['Où sont vos données', 'Sur ce téléphone, dans une base chiffrée. Rien ne part ailleurs tant que Kilo n\'est pas relié à son serveur. Si vous désinstallez l\'application, elles disparaissent.'] : ['Où sont vos données', 'Sur le serveur de Kilo. L\'échange avec votre téléphone est chiffré.']]} />;
