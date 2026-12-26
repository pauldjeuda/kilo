import { useIonViewWillEnter } from '@ionic/react';
import { useEffect, useRef, useState } from 'react';
import { ENTREPRISES, RAISONS } from './textes';
import { QUARTIERS } from '../../partage/catalogue';
import { lireTelephone, telephone } from '../../partage/calculs';
import { appeler, changerDeCompte, comptesOuverts, lireReglage, type CompteOuvert } from '../donnees/client';
import { entrer, inscription, quitterIdentite } from '../donnees/connexion';
import { useMoi } from '../donnees/crochets';
import { accueil, panier } from '../donnees/etats';
import { Annule, identite, LONGUEUR, verifierSaisie } from '../donnees/identite';
import { Bouton, Champ, Coche, Image, Liste, Page, tenter } from '../ui/composants';
import { Ic, Marque } from '../ui/icones';
import { dire } from '../ui/message';
import { accueilDe, Aller, useAller } from '../ui/navigation';

const VUES = [
  ['pet', 'Vos déchets ont un prix', 'Bouteilles, sachets, bidons, métal : on vient chez vous, on pèse et on vous paie.'],
  ['paillette', 'Votre matière première, livrée', 'Commandez au kilo, une fois ou chaque semaine. Vous payez à la réception.'],
  ['tri', 'Des poubelles nées du recyclage', "Pour la maison, l'école ou le bureau. Fabriquées avec du plastique collecté."],
];
export function Decouvrir() {
  const [i, setI] = useState(0); const aller = useAller(); const x = useRef(0); const [img, titre, texte] = VUES[i];
  const finir = () => { accueil.mettre({ vu: true }); aller.repartir('/connexion'); }; const suite = () => (i < 2 ? setI(i + 1) : finir());
  return <Page nu pied={<><div className="pousse rang" style={{ gap: 7 }} role="img" aria-label={`Étape ${i + 1} sur 3`}>{VUES.map((_, j) => <span key={j} style={{ width: j === i ? 28 : 9, height: 9, borderRadius: 5, background: j === i ? 'var(--noir)' : '#D4D4D0', transition: 'width .2s' }} />)}</div><Bouton auto faire={suite}>Continuer</Bouton></>}>
    <div onTouchStart={(e) => { x.current = e.touches[0].clientX; }} onTouchEnd={(e) => { const d = e.changedTouches[0].clientX - x.current; if (d < -60) suite(); else if (d > 60) setI(Math.max(0, i - 1)); }}>
      <div className="photo" style={{ height: '56vh', maxHeight: 470, marginTop: 'calc(-1 * var(--haut))', borderRadius: '0 0 44px 44px', position: 'relative' }}><img key={img} src={`/produits/${img}.webp`} alt="" className="surgit" style={{ height: '78%' }} /><button type="button" className="lien" style={{ position: 'absolute', right: 20, top: 'calc(14px + var(--haut))', color: 'var(--noir)', fontSize: 15, fontWeight: 700, minHeight: 44 }} onClick={finir}>Passer</button></div>
      <div className="col" style={{ padding: '30px 24px 20px' }}><h1 className="t1 g">{titre}</h1><p className="doux" style={{ fontSize: 16 }}>{texte}</p></div>
    </div>
  </Page>;
}

const Accord = ({ on, changer }: { on: boolean; changer: (v: boolean) => void }) => <Coche fin on={on} changer={changer}>J'accepte que mon adresse e-mail, mon numéro et mon quartier servent à organiser les collectes et les livraisons. <Aller vers="/confidentialite" style={{ fontWeight: 700, textDecoration: 'underline' }}>En savoir plus</Aller></Coche>;
const Lien = ({ children, faire }: { children: string; faire: () => unknown }) => <button type="button" className="lien" style={{ alignSelf: 'flex-start', color: 'var(--noir)', textDecoration: 'underline', minHeight: 44 }} onClick={() => void faire()}>{children}</button>;
/** Ouvre le compte, puis montre le bon écran. */
function useEntrer() { const aller = useAller(); return async (accord?: boolean) => { const r = await tenter(() => entrer(accord)); if (r) aller.repartir('vers' in r ? r.vers : r.utilisateur.nom ? accueilDe(r.utilisateur.role) : '/profil'); }; }
/** Fermer la fenêtre de Google ne montre aucune erreur. */
async function essayer(f: () => Promise<void>): Promise<string | null> { try { await f(); return null; } catch (e) { return e instanceof Annule ? '' : (e as Error).message; } }
const avecGoogle = () => essayer(() => identite((s) => s.google(), 180));

