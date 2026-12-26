import { useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Matiere, Produit } from '../../partage/modele';
import { fraisLivraison, montantMatiere } from '../../partage/calculs';
import { useLire, useMoi } from '../donnees/crochets';
import { ajouterAuPanier, panier, recherches, type ArticlePanier } from '../donnees/etats';
import { Article, Attente, Bouton, CarteMatiere, CarteProduit, Coeur, Etoiles, Feuille, Image, Infos, Ligne, Page, Pas, Puces, Rond, Titre, Total, Vide, Vignette } from '../ui/composants';
import { francs, jourLong, kilos } from '../ui/formats';
import { Ic, Marque } from '../ui/icones';
import { dire } from '../ui/message';
import { Aller, useAller } from '../ui/navigation';
import { jourDe } from '../../partage/calculs';

export function Accueil() {
  const moi = useMoi(); const c = useLire('catalogue'); const q = moi?.utilisateur.quartier;
  const cate = (n: string, t: string, v: string) => <Aller vers={v} className="cate"><span className="photo rond74"><Image n={n} /></span>{t}</Aller>;
  return <Page menu="moi" entete={<header className="barre" style={{ padding: '14px 20px 6px', gap: 12 }}><Marque /><div className="pousse"><p className="doux" style={{ fontSize: 13 }}>Livrer à</p><p className="t3">{q ? `${q}, Douala` : 'Douala'}</p></div><Rond n="bell" nom={moi?.nonLues ? `Notifications, ${moi.nonLues} non lues` : 'Notifications'} genre="f" vers="/notifications" vu={!!moi?.nonLues} /></header>}>
    <Aller vers="/recherche" className="rang" style={{ height: 52, borderRadius: 26, background: 'var(--fond)', color: 'var(--gris)', padding: '0 18px', fontSize: 15 }}><Ic n="search" t={21} />Chercher un produit</Aller>
    <Aller vers="/vendre" className="jaune" style={{ position: 'relative', overflow: 'hidden', height: 172, borderRadius: 30, display: 'block' }}><span className="col" style={{ position: 'absolute', zIndex: 1, left: 22, top: 22, width: 172, alignItems: 'flex-start', gap: 14 }}><b style={{ fontSize: 23, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.15 }}>Vendez ce que vous collectez</b><span className="noir" style={{ borderRadius: 22, padding: '0 18px', minHeight: 44, display: 'flex', alignItems: 'center', fontSize: 14, fontWeight: 700 }}>Faire venir l'équipe</span></span><img src="/produits/sachet.webp" alt="" style={{ position: 'absolute', width: 'min(212px, 54vw)', right: -30, top: '50%', transform: 'translateY(-46%)' }} /></Aller>
    <div className="rang entre" style={{ alignItems: 'flex-start', gap: 6 }}>{cate('pet', 'Plastiques', '/explorer/plastique')}{cate('canette', 'Métaux', '/explorer/metal')}{cate('bac120', 'Poubelles', '/explorer/poubelle')}{cate('fut', 'Pétrole', moi?.utilisateur.role === 'petrole' ? '/lots' : '/petrole')}</div>
    <Attente q={c}>{(d) => { const l = d.matieres.filter((m) => m.stock_g >= 1000); return <><Titre plus="Tout voir" vers="/explorer">{l.length ? 'Prêt à livrer' : 'Poubelles recyclées'}</Titre><div className="grille">{l.slice(0, 4).map((m) => <CarteMatiere key={m.id} m={m} />)}{!l.length && d.produits.map((p) => <CarteProduit key={p.id} p={p} />)}</div>{l.length > 0 && <><Titre plus="Tout voir" vers="/explorer/poubelle">Poubelles recyclées</Titre><div className="grille">{d.produits.slice(0, 2).map((p) => <CarteProduit key={p.id} p={p} />)}</div></>}</>; }}</Attente>
  </Page>;
}

