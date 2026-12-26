import { useEffect, useState } from 'react';
import { Ic } from './icones';
type M = { id: number; texte: string; faux: boolean } | null;
let ecoute: ((m: M) => void) | null = null, n = 0, t: number | undefined;
/** Petit message en bas de l'écran. `faux` : quelque chose n'a pas marché. */
export function dire(texte: string, faux = false) { window.clearTimeout(t); derniereFausse = faux; ecoute?.({ id: ++n, texte, faux }); t = window.setTimeout(() => ecoute?.(null), faux ? 5000 : 2600); }
let derniereFausse = false;
/** Une erreur corrigée ne suit pas la personne sur l'écran suivant. */
export const taireErreur = () => { if (derniereFausse) ecoute?.(null); };
export function Messages() {
  const [m, setM] = useState<M>(null); useEffect(() => { ecoute = setM; return () => { ecoute = null; }; }, []);
  return m && <div className={`message${m.faux ? ' faux' : ''}`} role={m.faux ? 'alert' : 'status'} key={m.id}><div onClick={() => ecoute?.(null)}><Ic n={m.faux ? 'bell' : 'check'} e={2.4} /><span className="pousse">{m.texte}</span></div></div>;
}
