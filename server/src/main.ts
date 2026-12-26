import { creer } from './application';
import { sourcePg } from './base';
import { lireReglages } from './reglages';

const r = lireReglages(process.env); const source = sourcePg(r.baseUrl); const { app, kilo } = await creer(source, r);
await app.listen(r.port, '0.0.0.0'); console.info(`Kilo écoute sur le port ${r.port}, mode ${r.mode}.`);
let occupe = false; const entretien = async () => { if (occupe) return; occupe = true; try { await kilo.entretien(); } catch (e) { console.error('Entretien', (e as Error).message); } finally { occupe = false; } };
void entretien(); const t = setInterval(entretien, 10 * 60_000);
for (const s of ['SIGTERM', 'SIGINT'] as const) process.once(s, async () => { clearInterval(t); await app.close(); await source.fermer(); process.exit(0); });