const sansAccent = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
export function Recherche() {
  const aller = useAller(); const c = useLire('catalogue'); const r = recherches.utiliser().liste; const [t, setT] = useState('');
  const garder = (x: string) => { if (x.trim().length > 2) recherches.mettre((p) => ({ liste: [x.trim(), ...p.liste.filter((y) => y !== x.trim())].slice(0, 5) })); };
  const mots = sansAccent(t).split(/\s+/).filter(Boolean); const va = (...x: string[]) => { const s = sansAccent(x.join(' ')); return mots.every((m) => s.includes(m.replace(/s$/, ''))); };
  const mat = mots.length ? c.d?.matieres.filter((m) => va(m.nom, m.genre, m.description)) ?? [] : []; const pro = mots.length ? c.d?.produits.filter((p) => va(p.nom, p.usages.join(' '), 'poubelle bac', p.couleurs.map((k) => k.nom).join(' '))) ?? [] : []; const n = mat.length + pro.length;
  return <Page entete={<form className="barre" style={{ paddingRight: 16, gap: 6 }} onSubmit={(e) => { e.preventDefault(); garder(t); (document.activeElement as HTMLElement).blur(); }}><Rond n="back" nom="Retour" faire={() => aller.retour('/accueil')} /><label className="pousse" style={{ position: 'relative' }}><input autoFocus aria-label="Chercher un produit" enterKeyHint="search" value={t} onChange={(e) => setT(e.target.value)} placeholder="Bouteilles, bac, PEHD" style={{ width: '100%', height: 52, borderRadius: 26, border: '2px solid var(--noir)', padding: '0 20px 0 50px', fontSize: 16, fontWeight: 600, background: '#FFF', outline: 0 }} /><span style={{ position: 'absolute', left: 18, top: 15 }}><Ic n="search" /></span></label></form>}>
    {mots.length > 0 && <><h2 className="t2" role="status">{n ? `${n} résultat${n > 1 ? 's' : ''}` : 'Aucun résultat'}</h2>{n ? <div className="col" style={{ gap: 16 }} onClick={() => garder(t)}>{mat.map((m) => <Article key={m.id} n={m.image} titre={m.nom} sous={m.stock_g >= 1000 ? `${kilos(m.stock_g)} en stock` : 'Bientôt disponible'} droite={francs(m.vente)} vers={`/article/${m.id}`} />)}{pro.map((p) => <Article key={p.id} n={p.image} titre={p.nom} sous={`${kilos(p.plastique_g)} de plastique recyclé`} droite={francs(p.prix)} vers={`/article/${p.id}`} />)}</div> : <p className="doux">Essayez un autre mot : sachet, bidon, tôle, poubelle.</p>}</>}
    {!mots.length && r.length > 0 && <><Titre plus="Effacer" faire={() => recherches.vider()}>Recherches récentes</Titre><div>{r.map((x) => <button type="button" key={x} className="rang" onClick={() => setT(x)} style={{ minHeight: 48, width: '100%', border: 0, background: 'none', padding: 0, fontWeight: 600, textAlign: 'left' }}><Ic n="clock" t={21} /><span className="pousse">{x}</span><Ic n="right" t={18} /></button>)}</div></>}
    {!mots.length && <><h2 className="t2">À chercher ici</h2><Puces pli options={['Sachets', 'Feuillards', 'Canettes', 'Lot de tri', 'PEHD']} valeur={'' as string} choisir={setT} /></>}
  </Page>;
}

