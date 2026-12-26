import pg from 'pg';
import { baseSql, type Base, type Moteur } from '../../partage/base';
import { MIGRATIONS } from '../../partage/modele';

type V = string | number | null;
export type Lien = { query(sql: string, v?: V[]): Promise<{ rows: Record<string, V>[] }> };
/** Un accès à PostgreSQL. `reserver` prête une connexion le temps d'une transaction. */
export type Source = Lien & { reserver<R>(f: (l: Lien) => Promise<R>): Promise<R>; fermer(): Promise<void> };

export function sourcePg(url: string): Source {
  const p = new pg.Pool({ connectionString: url, max: 10, idleTimeoutMillis: 30_000, connectionTimeoutMillis: 10_000, statement_timeout: 20_000 }); p.on('error', (e) => console.error('PostgreSQL', e.message));
  return { query: (s, v) => p.query(s, v), async reserver(f) { const c = await p.connect(); try { return await f(c); } finally { c.release(); } }, fermer: () => p.end() };
}
/** Un seul verrou pour toutes les écritures : numéros, stock et journal se suivent sans trou ni doublon, même avec deux serveurs. */
const VERROU = 'SELECT pg_advisory_xact_lock(20261226)';
async function transaction<R>(s: Source, f: (l: Lien) => Promise<R>): Promise<R> {
  return s.reserver(async (l) => { await l.query('BEGIN'); try { await l.query(VERROU); const r = await f(l); await l.query('COMMIT'); return r; } catch (e) { await l.query('ROLLBACK').catch(() => undefined); throw e; } });
}
const moteur = (l: Lien, s: Source | null): Moteur => ({
  signe: (n) => `$${n}`, async executer(q, v) { await l.query(q, v); }, async tout(q, v) { return (await l.query(q, v)).rows; },
  transaction: (f) => (s ? transaction(s, (x) => f(moteur(x, null))) : f(moteur(l, null))),
});
export const basePg = (s: Source): Base => baseSql(moteur(s, s));

export async function migrer(s: Source) {
  await s.query('CREATE TABLE IF NOT EXISTS migration (rang INTEGER PRIMARY KEY, faite_le TIMESTAMPTZ NOT NULL DEFAULT now())');
  await transaction(s, async (l) => { const n = Number((await l.query('SELECT COUNT(*) AS n FROM migration')).rows[0].n); for (let i = n; i < MIGRATIONS.length; i++) { for (const q of MIGRATIONS[i]) await l.query(q); await l.query('INSERT INTO migration (rang) VALUES ($1)', [i + 1]); } });
}
