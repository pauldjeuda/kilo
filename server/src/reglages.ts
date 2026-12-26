import { telephone } from '../../partage/calculs';

export type Reglages = {
  port: number; baseUrl: string; mode: 'essai' | 'service'; admin: string; origines: string[];
  sms: { url: string; jeton: string } | null; paiement: { url: string; jeton: string; secret: string } | null;
};
/** Lit les variables d'environnement et refuse de démarrer si une manque. Aucun secret n'est écrit dans le code. */
export function lireReglages(e: NodeJS.ProcessEnv): Reglages {
  const manque: string[] = []; const lire = (n: string, oblige = true) => { const v = e[n]?.trim() ?? ''; if (!v && oblige) manque.push(n); return v; };
  const mode = lire('KILO_MODE', false) === 'service' ? 'service' : 'essai';
  const admin = telephone(lire('ADMIN_TELEPHONE')); if (e.ADMIN_TELEPHONE && !admin) manque.push('ADMIN_TELEPHONE (numéro camerounais complet)');
  const s = mode === 'service'; const sms = { url: lire('SMS_URL', s), jeton: lire('SMS_JETON', s) }; const p = { url: lire('PAIEMENT_URL', s), jeton: lire('PAIEMENT_JETON', s), secret: lire('PAIEMENT_SECRET', s) };
  const r: Reglages = { port: Number(e.PORT) || 3000, baseUrl: lire('DATABASE_URL'), mode, admin: admin ?? '', origines: ['https://localhost', 'capacitor://localhost', ...lire('ORIGINES', false).split(',').map((x) => x.trim()).filter(Boolean)], sms: sms.url && sms.jeton ? sms : null, paiement: p.url && p.jeton && p.secret ? p : null };
  for (const [n, u] of [['SMS_URL', sms.url], ['PAIEMENT_URL', p.url]] as const) if (u && !u.startsWith('https://')) manque.push(`${n} (adresse en https)`);
  if (manque.length) throw new Error(`Réglages à compléter : ${manque.join(', ')}. Voir server/.env.example.`);
  return r;
}