const FAMILLES = { tout: 'Explorer', plastique: 'Plastiques', metal: 'Métaux', poubelle: 'Poubelles recyclées' } as const;
type Filtre = { genre: string; bas: number; haut: number; tri: 'stock' | 'prix' | 'nom'; reste: '0' | '50' | '100' };
const TOUS: Filtre = { genre: 'Tout', bas: 0, haut: 100000, tri: 'stock', reste: '0' };
export function Explorer({ famille = 'tout' }: { famille?: string }) {
  const f = (famille in FAMILLES ? famille : 'tout') as keyof typeof FAMILLES; const c = useLire('catalogue'); const [x, setX] = useState<Filtre>(TOUS); const [ouvert, setO] = useState(false); const aller = useAller();
  const poubelles = f === 'poubelle';
  return <Page menu="moi" titre={FAMILLES[f]} retour={f === 'tout' ? undefined : '/explorer'} droite={<><Rond n="search" nom="Chercher" vers="/recherche" />{!poubelles && <Rond n="filter" nom="Trier et filtrer" faire={() => setO(true)} />}</>}
    feuille={ouvert && c.d && <Filtres l={c.d.matieres.filter((m) => f === 'tout' || m.famille === f)} x={x} fermer={() => setO(false)} garder={(y) => { setX(y); setO(false); }} />}>
    {f === 'tout' ? <Puces options={[{ v: 'tout', t: 'Tout' }, { v: 'plastique', t: 'Plastiques' }, { v: 'metal', t: 'Métaux' }, { v: 'poubelle', t: 'Poubelles' }]} valeur="tout" choisir={(v) => { if (v !== 'tout') aller(`/explorer/${v}`); }} /> : c.d && <Puces options={['Tout', ...new Set(poubelles ? c.d.produits.flatMap((p) => p.usages) : c.d.matieres.filter((m) => m.famille === f).map((m) => m.genre))]} valeur={x.genre} choisir={(genre) => setX({ ...x, genre })} />}
    <Attente q={c}>{(d) => { const m = poubelles ? [] : filtrer(d.matieres.filter((y) => f === 'tout' || y.famille === f), x); const p = f === 'tout' ? (JSON.stringify(x) === JSON.stringify(TOUS) ? d.produits : []) : poubelles ? d.produits.filter((y) => x.genre === 'Tout' || y.usages.includes(x.genre)) : []; return m.length + p.length ? <div className="grille">{m.map((y) => <CarteMatiere key={y.id} m={y} />)}{p.map((y) => <CarteProduit key={y.id} p={y} />)}</div> : <Vide image="bouchon" titre="Rien avec ces choix" texte="Élargissez le prix ou la quantité."><Bouton auto genre="g" faire={() => setX(TOUS)}>Effacer les filtres</Bouton></Vide>; }}</Attente>
  </Page>;
}
const filtrer = (l: Matiere[], x: Filtre) => l.filter((m) => (x.genre === 'Tout' || m.genre === x.genre) && m.vente >= x.bas && m.vente <= x.haut && m.stock_g >= Number(x.reste) * 1000).sort((a, b) => (x.tri === 'prix' ? a.vente - b.vente : x.tri === 'nom' ? a.nom.localeCompare(b.nom, 'fr') : Number(b.stock_g > 0) - Number(a.stock_g > 0) || a.rang - b.rang));
function Filtres({ l, x, fermer, garder }: { l: Matiere[]; x: Filtre; fermer: () => void; garder: (x: Filtre) => void }) {
  const min = Math.floor(Math.min(...l.map((m) => m.vente)) / 10) * 10, max = Math.max(min + 10, Math.ceil(Math.max(...l.map((m) => m.vente)) / 10) * 10); const [y, setY] = useState({ ...x, bas: Math.max(min, x.bas), haut: Math.min(max, x.haut) }); const n = filtrer(l, y).length; const pc = (v: number) => ((v - min) / (max - min)) * 100;
  const cases = Array.from({ length: 10 }, (_, i) => { const a = min + ((max - min) * i) / 10, b = a + (max - min) / 10; return { n: l.filter((m) => m.vente >= a && (m.vente < b || (i === 9 && m.vente <= b))).length, on: b > y.bas && a < y.haut + 1 }; }); const plus = Math.max(...cases.map((k) => k.n));
  return <Feuille titre="Trier et filtrer" fermer={fermer}>
    <p className="t3">Matière</p><Puces options={['Tout', ...new Set(l.map((m) => m.genre))]} valeur={y.genre} choisir={(genre) => setY({ ...y, genre })} />
    <p className="t3">Prix au kilo</p><div><div className="barres" style={{ gap: 4, height: 48 }} aria-hidden="true">{cases.map((k, i) => <span key={i} style={{ height: 4 + (k.n / plus) * 44, borderRadius: '4px 4px 0 0', background: k.on ? '#A9A9A4' : '#E7E7E4' }} />)}</div><div className="duo" style={{ marginTop: -21 }}><i style={{ left: `${pc(y.bas)}%`, right: `${100 - pc(y.haut)}%` }} /><input type="range" aria-label="Prix minimum" min={min} max={max} step={10} value={y.bas} onChange={(e) => setY({ ...y, bas: Math.min(Number(e.target.value), y.haut - 10) })} /><input type="range" aria-label="Prix maximum" min={min} max={max} step={10} value={y.haut} onChange={(e) => setY({ ...y, haut: Math.max(Number(e.target.value), y.bas + 10) })} /></div><div className="rang entre t3 petit"><span>{francs(y.bas)}</span><span>{francs(y.haut)}</span></div></div>
    <p className="t3">Trier par</p><Puces options={[{ v: 'stock', t: 'En stock' }, { v: 'prix', t: 'Moins cher' }, { v: 'nom', t: 'Nom' }]} valeur={y.tri} choisir={(tri) => setY({ ...y, tri })} />
    <p className="t3">Quantité disponible</p><Puces options={[{ v: '0', t: 'Toutes' }, { v: '50', t: '50 kg et plus' }, { v: '100', t: '100 kg et plus' }]} valeur={y.reste} choisir={(reste) => setY({ ...y, reste })} />
    <div className="rang"><Bouton genre="g" faire={() => garder(TOUS)}>Effacer</Bouton><Bouton bloque={!n} faire={() => garder({ ...y, bas: y.bas <= min ? 0 : y.bas, haut: y.haut >= max ? 100000 : y.haut })}>{n ? `Voir ${n} matière${n > 1 ? 's' : ''}` : 'Rien à voir'}</Bouton></div>
  </Feuille>;
}

