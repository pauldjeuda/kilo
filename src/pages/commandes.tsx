import { useEffect, useState } from 'react';
import { CRENEAUX, QUARTIERS } from '../../partage/catalogue';
import { comparerFrequences, fraisLivraison, jourSemaine, montantMatiere, NOM_OPERATEUR, operateurDe, prochainsJours, telephone, heureDe } from '../../partage/calculs';
import type { EtatCommande, Operateur } from '../../partage/modele';
import type { Sortie } from '../../partage/regles';
import { appeler } from '../donnees/client';
import { useLire, useMoi } from '../donnees/crochets';
import { achat, paiement, panier } from '../donnees/etats';
import { Appeler, Article, Attente, Bouton, Champ, Choix, Etapes, Feuille, Ligne, Liste, Nav, Page, Puces, Rond, Tag, tenter, Titre, Vide, Vignette } from '../ui/composants';
import { auj, chiffre, dans, francs, jourCourt, jourLong, JOURS, kilos, moisCourt, numeroLisible, quandLong } from '../ui/formats';
import { Ic } from '../ui/icones';
import { dire } from '../ui/message';
import { Aller, useAller } from '../ui/navigation';
import { usePanier } from './boutique';
import { ARGENT } from './textes';

const creneauLong = (c: string) => `${c === CRENEAUX[0] ? 'Matin' : c === CRENEAUX[1] ? 'Midi' : 'Après-midi'}, ${c}`;
/** Opérateur et numéro choisis, avec le numéro du compte par défaut. */
export function usePaiement() {
  const p = paiement.utiliser(); const moi = useMoi(); const tel = moi?.utilisateur.telephone ?? ''; const op = tel ? operateurDe(tel) : null; const operateur: Operateur = p.operateur ?? op ?? 'mtn';
  const numeros = { mtn: p.mtn || (op !== 'orange' ? tel : ''), orange: p.orange || (op === 'orange' ? tel : '') }; return { operateur, telephone: numeros[operateur], numeros };
}
export function ChoixPaiement() {
  const p = usePaiement(); const [f, setF] = useState<Operateur | null>(null); const [t, setT] = useState(''); const c = useLire('catalogue');
  const ouvrir = (o: Operateur) => { setT(numeroLisible(p.numeros[o])); setF(o); };
  return <><div className="col" role="radiogroup" aria-label="Moyen de paiement">{(['mtn', 'orange'] as const).map((o) => <div key={o} className="rang" style={{ gap: 6 }}><Choix i="phone" titre={NOM_OPERATEUR[o]} sous={p.numeros[o] ? numeroLisible(p.numeros[o]) : 'Ajouter un numéro'} on={p.operateur === o} choisir={() => (p.numeros[o] ? paiement.mettre({ operateur: o }) : ouvrir(o))} /><Rond n="gear" nom={`Changer le numéro ${NOM_OPERATEUR[o]}`} faire={() => ouvrir(o)} /></div>)}</div>
    {c.d && !c.d.paiementReel && <p className="doux petit">{ARGENT}</p>}
    {f && <div className="bloc"><Champ nom={`Numéro ${NOM_OPERATEUR[f]}`} type="tel" v={t} changer={setT} aide="6 77 01 23 45" max={20} /><div className="rang"><Bouton genre="w" faire={() => setF(null)}>Annuler</Bouton><Bouton faire={() => { const n = telephone(t); if (!n) return dire('Ce numéro n\'est pas complet', true); paiement.mettre({ [f]: n, operateur: f }); setF(null); }}>Garder</Bouton></div></div>}</>;
}
export const Moyens = () => <Page titre="Moyens de paiement" retour="/compte"><p className="doux">Le numéro coché reçoit l'argent de vos ventes et paie vos commandes.</p><ChoixPaiement /></Page>;

