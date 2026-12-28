import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Pool, type PoolClient } from 'pg';
import type { Settings } from '@/config/environment';

export type Query = {
  rows<T>(sql: string, params?: unknown[]): Promise<T[]>;
  exec(sql: string): Promise<void>;
};
export type Database = Query & {
  transaction<T>(work: (tx: Query) => Promise<T>): Promise<T>;
  onModuleDestroy(): Promise<void>;
};
function query(client: Pool | PoolClient): Query {
  return {
    async rows<T>(sql: string, params: unknown[] = []) {
      return (await client.query(sql, params)).rows as T[];
    },
    async exec(sql) {
      await client.query(sql);
    },
  };
}
export function connect(
  config: Exclude<Settings['db'], { DATABASE_PROVIDER: 'embedded' }>,
  onPool?: (pool: Pool) => void,
): Database {
  const pool = new Pool({
    connectionString: config.DATABASE_URL,
    max: config.DATABASE_POOL_SIZE,
    idleTimeoutMillis: 5000,
    connectionTimeoutMillis: config.DATABASE_CONNECT_TIMEOUT_MS,
    statement_timeout: 12000,
    ssl: config.DATABASE_TLS
      ? {
          rejectUnauthorized: true,
          ca: config.DATABASE_CA_BASE64
            ? Buffer.from(config.DATABASE_CA_BASE64, 'base64').toString()
            : undefined,
        }
      : false,
  });
  pool.on('error', () => console.error('PostgreSQL connection lost'));
  onPool?.(pool);
  return {
    ...query(pool),
    onModuleDestroy: () => pool.end(),
    async transaction(work) {
      const client = await pool.connect();
      try {
        await client.query('begin');
        const result = await work(query(client));
        await client.query('commit');
        return result;
      } catch (e) {
        await client.query('rollback');
        throw e;
      } finally {
        client.release();
      }
    },
  };
}
export async function migrate(db: Database) {
  const dir = resolve('supabase/migrations');
  await db.transaction(async (tx) => {
    await tx.exec(
      'create schema if not exists commerce_meta; revoke all on schema commerce_meta from public; create table if not exists commerce_meta.migrations (name text primary key); lock table commerce_meta.migrations in exclusive mode;',
    );
    for (const name of readdirSync(dir)
      .filter((file) => file.endsWith('.sql'))
      .sort()) {
      if ((await tx.rows('select name from commerce_meta.migrations where name=$1', [name])).length)
        continue;
      await tx.exec(readFileSync(resolve(dir, name), 'utf8'));
      await tx.rows('insert into commerce_meta.migrations(name) values($1)', [name]);
    }
  });
}