export function FicheArticle({ id }: { id: string }) {
  const c = useLire('catalogue'); const m = c.d?.matieres.find((x) => x.id === id); const p = c.d?.produits.find((x) => x.id === id);
  if (m) return <FicheMatiere m={m} note={c.d!.notes[id]} />; if (p) return <FicheProduit p={p} note={c.d!.notes[id]} />;
  return <Page titre="" retour="/explorer"><Attente q={c}>{() => <Vide image="bin60" titre="Article introuvable" texte="Il n'est plus au catalogue."><Bouton auto vers="/explorer">Voir les produits</Bouton></Vide>}</Attente></Page>;
}
type N = { note: number; nombre: number } | undefined;
const Avis = ({ id, n }: { id: string; n: N }) => (n ? <Aller vers={`/avis/${id}`} className="rang" style={{ minHeight: 28, gap: 6 }}><Etoiles n={n.note} t={16} /><span className="doux petit">({n.nombre} avis)</span></Aller> : null);
const Heros = ({ image, id }: { image: string; id: string }) => { const aller = useAller(); return <div className="photo heros"><img key={image} src={`/produits/${image}.webp`} alt="" /><div className="dessus"><Rond n="back" nom="Retour" genre="b" faire={() => aller.retour('/explorer')} /><Coeur id={id} grand /></div></div>; };
const FicheCadre = ({ image, id, children, pied }: { image: string; id: string; children: ReactNode; pied: ReactNode }) => <Page nu pied={pied} entete={<div style={{ marginTop: 'calc(-1 * var(--haut))', height: 'var(--haut)', background: 'var(--fond)', flex: 'none' }} />}><Heros image={image} id={id} /><div className="col" style={{ padding: '20px 20px 24px', gap: 15 }}>{children}</div></Page>;
const ajoute = (aller: ReturnType<typeof useAller>, a: Omit<ArticlePanier, 'cle'>, max: number) => { ajouterAuPanier(a, max); dire('Ajouté au panier'); aller('/panier'); };
function FicheMatiere({ m, note }: { m: Matiere; note: N }) {
  const aller = useAller(); const max = Math.floor(m.stock_g / 1000); const [q, setQ] = useState(Math.max(1, Math.min(max, 10)));
  return <FicheCadre image={m.image} id={m.id} pied={max ? <><Total nom="Total" v={francs(montantMatiere(q * 1000, m.vente))} /><Bouton icone="bag" faire={() => ajoute(aller, { type: 'matiere', ref: m.id, quantite: q * 1000 }, m.stock_g)}>Ajouter au panier</Bouton></> : <Bouton genre="g" bloque>Bientôt disponible</Bouton>}>
    <div className="rang"><h1 className="t1 pousse">{m.nom}</h1><span className="prix">{francs(m.vente)} <small>/ kg</small></span></div><Avis id={m.id} n={note} /><p className="doux">{m.description}</p><Infos l={[['Type', m.genre], ['Stock', kilos(Math.floor(m.stock_g / 1000) * 1000)], ['Livraison', 'Dès demain']]} />{max > 0 && <div className="rang"><span className="t3 pousse">Quantité</span><Pas v={q} max={max} unite="kg" changer={setQ} /></div>}
  </FicheCadre>;
}
function FicheProduit({ p, note }: { p: Produit; note: N }) {
  const aller = useAller(); const [k, setK] = useState(0); const [q, setQ] = useState(1); const c = p.couleurs[k];
  return <FicheCadre image={c.image} id={p.id} pied={<><Total nom="Total" v={francs(p.prix * q)} /><Bouton icone="bag" faire={() => ajoute(aller, { type: 'produit', ref: p.id, quantite: q, couleur: c.nom }, 50)}>Ajouter au panier</Bouton></>}>
    <div className="rang"><h1 className="t1 pousse">{p.nom}</h1><span className="prix">{francs(p.prix)}</span></div><Avis id={p.id} n={note} /><p className="doux">{p.description}</p>
    {p.couleurs.length > 1 && <div className="rang"><span className="t3 pousse">Couleur : {c.nom.toLowerCase()}</span><div className="rang" style={{ gap: 4 }}>{p.couleurs.map((x, i) => <button key={x.nom} type="button" aria-label={x.nom} aria-pressed={i === k} onClick={() => setK(i)} style={{ width: 46, height: 46, borderRadius: 23, border: `2.5px solid ${i === k ? 'var(--noir)' : 'transparent'}`, background: 'none', padding: 3, display: 'grid' }}><span style={{ borderRadius: 20, background: x.code }} /></button>)}</div></div>}
    <div className="rang"><span className="t3 pousse">Quantité</span><Pas v={q} max={50} changer={setQ} /></div>
  </FicheCadre>;
}

