import { PGlite, type Transaction } from '@electric-sql/pglite';
import { Admins } from '@/adapters/database/postgres/admin.repository';
import { type Database, migrate, type Query } from '@/adapters/database/postgres/connection';
import { seed } from '@/database/seed';
import { hashPassword } from '@/modules/admin/password';

function query(pg: PGlite | Transaction): Query {
  return {
    async rows<T>(sql: string, params: unknown[] = []) {
      return (await pg.query<T>(sql, params)).rows;
    },
    async exec(sql) {
      await pg.exec(sql);
    },
  };
}
export async function embedded(): Promise<Database> {
  const pg = new PGlite();
  const db: Database = {
    ...query(pg),
    onModuleDestroy: () => pg.close(),
    transaction: (work) => pg.transaction((tx) => work(query(tx))),
  };
  await migrate(db);
  await seed(db);
  await new Admins(db).create(
    {
      firstName: 'Demo',
      lastName: 'Admin',
      username: 'admin',
      phone: '9000000000',
      email: 'admin@example.test',
    },
    await hashPassword('demo-only-admin'),
  );
  return db;
}
