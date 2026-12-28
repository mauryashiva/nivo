// Vercel identifies the Nest entrypoint by its direct import of the framework.
import '@nestjs/core';
import { serve } from '@/app';
import { readSettings } from '@/config/environment';

async function main() {
  const settings = readSettings();
  await serve(settings);
}
main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : '';
  console.error(
    /^(Invalid |Demo |Production |Database unavailable)/.test(message)
      ? message
      : 'API startup failed. Check settings and database connectivity.',
  );
  process.exitCode = 1;
});
