import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { Entree, Nom, Sortie } from '../../partage/regles';
import { abonner, appeler, caches, cleDe, connecte, ecrireReglage, lireReglage, numeroVersion } from './client';

/** Lit une donnée et la garde à jour. `d` est vide pendant le premier chargement. */
export function useLire<N extends Nom>(nom: N | null, entree?: Entree<N>) {
  const v = useSyncExternalStore(abonner, numeroVersion); const cle = cleDe(nom, entree);
  const [e, setE] = useState<{ cle: string; d?: Sortie<N>; erreur?: string }>({ cle, d: caches.get(cle) as Sortie<N> | undefined });
  const [essai, setEssai] = useState(0); const dernier = useRef(0);
  useEffect(() => {
    if (!nom) return; const n = ++dernier.current;
    appeler(nom, entree).then((d) => { caches.set(cle, d); if (n === dernier.current) setE({ cle, d }); }, (x: Error) => { if (n === dernier.current) setE((p) => ({ cle, d: p.cle === cle ? p.d : undefined, erreur: x.message })); });
    return () => { dernier.current++; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cle, v, essai]);
  const m = e.cle === cle ? e : { cle, d: caches.get(cle) as Sortie<N> | undefined, erreur: undefined };
  return { d: m.d, erreur: m.erreur, relire: useCallback(() => setEssai((x) => x + 1), []) };
}
export const useMoi = () => useLire(connecte() ? 'moi' : null).d as Sortie<'moi'> | undefined;

/** Petit état partagé entre plusieurs écrans, gardé sur le téléphone si un nom est donné. */
export function creerEtat<T>(depart: T, nom?: string) {
  let v = depart; const s = new Set<() => void>();
  const mettre = (f: Partial<T> | ((x: T) => T)) => { v = typeof f === 'function' ? f(v) : { ...v, ...f }; s.forEach((x) => x()); if (nom) void ecrireReglage(nom, JSON.stringify(v)); };
  return { lire: () => v, mettre, vider: () => mettre(() => depart), charger: async () => { if (!nom) return; const g = await lireReglage(nom); if (g) { v = { ...depart, ...JSON.parse(g) }; s.forEach((x) => x()); } }, utiliser: () => useSyncExternalStore((f) => { s.add(f); return () => { s.delete(f); }; }, () => v) };
}
