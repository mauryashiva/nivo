import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

test('SDKs and provider settings stay out of the application and browser packages', () => {
  const paths = [
    'src/modules',
    '../client/src',
    '../admin/src',
    '../../packages/ui/src',
    '../../packages/types/src',
    '../../packages/api-client/src',
  ];
  for (const folder of paths) {
    for (const filename of readdirSync(folder, { recursive: true, encoding: 'utf8' })) {
      if (!/\.tsx?$/.test(filename)) continue;
      const path = join(folder, filename);
      const source = readFileSync(path, 'utf8');
      assert.doesNotMatch(source, /['"](?:@supabase\/|pg['"]|@electric-sql\/|@\/adapters\/)/, path);
      assert.doesNotMatch(
        source,
        /\b(?:SUPABASE_\w+|DATABASE_URL|AUTH_PROVIDER|STORAGE_PROVIDER|DATABASE_PROVIDER)\b/,
        path,
      );
    }
  }
});
