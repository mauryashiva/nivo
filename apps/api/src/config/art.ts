import { join } from 'node:path';

// Vercel starts at the monorepo root. Resolve from src/config or dist/config.
export const artDirectory = join(__dirname, '../../public/art');
