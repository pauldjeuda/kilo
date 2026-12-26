import { Capacitor, registerPlugin } from '@capacitor/core';
import { creerEtat } from './crochets';

/** Mise à jour de la version donnée hors magasin. Le fichier n'est installé que si son empreinte est celle publiée avec lui. */
type Api = { info(): Promise<{ edition: string }>; peutInstaller(): Promise<{ autorise: boolean }>; ouvrirReglages(): Promise<void>; sha256(): Promise<{ sha256: string }>; installer(): Promise<void>; nettoyer(): Promise<void> };
const Natif = registerPlugin<Api>('KiloMaj');
const DEPOT = 'pauldjeuda/kilo', FICHIER = 'kilo-maj.apk';
export type Maj = { code: number; version: string; url: string; sha: string; taille: number };
const etat = creerEtat<{ info: Maj | null; pct: number | null; etat: string | null }>({ info: null, pct: null, etat: null });
export const useMaj = etat.utiliser;

/** Lit une publication GitHub. `null` au moindre doute. */
export function lireRelease(json: unknown): Maj | null {
  const r = json as { tag_name?: string; draft?: boolean; prerelease?: boolean; assets?: { name?: string; browser_download_url?: string; size?: number; digest?: string }[] } | null;
  const m = /^v1\.0\.(\d+)$/.exec(r?.tag_name ?? ''); if (!r || !m || r.draft || r.prerelease || !Array.isArray(r.assets)) return null;
  const version = `1.0.${m[1]}`; const a = r.assets.find((x) => x.name === `Kilo-v${version}.apk`); const sha = /^sha256:([0-9a-f]{64})$/i.exec(a?.digest ?? '')?.[1]?.toLowerCase();
  return a?.browser_download_url === `https://github.com/${DEPOT}/releases/download/v${version}/Kilo-v${version}.apk` && sha ? { code: Number(m[1]), version, url: a.browser_download_url, sha, taille: a.size ?? 0 } : null;
}
const android = () => Capacitor.getPlatform() === 'android';
export async function versionInstallee(): Promise<{ nom: string; code: number }> { if (!Capacitor.isNativePlatform()) return { nom: '', code: 0 }; try { const i = await (await import('@capacitor/app')).App.getInfo(); return { nom: i.version, code: Number(i.build) }; } catch { return { nom: '', code: 0 }; } }
export async function chercherMaj() {
  if (!android()) return;
  try {
    if ((await Natif.info()).edition !== 'direct') return; await Natif.nettoyer(); const { code } = await versionInstallee(); if (!code) return;
    const c = new AbortController(); const t = window.setTimeout(() => c.abort(), 8000); const r = await fetch(`https://api.github.com/repos/${DEPOT}/releases/latest`, { signal: c.signal, cache: 'no-store' }).finally(() => window.clearTimeout(t));
    const info = r.ok ? lireRelease(await r.json()) : null; if (info && info.code > code) etat.mettre({ info });
  } catch { /* sans réseau : on réessaiera au prochain démarrage */ }
}
export async function installerMaj() {
  const { info } = etat.lire(); if (!info) return; const fin = (e: string) => etat.mettre({ pct: null, etat: e });
  try {
    if (!(await Natif.peutInstaller()).autorise) { fin('Autorisez Kilo à installer des applications, revenez ici, puis touchez Installer.'); await Natif.ouvrirReglages(); return; }
    const { Filesystem, Directory } = await import('@capacitor/filesystem'); etat.mettre({ pct: 0, etat: 'Téléchargement' }); await Natif.nettoyer();
    const e = await Filesystem.addListener('progress', (p) => { if (p.contentLength > 0) etat.mettre({ pct: Math.min(100, Math.round((p.bytes / p.contentLength) * 100)) }); });
    try { await Filesystem.downloadFile({ url: info.url, path: FICHIER, directory: Directory.Cache, progress: true }); } catch { return fin('Le téléchargement s\'est arrêté. Vérifiez votre connexion et réessayez.'); } finally { await e.remove(); }
    if ((await Natif.sha256()).sha256 !== info.sha) { await Natif.nettoyer(); return fin('Le fichier reçu n\'est pas complet. Il n\'a pas été installé.'); }
    await Natif.installer(); fin('Suivez les étapes d\'Android.');
  } catch { fin('L\'installation n\'a pas démarré. Réessayez.'); }
}