export function AvisPage({ id }: { id: string }) {
  const q = useLire('avisDe', { produit: id }); const c = useLire('catalogue'); const [f, setF] = useState('0'); const n = c.d?.notes[id];
  return <Page titre="Avis" retour={`/article/${id}`}><Attente q={q}>{(l) => (l.length ? <>{n && <div className="rang" style={{ gap: 16 }}><span className="geant" style={{ fontSize: 52 }}>{n.note.toLocaleString('fr-FR')}</span><div><p className="t3">{n.nombre > 1 ? `${n.nombre} avis de clients livrés` : '1 avis de client livré'}</p><p className="doux petit">Seul un client livré peut noter.</p></div></div>}<Puces options={[{ v: '0', t: 'Tous' }, ...['5', '4', '3', '2', '1'].map((v) => ({ v, t: `${v} étoile${v === '1' ? '' : 's'}` }))]} valeur={f} choisir={setF} /><div className="col" style={{ gap: 18 }}>{l.filter((a) => f === '0' || String(a.note) === f).map((a) => <article key={a.id} className="col" style={{ gap: 8, borderBottom: '1px solid var(--trait)', paddingBottom: 18 }}><div className="rang"><span className="noir" style={{ width: 44, height: 44, borderRadius: 22, display: 'grid', placeItems: 'center', fontWeight: 700 }}>{a.auteur[0]}</span><div className="pousse"><p className="t3">{a.auteur}</p><p className="doux" style={{ fontSize: 13 }}>{jourLong(jourDe(new Date(a.cree_le)))}</p></div><Etoiles n={a.note} /></div>{a.texte && <p className="couper" style={{ fontSize: 15, lineHeight: 1.45 }}>{a.texte}</p>}</article>)}</div></> : <Vide image="tri" titre="Pas encore d'avis" texte="Seul un client livré peut noter." />)}</Attente></Page>;
}
export function Favoris() {
  const moi = useMoi(); const c = useLire('catalogue'); const [f, setF] = useState<'t' | 'm' | 'p'>('t');
  return <Page titre="Favoris" retour="/compte" menu="moi"><Attente q={c}>{(d) => { const s = new Set(moi?.favoris); const m = f === 'p' ? [] : d.matieres.filter((x) => s.has(x.id)), p = f === 'm' ? [] : d.produits.filter((x) => s.has(x.id)); return <><Puces options={[{ v: 't', t: 'Tout' }, { v: 'm', t: 'Matières' }, { v: 'p', t: 'Poubelles' }]} valeur={f} choisir={setF} />{m.length + p.length ? <div className="grille">{p.map((x) => <CarteProduit key={x.id} p={x} />)}{m.map((x) => <CarteMatiere key={x.id} m={x} />)}</div> : <Vide image="bidon" titre="Aucun favori ici" texte="Touchez le cœur d'un article pour le retrouver plus vite."><Bouton auto vers="/explorer">Voir les produits</Bouton></Vide>}</>; }}</Attente></Page>;
}

