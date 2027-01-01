# Deploy Nivo on Vercel

Use three Vercel projects connected to the same Git repository. The NestJS API runs as one Node.js function. Supabase continues to store the database, customer identities and files. Admin sign-in still uses Nivo's own JWTs.

## Live updates

Run the existing database migration command before deploying the API. The migration adds private revision counters and transactional triggers. It does not enable Supabase Realtime or require Redis. Use a database adapter implementing `VersionRepository` if you change engines. It must publish the same revisions atomically with the corresponding writes.

Use [Fluid compute for WebSockets](https://vercel.com/docs/functions/websockets). Each frontend derives the public socket endpoint from its validated `API_ORIGIN` at build time. Allow direct WSS connections to that host in any additional browser or firewall policy. Keep `WEB_ORIGINS` and `ADMIN_ORIGINS` current. Rebuild both frontends if the API origin changes.

1. A visible page reads `/api/live?connect=1` or `/api/admin/live?connect=1` through its existing same-origin proxy. Session cookies stay on the frontend origin.
2. The browser connects to `/api/live/socket` on the API host and sends a signed 30-second ticket in the first frame. Never log that frame. The server sends only revision numbers. Order data is refetched using authenticated HTTPS.
3. Each API instance with subscribers checks shared revisions in one batch every two seconds by default. Connections renew after two minutes or earlier if the platform disconnects them. The client reconciles missed changes with an HTTP snapshot and retries with backoff.
4. To use HTTP alone set `REALTIME_PROVIDER=polling` on the API and redeploy. Defaults are five seconds for admins and ten for shoppers. Override intervals with the settings in `apps/api/.env.example`. Hidden tabs stop both transports and catch up when visible again.

Verify the socket receives frames in both apps. A working page alone can indicate HTTP fallback. Use the disposable demo with `pnpm exec playwright test tests/live.spec.ts` to exercise ordering, fulfillment and a blocked socket.

## 1. Prepare the workspace

- Choose Node.js 24.x for each project. Enable **Include source files outside of the Root Directory** for the shared pnpm packages. Use [Corepack](https://vercel.com/docs/package-managers) with `ENABLE_EXPERIMENTAL_COREPACK=1` to use the pnpm version pinned at the workspace root.
- Use stable HTTPS names. The examples below are placeholders. The default Vercel domains work too.
- Keep Vercel system environment variables enabled. Use separate preview data and secrets, and keep preview origins out of production.
- The API and storefront functions target Dublin (`dub1`) to stay close to the current database. If the database moves, update `regions` in both `apps/api/vercel.json` and `apps/client/vercel.json`. Leave the API framework and build settings in [vercel.json](../apps/api/vercel.json).

| Project     | Root directory | Framework | Build command            |
| ----------- | -------------- | --------- | ------------------------ |
| nivo-api    | `apps/api`     | NestJS    | Defined in `vercel.json` |
| nivo-admin  | `apps/admin`   | Next.js   | `pnpm run build`         |
| nivo-client | `apps/client`  | Next.js   | `pnpm run build`         |

Both frontend build scripts compile `@nivo/types` before Next.js starts. Use the default pnpm build command and leave the Next.js output directory at its default. A direct `next build` skips the shared package build.

The API builds the shared types and compiles TypeScript with decorator metadata and resolved aliases. [Vercel's NestJS integration](https://vercel.com/docs/frameworks/backend/nestjs) starts the compiled entry point. Leave function patterns unset. Vercel validates them before the build creates `dist/main.js`. The function includes the Indian PIN directory and sample product images. Keep the [project function duration](https://vercel.com/docs/functions/configuring-functions/duration) at 300 seconds for background jobs.

**Personal testing on Hobby.** The API uses [Vercel Schedules](https://vercel.com/docs/schedules/migrate-from-cron-jobs) with authenticated GET requests. Both jobs together use 4,464 scheduled runs in 31 days. The [Hobby allowance](https://vercel.com/docs/schedules/limits) is 5,000 runs per team per billing period, including manual runs and other projects. Hobby spreads each start across a 15-minute window, so expired holds can remain reserved until a later check.

**Commercial launch.** [Vercel Hobby](https://vercel.com/legal/terms) is for personal or non-commercial use. Before accepting real orders, use a commercial plan, restore payment checks to `* * * * *` and cleanup to `*/15 * * * *` in `schedules`, and redeploy. Keep signed webhooks active for prompt payment updates.

## 2. Prepare the database once

Back up the target database. Confirm the restricted runtime role `commerce_app` already exists and both local database URLs point to the intended Nivo database. Use the [provider guide](providers.md) for fresh installations. From the repository root run `pnpm db:migrate` once with the schema owner's URL in your private local API environment. This applies all pending migrations, including [job leases and upload tickets](../apps/api/supabase/migrations/20261228163000_serverless_operations.sql). Existing stores do not need a seed. Keep migration credentials out of Vercel.

## 3. Configure each project

Use [apps/api/.env.example](../apps/api/.env.example) for the complete list of backend settings. Add values to the API project's environment. Omit local host, port, demo flags, local storage paths and migration credentials. Set the following values for production, replacing the example origins.

```dotenv
NODE_ENV=production
API_RUNTIME=serverless
WEB_ORIGINS=https://shop.example.com,https://admin.example.com
CLIENT_URL=https://shop.example.com
ADMIN_ORIGINS=https://admin.example.com
DATABASE_PROVIDER=supabase
DATABASE_TLS=true
DATABASE_POOL_SIZE=3
AUTH_PROVIDER=supabase
STORAGE_PROVIDER=supabase
ADMIN_AUTH_PROVIDER=custom-jwt
```

- Use a limited `DATABASE_URL` from the [Supabase transaction pooler](https://supabase.com/docs/guides/database/connecting-to-postgres) for runtime traffic. Keep the pool small per instance and monitor connections. Use the session pooler or direct connection for migrations.
- With `DATABASE_PROVIDER=supabase`, serverless runtime URLs at `*.pooler.supabase.com:5432` automatically use transaction pooling on port 6543. Use `SUPABASE_POOL_MODE=session` only if a session-based feature requires it. The application uses unnamed queries and transaction-local settings. Local servers and migrations retain their configured URLs.
- Add the existing Supabase URL, publishable key, secret key and private bucket. Set the bucket file size limit to match `UPLOAD_MAX_BYTES`. Keep the session and admin lifetimes, admin JWT secret and upload limit from the API environment.
- Set the API's `CLIENT_URL` to the exact HTTPS storefront origin without a trailing slash. Include it in `WEB_ORIGINS` and exclude it from `ADMIN_ORIGINS`. Existing deployments default to the first eligible storefront in `WEB_ORIGINS`. In [Supabase Auth URL Configuration](https://supabase.com/docs/guides/auth/redirect-urls), set the production Site URL and allow each storefront redirect, including the local development origin if needed. Signup confirmations return to the storefront for sign-in. Request a fresh confirmation when testing a URL change.
- Generate a separate `CRON_SECRET` locally with `node -e "console.log(require('node:crypto').randomBytes(48).toString('base64url'))"`. Save it as a sensitive API variable. Never put this value in a URL or frontend setting. Redeploy after rotating it.
- For cash on delivery only, set `COD_ENABLED=true` and `ONLINE_PAYMENT_ENABLED=false`. For live online checkout, follow [Razorpay setup](payments.md) and use the API project's direct URL ending in `/api/payments/webhook`. Production rejects test keys. Confirm webhook delivery and automatic capture before accepting orders. Settle pending transactions before disabling an active gateway.
- In **both Next.js projects**, set `API_ORIGIN=https://api.example.com` without a path or trailing slash. In **admin** also set `NEXT_PUBLIC_STOREFRONT_URL=https://shop.example.com`. Browser calls use the existing same-origin rewrites. Rebuild both frontends after changing origins.
- In **client**, canonical links and social previews default to `https://nivo-client.vercel.app`. When switching domains, set `STOREFRONT_URL` to the public HTTPS storefront origin and rebuild the client.

## 4. Deploy and verify

Deploy the API first, then admin and client. Check production access for the frontends, server callbacks and scheduler. Stop any old timer-based worker connected to the same production database.

| Production GET path  | Frequency        | Purpose                                                 |
| -------------------- | ---------------- | ------------------------------------------------------- |
| `/api/jobs/payments` | Every 15 minutes | Check expired payment holds and pending refunds         |
| `/api/jobs/cleanup`  | Every 30 minutes | Delete unused product files and expired staging objects |

[Vercel Schedules](https://vercel.com/docs/schedules/migrate-from-cron-jobs) sends `Authorization: Bearer <CRON_SECRET>` to the production deployment. A request without the token should return 401. Check the first scheduled invocations for HTTP 200. A response with `skipped: true` means another invocation holds the job lease. Leases expire after six minutes if a function stops unexpectedly. Each job stops starting items after 210 seconds within the configured 300-second budget. Monitor failures, payment backlogs, storage cleanup and function timeouts. The built-in NestJS rate limiter is per instance. Configure shared ingress rate limits for sign-in, signup and upload endpoints.

Check `/api/catalog`, `/api/addresses/pin/401209`, customer and admin sign-in, and a draft image preview using a file above 4 MiB. Verify checkout and webhook retries in an isolated environment before launch.

### Catalog performance

Verify `/api/catalog/browse/cards`, `/api/catalog/browse/categories` and `/api/art/phone.webp` before switching storefront traffic. The inventory endpoint `/api/catalog` retains the full variant list.

The Next server reads the live catalog version once per render. Public pages and details use a 30-second cache and categories use one hour. Cache keys include the revision. Increment the revision in the same transaction as any new public catalog write, including category updates. Search terms, sessions, carts, orders and payment requests bypass this shared cache. The admin tab keeps setup for up to one minute and aggregate counts for ten seconds. Writes and sign-out clear these entries.

Include `apps/api/public/art` in the API bundle. When replacing a bundled WebP under the same filename, bump `artVersion` in `packages/types/src/display.ts` and rebuild the apps. The public API caches versioned art for a year. Published uploads use unique file IDs. Their WebP previews can remain in browser caches for five minutes and CDN caches for one hour after removal. Purge the CDN for urgent removals. Admin previews and original downloads stay private and uncached.

### File handling

Small uploads keep the existing API. For files above 4 MiB, admin requests a single-use ticket and sends the bytes straight to a private staging path using a [signed URL](https://supabase.com/docs/reference/javascript/file-buckets-createsigneduploadurl). This keeps large request bodies out of [Vercel Functions](https://vercel.com/docs/functions/limitations). The API accepts finalization for 20 minutes, checks the account, size and file signature, and writes a new private object. Staging objects become eligible for deletion after three hours. Downloads stream through the existing access checks. Keep signed URLs private.

### Local development

`pnpm dev` and `pnpm demo` retain in-process scheduling and ordinary uploads. Vercel selects serverless mode automatically. To simulate it outside Vercel use `API_RUNTIME=serverless` with a dedicated test database, remote storage and a fresh cron secret. Trigger both jobs manually or with a scheduler. Embedded demo storage and local disk are disabled in serverless mode.
