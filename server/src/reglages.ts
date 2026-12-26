export type Reglages = {
  port: number; baseUrl: string; mode: 'essai' | 'service'; admin: string; projet: string; origines: string[];
  paiement: { url: string; jeton: string; secret: string } | null;
};
/** Lit les variables d'environnement et refuse de démarrer si une manque. Aucun secret n'est écrit dans le code. */
export function lireReglages(e: NodeJS.ProcessEnv): Reglages {
  const manque: string[] = []; const lire = (n: string, oblige = true) => { const v = e[n]?.trim() ?? ''; if (!v && oblige) manque.push(n); return v; };
  const mode = lire('KILO_MODE', false) === 'service' ? 'service' : 'essai';
  const admin = lire('ADMIN_EMAIL').toLowerCase(); if (admin && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(admin)) manque.push('ADMIN_EMAIL (adresse complète)');
  const s = mode === 'service'; const p = { url: lire('PAIEMENT_URL', s), jeton: lire('PAIEMENT_JETON', s), secret: lire('PAIEMENT_SECRET', s) };
  const r: Reglages = { port: Number(e.PORT) || 3000, baseUrl: lire('DATABASE_URL'), mode, admin, projet: lire('FIREBASE_PROJET', false) || 'kilo-6552b', origines: ['https://localhost', 'capacitor://localhost', ...lire('ORIGINES', false).split(',').map((x) => x.trim()).filter(Boolean)], paiement: p.url && p.jeton && p.secret ? p : null };
  if (p.url && !p.url.startsWith('https://')) manque.push('PAIEMENT_URL (adresse en https)');
  if (manque.length) throw new Error(`Réglages à compléter : ${manque.join(', ')}. Voir server/.env.example.`);
  return r;
}