export type LignePanier = ArticlePanier & { nom: string; image: string; detail: string; montant: number; poids: number; max: number; unite?: string };
/** Le panier avec les prix du moment. Un article retiré du catalogue disparaît ; un stock qui baisse réduit la quantité. */
export function usePanier() {
  const p = panier.utiliser(); const c = useLire('catalogue');
  return useMemo(() => {
    const l: LignePanier[] = []; if (!c.d) return { pret: false, l, articles: 0, livraison: 0, total: 0, c };
    for (const a of p.articles) {
      if (a.type === 'matiere') { const m = c.d.matieres.find((x) => x.id === a.ref); if (!m) continue; const max = Math.floor(m.stock_g / 1000) * 1000; const q = Math.min(a.quantite, max); l.push({ ...a, quantite: q, nom: m.nom, image: m.image, detail: `${francs(m.vente)} le kilo`, montant: montantMatiere(q, m.vente), poids: q, max, unite: 'kg' }); }
      else { const x = c.d.produits.find((y) => y.id === a.ref); if (!x) continue; const k = x.couleurs.find((y) => y.nom === a.couleur) ?? x.couleurs[0]; l.push({ ...a, nom: x.nom, image: k.image, detail: k.nom, montant: x.prix * a.quantite, poids: x.plastique_g * a.quantite, max: 50 }); }
    }
    const articles = l.reduce((s, x) => s + x.montant, 0), livraison = l.length ? fraisLivraison(l.reduce((s, x) => s + x.poids, 0)) : 0;
    return { pret: true, l, articles, livraison, total: articles + livraison, c };
  }, [p, c]);
}
export function Panier() {
  const { l, articles, livraison, total, pret, c } = usePanier(); const [r, setR] = useState<LignePanier | null>(null); const epuise = l.some((x) => !x.quantite);
  const changer = (x: LignePanier, v: number) => panier.mettre((p) => ({ articles: p.articles.map((y) => (y.cle === x.cle ? { ...y, quantite: x.unite ? v * 1000 : v } : y)) }));
  useEffect(() => { if (pret && l.length !== panier.lire().articles.length) panier.mettre({ articles: l.map(({ cle, type, ref, quantite, couleur }) => ({ cle, type, ref, quantite, couleur })) }); }, [pret, l]);
  return <Page titre="Mon panier" menu="moi" pied={l.length > 0 && <><Total nom="Total" v={francs(total)} /><Bouton vers="/commander" bloque={epuise}>Commander</Bouton></>}
    feuille={r && <Feuille titre="Retirer cet article ?" fermer={() => setR(null)}><Article n={r.image} titre={r.nom} sous={r.unite ? kilos(r.quantite) : r.detail} droite={francs(r.montant)} t={92} /><div className="rang"><Bouton genre="g" faire={() => setR(null)}>Garder</Bouton><Bouton faire={() => { panier.mettre((p) => ({ articles: p.articles.filter((x) => x.cle !== r.cle) })); setR(null); }}>Retirer</Bouton></div></Feuille>}>
    {!pret ? <Attente q={c}>{() => null}</Attente> : !l.length ? <Vide image="bin60" titre="Rien ici pour l'instant" texte="Ajoutez une matière au kilo ou une poubelle recyclée."><Bouton auto vers="/explorer">Voir les produits</Bouton></Vide> : <>
      {l.map((x) => <div key={x.cle} className="rang" style={{ gap: 14 }}><Vignette n={x.image} t={104} /><div className="pousse col" style={{ gap: 4 }}><div className="rang"><b className="pousse" style={{ fontSize: 17 }}>{x.nom}</b><Rond n="trash" nom={`Retirer ${x.nom}`} faire={() => setR(x)} /></div><p className="doux petit">{x.quantite ? x.detail : 'Épuisé : retirez cet article'}</p><div className="rang" style={{ flexWrap: 'wrap', gap: 6 }}><b className="un" style={{ flex: '1 0 auto', fontSize: 17, fontWeight: 800 }}>{francs(x.montant)}</b>{x.max > 0 && <Pas v={x.unite ? x.quantite / 1000 : x.quantite} max={x.unite ? x.max / 1000 : x.max} unite={x.unite} changer={(v) => changer(x, v)} />}</div></div></div>)}
      <div className="bloc"><Ligne a="Articles" b={francs(articles)} /><Ligne a="Livraison" b={francs(livraison)} /><hr className="trait" /><Ligne a="Total" b={francs(total)} total /></div><p className="doux petit">Vous payez après avoir vérifié la livraison.</p>
    </>}
  </Page>;
}
