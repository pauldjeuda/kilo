import { IonApp, IonPage, IonRouterOutlet, setupIonicReact } from '@ionic/react';
import { IonReactRouter } from '@ionic/react-router';
import { useEffect, useState, useSyncExternalStore, type FC, type ReactElement } from 'react';
import { Route, useParams } from 'react-router';
import '@ionic/react/css/core.css';
import '@fontsource/manrope/latin-500.css';
import '@fontsource/manrope/latin-600.css';
import '@fontsource/manrope/latin-700.css';
import '@fontsource/manrope/latin-800.css';
import './ui/kilo.css';
import type { Role } from '../partage/modele';
import { abonner, connecte } from './donnees/client';
import { useLire, useMoi } from './donnees/crochets';
import { accueil } from './donnees/etats';
import { Messages } from './ui/message';
import { accueilDe, RetourAndroid, useAller } from './ui/navigation';
import { Attente, Page } from './ui/composants';
import * as D from './pages/demarrage';
import * as B from './pages/boutique';
import * as C from './pages/commandes';
import * as V from './pages/vendre';
import * as E from './pages/equipe';
import * as P from './pages/petrole';
import * as A from './pages/admin';
import * as M from './pages/compte';

setupIonicReact({ mode: 'md', hardwareBackButton: false });

/**
 * Envoie vers un autre écran, une seule fois, et seulement si l'écran qui le demande est celui qu'on voit.
 * Ionic garde les anciens écrans en mémoire : le <Navigate> habituel y continuerait à rediriger et bloquerait le menu.
 */
function Partir({ vers }: { vers: string }) {
  const aller = useAller(); const [ici] = useState(() => location.pathname);
  useEffect(() => { if (location.pathname === ici && ici !== vers) aller.repartir(vers); }, [aller, ici, vers]); return <IonPage className="kilo" />;
}
const CLIENTS: Role[] = ['client', 'entreprise', 'petrole'], TERRAIN: Role[] = ['equipe', 'admin'], TOUS: Role[] = [...CLIENTS, ...TERRAIN];
/** Un écran n'est dessiné que pour les comptes qui y ont droit. Le vrai contrôle est refait dans les règles. */
function Garde({ roles, children }: { roles: Role[]; children: ReactElement }) {
  const c = useSyncExternalStore(abonner, connecte); const moi = useMoi(); const q = useLire(c ? 'moi' : null);
  if (!c) return <Partir vers="/connexion" />;
  if (!moi) return <Page titre=""><Attente q={q}>{() => null}</Attente></Page>;
  if (!moi.utilisateur.nom) return <Partir vers="/profil" />;
  return roles.includes(moi.utilisateur.role) ? children : <Partir vers={accueilDe(moi.utilisateur.role)} />;
}
const Un: FC<{ C: FC<{ id: string }> }> = ({ C: X }) => { const { id } = useParams(); return <X key={id} id={id!} />; };
const Famille = () => { const { famille } = useParams(); return <B.Explorer key={famille} famille={famille} />; };
const Infos = () => { const { quoi } = useParams(); return <D.Informations quoi={quoi === 'entreprise' || quoi === 'petrole' ? quoi : 'client'} />; };
function Depart() { const moi = useMoi(); const q = useLire(connecte() ? 'moi' : null); if (!connecte()) return <Partir vers={accueil.lire().vu ? '/connexion' : '/decouvrir'} />; return moi ? <Partir vers={moi.utilisateur.nom ? accueilDe(moi.utilisateur.role) : '/profil'} /> : <Page titre=""><Attente q={q}>{() => null}</Attente></Page>; }

type R = [string, ReactElement];
const LIBRES: R[] = [['/decouvrir', <D.Decouvrir />], ['/connexion', <D.Connexion />], ['/inscription', <D.Inscription />], ['/confirmer-email', <D.ConfirmerEmail />], ['/accord', <D.AccordPage />], ['/mot-de-passe', <D.MotDePasseOublie />], ['/profil', <D.Profil />], ['/informations/:quoi', <Infos />], ['/confidentialite', <M.Confidentialite />]];
const GARDES: [Role[], R[]][] = [
  [CLIENTS, [
    ['/accueil', <B.Accueil />], ['/recherche', <B.Recherche />], ['/explorer', <B.Explorer />], ['/explorer/:famille', <Famille />], ['/article/:id', <Un C={B.FicheArticle} />], ['/avis/:id', <Un C={B.AvisPage} />], ['/favoris', <B.Favoris />], ['/panier', <B.Panier />],
    ['/commander', <C.Commander />], ['/commander/adresse', <C.Adresses choisir />], ['/commander/frequence', <C.FrequencePage />], ['/commander/paiement', <C.PaiementPage />], ['/commande-validee/:id', <Un C={C.Validee} />], ['/commandes', <C.Commandes />], ['/commande/:id', <Un C={C.Suivi} />], ['/reception/:id', <Un C={C.Reception} />], ['/abonnements', <C.Abonnements />], ['/adresses', <C.Adresses />], ['/moyens', <C.Moyens />],
    ['/vendre', <V.Vendre />], ['/vendre/quantite', <V.VendreQuantite />], ['/vendre/lieu', <V.VendreLieu />], ['/vendre/recap', <V.VendreRecap />], ['/collecte/:id', <Un C={V.Collecte} />], ['/confirmer/:id', <Un C={V.Confirmer} />], ['/recu/:id', <Un C={V.Recu} />], ['/gains', <V.Gains />], ['/petrole', <P.Petrole />],
  ]],
  [TERRAIN, [['/tournee', <E.Tournee />], ['/arret/:id', <Un C={E.ArretPage} />], ['/pesees', <E.Pesees />], ['/peser/:id', <Un C={E.Peser} />], ['/livraisons', <E.Livraisons />]]],
  [['petrole'], [['/permis', <P.PermisPage />], ['/lots', <P.Lots />], ['/lot/:id', <Un C={P.LotPage} />], ['/ceder', <P.Ceder />], ['/manifestes', <P.Manifestes />], ['/manifeste/:id', <Un C={P.Manifeste} />]]],
  [['admin'], [['/admin/activite', <A.Activite />], ['/admin/permis', <A.AdminPermis />], ['/admin/permis/:id', <Un C={A.AdminPermisUn} />], ['/admin/prix', <A.AdminPrix />], ['/admin/stock', <A.Stock />], ['/admin/membres', <A.Membres />], ['/admin/clients', <A.Clients />], ['/admin/registre', <A.Registre />], ['/admin/journal', <A.Journal />]]],
  [TOUS, [['/compte', <M.Compte />], ['/comptes', <M.Comptes />], ['/securite', <M.Securite />], ['/notifications', <M.Notifications />], ['/donnees', <M.Donnees />], ['/aide', <M.Aide />]]],
];
/** IonRouterOutlet n'accepte que des <Route>, jamais `false` ni `null` : une seule liste, sans condition. */
const ROUTES = [<Route key="/" path="/" element={<Depart />} />, ...LIBRES.map(([p, e]) => <Route key={p} path={p} element={e} />), ...GARDES.flatMap(([roles, l]) => l.map(([p, e]) => <Route key={p} path={p} element={<Garde roles={roles}>{e}</Garde>} />)), <Route key="*" path="*" element={<Partir vers="/" />} />];

export default function App() {
  const role = useMoi()?.utilisateur.role;
  return <IonApp><IonReactRouter><RetourAndroid role={role} /><IonRouterOutlet>{ROUTES}</IonRouterOutlet></IonReactRouter><Messages /></IonApp>;
}
