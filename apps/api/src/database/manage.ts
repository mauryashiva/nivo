import { connect, migrate } from '@/adapters/database/postgres/connection';
import { migrationSettings, readSettings } from '@/config/environment';
import { seed } from '@/database/seed';

async function main() {
  const { db: config } = readSettings();
  if (config.DATABASE_PROVIDER === 'embedded') throw new Error('Demo database is ephemeral');
  const db = connect({ ...config, ...migrationSettings() });
  try {
    if (process.argv[2] === 'migrate') await migrate(db);
    else if (process.argv[2] === 'seed') await seed(db);
    else throw new Error('Choose migrate or seed');
  } finally {
    await db.onModuleDestroy();
  }
}
main().catch(() => {
  console.error('Database command failed. Check configuration, permissions and connectivity.');
  process.exitCode = 1;
});
