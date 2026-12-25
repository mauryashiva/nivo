import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: './tests',
  timeout: 50000,
  use: { channel: 'chrome', trace: 'retain-on-failure' },
  workers: 1,
});