export function Connexion() {
  const aller = useAller(); const suivre = useEntrer(); const [e, setE] = useState(''); const [m, setM] = useState(''); const [faute, setF] = useState(''); const [ancien, setA] = useState(false); const [l, setL] = useState<CompteOuvert[]>([]);
  useIonViewWillEnter(() => { void lireReglage('ancien').then((x) => setA(!!x)); void comptesOuverts().then(setL); setM(''); });
  const google = async () => { const f = await avecGoogle(); if (f === null) await suivre(); else if (f) dire(f, true); };
  const envoyer = async () => { const f = verifierSaisie(e) || (m ? '' : 'Tapez votre mot de passe.') || await essayer(() => identite((s) => s.connecter(e.trim(), m))); setF(f ?? ''); if (f === null) await suivre(); };
  return <Page pied={<Bouton faire={envoyer}>Se connecter</Bouton>} piedLibre>
    <div className="rang" style={{ paddingTop: 22, gap: 11 }}><Marque t={44} /><span className="mot" style={{ fontSize: 38 }}>kilo</span></div>
    <h1 className="t1 g" style={{ paddingTop: 14 }}>Connectez-vous</h1>
    {ancien && <div className="bloc jaune"><p className="t3">Le numéro ne sert plus à se connecter</p><p className="petit">Choisissez Google ou une adresse e-mail. Vos ventes, vos commandes et vos adresses sont gardées.</p></div>}
    <Bouton plein genre="g" faire={google}>Continuer avec Google</Bouton><p className="ou">ou avec votre e-mail</p>
    <Champ nom="Adresse e-mail" type="email" v={e} changer={(v) => { setE(v); setF(''); }} max={200} />
    <Champ nom="Mot de passe" type="mdp" v={m} changer={(v) => { setM(v); setF(''); }} faute={faute} max={128} valider={envoyer} />
    {/incorrect/.test(faute) && <p className="doux petit">Si vous avez ouvert votre compte avec Google, utilisez le bouton Google.</p>}
    <div className="rang entre"><Lien faire={() => aller('/inscription')}>Créer un compte</Lien><Lien faire={() => aller('/mot-de-passe')}>Mot de passe oublié</Lien></div>
    {l.length > 0 && <><h2 className="t2">Déjà ouverts ici</h2><ListeComptes l={l} /></>}
  </Page>;
}
export const ROLES = { client: 'Vendre et acheter', entreprise: 'Entreprise', equipe: 'Équipe de collecte', petrole: 'Professionnel du pétrole', admin: 'Administration' };
export function ListeComptes({ l, ici }: { l: CompteOuvert[]; ici?: string }) {
  const aller = useAller();
  return <div className="col">{l.map((u) => <button key={u.id} type="button" className="choix" aria-checked={u.id === ici} role="radio" onClick={async () => { if (u.id !== ici) { panier.vider(); await quitterIdentite(); await changerDeCompte(u); } aller.repartir(accueilDe(u.role)); }}><span className="i"><Ic n={u.role === 'equipe' ? 'truck' : u.role === 'admin' ? 'chart' : u.role === 'petrole' ? 'shield' : 'user'} /></span><span className="pousse"><span className="t3" style={{ display: 'block' }}>{u.nom}</span><span className="doux petit couper" style={{ display: 'block' }}>{u.email || ROLES[u.role]}</span></span><span className="radio" /></button>)}</div>;
}
export function Inscription() {
  const aller = useAller(); const suivre = useEntrer(); const [e, setE] = useState(''); const [m, setM] = useState(''); const [ok, setOk] = useState(false); const [faute, setF] = useState({ e: '', m: '' });
  const envoyer = async () => {
    const x = verifierSaisie(e), y = verifierSaisie(e, m); if (x || y) return setF({ e: x, m: x ? '' : y }); if (!ok) return dire('Cochez la case pour continuer', true);
    const f = await essayer(() => identite((s) => s.inscrire(e.trim(), m))); if (f) return setF(/déjà un compte|adresse/.test(f) ? { e: f, m: '' } : { e: '', m: f }); inscription.mettre({ accord: e.trim().toLowerCase() }); aller.repartir('/confirmer-email');
  };
  const google = async () => { if (!ok) return dire('Cochez la case pour continuer', true); const f = await avecGoogle(); if (f === null) await suivre(true); else if (f) dire(f, true); };
  return <Page titre="" retour="/connexion" pied={<Bouton faire={envoyer}>Créer mon compte</Bouton>} piedLibre>
    <h1 className="t1 g">Créez votre compte</h1><p className="doux" style={{ fontSize: 16 }}>Nous envoyons un message à cette adresse pour vérifier qu'elle est à vous.</p>
    <Champ nom="Adresse e-mail" type="email" v={e} changer={(v) => { setE(v); setF({ e: '', m: '' }); }} faute={faute.e} max={200} />
    <Champ nom="Choisissez un mot de passe" type="nouveau" v={m} changer={(v) => { setM(v); setF({ e: '', m: '' }); }} aide={`${LONGUEUR} caractères au moins`} faute={faute.m} max={128} valider={envoyer} />
    <Accord on={ok} changer={setOk} /><p className="ou">ou</p><Bouton plein genre="g" faire={google}>Continuer avec Google</Bouton>
  </Page>;
}
export function ConfirmerEmail() {
  const aller = useAller(); const suivre = useEntrer(); const [email, setE] = useState(''); const [envoye, setN] = useState(Date.now()); const [t, setT] = useState(Date.now()); const vu = useRef(false);
  useEffect(() => { const x = window.setInterval(() => setT(Date.now()), 1000); return () => window.clearInterval(x); }, []);
  // au retour de la messagerie, on regarde tout seul si l'adresse est confirmée
  useEffect(() => {
    let vif = true; const voir = async () => { if (location.pathname !== '/confirmer-email' || document.visibilityState !== 'visible') return; const p = await identite((s) => s.actuelle()).catch(() => undefined); if (!vif || p === undefined || location.pathname !== '/confirmer-email') return; if (!p) return aller.repartir('/connexion'); setE(p.email); if (p.verifie && !vu.current) { vu.current = true; await suivre(); vu.current = false; } };
    void voir(); const f = () => void voir(); document.addEventListener('visibilitychange', f); return () => { vif = false; document.removeEventListener('visibilitychange', f); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aller]);
  const reste = Math.max(0, Math.ceil((envoye + 60_000 - t) / 1000));
  const confirmer = async () => { const p = await tenter(() => identite((s) => s.actuelle())); if (p === undefined) return; if (p && !p.verifie) return dire('Adresse pas encore confirmée. Ouvrez le message et appuyez sur le lien.', true); await suivre(); };
  // une adresse mal tapée et jamais confirmée ne reste pas enregistrée
  const changer = async () => { await identite(async (s) => { const p = await s.actuelle(); if (p && !p.verifie && p.neuve) await s.supprimer(); }).catch(() => undefined); await quitterIdentite(); inscription.vider(); aller.repartir('/inscription'); };
  return <Page titre="" retour={async () => { await quitterIdentite(); aller.repartir('/connexion'); }} pied={<Bouton faire={confirmer}>J'ai confirmé</Bouton>} piedLibre>
    <h1 className="t1 g">Confirmez votre e-mail</h1><p className="doux" style={{ fontSize: 16 }}>Nous avons envoyé un message à <b style={{ color: 'var(--noir)', overflowWrap: 'anywhere' }}>{email || 'votre adresse'}</b>. Ouvrez-le, appuyez sur le lien, puis revenez ici.</p>
    <div className="bloc"><p className="t3">Rien reçu ?</p><p className="petit doux">Regardez dans les messages indésirables. Le message peut prendre quelques minutes.</p></div>
    {reste > 0 ? <p className="doux" style={{ fontWeight: 600, minHeight: 44, display: 'flex', alignItems: 'center' }}>Nouvel envoi possible dans {reste} s</p> : <Lien faire={async () => { if ((await tenter(() => identite((s) => s.envoyerConfirmation()), 'Message envoyé')) !== undefined) { setN(Date.now()); setT(Date.now()); } }}>Renvoyer le message</Lien>}
    <Lien faire={changer}>Changer d'adresse</Lien>
  </Page>;
}
/** Première connexion avec Google : le compte n'est créé qu'avec l'accord de la personne. */
export function AccordPage() {
  const aller = useAller(); const suivre = useEntrer(); const [ok, setOk] = useState(false); const [email, setE] = useState('');
  useEffect(() => { void identite((s) => s.actuelle()).then((p) => { if (p) setE(p.email); else aller.remplacerDepuis('/accord', '/connexion'); }, () => undefined); }, [aller]);
  const refuser = async () => { await identite(async (s) => { const p = await s.actuelle(); if (p && (p.neuve || inscription.lire().refaire === p.email)) await s.supprimer(); }).catch(() => undefined); await quitterIdentite(); inscription.vider(); aller.repartir('/connexion'); };
  return <Page titre="" retour={refuser} pied={<Bouton faire={() => (ok ? suivre(true) : dire('Cochez la case pour continuer', true))}>Créer mon compte</Bouton>} piedLibre>
    <h1 className="t1 g">Première visite</h1><p className="doux" style={{ fontSize: 16 }}>Aucun compte Kilo ici avec <b style={{ color: 'var(--noir)', overflowWrap: 'anywhere' }}>{email || 'cette adresse'}</b>. Voulez-vous le créer ?</p>
    <Accord on={ok} changer={setOk} /><Lien faire={refuser}>Ne pas créer de compte</Lien>
  </Page>;
}
export function MotDePasseOublie() {
  const aller = useAller(); const [e, setE] = useState(''); const [faute, setF] = useState(''); const [parti, setP] = useState(false);
  const envoyer = async () => { const f = verifierSaisie(e) || await essayer(() => identite((s) => s.oubli(e.trim()))); setF(f ?? ''); if (f === null) setP(true); };
  if (parti) return <Page titre="" retour="/connexion" pied={<Bouton faire={() => aller.repartir('/connexion')}>Se connecter</Bouton>} piedLibre><h1 className="t1 g">Regardez vos e-mails</h1><p className="doux" style={{ fontSize: 16 }}>Si un compte existe avec <b style={{ color: 'var(--noir)', overflowWrap: 'anywhere' }}>{e.trim()}</b>, un message vient de partir. Il contient un lien pour choisir un nouveau mot de passe.</p><p className="doux petit">Rien reçu ? Regardez dans les messages indésirables.</p><Lien faire={() => setP(false)}>Essayer une autre adresse</Lien></Page>;
  return <Page titre="" retour="/connexion" pied={<Bouton faire={envoyer}>Recevoir le lien</Bouton>} piedLibre><h1 className="t1 g">Mot de passe oublié</h1><p className="doux" style={{ fontSize: 16 }}>Tapez l'adresse de votre compte. Vous recevrez un lien pour en choisir un nouveau.</p><Champ nom="Adresse e-mail" type="email" v={e} changer={(v) => { setE(v); setF(''); }} faute={faute} max={200} valider={envoyer} /></Page>;
}

type Quoi = 'client' | 'entreprise' | 'petrole';
export function Profil() {
  const aller = useAller(); const moi = useMoi()?.utilisateur; const change = !!moi?.nom; const [choisi, setP] = useState<Quoi | null>(null); const p = choisi ?? (moi && ['entreprise', 'petrole'].includes(moi.role) ? moi.role as Quoi : 'client');
  return <Page titre={change ? 'Changer de profil' : undefined} retour={change ? '/compte' : undefined} pied={<Bouton faire={() => aller(`/informations/${p}`)}>Continuer</Bouton>} piedLibre>
    <h1 className="t1 g" style={{ paddingTop: 22 }}>Vous venez pour quoi ?</h1><p className="doux" style={{ fontSize: 16 }}>Vous pourrez changer plus tard.</p>
    <div className="col" role="radiogroup" aria-label="Profil">{RAISONS.map(([k, i, a, b]) => <button key={k} type="button" role="radio" aria-checked={p === k} onClick={() => setP(k)} style={{ textAlign: 'left', border: `2px solid ${p === k ? 'var(--noir)' : 'transparent'}`, borderRadius: 28, background: 'var(--fond)', padding: '6px 18px 6px 8px', display: 'flex', alignItems: 'center', gap: 12 }}><Image n={i} t={106} /><span><span className="t2" style={{ display: 'block' }}>{a}</span><span className="doux petit">{b}</span></span></button>)}</div>
  </Page>;
}
export function Informations({ quoi }: { quoi: Quoi }) {
  const moi = useMoi(); const aller = useAller(); const [f, setF] = useState({ nom: '', telephone: '', quartier: '', o: '', rccm: '', niu: '', majeur: false }); const pret = useRef(false); const u = moi?.utilisateur;
  useEffect(() => { if (moi && !pret.current) { pret.current = true; setF((x) => ({ ...x, nom: moi.utilisateur.nom, telephone: moi.utilisateur.telephone ? lireTelephone(moi.utilisateur.telephone) : '', quartier: moi.utilisateur.quartier, o: moi.organisation?.nom ?? '', rccm: moi.organisation?.rccm ?? '', niu: moi.organisation?.niu ?? '', majeur: !!moi.utilisateur.nom })); } }, [moi]);
  const m = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const [faute, setFaute] = useState('');
  const envoyer = async () => {
    const n = telephone(f.telephone); if (!n) return setFaute('Tapez un numéro camerounais à 9 chiffres.');
    const r = await tenter(() => appeler('completerProfil', { nom: f.nom, telephone: n, quartier: f.quartier, profil: quoi, majeur: f.majeur as true, organisation: quoi === 'client' ? undefined : { nom: f.o, rccm: f.rccm, niu: f.niu } }));
    if (r) aller.repartir(quoi === 'petrole' ? '/permis' : '/accueil');
  };
  return <Page titre="Vos informations" retour={u?.nom ? '/compte' : '/profil'} pied={<Bouton faire={envoyer}>{u?.nom ? 'Enregistrer' : 'Commencer'}</Bouton>}>
    <Champ nom="Votre nom" v={f.nom} changer={m('nom')} aide="Prénom et nom" max={60} /><Champ nom="Téléphone" type="tel" v={f.telephone} changer={(v) => { m('telephone')(v); setFaute(''); }} aide="6 55 01 23 45" faute={faute} max={20} /><Liste nom="Votre quartier à Douala" v={f.quartier} options={QUARTIERS} changer={m('quartier')} />
    {quoi !== 'client' && <><hr className="trait" /><Champ nom="Nom de l'entreprise" v={f.o} changer={m('o')} max={80} /><Champ nom="Numéro RCCM" v={f.rccm} changer={m('rccm')} aide="RC/DLA/2026/B/0000" max={40} /><Champ nom="Numéro de contribuable (NIU)" v={f.niu} changer={m('niu')} max={40} /><p className="doux petit">{ENTREPRISES[quoi]}</p></>}
    {u?.nom && <Bouton plein genre="g" vers="/profil">Changer de profil</Bouton>}
    <Coche on={f.majeur} changer={(v) => setF((x) => ({ ...x, majeur: v }))}>J'ai 18 ans ou plus</Coche>
  </Page>;
}
