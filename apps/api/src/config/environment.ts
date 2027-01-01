import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute } from 'node:path';
import { parse } from 'dotenv';
import { z } from 'zod';

const text = z.string().trim().min(1);
const serviceUrl = z.url({ protocol: /^https?$/ }).refine((s) => URL.parse(s)?.origin === s);
const integer = (max: number) => z.coerce.number().int().positive().max(max);
const origins = text.transform((s) => s.split(',').map((item) => item.trim())).pipe(z.array(serviceUrl));
const adminAuth = z.object({
  ADMIN_AUTH_PROVIDER: z.literal('custom-jwt'),
  ADMIN_JWT_SECRET: z.string().regex(/^[A-Za-z0-9_-]{43,}$/),
  ADMIN_JWT_TTL_SECONDS: integer(86400),
});
const core = z.object({
  REALTIME_PROVIDER: z.enum(['websocket', 'polling']).default('websocket'),
  REALTIME_TICK_MS: z.coerce.number().int().min(1000).max(10000).default(2000),
  REALTIME_ADMIN_POLL_MS: z.coerce.number().int().min(3000).max(60000).default(5000),
  REALTIME_CUSTOMER_POLL_MS: z.coerce.number().int().min(3000).max(60000).default(10000),
  COD_ENABLED: z.stringbool().default(true),
  ONLINE_PAYMENT_ENABLED: z.stringbool().default(false),
  PAYMENT_HOLD_MINUTES: integer(60).default(15),
  NODE_ENV: z.enum(['test', 'development', 'production']),
  HOST: text,
  PORT: integer(65535),
  WEB_ORIGINS: origins,
  ADMIN_ORIGINS: origins,
  CLIENT_URL: serviceUrl.optional(),
  SESSION_TTL_SECONDS: integer(86400),
  UPLOAD_MAX_BYTES: integer(52428800),
});
const sql = {
  DATABASE_URL: z
    .url({ protocol: /^postgres(ql)?$/ })
    .refine((s) => URL.parse(s)?.search === '', 'Set TLS using DATABASE_TLS, not URL options'),
  DATABASE_TLS: z.stringbool(),
  DATABASE_POOL_SIZE: integer(100),
  DATABASE_CONNECT_TIMEOUT_MS: integer(60000).default(12000),
  DATABASE_CA_BASE64: z.string().optional(),
};
const database = z.discriminatedUnion('DATABASE_PROVIDER', [
  z.object({ DATABASE_PROVIDER: z.enum(['supabase', 'postgres']), ...sql }),
  z.object({ DATABASE_PROVIDER: z.literal('embedded') }),
]);
const auth = z.discriminatedUnion('AUTH_PROVIDER', [
  z.object({
    AUTH_PROVIDER: z.literal('supabase'),
    SUPABASE_URL: serviceUrl,
    SUPABASE_PUBLISHABLE_KEY: text,
  }),
  z.object({ AUTH_PROVIDER: z.literal('demo') }),
]);
const storage = z.discriminatedUnion('STORAGE_PROVIDER', [
  z.object({
    STORAGE_PROVIDER: z.literal('supabase'),
    SUPABASE_URL: serviceUrl,
    SUPABASE_SECRET_KEY: text,
    SUPABASE_STORAGE_BUCKET: text,
  }),
  z.object({ STORAGE_PROVIDER: z.literal('memory') }),
  z.object({ STORAGE_PROVIDER: z.literal('local'), LOCAL_STORAGE_PATH: text.refine(isAbsolute) }),
]);
function checked<T>(schema: z.ZodType<T>, env: unknown, label: string): T {
  const result = schema.safeParse(env);
  if (!result.success)
    throw new Error(
      `Invalid ${label} configuration: ${[...new Set(result.error.issues.map((x) => x.path.join('.') || label))].join(', ')}. Check .env.example and supported providers.`,
    );
  return result.data;
}
export function validate(env: NodeJS.ProcessEnv, demo = false) {
  const vercel = env.VERCEL === '1';
  const runtime = checked(
    z.enum(['server', 'serverless']),
    env.API_RUNTIME ?? (vercel ? 'serverless' : 'server'),
    'API_RUNTIME',
  );
  if (vercel && (demo || runtime !== 'serverless')) throw new Error('Invalid Vercel runtime');
  const serverless = runtime === 'serverless';
  const cronSecret = serverless
    ? checked(z.string().regex(/^[A-Za-z0-9_-]{32,}$/), env.CRON_SECRET, 'CRON_SECRET')
    : undefined;
  const app = checked(
    core,
    serverless ? { HOST: '0.0.0.0', PORT: '3000', NODE_ENV: 'production', ...env } : env,
    'application',
  );
  if (vercel && app.NODE_ENV !== 'production') throw new Error('Vercel requires NODE_ENV=production');
  if (!app.COD_ENABLED && !app.ONLINE_PAYMENT_ENABLED) throw new Error('Enable a payment method');
  const gateway = app.ONLINE_PAYMENT_ENABLED
    ? checked(
        z.object({
          PAYMENT_PROVIDER: z.literal('razorpay'),
          PAYMENT_MODE: z.enum(['test', 'live']),
          RAZORPAY_KEY_ID: text,
          RAZORPAY_KEY_SECRET: text,
          RAZORPAY_WEBHOOK_SECRET: text.min(16),
        }),
        env,
        'online payments',
      )
    : undefined;
  if (
    gateway &&
    (!gateway.RAZORPAY_KEY_ID.startsWith(`rzp_${gateway.PAYMENT_MODE}_`) ||
      (gateway.PAYMENT_MODE === 'live' && (demo || app.NODE_ENV !== 'production')) ||
      (gateway.PAYMENT_MODE === 'test' && app.NODE_ENV === 'production'))
  )
    throw new Error('Invalid payment mode for this environment');
  const db = checked(database, env, 'DATABASE_PROVIDER / PostgreSQL');
  // Each serverless instance would otherwise reserve scarce shared session slots.
  // Direct URLs, custom ports, local servers and the migration connection are untouched.
  if (serverless && db.DATABASE_PROVIDER === 'supabase') {
    const url = new URL(db.DATABASE_URL);
    if (url.hostname.endsWith('.pooler.supabase.com') && (!url.port || url.port === '5432')) {
      const mode = checked(
        z.enum(['transaction', 'session']).default('transaction'),
        env.SUPABASE_POOL_MODE,
        'SUPABASE_POOL_MODE',
      );
      if (mode === 'transaction') {
        url.port = '6543';
        db.DATABASE_URL = url.href;
      }
    }
  }
  const identity = checked(auth, env, 'AUTH_PROVIDER');
  const files = checked(storage, env, 'STORAGE_PROVIDER');
  if (serverless && (files.STORAGE_PROVIDER === 'local' || demo))
    throw new Error('Invalid serverless storage or demo configuration');
  const admin = checked(
    adminAuth,
    demo ? { ...env, ADMIN_JWT_SECRET: randomBytes(48).toString('base64url') } : env,
    'admin authentication',
  );
  if (app.ADMIN_ORIGINS.some((url) => !app.WEB_ORIGINS.includes(url)))
    throw new Error('ADMIN_ORIGINS must be included in WEB_ORIGINS');
  // Only configured storefront origins can receive signup confirmations.
  const storefronts = app.WEB_ORIGINS.filter((origin) => {
    if (app.ADMIN_ORIGINS.includes(origin)) return false;
    if (app.NODE_ENV !== 'production') return true;
    const { hostname } = new URL(origin);
    return !/^(?:localhost|.*\.localhost|127\..*|\[::1\])$/i.test(hostname);
  });
  if (app.CLIENT_URL && !storefronts.includes(app.CLIENT_URL))
    throw new Error('Invalid CLIENT_URL. Use a customer origin from WEB_ORIGINS.');
  const dev = [
    db.DATABASE_PROVIDER === 'embedded',
    identity.AUTH_PROVIDER === 'demo',
    files.STORAGE_PROVIDER === 'memory',
  ];
  if (
    dev.some(Boolean) &&
    (!demo ||
      !dev.every(Boolean) ||
      app.NODE_ENV === 'production' ||
      app.HOST !== '127.0.0.1' ||
      app.WEB_ORIGINS.some((s) => !['localhost', '127.0.0.1'].includes(new URL(s).hostname)))
  )
    throw new Error('Demo adapters require the isolated local demo profile');
  if (
    app.NODE_ENV === 'production' &&
    (db.DATABASE_PROVIDER === 'embedded' ||
      !db.DATABASE_TLS ||
      [...app.WEB_ORIGINS, env.SUPABASE_URL].some((url) => url && !url.startsWith('https://')))
  )
    throw new Error('Production requires TLS');
  return {
    ...app,
    CLIENT_URL: app.CLIENT_URL ?? storefronts[0],
    admin,
    db,
    identity,
    files,
    gateway,
    demo: dev.every(Boolean),
    serverless,
    vercel,
    cronSecret,
  };
}
export type Settings = ReturnType<typeof validate>;
export const SETTINGS = Symbol('validated application settings');
export function readSettings() {
  if (process.env.VERCEL === '1') {
    if (process.env.COMMERCE_DEMO === 'true') throw new Error('Demo disabled on Vercel');
    return validate(process.env);
  }
  const demo = process.env.COMMERCE_DEMO === 'true';
  if (demo && process.env.NODE_ENV === 'production') throw new Error('Demo disabled in production');
  if (demo) return validate(parse(readFileSync('.env.demo')), true);
  if (existsSync('.env')) process.loadEnvFile('.env');
  return validate(process.env);
}
export function migrationSettings() {
  const url = process.env.MIGRATION_DATABASE_URL;
  if (!url) throw new Error('Set MIGRATION_DATABASE_URL for database administration');
  return checked(z.object(sql), { ...process.env, DATABASE_URL: url }, 'migration');
}
