import { Capacitor, SystemBars, SystemBarsStyle } from '@capacitor/core';
import { IonPage, useIonViewWillEnter } from '@ionic/react';
import { useId, useState, type ChangeEvent, type ReactNode } from 'react';
import { useLocation } from 'react-router';
import type { Matiere, Produit, Role } from '../../partage/modele';
import { appeler } from '../donnees/client';
import { useMoi } from '../donnees/crochets';
import { panier } from '../donnees/etats';
import { preparerFichier, type Fichier } from '../donnees/fichiers';
import { Ic, type NomIcone } from './icones';
import { francs, kilos } from './formats';
import { dire } from './message';
import { Aller, useAller, useFenetre } from './navigation';

export const image = (n: string) => `/produits/${n}.webp`;
export const Image = ({ n, t, className }: { n: string; t?: number; className?: string }) => <img src={image(n)} alt="" width={t} height={t} className={className} draggable={false} style={t ? { objectFit: 'contain' } : undefined} />;

/** Lance une action, montre le refus s'il y en a un. Renvoie `undefined` en cas d'échec. */
export async function tenter<T>(f: () => Promise<T>, reussite?: string): Promise<T | undefined> { try { const r = await f(); if (reussite) dire(reussite); return r === undefined ? (null as T) : r; } catch (e) { dire((e as Error).message, true); return undefined; } }

// ---------- boutons
type B = { children: ReactNode; vers?: string; faire?: () => unknown; genre?: 'k' | 'g' | 'y' | 'w' | 'r'; icone?: NomIcone; auto?: boolean; plein?: boolean; bloque?: boolean };
/** Un second appui est ignoré tant que le premier n'est pas fini. */
export function Bouton({ children, vers, faire, genre = 'k', icone, auto, plein, bloque }: B) {
  const aller = useAller(); const [occupe, setOccupe] = useState(false);
  const clic = async () => { if (occupe) return; if (vers) return aller(vers); setOccupe(true); try { await faire?.(); } finally { setOccupe(false); } };
  return <button type="button" className={`btn ${genre}${auto ? ' auto' : ''}${plein ? ' plein' : ''}`} onClick={clic} disabled={bloque} aria-busy={occupe}>{occupe ? <span className="toupie" /> : icone && <Ic n={icone} t={20} />}{children}</button>;
}
export function Rond({ n, nom, vers, faire, genre = '', plein, bloque, vu }: { n: NomIcone; nom: string; vers?: string; faire?: () => unknown; genre?: '' | 'f' | 'b' | 'n' | 'f xl' | 'n xl'; plein?: boolean; bloque?: boolean; vu?: boolean }) {
  const aller = useAller(); return <button type="button" className={`rond ${genre}`} aria-label={nom} disabled={bloque} onClick={() => (vers ? aller(vers) : faire?.())}><Ic n={n} t={genre.includes('xl') ? 26 : 22} plein={plein} />{vu && <span className="vu" />}</button>;
}
export const Appeler = ({ tel, ecrire }: { tel: string; ecrire?: boolean }) => <>{ecrire && <a className="rond f" aria-label="Écrire" href={`sms:${tel}`}><Ic n="chat" /></a>}<a className="rond n" aria-label="Appeler" href={`tel:${tel}`}><Ic n="call" /></a></>;

