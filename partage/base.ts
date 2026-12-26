import { TABLES, type Colonne, type Ligne, type Table } from './modele';

export type Filtre<T extends Table> = { [K in keyof Ligne<T>]?: Ligne<T>[K] | Ligne<T>[K][] };
export type Options<T extends Table> = { tri?: keyof Ligne<T> & string; inverse?: boolean; limite?: number };

/** Ce que les règles métier attendent d'une base, quelle qu'elle soit. */
export interface Base {
  lire<T extends Table>(table: T, id: string): Promise<Ligne<T> | null>;
  liste<T extends Table>(table: T, filtre?: Filtre<T>, options?: Options<T>): Promise<Ligne<T>[]>;
  ajouter<T extends Table>(table: T, ligne: Ligne<T>): Promise<Ligne<T>>;
  modifier<T extends Table>(table: T, id: string, champs: Partial<Ligne<T>>): Promise<void>;
  supprimer(table: Table, id: string): Promise<void>;
  /** Tout ou rien : si `f` échoue, rien n'est gardé. */
  transaction<R>(f: (b: Base) => Promise<R>): Promise<R>;
}

type Valeur = string | number | null;
/** Le strict nécessaire pour parler à une base SQL. `$1`, `$2`… (PostgreSQL) ou `?` (SQLite). */
export interface Moteur {
  signe(n: number): string;
  executer(sql: string, v: Valeur[]): Promise<void>;
  tout(sql: string, v: Valeur[]): Promise<Record<string, Valeur>[]>;
  transaction<R>(f: (m: Moteur) => Promise<R>): Promise<R>;
}

const colonnes = (t: Table) => TABLES[t] as unknown as Record<string, Colonne<unknown>>;
const versSql = (c: Colonne<unknown>, v: unknown): Valeur => (v === null || v === undefined ? null : c.genre === 'bool' ? (v ? 1 : 0) : c.genre === 'json' ? JSON.stringify(v) : (v as Valeur));
const depuisSql = <T extends Table>(t: T, r: Record<string, Valeur>): Ligne<T> => {
  const o: Record<string, unknown> = {};
  for (const [k, c] of Object.entries(colonnes(t))) { const v = r[k]; o[k] = v === null || v === undefined ? null : c.genre === 'bool' ? Number(v) === 1 : c.genre === 'json' ? JSON.parse(String(v)) : c.genre === 'entier' ? Number(v) : v; }
  return o as Ligne<T>;
};
/** Les noms de colonnes viennent du code, jamais de l'utilisateur ; on le vérifie quand même. */
const connue = (t: Table, c: string) => { if (!(c in colonnes(t))) throw new Error(`Colonne inconnue : ${t}.${c}`); return c; };

export function baseSql(m: Moteur): Base {
  const base: Base = {
    async lire(t, id) { const r = await m.tout(`SELECT * FROM ${t} WHERE id = ${m.signe(1)}`, [id]); return r[0] ? depuisSql(t, r[0]) : null; },
    async liste(t, filtre = {}, o = {}) {
      const v: Valeur[] = []; const ou: string[] = [];
      for (const [k, x] of Object.entries(filtre)) {
        if (x === undefined) continue;
        const c = colonnes(t)[connue(t, k)];
        if (Array.isArray(x)) { if (!x.length) return []; ou.push(`${k} IN (${x.map((y) => { v.push(versSql(c, y)); return m.signe(v.length); }).join(', ')})`); }
        else if (x === null) ou.push(`${k} IS NULL`);
        else { v.push(versSql(c, x)); ou.push(`${k} = ${m.signe(v.length)}`); }
      }
      const sql = `SELECT * FROM ${t}${ou.length ? ` WHERE ${ou.join(' AND ')}` : ''}${o.tri ? ` ORDER BY ${connue(t, o.tri)}${o.inverse ? ' DESC' : ''}` : ''}${o.limite ? ` LIMIT ${Math.trunc(o.limite)}` : ''}`;
      return (await m.tout(sql, v)).map((r) => depuisSql(t, r));
    },
    async ajouter(t, ligne) {
      const c = Object.keys(colonnes(t));
      await m.executer(`INSERT INTO ${t} (${c.join(', ')}) VALUES (${c.map((_, i) => m.signe(i + 1)).join(', ')})`, c.map((k) => versSql(colonnes(t)[k], (ligne as Record<string, unknown>)[k])));
      return ligne;
    },
    async modifier(t, id, champs) {
      const k = Object.keys(champs).filter((x) => (champs as Record<string, unknown>)[x] !== undefined); if (!k.length) return;
      await m.executer(`UPDATE ${t} SET ${k.map((x, i) => `${connue(t, x)} = ${m.signe(i + 1)}`).join(', ')} WHERE id = ${m.signe(k.length + 1)}`, [...k.map((x) => versSql(colonnes(t)[x], (champs as Record<string, unknown>)[x])), id]);
    },
    async supprimer(t, id) { await m.executer(`DELETE FROM ${t} WHERE id = ${m.signe(1)}`, [id]); },
    transaction: (f) => m.transaction((x) => f(baseSql(x))),
  };
  return base;
}

/** Base en mémoire : navigateur et tests. `garder` reçoit une copie après chaque transaction réussie. */
export function baseMemoire(depart?: string, garder?: (donnees: string) => void): Base {
  let d: Record<string, Record<string, Record<string, unknown>>> = depart ? JSON.parse(depart) : {};
  const t = (n: string) => (d[n] ??= {});
  let ouverte = false;
  const copie = <X>(x: X): X => (x === null || x === undefined ? x : JSON.parse(JSON.stringify(x)));
  const b: Base = {
    async lire(n, id) { return copie((t(n)[id] as never) ?? null); },
    async liste(n, filtre = {}, o = {}) {
      let r = Object.values(t(n)).filter((l) => Object.entries(filtre).every(([k, v]) => v === undefined || (Array.isArray(v) ? (v as unknown[]).includes(l[k]) : l[k] === v)));
      if (o.tri) { const k = o.tri; r = r.sort((a, c) => ((a[k] as string) < (c[k] as string) ? -1 : (a[k] as string) > (c[k] as string) ? 1 : 0)); if (o.inverse) r.reverse(); }
      return copie((o.limite ? r.slice(0, o.limite) : r) as never[]);
    },
    async ajouter(n, l) { const x = l as Record<string, unknown>; if (t(n)[x.id as string]) throw new Error(`Déjà présent : ${n}`); t(n)[x.id as string] = copie(x); return l; },
    async modifier(n, id, c) { const l = t(n)[id]; if (l) for (const [k, v] of Object.entries(c)) if (v !== undefined) l[k] = copie(v); },
    async supprimer(n, id) { delete t(n)[id]; },
    async transaction(f) {
      if (ouverte) return f(b);
      const avant = JSON.stringify(d); ouverte = true;
      try { const r = await f(b); garder?.(JSON.stringify(d)); return r; } catch (e) { d = JSON.parse(avant); throw e; } finally { ouverte = false; }
    },
  };
  return b;
}
