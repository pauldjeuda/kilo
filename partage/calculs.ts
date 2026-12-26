/** Calculs purs : aucun accès à la base, à l'heure ou au réseau. Tous testés dans calculs.test.ts. */

/** Le Cameroun est à UTC+1 toute l'année. */
const DECALAGE = 3600_000;
export const jourDe = (d: Date) => new Date(d.getTime() + DECALAGE).toISOString().slice(0, 10);
export const heureDe = (iso: string) => { const d = new Date(new Date(iso).getTime() + DECALAGE); return `${d.getUTCHours()} h ${String(d.getUTCMinutes()).padStart(2, '0')}`; };
export const ajouterJours = (jour: string, n: number) => new Date(Date.parse(`${jour}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
/** 1 = lundi … 7 = dimanche */
export const jourSemaine = (jour: string) => new Date(`${jour}T12:00:00Z`).getUTCDay() || 7;
export const jourValide = (j: string) => /^\d{4}-\d{2}-\d{2}$/.test(j) && !Number.isNaN(Date.parse(`${j}T12:00:00Z`)) && new Date(`${j}T12:00:00Z`).toISOString().slice(0, 10) === j;

/** Kilo ne passe pas le dimanche. */
export function prochainsJours(aujourdhui: string, combien: number, depuis = 0): string[] {
  const r: string[] = [];
  for (let i = depuis; r.length < combien; i++) { const j = ajouterJours(aujourdhui, i); if (jourSemaine(j) !== 7) r.push(j); }
  return r;
}
/** Prochaine date d'un abonnement, strictement après `apres`. */
export function prochaineLivraison(apres: string, frequence: 'semaine' | 'jour', jour: number): string {
  for (let i = 1; i < 9; i++) { const j = ajouterJours(apres, i); const s = jourSemaine(j); if (frequence === 'jour' ? s !== 7 : s === jour) return j; }
  return ajouterJours(apres, 7);
}

/** Montant d'une matière : grammes × prix au kilo, arrondi au franc le plus proche. */
export const montantMatiere = (grammes: number, prixKg: number) => Math.round((grammes * prixKg) / 1000);

export const LIVRAISON_BASE = 1000;
export const LIVRAISON_COMPRIS_G = 50_000;
/** 1 000 F jusqu'à 50 kg, puis 10 F par kilo en plus. */
export const fraisLivraison = (grammes: number) => LIVRAISON_BASE + Math.ceil(Math.max(0, grammes - LIVRAISON_COMPRIS_G) / 1000) * 10;

/** Ce que coûte une semaine de livraisons (6 jours de passage), et ce qu'on gagne à tout recevoir en une fois. */
export function comparerFrequences(grammesParJour: number, prixKg: number) {
  const jour = 6 * (montantMatiere(grammesParJour, prixKg) + fraisLivraison(grammesParJour));
  const semaine = montantMatiere(grammesParJour * 6, prixKg) + fraisLivraison(grammesParJour * 6);
  return { jour, semaine, economie: Math.max(0, jour - semaine) };
}

/** Écart entre le poids annoncé et le poids mesuré, en pour cent. */
export const ecart = (estime: number, pese: number) => Math.round((Math.abs(pese - estime) / estime) * 100);
export const ECART_PHOTO = 30;
export const OBJECTIF_JOUR_G = 317_000;

/** +237 6XX XX XX XX ou 2XX XX XX XX : renvoie le numéro complet, ou null. */
export function telephone(brut: string): string | null {
  const n = brut.replace(/[\s.()-]/g, '').replace(/^00/, '+').replace(/^\+?237/, '');
  return /^(6[5-9]|62|2[23])\d{7}$/.test(n) ? `+237${n}` : null;
}
export const lireTelephone = (t: string) => t.replace(/^\+237(\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, '+237 $1 $2 $3 $4 $5');
/** L'opérateur d'après le début du numéro, quand il est connu. */
export function operateurDe(t: string): 'mtn' | 'orange' | null {
  const n = t.replace('+237', '');
  if (/^(67|68|65[0-4])/.test(n)) return 'mtn';
  if (/^(69|65[5-9])/.test(n)) return 'orange';
  return null;
}
export const NOM_OPERATEUR = { mtn: 'MTN MoMo', orange: 'Orange Money' } as const;
