import { Capacitor } from '@capacitor/core';
export type Fichier = { type: string; nom: string; donnees: string };

const lire = (b: Blob) => new Promise<string>((ok, non) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => non(new Error('Ce fichier est illisible.')); r.readAsDataURL(b); });
/** Une photo est réduite à 1 280 px : elle part vite, et ne garde ni la position ni l'heure cachées dans le fichier. */
export async function preparerFichier(f: File): Promise<Fichier> {
  if (f.type === 'application/pdf') { if (f.size > 1_150_000) throw new Error('Ce PDF dépasse 1,1 Mo. Prenez une photo du document à la place.'); return { type: f.type, nom: f.name.slice(0, 110), donnees: await lire(f) }; }
  if (!f.type.startsWith('image/')) throw new Error('Choisissez une photo ou un PDF.');
  const url = URL.createObjectURL(f);
  try {
    const i = new Image(); i.src = url; await i.decode().catch(() => { throw new Error('Cette photo est illisible.'); });
    for (const [cote, q] of [[1280, 0.75], [1000, 0.6]] as const) {
      const k = Math.min(1, cote / Math.max(i.naturalWidth, i.naturalHeight)); const c = document.createElement('canvas'); c.width = Math.round(i.naturalWidth * k); c.height = Math.round(i.naturalHeight * k);
      c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height); const b = await new Promise<Blob | null>((ok) => c.toBlob(ok, 'image/jpeg', q));
      if (b && b.size < 1_150_000) return { type: 'image/jpeg', nom: 'photo.jpg', donnees: await lire(b) };
    }
    throw new Error('Cette photo est trop lourde.');
  } finally { URL.revokeObjectURL(url); }
}

const base64 = (texte: string) => { const o = new TextEncoder().encode(texte); let s = ''; for (let i = 0; i < o.length; i += 8192) s += String.fromCharCode(...o.subarray(i, i + 8192)); return btoa(s); };
/** Donne un fichier à la personne : feuille de partage sur téléphone, téléchargement dans le navigateur. */
export async function donnerFichier(nom: string, type: string, contenu: { texte: string } | { base64: string }) {
  const d = 'texte' in contenu ? base64(contenu.texte) : contenu.base64;
  if (!Capacitor.isNativePlatform()) { const a = document.createElement('a'); const o = Uint8Array.from(atob(d), (c) => c.charCodeAt(0)); a.href = URL.createObjectURL(new Blob([o], { type })); a.download = nom; a.click(); window.setTimeout(() => URL.revokeObjectURL(a.href), 5000); return; }
  const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
  const { uri } = await Filesystem.writeFile({ path: nom, data: d, directory: Directory.Cache });
  try { await Share.share({ title: nom, url: uri }); } catch { /* partage fermé par la personne */ } finally { window.setTimeout(() => void Filesystem.deleteFile({ path: nom, directory: Directory.Cache }).catch(() => undefined), 60_000); }
}
const cellule = (v: unknown) => { const s = String(v ?? ''); const sur = /^[=+\-@\t\r]/.test(s) && typeof v === 'string' ? `'${s}` : s; return /[";\n]/.test(sur) ? `"${sur.replace(/"/g, '""')}"` : sur; };
/** Tableau lisible par Excel en français (point-virgule, virgule décimale, accents). */
export const csv = (l: Record<string, unknown>[]) => (l.length ? `\uFEFF${[Object.keys(l[0]), ...l.map((x) => Object.values(x).map((v) => (typeof v === 'number' ? String(v).replace('.', ',') : v)))].map((r) => r.map(cellule).join(';')).join('\r\n')}` : '');
