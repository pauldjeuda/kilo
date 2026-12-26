import { App as Systeme } from '@capacitor/app';
import { useIonRouter } from '@ionic/react';
import { useEffect, useMemo, useRef, type ReactNode, type AnchorHTMLAttributes } from 'react';
import type { Role } from '../../partage/modele';
import { taireErreur } from './message';

export const accueilDe = (r?: Role) => (r === 'equipe' ? '/tournee' : r === 'admin' ? '/admin/activite' : '/accueil');
/** Se déplacer : avancer, remplacer (menu du bas), ou revenir. */
export function useAller() {
  const r = useIonRouter(); const v = useRef(r); v.current = r;
  return useMemo(() => Object.assign((p: string) => { taireErreur(); v.current.push(p, 'forward', 'push'); }, {
    menu: (p: string) => { if (location.pathname !== p) v.current.push(p, 'none', 'replace'); },
    remplacer: (p: string) => v.current.push(p, 'forward', 'replace'),
    /** Remplace l'écran `ici`, seulement s'il est encore devant : un écran gardé en arrière-plan ne doit déplacer personne. */
    remplacerDepuis: (ici: string, p: string) => { if (location.pathname === ici) v.current.push(p, 'forward', 'replace'); },
    repartir: (p: string) => v.current.push(p, 'root', 'replace'),
    retour: (sinon: string) => { if (v.current.canGoBack()) v.current.goBack(); else v.current.push(sinon, 'back', 'replace'); },
  }), []);
}
export function Aller({ vers, menu, children, ...p }: { vers: string; menu?: boolean; children: ReactNode } & Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href'>) {
  const aller = useAller(); return <a {...p} href={vers} onClick={(e) => { e.preventDefault(); if (menu) aller.menu(vers); else aller(vers); }}>{children}</a>;
}

/** Les fenêtres ouvertes, la plus récente en dernier : le bouton Retour ferme celle-là d'abord. */
const fenetres: (() => void)[] = [];
export function useFenetre(fermer: () => void) { const f = useRef(fermer); f.current = fermer; useEffect(() => { const g = () => f.current(); fenetres.push(g); return () => { fenetres.splice(fenetres.indexOf(g), 1); }; }, []); }
const RACINES = ['/accueil', '/tournee', '/admin/activite', '/connexion', '/decouvrir', '/'];
export function RetourAndroid({ role }: { role?: Role }) {
  const aller = useAller(); const r = useRef(role); r.current = role;
  useEffect(() => {
    const f = () => {
      const a = document.activeElement as HTMLElement | null; if (a && /^(INPUT|TEXTAREA)$/.test(a.tagName) && !/checkbox|range/.test((a as HTMLInputElement).type)) { a.blur(); return; }
      if (fenetres.length) { fenetres[fenetres.length - 1](); return; }
      if (RACINES.includes(location.pathname)) { void Systeme.exitApp(); return; }
      aller.retour(accueilDe(r.current));
    };
    const s = Systeme.addListener('backButton', f); window.addEventListener('kilo:retour', f); return () => { void s.then((x) => x.remove()); window.removeEventListener('kilo:retour', f); };
  }, [aller]);
  return null;
}
