import { Capacitor } from '@capacitor/core';
/** « Pas de réseau » seulement si le téléphone le confirme : un serveur lent n'est pas une coupure. */
export async function enLigne(): Promise<boolean> {
  try { if (Capacitor.isNativePlatform()) return (await (await import('@capacitor/network')).Network.getStatus()).connected; } catch { /* dans le doute, il y a du réseau */ }
  return navigator.onLine !== false;
}
export function surChangement(f: (connecte: boolean) => void) {
  if (Capacitor.isNativePlatform()) { void import('@capacitor/network').then(({ Network }) => Network.addListener('networkStatusChange', (s) => f(s.connected))); return; }
  window.addEventListener('online', () => f(true)); window.addEventListener('offline', () => f(false));
}
