import { heureDe, jourDe, ajouterJours } from '../../partage/calculs';
const n = (x: number, d = 0) => x.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: Math.max(d, 1) }).replace(/\u202f/g, '\u00a0');
export const francs = (x: number) => `${n(x)}\u00a0F`;
export const kilos = (g: number, d = 0) => `${n(g / 1000, d)}\u00a0kg`;
export const nombre = (x: number) => n(x);
const lu = (j: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', { ...o, timeZone: 'UTC' }).format(new Date(`${j}T12:00:00Z`));
export const auj = () => jourDe(new Date());
export const jourLong = (j: string) => (j === auj() ? "Aujourd'hui" : j === ajouterJours(auj(), 1) ? 'Demain' : maj(lu(j, { weekday: 'long', day: 'numeric', month: 'long' })));
export const jourPlein = (j: string) => lu(j, { day: 'numeric', month: 'long', year: 'numeric' }).replace(/^1 /, '1er ');
export const jourCourt = (j: string) => maj(lu(j, { weekday: 'short' }).replace('.', ''));
export const moisCourt = (j: string) => lu(j, { month: 'short' });
export const chiffre = (j: string) => String(Number(j.slice(8)));
export const maj = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const quand = (iso: string) => { const j = jourDe(new Date(iso)); return j === auj() ? heureDe(iso) : lu(j, { day: 'numeric', month: 'short' }); };
export const quandLong = (iso: string) => `${jourLong(jourDe(new Date(iso)))}, ${heureDe(iso)}`;
export const JOURS = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
/** Minutes avant une heure annoncée. L'équipe l'a donnée elle-même : ce n'est pas un suivi par satellite. */
export const dans = (iso: string) => { const m = Math.round((Date.parse(iso) - Date.now()) / 60_000); return m <= 1 ? "D'un instant à l'autre" : m < 90 ? `Dans ${m} minutes` : `Vers ${heureDe(iso)}`; };
export const numeroLisible = (t: string) => t.replace(/^\+?(237)?(\d)(\d\d)(\d\d)(\d\d)(\d\d)$/, '$2 $3 $4 $5 $6');