// ---------- écran
const MENUS: Record<'c' | 't' | 'p' | 'a', [NomIcone, string, string][]> = {
  c: [['home', 'Accueil', '/accueil'], ['search', 'Explorer', '/explorer'], ['scale', 'Vendre', '/vendre'], ['bag', 'Panier', '/panier'], ['user', 'Compte', '/compte']],
  t: [['truck', 'Tournée', '/tournee'], ['scale', 'Pesée', '/pesees'], ['bag', 'Livraisons', '/livraisons'], ['user', 'Compte', '/compte']],
  p: [['home', 'Lots', '/lots'], ['plus', 'Céder', '/ceder'], ['doc', 'Manifestes', '/manifestes'], ['shield', 'Permis', '/permis']],
  a: [['chart', 'Activité', '/admin/activite'], ['shield', 'Permis', '/admin/permis'], ['gear', 'Prix', '/admin/prix'], ['user', 'Compte', '/compte']],
};
const menuDe = (r?: Role) => (r === 'equipe' ? 't' : r === 'admin' ? 'a' : 'c');
function Menu({ quel }: { quel: 'p' | 'moi' }) {
  const moi = useMoi(); const { pathname } = useLocation(); const n = panier.utiliser().articles.length; const q = quel === 'moi' ? menuDe(moi?.utilisateur.role) : quel;
  return <nav className="menu" aria-label="Menu">{MENUS[q].map(([i, t, v]) => { const ici = pathname === v || (v !== '/' && pathname.startsWith(`${v}/`)); return <Aller key={v} vers={v} menu className={ici ? 'ici' : ''} aria-current={ici ? 'page' : undefined}><Ic n={i} t={23} e={ici ? 2.3 : 1.8} plein={ici && ['home', 'bag', 'user'].includes(i)} />{t}{v === '/panier' && n > 0 && <span className="point">{n}</span>}</Aller>; })}</nav>;
}
type P = { titre?: string; retour?: string | (() => void); droite?: ReactNode; pied?: ReactNode; piedLibre?: boolean; menu?: 'p' | 'moi'; fond?: string; nu?: boolean; entete?: ReactNode; feuille?: ReactNode; children: ReactNode };
export function Page({ titre, retour, droite, pied, piedLibre, menu, fond, nu, entete, feuille, children }: P) {
  const aller = useAller();
  // l'heure et la batterie restent lisibles : blanches sur les écrans noirs, noires ailleurs
  useIonViewWillEnter(() => { if (Capacitor.isNativePlatform()) void SystemBars.setStyle({ style: fond === 'var(--noir)' ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => undefined); }, [fond]);
  return (
    <IonPage className="kilo" style={fond ? { background: fond } : undefined}>
      <div className="haut" />
      {entete ?? (titre !== undefined && <header className="barre">{retour && <Rond n="back" nom="Retour" faire={() => (typeof retour === 'string' ? aller.retour(retour) : retour())} />}<h1>{titre}</h1>{droite}</header>)}
      <main className={`corps${nu ? ' nu' : ''}`}>{children}</main>
      {pied && <footer className={`pied${piedLibre ? ' libre' : ''}${menu ? ' avecmenu' : ''}`}>{pied}</footer>}
      {menu && <Menu quel={menu} />}
      {feuille}
    </IonPage>
  );
}
export function Feuille({ titre, fermer, children }: { titre: string; fermer: () => void; children: ReactNode }) {
  useFenetre(fermer); const i = useId();
  return <div className="voile" onClick={(e) => { if (e.target === e.currentTarget) fermer(); }}><section className="feuille" role="dialog" aria-modal="true" aria-labelledby={i}><h2 className="t2" id={i}>{titre}</h2>{children}</section></div>;
}
/** Chargement, erreur ou contenu : jamais un écran blanc. */
export function Attente<T>({ q, children }: { q: { d?: T; erreur?: string; relire: () => void }; children: (d: T) => ReactNode }) {
  if (q.d !== undefined) return <>{children(q.d)}</>;
  if (q.erreur) return <Vide image="balance" titre="Impossible d'ouvrir cette page" texte={q.erreur}><Bouton auto faire={q.relire}>Réessayer</Bouton></Vide>;
  return <div className="col" role="status" aria-label="Chargement"><div className="attend" style={{ height: 150 }} />{[1, 2, 3].map((i) => <div key={i} className="attend" style={{ height: 74 }} />)}</div>;
}
export const Vide = ({ image: i, titre, texte, children }: { image: string; titre: string; texte: string; children?: ReactNode }) => <div className="col centre" style={{ flex: 1, minHeight: 340, alignItems: 'center', justifyContent: 'center', padding: '0 16px' }}><Image n={i} t={200} /><h2 className="t1" style={{ fontSize: 24 }}>{titre}</h2><p className="doux">{texte}</p>{children && <div style={{ paddingTop: 8 }}>{children}</div>}</div>;

// ---------- éléments
export const Titre = ({ children, plus, vers, faire }: { children: ReactNode; plus?: string; vers?: string; faire?: () => void }) => <div className="rang entre"><h2 className="t2">{children}</h2>{plus && (vers ? <Aller className="lien" vers={vers}>{plus}</Aller> : <button type="button" className="lien" onClick={faire}>{plus}</button>)}</div>;
export function Puces<V extends string>({ options, valeur, choisir, pli }: { options: (V | { v: V; t: string })[]; valeur: V; choisir: (v: V) => void; pli?: boolean }) { return <div className={`puces${pli ? ' pli' : ''}`}>{options.map((o) => { const v = typeof o === 'string' ? o : o.v; return <button type="button" key={v} className="puce" aria-pressed={v === valeur} onClick={() => choisir(v)}>{typeof o === 'string' ? o : o.t}</button>; })}</div>; }
export function Pas({ v, min = 1, max, unite, changer }: { v: number; min?: number; max: number; unite?: string; changer: (v: number) => void }) {
  const [saisi, setSaisi] = useState<string | null>(null); const mettre = (x: number) => changer(Math.max(min, Math.min(max, x)));
  return <div className="pas"><button type="button" aria-label="Moins" disabled={v <= min} onClick={() => mettre(v - 1)}><Ic n="minus" t={18} /></button><label><input aria-label="Quantité" inputMode="numeric" className={unite ? '' : 'seul'} value={saisi ?? String(v)} style={{ width: `${Math.max(2, String(saisi ?? v).length) + 0.4}ch` }} onFocus={(e) => { setSaisi(String(v)); e.target.select(); }} onChange={(e) => setSaisi(e.target.value.replace(/\D/g, '').slice(0, 5))} onBlur={() => { if (saisi) mettre(Number(saisi)); setSaisi(null); }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />{unite}</label><button type="button" aria-label="Plus" disabled={v >= max} onClick={() => mettre(v + 1)}><Ic n="plus" t={18} /></button></div>;
}
export const Ligne = ({ a, b, total }: { a: string; b: ReactNode; total?: boolean }) => <div className={`ligne${total ? ' total' : ''}`}><span className="a">{a}</span><span className="b">{b}</span></div>;
export const Vignette = ({ n, t = 72 }: { n: string; t?: number }) => <span className="vign" style={{ width: t, height: t, borderRadius: t > 80 ? 22 : 18 }}><Image n={n} /></span>;
export function Article({ n, titre, sous, droite, vers, t }: { n: string; titre: string; sous?: ReactNode; droite?: ReactNode; vers?: string; t?: number }) { const c = <><Vignette n={n} t={t} /><span className="pousse"><span className="t3" style={{ display: 'block' }}>{titre}</span>{sous && <span className="doux petit" style={{ display: 'block' }}>{sous}</span>}</span>{typeof droite === 'string' ? <span className="t3 fort un">{droite}</span> : droite}</>; return vers ? <Aller vers={vers} className="rang" style={{ gap: 14 }}>{c}</Aller> : <div className="rang" style={{ gap: 14 }}>{c}</div>; }
export const Tag = ({ children, y }: { children: ReactNode; y?: boolean }) => <span className={`tag${y ? ' y' : ''}`}>{children}</span>;
export function Nav({ i, titre, sous, vers, faire }: { i: NomIcone; titre: string; sous: string; vers?: string; faire?: () => void }) { const aller = useAller(); return <button type="button" className="nav" onClick={() => (vers ? aller(vers) : faire?.())}><span className="i"><Ic n={i} /></span><span className="pousse"><span className="t3" style={{ display: 'block' }}>{titre}</span><span className="doux petit couper" style={{ display: 'block' }}>{sous}</span></span><Ic n="right" t={20} /></button>; }
export const Choix = ({ i, titre, sous, on, choisir, bloque }: { i: NomIcone; titre: string; sous?: string; on: boolean; choisir: () => void; bloque?: boolean }) => <button type="button" role="radio" aria-checked={on} className="choix" onClick={choisir} disabled={bloque}><span className="i"><Ic n={i} /></span><span className="pousse"><span className="t3" style={{ display: 'block' }}>{titre}</span>{sous && <span className="doux petit" style={{ display: 'block' }}>{sous}</span>}</span><span className="radio" /></button>;
type C = { nom: string; v: string; changer: (v: string) => void; aide?: string; icone?: NomIcone; type?: 'text' | 'email' | 'mdp' | 'nouveau' | 'tel' | 'date' | 'number' | 'numeric' | 'decimal'; faute?: string; max?: number; min?: string; long?: boolean; valider?: () => unknown };
export function Champ({ nom, v, changer, aide, icone, type = 'text', faute, max = 120, min, long, valider }: C) {
  const [clair, setClair] = useState(false); const secret = type === 'mdp' || type === 'nouveau'; const mail = type === 'email';
  const nb = type === 'numeric' || type === 'decimal'; const c = { value: v, placeholder: aide, maxLength: max, 'aria-invalid': !!faute, onChange: (e: { target: { value: string } }) => changer(e.target.value) };
  return <label className="champ">{nom}<span className="c">{long ? <textarea {...c} /> : <input {...c} aria-label={secret ? nom : undefined} min={min} type={secret ? (clair ? 'text' : 'password') : nb ? 'text' : type} inputMode={nb ? type : undefined} autoComplete={mail ? 'username' : type === 'mdp' ? 'current-password' : type === 'nouveau' ? 'new-password' : type === 'tel' ? 'tel' : 'off'} autoCapitalize={mail || secret ? 'none' : undefined} autoCorrect={mail || secret ? 'off' : undefined} spellCheck={mail || secret ? false : undefined} enterKeyHint={valider ? 'go' : undefined} onKeyDown={valider ? (e) => { if (e.key === 'Enter') { e.currentTarget.blur(); void valider(); } } : undefined} className={icone ? 'avec' : secret ? 'avecmot' : ''} />}{secret && <button type="button" className="voir" aria-label={clair ? 'Cacher le mot de passe' : 'Voir le mot de passe'} onClick={() => setClair(!clair)}>{clair ? 'Cacher' : 'Voir'}</button>}{icone && <Ic n={icone} />}</span>{faute && <span className="faute">{faute}</span>}</label>;
}
export const Liste = ({ nom, v, options, changer, icone = 'pin' }: { nom: string; v: string; options: string[]; changer: (v: string) => void; icone?: NomIcone }) => <label className="champ">{nom}<span className="c"><select className="avec" value={v} onChange={(e) => changer(e.target.value)}><option value="" disabled>Choisir</option>{options.map((o) => <option key={o}>{o}</option>)}</select><Ic n={icone} /></span></label>;
export const Coche = ({ children, on, changer, fin }: { children: ReactNode; on: boolean; changer: (v: boolean) => void; fin?: boolean }) => <label className={`coche${fin ? ' fin' : ''}`}><input type="checkbox" checked={on} onChange={(e) => changer(e.target.checked)} /><span>{children}</span></label>;
export const Interrupteur = ({ titre, sous, on, changer }: { titre: string; sous: string; on: boolean; changer: (v: boolean) => void }) => <div className="rang" style={{ gap: 16 }}><div className="pousse"><p className="t3">{titre}</p><p className="doux petit">{sous}</p></div><button type="button" role="switch" aria-checked={on} aria-label={titre} className="inter" onClick={() => changer(!on)}><span><i /></span></button></div>;
/** Deux portes : l'appareil photo, et les fichiers du téléphone. Android n'ouvre l'appareil photo que si on le demande exprès. */
export function Photo({ nom, v, changer, pdf }: { nom: string; v?: Fichier; changer: (f?: Fichier) => void; pdf?: boolean }) {
  const [occupe, setO] = useState(false); const lire = async (e: ChangeEvent<HTMLInputElement>) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setO(true); const r = await tenter(() => preparerFichier(f)); setO(false); if (r) changer(r); };
  const photo = <input type="file" accept="image/*" capture="environment" aria-label={pdf ? 'Prendre une photo' : nom} onChange={lire} />, fichier = <input type="file" accept={pdf ? 'image/*,application/pdf' : 'image/*'} aria-label={pdf ? nom : 'Choisir dans le téléphone'} onChange={lire} />;
  return <div className="rang"><label className="photobtn">{occupe ? <span className="toupie" /> : v?.type.startsWith('image/') ? <img src={`data:${v.type};base64,${v.donnees}`} alt="" /> : <Ic n={pdf ? 'doc' : 'cam'} />}<span className="couper">{v ? (v.type.startsWith('image/') ? 'Photo ajoutée' : v.nom) : nom}</span>{pdf ? fichier : photo}</label>{v ? <Rond n="trash" nom="Retirer le fichier" genre="f" faire={() => changer(undefined)} /> : <label className="rond f photobtn autre"><Ic n={pdf ? 'cam' : 'galerie'} />{pdf ? photo : fichier}</label>}</div>;
}
export const Etapes = ({ l, n }: { l: [string, string][]; n: number }) => <ol className="etapes">{l.map(([a, b], i) => <li key={a} className={i < n ? 'fait' : i === n ? 'ici' : 'apres'} aria-current={i === n ? 'step' : undefined}><div className="m"><span>{i < n && <Ic n="check" t={15} e={2.8} />}</span>{i < l.length - 1 && <i />}</div><div className="x"><p className="t3">{a}</p>{b && <p className="doux petit">{b}</p>}</div></li>)}</ol>;
export const Total = ({ nom, v }: { nom: string; v: string }) => <div style={{ flex: 'none', minWidth: 104 }}><p className="doux" style={{ fontSize: 13 }}>{nom}</p><p className="prix">{v}</p></div>;
export const Infos = ({ l }: { l: [string, string][] }) => <div style={{ display: 'grid', gridTemplateColumns: `repeat(${l.length}, minmax(0, 1fr))`, gap: 10 }}>{l.map(([a, b]) => <div key={a} style={{ background: 'var(--fond)', borderRadius: 18, padding: '12px clamp(9px, 3vw, 14px)' }}><p className="doux" style={{ fontSize: 13 }}>{a}</p><p className="t3" style={{ fontSize: 15 }}>{b}</p></div>)}</div>;
export const Etoiles = ({ n, t = 15 }: { n: number; t?: number }) => <span className="rang" style={{ gap: 5 }}><Ic n="star" t={t} e={1} plein /><b style={{ fontSize: 14 }}>{n.toLocaleString('fr-FR')}</b></span>;

// ---------- cartes du catalogue
export function Coeur({ id: x, grand }: { id: string; grand?: boolean }) {
  const moi = useMoi(); const on = !!moi?.favoris.includes(x); const f = () => void tenter(() => appeler('basculerFavori', { produit: x }), on ? 'Retiré des favoris' : 'Ajouté aux favoris');
  return grand ? <button type="button" className={`rond ${on ? 'n' : 'b'}`} aria-pressed={on} aria-label="Favori" onClick={f}><Ic n="heart" plein={on} /></button> : <button type="button" className="coeur" aria-pressed={on} aria-label="Favori" onClick={f}><span><Ic n="heart" t={16} plein={on} /></span></button>;
}
export const CarteMatiere = ({ m }: { m: Matiere }) => <article className="tuile"><Aller vers={`/article/${m.id}`} className="tuile"><span className="photo"><Image n={m.image} /></span><b>{m.nom}</b><span className="s">{m.stock_g >= 1000 ? `${kilos(Math.floor(m.stock_g / 1000) * 1000)} en stock` : 'Bientôt disponible'}</span><span className="p">{francs(m.vente)} <small>/ kg</small></span></Aller><Coeur id={m.id} /></article>;
export const CarteProduit = ({ p }: { p: Produit }) => <article className="tuile"><Aller vers={`/article/${p.id}`} className="tuile"><span className="photo"><Image n={p.image} /></span><b>{p.nom}</b><span className="s">{kilos(p.plastique_g)} de plastique recyclé</span><span className="p">{francs(p.prix)}</span></Aller><Coeur id={p.id} /></article>;
