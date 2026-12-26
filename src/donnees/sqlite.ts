import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';
import { MIGRATIONS } from '../../partage/modele';
import { baseSql, type Base, type Moteur } from '../../partage/base';

const NOM = 'kilo';
/** Phrase secrète tirée au hasard sur le téléphone, rangée dans le coffre du système (Keystore, Trousseau). Personne ne la connaît. */
function secret() { const b = new Uint8Array(32); crypto.getRandomValues(b); return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join(''); }

export type Coffre = { lire(cle: string): Promise<string | null>; ecrire(cle: string, v: string | null): Promise<void> };
export async function ouvrirSqlite(): Promise<{ base: Base; coffre: Coffre }> {
  const sqlite = new SQLiteConnection(CapacitorSQLite);
  if (!(await sqlite.isSecretStored()).result) await sqlite.setEncryptionSecret(secret());
  const memes = (await sqlite.checkConnectionsConsistency()).result, ouverte = (await sqlite.isConnection(NOM, false)).result;
  const db = memes && ouverte ? await sqlite.retrieveConnection(NOM, false) : await sqlite.createConnection(NOM, true, 'secret', 1, false);
  await db.open();
  await db.execute('CREATE TABLE IF NOT EXISTS reglage (cle TEXT PRIMARY KEY, valeur TEXT NOT NULL);');
  const v = Number((((await db.query('PRAGMA user_version;')).values?.[0] ?? {}) as { user_version?: number }).user_version ?? 0);
  for (let i = v; i < MIGRATIONS.length; i++) { await db.execute(`${MIGRATIONS[i].join(';\n')};`); await db.execute(`PRAGMA user_version = ${i + 1};`); }

  let dedans = false;
  const moteur: Moteur = {
    signe: () => '?',
    async executer(sql, x) { await db.run(sql, x, false); },
    async tout(sql, x) { return (await db.query(sql, x)).values ?? []; },
    async transaction(f) {
      if (dedans) return f(moteur);
      dedans = true;
      try { await db.beginTransaction(); try { const r = await f(moteur); await db.commitTransaction(); return r; } catch (e) { await db.rollbackTransaction().catch(() => undefined); throw e; } } finally { dedans = false; }
    },
  };
  const coffre: Coffre = {
    async lire(c) { return ((await db.query('SELECT valeur FROM reglage WHERE cle = ?;', [c])).values?.[0] as { valeur: string } | undefined)?.valeur ?? null; },
    async ecrire(c, x) { if (x === null) await db.run('DELETE FROM reglage WHERE cle = ?;', [c]); else await db.run('INSERT OR REPLACE INTO reglage (cle, valeur) VALUES (?, ?);', [c, x]); },
  };
  return { base: baseSql(moteur), coffre };
}
