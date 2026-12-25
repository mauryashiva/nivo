import { createApp } from '@/app';
import { readSettings } from '@/config/environment';
import { AdminRepository } from '@/modules/admin/admin.ports';
import { digest, invitationCode } from '@/modules/admin/password';

async function setup() {
  const settings = readSettings();
  if (settings.demo) throw new Error('Use the demo login instead.');
  const app = await createApp(settings);
  try {
    const admins = app.get(AdminRepository);
    if (!(await admins.registration()).initial) {
      console.info('An administrator already exists. Sign in and open Users.');
      return;
    }
    const code = invitationCode();
    await admins.invite(digest(code), true, new Date(Date.now() + 15 * 60000));
    console.info(`Enter this private code under Set up first admin within 15 minutes.\n${code}`);
  } finally {
    await app.close();
  }
}
setup().catch(() => {
  console.error('Unable to prepare first admin setup. Check the database configuration and migrations.');
  process.exitCode = 1;
});