/** Un abonnement suit une seule matière. */
function useCommande() {
  const p = usePanier(); const a = achat.utiliser(); const moi = useMoi(); const mat = p.l.filter((x) => x.type === 'matiere'); const seule = p.l.length === 1 && mat.length === 1 ? mat[0] : null;
  const jours = prochainsJours(auj(), 5, 1); const jour = jours.includes(a.jour) ? a.jour : jours[0]; const creneau = a.creneau || CRENEAUX[0]; const adresse = moi?.adresses.find((x) => x.id === a.adresse) ?? moi?.adresses[0]; const frequence = seule ? a.frequence : 'une_fois' as const;
  return { ...p, seule, jours, jour, creneau, adresse, frequence, moi };
}
const NOMF = { une_fois: 'Une seule fois', semaine: 'Une fois par semaine', jour: 'Chaque jour' } as const;
export function Commander() {
  const c = useCommande(); const p = usePaiement(); const aller = useAller();
  const confirmer = async () => {
    if (!c.adresse) return aller('/commander/adresse'); if (!p.telephone) return aller('/commander/paiement'); const { nom, quartier, repere } = c.adresse;
    const r = await tenter(() => appeler('commander', { adresse: { nom, quartier, repere }, frequence: c.frequence, jour: c.jour, creneau: c.creneau, operateur: p.operateur, telephone: p.telephone, lignes: c.l.map((x) => (x.type === 'matiere' ? { type: 'matiere', ref: x.ref, quantite: x.quantite } : { type: 'produit', ref: x.ref, quantite: x.quantite, couleur: x.couleur ?? '' })) }));
    if (r) { panier.vider(); achat.mettre({ frequence: 'une_fois', jour: '' }); aller.remplacer(`/commande-validee/${r.id}`); }
  };
  if (c.pret && !c.l.length) return <Page titre="Valider la commande" retour="/panier"><Vide image="bin60" titre="Votre panier est vide" texte="Ajoutez un article pour commander."><Bouton auto vers="/explorer">Voir les produits</Bouton></Vide></Page>;
  return <Page titre="Valider la commande" retour="/panier" pied={<Bouton faire={confirmer} bloque={!c.pret}>Confirmer la commande</Bouton>}>
    <div className="col" style={{ gap: 10 }}><Nav i="pin" titre={c.adresse?.nom ?? 'Ajouter une adresse'} sous={c.adresse ? `${c.adresse.quartier}, ${c.adresse.repere}` : 'Pour savoir où livrer'} vers="/commander/adresse" /><Nav i="truck" titre={NOMF[c.frequence]} sous={`${c.frequence === 'une_fois' ? '' : 'Première livraison : '}${jourLong(c.jour)}, ${c.creneau}`} vers="/commander/frequence" /><Nav i="phone" titre={NOM_OPERATEUR[p.operateur]} sous={p.telephone ? `${numeroLisible(p.telephone)}, après la livraison` : 'Ajouter un numéro'} vers="/commander/paiement" /></div>
    <Titre plus="Modifier" vers="/panier">Votre commande</Titre><div className="col">{c.l.map((x) => <Article key={x.cle} n={x.image} titre={x.nom} sous={x.unite ? kilos(x.quantite) : `${x.detail}, ${x.quantite} pièce${x.quantite > 1 ? 's' : ''}`} droite={francs(x.montant)} t={64} />)}</div>
    <div className="col" style={{ gap: 8 }}><Ligne a="Articles" b={francs(c.articles)} /><Ligne a="Livraison" b={francs(c.livraison)} /><Ligne a="Total" b={francs(c.total)} total /></div>
  </Page>;
}
function NouvelleAdresse({ finir }: { finir: (id: string) => void }) {
  const moi = useMoi(); const [f, setF] = useState({ nom: '', quartier: moi?.utilisateur.quartier ?? '', repere: '' });
  return <div className="bloc"><Champ nom="Nom de l'adresse" v={f.nom} changer={(nom) => setF({ ...f, nom })} aide="Maison, atelier, chantier" max={60} /><Liste nom="Quartier" v={f.quartier} options={QUARTIERS} changer={(quartier) => setF({ ...f, quartier })} /><Champ nom="Comment vous trouver ?" long v={f.repere} changer={(repere) => setF({ ...f, repere })} aide="Portail noir à côté du dépôt de sable" max={200} /><Bouton plein faire={async () => { const r = await tenter(() => appeler('ajouterAdresse', f)); if (r) finir(r.id); }}>Enregistrer l'adresse</Bouton></div>;
}
export function Adresses({ choisir }: { choisir?: boolean }) {
  const moi = useMoi(); const c = useCommande(); const aller = useAller(); const [n, setN] = useState(false); const l = moi?.adresses ?? []; const ouvert = n || (!!moi && !l.length);
  return <Page titre={choisir ? 'Adresse de livraison' : 'Adresses'} retour={choisir ? '/commander' : '/compte'} pied={choisir && l.length > 0 && !n && <Bouton faire={() => aller.retour('/commander')}>Livrer ici</Bouton>}>
    {l.length > 0 && <div className="col" role={choisir ? 'radiogroup' : undefined}>{l.map((a) => <div key={a.id} className="rang" style={{ gap: 6 }}>{choisir ? <Choix i="pin" titre={a.nom} sous={`${a.quartier}, ${a.repere}`} on={c.adresse?.id === a.id} choisir={() => achat.mettre({ adresse: a.id })} /> : <div className="nav"><span className="i"><Ic n="pin" /></span><span className="pousse"><span className="t3" style={{ display: 'block' }}>{a.nom}</span><span className="doux petit couper">{a.quartier}, {a.repere}</span></span></div>}<Rond n="trash" nom={`Retirer ${a.nom}`} faire={() => tenter(() => appeler('retirerAdresse', { id: a.id }), 'Adresse retirée')} /></div>)}</div>}
    {ouvert ? <NouvelleAdresse finir={(id) => { achat.mettre({ adresse: id }); setN(false); if (choisir) aller.retour('/commander'); }} /> : <Bouton plein genre="g" icone="plus" faire={() => setN(true)}>Ajouter une adresse</Bouton>}
  </Page>;
}
export function FrequencePage() {
  const c = useCommande(); const a = achat.utiliser(); const aller = useAller(); const s = c.seule; const q = s?.quantite ?? 0; const prix = s ? s.montant / (q / 1000 || 1) : 0; const cmp = comparerFrequences(q, prix); const unite = s ? montantMatiere(q, prix) + fraisLivraison(q) : 0; const grouper = s && c.frequence === 'jour' && cmp.economie > 0;
  return <Page titre="Quand livrer ?" retour="/commander" pied={<Bouton faire={() => { achat.mettre({ jour: c.jour, creneau: c.creneau }); aller.retour('/commander'); }}>Garder ce choix</Bouton>}>
    <div className="col" role="radiogroup" aria-label="Fréquence"><Choix i="truck" titre="Une seule fois" sous={`${francs(c.livraison)} de livraison`} on={c.frequence === 'une_fois'} choisir={() => achat.mettre({ frequence: 'une_fois' })} /><Choix i="cal" bloque={!s} titre="Une fois par semaine" sous={s ? `${kilos(q)}, ${francs(unite)} par semaine` : 'Pour une seule matière dans le panier'} on={c.frequence === 'semaine'} choisir={() => achat.mettre({ frequence: 'semaine' })} /><Choix i="clock" bloque={!s} titre="Chaque jour" sous={s ? `${kilos(q)} par jour, ${francs(cmp.jour)} par semaine` : 'Pour une seule matière dans le panier'} on={c.frequence === 'jour'} choisir={() => achat.mettre({ frequence: 'jour' })} /></div>
    {grouper && <div className="bloc jaune"><p style={{ fontSize: 18, fontWeight: 800 }}>Économisez {francs(cmp.economie)} par semaine</p><p style={{ fontSize: 15 }}>La même quantité, {kilos(q * 6)}, en une seule livraison au lieu de six.</p>{q * 6 <= s.max ? <Bouton plein faire={() => { panier.mettre((p) => ({ articles: p.articles.map((x) => (x.cle === s.cle ? { ...x, quantite: q * 6 } : x)) })); achat.mettre({ frequence: 'semaine' }); dire('Livraisons regroupées'); }}>Regrouper</Bouton> : <p className="petit">Le stock du moment ne suffit pas encore.</p>}</div>}
    <p className="t3">{c.frequence === 'une_fois' ? 'Jour de livraison' : 'Première livraison'}</p><Jours l={c.jours} v={c.jour} choisir={(jour) => achat.mettre({ jour })} />{c.frequence === 'semaine' && <p className="doux petit">Puis chaque {JOURS[jourSemaine(c.jour) - 1].toLowerCase()}.</p>}
    <p className="t3">Heure</p><Puces options={CRENEAUX.map((v) => ({ v, t: creneauLong(v) }))} valeur={a.creneau || c.creneau} choisir={(creneau) => achat.mettre({ creneau })} />
  </Page>;
}
export const Jours = ({ l, v, choisir }: { l: string[]; v: string; choisir: (j: string) => void }) => <div className="jours">{l.map((j) => <button type="button" key={j} aria-pressed={j === v} aria-label={jourLong(j)} onClick={() => choisir(j)}>{jourCourt(j)}<b>{chiffre(j)}</b></button>)}</div>;
export function PaiementPage() { const p = usePaiement(); const aller = useAller(); return <Page titre="Moyen de paiement" retour="/commander" pied={<Bouton faire={() => aller.retour('/commander')} bloque={!p.telephone}>Choisir {NOM_OPERATEUR[p.operateur]}</Bouton>}><p className="doux">Rien n'est débité maintenant. Vous payez après la livraison.</p><ChoixPaiement /></Page>; }

export function Validee({ id }: { id: string }) {
  const q = useLire('commande', { id }); const aller = useAller();
  return <Page piedLibre pied={<><Bouton plein faire={() => aller.remplacer(`/commande/${id}`)}>Suivre la livraison</Bouton><Bouton plein genre="g" faire={() => aller.repartir('/accueil')}>Retour à l'accueil</Bouton></>}><Attente q={q}>{(k) => <div className="col centre" style={{ flex: 1, minHeight: 420, alignItems: 'center', justifyContent: 'center', gap: 14 }}><span className="jaune surgit" style={{ width: 108, height: 108, borderRadius: 54, display: 'grid', placeItems: 'center', marginBottom: 8 }}><Ic n="check" t={54} e={2.6} /></span><h1 className="t1 g">Commande confirmée</h1><p className="doux" style={{ fontSize: 16 }}>Numéro {k.numero}. Livraison : {jourLong(k.jour).toLowerCase()}, {k.creneau.replace(/ /g, '\u00a0')}, à {k.quartier}. Préparez {francs(k.total)} sur votre compte {NOM_OPERATEUR[k.operateur]}.</p></div>}</Attente></Page>;
}
const ETAT: Record<EtatCommande, [string, boolean]> = { recue: ['Reçue', false], en_route: ['En route', true], a_payer: ['À vérifier', true], paiement: ['Paiement en cours', true], payee: ['Livrée', false], annulee: ['Annulée', false] };
type K = Sortie<'commande'>;
const contenu = (k: K) => k.lignes.map((l) => (l.matiere_id ? `${l.nom}, ${kilos(l.quantite)}` : `${l.nom}, ${l.quantite}`)).join(' et ');
export const Equipe = ({ nom, tel, quoi }: { nom: string; tel: string; quoi: string }) => <div className="rang"><span className="vign" style={{ width: 52, height: 52, borderRadius: 26 }}><Ic n="user" /></span><div className="pousse"><p className="t2">{nom}</p><p className="doux petit">{quoi}</p></div><Appeler tel={tel} ecrire /></div>;
export function Commandes() {
  const q = useLire('mesCommandes'); const [f, setF] = useState<'c' | 'l' | 'a'>('c'); const aller = useAller();
  return <Page titre="Mes commandes" retour="/compte" menu="moi"><Puces options={[{ v: 'c', t: 'En cours' }, { v: 'l', t: 'Terminées' }, { v: 'a', t: 'Abonnements' }]} valeur={f} choisir={(v) => (v === 'a' ? aller('/abonnements') : setF(v))} /><Attente q={q}>{(l) => { const x = l.filter((k) => ['payee', 'annulee'].includes(k.etat) === (f === 'l')); return x.length ? <div className="col" style={{ gap: 18 }}>{x.map((k) => <Aller key={k.id} vers={k.etat === 'a_payer' ? `/reception/${k.id}` : `/commande/${k.id}`} className="rang" style={{ gap: 14 }}><Vignette n={k.lignes[0].image} t={92} /><span className="pousse col" style={{ gap: 5 }}><span className="t3">Commande {k.numero}</span><span className="doux petit">{contenu(k)}</span><Tag y={ETAT[k.etat][1]}>{ETAT[k.etat][0]}</Tag></span><b className="un" style={{ fontWeight: 800 }}>{francs(k.total)}</b></Aller>)}</div> : <Vide image="bac120b" titre={f === 'c' ? 'Aucune commande en cours' : 'Aucune commande terminée'} texte="Vos commandes et leur suivi apparaîtront ici."><Bouton auto vers="/explorer">Voir les produits</Bouton></Vide>; }}</Attente></Page>;
}
export function Suivi({ id }: { id: string }) {
  const q = useLire('commande', { id }); const [annuler, setA] = useState(false); const k = q.d; const n = k ? { recue: 1, en_route: 2, a_payer: 3, paiement: 3, payee: 4, annulee: 0 }[k.etat] : 0;
  return <Page titre={k ? `Commande ${k.numero}` : 'Commande'} retour="/commandes" pied={k && (k.etat === 'recue' ? <Bouton genre="g" faire={() => setA(true)}>Annuler la commande</Bouton> : k.etat === 'a_payer' ? <Bouton vers={`/reception/${k.id}`}>Vérifier et payer</Bouton> : null)}
    feuille={annuler && <Feuille titre="Annuler cette commande ?" fermer={() => setA(false)}><p className="doux">Elle n'est pas encore partie. Rien ne vous sera demandé.</p><div className="rang"><Bouton genre="g" faire={() => setA(false)}>Garder</Bouton><Bouton faire={async () => { await tenter(() => appeler('annulerCommande', { id }), 'Commande annulée'); setA(false); }}>Annuler</Bouton></div></Feuille>}>
    <Attente q={q}>{(k) => <>
      <div className="noir col" style={{ borderRadius: 30, padding: 22, gap: 6 }}><p className="doux">{k.etat === 'en_route' ? 'Arrivée prévue' : k.etat === 'recue' ? 'Livraison prévue' : k.etat === 'annulee' ? 'État' : 'Livraison'}</p><p style={{ fontSize: 27, fontWeight: 800, letterSpacing: '-.02em', lineHeight: 1.2 }}>{k.etat === 'recue' ? jourLong(k.jour) : k.etat === 'en_route' ? dans(k.arrivee!) : k.etat === 'annulee' ? 'Commande annulée' : k.etat === 'payee' ? 'Terminée et payée' : k.etat === 'paiement' ? 'Paiement en cours' : "L'équipe est là"}</p>{k.etat === 'recue' && <p className="doux">{k.creneau}</p>}{k.etat !== 'annulee' && <div className="rang" style={{ gap: 6, marginTop: 10 }} aria-hidden="true">{[0, 1, 2, 3].map((i) => <span key={i} style={{ flex: 1, height: 7, borderRadius: 4, background: i < Math.max(1, n) ? 'var(--jaune)' : '#48484E' }} />)}</div>}</div>
      {k.equipe && <Equipe nom={k.equipe.nom} tel={k.equipe.telephone} quoi="Équipe de livraison" />}
      {k.etat !== 'annulee' && <Etapes n={n} l={[['Commande reçue', quandLong(k.cree_le)], ['Préparation', contenu(k)], ['En route', k.parti_le ? `Départ à ${heureDe(k.parti_le)}` : `Vers ${k.quartier}`], ['Remise et vérification', k.paye_le ? `Payée, ${quandLong(k.paye_le)}` : 'Vous vérifiez, puis vous payez']]} />}
      <div className="bloc">{k.lignes.map((l) => <Ligne key={l.id} a={l.matiere_id ? `${l.nom}, ${kilos(l.quantite)}` : `${l.nom}, ${l.couleur?.toLowerCase()}, ${l.quantite}`} b={francs(l.montant)} />)}<Ligne a="Livraison" b={francs(k.livraison)} /><hr className="trait" /><Ligne a="Total" b={francs(k.total)} total /></div>
      {k.etat === 'payee' && k.lignes.map((l) => <DonnerAvis key={l.id} commande={k.id} produit={(l.produit_id ?? l.matiere_id)!} nom={l.nom} />)}
    </>}</Attente>
  </Page>;
}
function DonnerAvis({ commande, produit, nom }: { commande: string; produit: string; nom: string }) {
  const [n, setN] = useState(0); const [t, setT] = useState(''); const [fait, setF] = useState(false); if (fait) return <p className="doux petit">Merci pour votre avis sur : {nom.toLowerCase()}.</p>;
  return <div className="bloc"><p className="t3">Votre avis : {nom.toLowerCase()}</p><div className="rang" style={{ gap: 0 }} role="radiogroup" aria-label="Note">{[1, 2, 3, 4, 5].map((i) => <button key={i} type="button" role="radio" aria-checked={n === i} aria-label={`${i} sur 5`} className="rond" style={{ color: i <= n ? 'var(--noir)' : '#B9B9B4' }} onClick={() => setN(i)}><Ic n="star" t={28} plein={i <= n} /></button>)}</div>{n > 0 && <><Champ nom="Un mot, si vous voulez" long v={t} changer={setT} max={400} /><Bouton plein faire={async () => { try { await appeler('donnerAvis', { commande, produit, note: n, texte: t }); setF(true); dire('Avis publié'); } catch (e) { if (/déjà/.test((e as Error).message)) setF(true); dire((e as Error).message, true); } }}>Publier</Bouton></>}</div>;
}
export function Reception({ id }: { id: string }) {
  const q = useLire('commande', { id }); const p = usePaiement(); const aller = useAller(); const [pb, setPb] = useState<string | null>(null); const k = q.d; const pret = k?.etat === 'a_payer'; const c = useLire('catalogue');
  useEffect(() => { if (k && ['payee', 'annulee'].includes(k.etat)) aller.remplacerDepuis(`/reception/${id}`, `/commande/${id}`); }, [k, id, aller]);
  const payer = async () => { const r = await tenter(() => appeler('payerCommande', { id, operateur: p.operateur, telephone: p.telephone })); if (r?.etat === 'payee') dire('Commande payée, merci'); else if (r) dire('Validez le paiement sur votre téléphone'); };
  return <Page titre="Vérifier et payer" retour={`/commande/${id}`} pied={k && <><Bouton genre="g" faire={() => setPb('')}>Un problème</Bouton><Bouton faire={payer} bloque={!pret || !p.telephone}>Payer {francs(k.total)}</Bouton></>}
    feuille={pb !== null && <Feuille titre="Que se passe-t-il ?" fermer={() => setPb(null)}><Champ nom="Expliquez en quelques mots" long v={pb} changer={setPb} aide="Il manque un sac, le bac est cassé" max={300} /><p className="doux petit">L'équipe et un responsable sont prévenus. Ne payez pas tant que ce n'est pas réglé.</p><div className="rang"><Bouton genre="g" faire={() => setPb(null)}>Retour</Bouton><Bouton faire={async () => { if (await tenter(() => appeler('signalerProbleme', { id, texte: pb }), 'Un responsable est prévenu')) setPb(null); }}>Envoyer</Bouton></div></Feuille>}>
    <Attente q={q}>{(k) => { const m = k.lignes.find((l) => l.matiere_id); return <>
      <div className="photo cadre" style={{ padding: '6px 18px 18px' }}><img src={`/produits/${(m ?? k.lignes[0]).image}.webp`} alt="" style={{ height: 200, width: 'auto' }} /><p className="doux">{m ? 'À peser devant vous' : 'À vérifier devant vous'}</p><p style={{ fontSize: 38, fontWeight: 800, letterSpacing: '-.03em' }}>{m ? kilos(m.quantite, 1) : `${k.lignes[0].quantite} pièce${k.lignes[0].quantite > 1 ? 's' : ''}`}</p></div>
      {k.probleme && <div className="bloc jaune"><p className="t3">Problème signalé</p><p className="petit">{k.probleme}</p></div>}
      <div className="col" style={{ gap: 10 }}>{k.lignes.map((l) => <Ligne key={l.id} a={l.matiere_id ? `${l.nom}, ${kilos(l.quantite)}` : `${l.nom}, ${l.quantite}`} b={francs(l.montant)} />)}<Ligne a="Livraison" b={francs(k.livraison)} /><Ligne a="À payer" b={francs(k.total)} total /></div>
      <Nav i="phone" titre={NOM_OPERATEUR[p.operateur]} sous={p.telephone ? numeroLisible(p.telephone) : 'Ajouter un numéro'} vers="/moyens" />{c.d && !c.d.paiementReel && <p className="doux petit">{ARGENT}</p>}
    </>; }}</Attente>
  </Page>;
}
export function Abonnements() {
  const q = useLire('mesAbonnements'); const [f, setF] = useState<{ id: string; quoi: 'q' | 'j' | 'fin' } | null>(null); const [n, setN] = useState('');
  const regler = async (e: Parameters<typeof appeler<'reglerAbonnement'>>[1], m: string) => { if (await tenter(() => appeler('reglerAbonnement', e), m)) setF(null); }; const a = q.d?.find((x) => x.id === f?.id);
  return <Page titre="Mes abonnements" retour="/compte"
    feuille={a && f && (f.quoi === 'fin' ? <Feuille titre="Arrêter cet abonnement ?" fermer={() => setF(null)}><p className="doux">Les livraisons déjà préparées restent prévues. Vous pourrez recommencer quand vous voulez.</p><div className="rang"><Bouton genre="g" faire={() => setF(null)}>Garder</Bouton><Bouton faire={() => regler({ id: a.id, arreter: true }, 'Abonnement arrêté')}>Arrêter</Bouton></div></Feuille> : f.quoi === 'q' ? <Feuille titre="Changer la quantité" fermer={() => setF(null)}><Champ nom="Kilos à chaque livraison" type="numeric" v={n} changer={(v) => setN(v.replace(/\D/g, ''))} max={5} /><Bouton plein bloque={!Number(n)} faire={() => regler({ id: a.id, quantite_g: Number(n) * 1000 }, 'Quantité changée')}>Enregistrer</Bouton></Feuille> : <Feuille titre="Changer le jour" fermer={() => setF(null)}><div className="jours six">{JOURS.map((j, i) => <button key={j} type="button" aria-pressed={a.jour_semaine === i + 1} aria-label={j} onClick={() => regler({ id: a.id, jour_semaine: i + 1 }, 'Jour changé')}>{j.slice(0, 3)}</button>)}</div><Puces options={CRENEAUX.map((v) => ({ v, t: creneauLong(v) }))} valeur={a.creneau} choisir={(creneau) => regler({ id: a.id, creneau }, 'Heure changée')} /></Feuille>)}>
    <Attente q={q}>{(l) => (l.length ? <>{l.map((x) => { const js = JOURS[x.jour_semaine - 1]?.toLowerCase(); return <section key={x.id} className="col" style={{ gap: 18, paddingBottom: 12 }}><Article n={x.matiere.image} titre={x.matiere.nom} sous={`${kilos(x.quantite_g)} ${x.frequence === 'jour' ? 'chaque jour' : `chaque ${js}`}, ${x.creneau}`} t={96} /><h2 className="t2">Prochaines livraisons</h2><div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 10 }}>{x.dates.map((d, i) => <div key={d} className={`centre ${i ? '' : 'noir'}`} style={{ borderRadius: 22, padding: '14px 0', background: i ? 'var(--fond)' : undefined, fontSize: 13 }}>{jourCourt(d)}<b style={{ display: 'block', fontSize: 26, fontWeight: 800, lineHeight: 1.2 }}>{chiffre(d)}</b>{moisCourt(d)}</div>)}</div><div className="bloc"><Ligne a="Matière" b={francs(x.montant)} /><Ligne a="Livraison" b={francs(x.livraison)} /><Ligne a="À chaque fois" b={francs(x.total)} total /></div><div className="col" style={{ gap: 10 }}><Nav i="scale" titre="Changer la quantité" sous={kilos(x.quantite_g)} faire={() => { setN(String(Math.round(x.quantite_g / 1000))); setF({ id: x.id, quoi: 'q' }); }} />{x.frequence === 'semaine' && <Nav i="cal" titre="Changer le jour" sous={`${JOURS[x.jour_semaine - 1]}, ${x.creneau}`} faire={() => setF({ id: x.id, quoi: 'j' })} />}</div><div className="rang"><Bouton genre="g" faire={() => regler({ id: x.id, sauter: true }, 'Livraison sautée')}>Sauter la prochaine</Bouton><Bouton genre="g" faire={() => setF({ id: x.id, quoi: 'fin' })}>Arrêter</Bouton></div></section>; })}</> : <Vide image="paillette" titre="Aucun abonnement" texte="Mettez une matière au panier, puis choisissez une livraison chaque semaine ou chaque jour."><Bouton auto vers="/explorer">Choisir une matière</Bouton></Vide>)}</Attente>
  </Page>;
}
