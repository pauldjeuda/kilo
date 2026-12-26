import { useEffect, useRef, useState } from 'react';
import { ENTREPRISES, RAISONS } from './textes';
import { QUARTIERS } from '../../partage/catalogue';
import { lireTelephone, telephone } from '../../partage/calculs';
import { appeler, ouvrirSession, surPlace } from '../donnees/client';
import { useMoi } from '../donnees/crochets';
import { accueil, connexion } from '../donnees/etats';
import { Bouton, Champ, Coche, Image, Liste, Page, tenter } from '../ui/composants';
import { Marque } from '../ui/icones';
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

export function Connexion() {
  const aller = useAller(); const [t, setT] = useState(''); const [ok, setOk] = useState(false); const [faute, setF] = useState('');
  const envoyer = async () => {
    const n = telephone(t); if (!n) return setF('Tapez un numéro camerounais à 9 chiffres.'); if (!ok) return dire('Cochez la case pour continuer', true);
    const r = await tenter(() => appeler('demanderCode', { telephone: n, consentement: true })); if (r) { connexion.mettre({ telephone: n, code: r.code, envoye: Date.now() }); aller('/code'); }
  };
  return <Page pied={<Bouton faire={envoyer}>Recevoir le code</Bouton>} piedLibre>
    <div className="rang" style={{ paddingTop: 22, gap: 11 }}><Marque t={44} /><span className="mot" style={{ fontSize: 38 }}>kilo</span></div>
    <h1 className="t1 g" style={{ paddingTop: 22 }}>Entrez votre numéro</h1>
    <p className="doux" style={{ fontSize: 16 }}>{surPlace ? 'Il sert à ouvrir votre compte sur ce téléphone.' : 'Nous vous envoyons un code par SMS.'}</p>
    <Champ nom="Téléphone" type="tel" v={t} changer={(v) => { setT(v); setF(''); }} aide="6 55 01 23 45" faute={faute} max={20} />
    <Coche fin on={ok} changer={setOk}>J'accepte que mon numéro et mon quartier servent à organiser les collectes et les livraisons. <Aller vers="/confidentialite" style={{ fontWeight: 700, textDecoration: 'underline' }}>En savoir plus</Aller></Coche>
  </Page>;
}

export function Code() {
  const aller = useAller(); const c = connexion.utiliser(); const [v, setV] = useState(''); const [m, setM] = useState(Date.now()); const champ = useRef<HTMLInputElement>(null);
  useEffect(() => { const t = window.setInterval(() => setM(Date.now()), 1000); return () => window.clearInterval(t); }, []);
  useEffect(() => { if (!connexion.lire().telephone) aller.repartir('/connexion'); }, [aller]);
  const reste = Math.min(59, Math.max(0, Math.ceil((c.envoye + 60_000 - m) / 1000)));
  const verifier = async (code: string) => {
    if (code.length < 4) return; const r = await tenter(() => appeler('verifierCode', { telephone: c.telephone, code })); if (!r) return;
    if ('refus' in r) { dire(r.refus!, true); setV(''); champ.current?.focus(); return; }
    await ouvrirSession(r.jeton!); aller.repartir(r.nouveau ? '/profil' : accueilDe(r.utilisateur!.role)); connexion.vider();
  };
  const renvoyer = async () => { const r = await tenter(() => appeler('demanderCode', { telephone: c.telephone, consentement: true }), surPlace ? undefined : 'Code envoyé'); if (r) { setV(''); connexion.mettre({ code: r.code, envoye: Date.now() }); } };
  return <Page titre="" retour="/connexion" pied={<Bouton faire={() => verifier(v)} bloque={v.length < 4}>Vérifier</Bouton>} piedLibre>
    <h1 className="t1 g">Tapez le code reçu</h1><p className="doux" style={{ fontSize: 16 }}>{c.code ? 'Pour le' : 'Envoyé au'} {lireTelephone(c.telephone)}</p>
    <div className="code4">{[0, 1, 2, 3].map((i) => <span key={i} className={i === Math.min(3, v.length) ? 'ici' : ''}>{v[i]}</span>)}<input ref={champ} autoFocus aria-label="Code à 4 chiffres" inputMode="numeric" autoComplete="one-time-code" maxLength={4} value={v} onChange={(e) => { const x = e.target.value.replace(/\D/g, '').slice(0, 4); setV(x); if (x.length === 4) void verifier(x); }} /></div>
    {c.code && <div className="bloc jaune" role="status"><p className="t3">Votre code : {c.code}</p><p className="petit">Kilo n'est pas encore relié à l'envoi de SMS. Le code s'affiche donc ici.</p></div>}
    {reste > 0 ? <p className="doux" style={{ fontWeight: 600 }}>Nouveau code dans 0:{String(reste).padStart(2, '0')}</p> : <button type="button" className="lien" style={{ alignSelf: 'flex-start', color: 'var(--noir)', textDecoration: 'underline' }} onClick={renvoyer}>Renvoyer le code</button>}
  </Page>;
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
  const moi = useMoi(); const aller = useAller(); const [f, setF] = useState({ nom: '', quartier: '', o: '', rccm: '', niu: '', majeur: false }); const pret = useRef(false); const u = moi?.utilisateur;
  useEffect(() => { if (moi && !pret.current) { pret.current = true; setF((x) => ({ ...x, nom: moi.utilisateur.nom, quartier: moi.utilisateur.quartier, o: moi.organisation?.nom ?? '', rccm: moi.organisation?.rccm ?? '', niu: moi.organisation?.niu ?? '', majeur: !!moi.utilisateur.nom })); } }, [moi]);
  const m = (k: keyof typeof f) => (v: string) => setF((x) => ({ ...x, [k]: v }));
  const envoyer = async () => {
    const r = await tenter(() => appeler('completerProfil', { nom: f.nom, quartier: f.quartier, profil: quoi, majeur: f.majeur as true, organisation: quoi === 'client' ? undefined : { nom: f.o, rccm: f.rccm, niu: f.niu } }));
    if (r) aller.repartir(quoi === 'petrole' ? '/permis' : '/accueil');
  };
  return <Page titre="Vos informations" retour={u?.nom ? '/compte' : '/profil'} pied={<Bouton faire={envoyer}>{u?.nom ? 'Enregistrer' : 'Commencer'}</Bouton>}>
    <Champ nom="Votre nom" v={f.nom} changer={m('nom')} aide="Prénom et nom" max={60} /><Liste nom="Votre quartier à Douala" v={f.quartier} options={QUARTIERS} changer={m('quartier')} />
    {quoi !== 'client' && <><hr className="trait" /><Champ nom="Nom de l'entreprise" v={f.o} changer={m('o')} max={80} /><Champ nom="Numéro RCCM" v={f.rccm} changer={m('rccm')} aide="RC/DLA/2026/B/0000" max={40} /><Champ nom="Numéro de contribuable (NIU)" v={f.niu} changer={m('niu')} max={40} /><p className="doux petit">{ENTREPRISES[quoi]}</p></>}
    {u?.nom && <Bouton plein genre="g" vers="/profil">Changer de profil</Bouton>}
    <Coche on={f.majeur} changer={(v) => setF((x) => ({ ...x, majeur: v }))}>J'ai 18 ans ou plus</Coche>
  </Page>;
}
