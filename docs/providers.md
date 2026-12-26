# Infrastructure and operations

## Configure Supabase

1. Choose a dedicated Supabase project. Copy `apps/api/.env.example` to `apps/api/.env` if missing. Set the three provider selectors to `supabase`. Supply the project origin without a trailing slash, the publishable key for sign-in and the backend secret for storage. Never put these keys in either Next app. Supabase [documents the privileged access of secret keys](https://supabase.com/docs/guides/getting-started/api-keys).
2. Enable email/password sign-in, set your correct site URL and configure email confirmation. Create a **private** Storage bucket matching `SUPABASE_STORAGE_BUCKET`. The Nest API authorizes reads and writes. See [bucket access models](https://supabase.com/docs/guides/storage/buckets/fundamentals).
3. Set `DATABASE_URL` to a limited application login and `MIGRATION_DATABASE_URL` to a separate schema owner with DDL privileges. Use a direct connection or session pooler for management. Both URLs must reference the same database. Percent-encode credentials and omit URL query parameters. Set `DATABASE_TLS=true` and use `DATABASE_CA_BASE64` if your endpoint needs a custom CA. Size the pool across all replicas. See [Supabase connection options](https://supabase.com/docs/guides/database/connecting-to-postgres).
4. From the root run `pnpm db:migrate`. The runner serializes migrations with an exclusive lock, applies pending SQL files in a transaction and records them in `commerce_meta.migrations`. Use this runner consistently. Do not replay the same files through a second migration tool. For a sample development catalog run `pnpm db:seed`. The seed inserts missing example IDs without replacing existing inventory.
5. Keep `commerce` and `commerce_meta` outside all schemas exposed by the Data API. The app uses direct SQL. Review [Supabase schema exposure and RLS](https://supabase.com/docs/guides/api/securing-your-api) before changing that boundary. Grant the runtime role only the required access. For an existing non-owner login called `commerce_app` the initial grants are below.

```sql
grant usage on schema commerce to commerce_app;
grant select on all tables in schema commerce to commerce_app;
grant insert (id, email) on commerce.accounts to commerce_app;
grant insert on commerce.identities, commerce.sessions, commerce.orders, commerce.assets to commerce_app;
grant delete on commerce.sessions, commerce.assets to commerce_app;
grant update (stock, price, mrp, asset) on commerce.variants to commerce_app;
```

6. Set `WEB_ORIGINS` to a comma-separated list of exact browser origins. Include both development origins you actually open. Each Next application uses its own `.env` with only a server-side `API_ORIGIN`. The storefront uses that origin for server rendering. Browsers use the same-origin `/api` proxy. Start all applications with `pnpm dev`. Ensure the API can read products and that a new account has the customer role.
7. Set `ADMIN_AUTH_PROVIDER=custom-jwt`. Set `ADMIN_ORIGINS` to the exact admin origins, a subset of `WEB_ORIGINS`. Generate a separate random `ADMIN_JWT_SECRET` using the command in `apps/api/.env.example`. Keep it in the backend only. Follow [first admin setup](../README.md#set-up-the-admin-panel). The admin migration grants the following permissions automatically if the runtime role already exists. Otherwise apply these grants after creating the role.

```sql
grant select,insert on commerce.admin_users to commerce_app;
grant update(first_name,last_name,username,email,phone,password_hash,active) on commerce.admin_users to commerce_app;
grant select,insert,delete on commerce.admin_sessions,commerce.admin_invitations to commerce_app;
grant select,update(signup) on commerce.admin_settings to commerce_app;
```

8. The [product management migration](../apps/api/supabase/migrations/20261225121648_product_management.sql) also grants permissions to an existing `commerce_app` login. For a login created later, apply the grants from its final block to that login. Include the cleanup tables and catalog version counter.
9. For deployment inject secrets from a secret store. Omit the migration credential from the runtime. Set `NODE_ENV=production`, use HTTPS for both browser origins and Supabase, and terminate TLS at a trusted edge. Do not expose Nest directly to the internet. Rebuild the Next apps when changing their own upstream or storefront origin or frontend code.

## Switch a provider

| Selection             | Implemented              | Required settings                                                                  |
| --------------------- | ------------------------ | ---------------------------------------------------------------------------------- |
| `DATABASE_PROVIDER`   | `supabase` or `postgres` | PostgreSQL URL, TLS mode and pool size                                             |
| `AUTH_PROVIDER`       | `supabase`               | Customer login only. Supabase origin and publishable key                           |
| `ADMIN_AUTH_PROVIDER` | `custom-jwt`             | Admin JWT secret, session lifetime in seconds and admin origins                    |
| `STORAGE_PROVIDER`    | `supabase`               | Supabase origin, secret key and private bucket                                     |
| `STORAGE_PROVIDER`    | `local`                  | `LOCAL_STORAGE_PATH` pointing at a private absolute directory outside the web root |

PostgreSQL hosting choices use one SQL implementation. The local filesystem adapter needs durable, shared storage for multiple replicas. Demo-only `embedded`, `demo` and `memory` adapters are isolated as a group. An invalid or unsupported choice stops startup. Secrets for disabled storage adapters are optional.

To move product files to disk, copy every object to the corresponding `kind_UUID` filename, verify contents against the old `kind/UUID` keys, set `STORAGE_PROVIDER=local` and `LOCAL_STORAGE_PATH`, then restart the API. The product still references the original file ID. Reverse this mapping when going back. No browser configuration changes are needed.

## Add another adapter

The controllers depend on application interfaces in `src/modules/ports.ts`. Only `src/adapters` imports provider SDKs. Register new implementations in `src/adapters/providers.module.ts` and add a discriminated environment schema in `src/config/environment.ts`. Add contract tests and document the required variables. The selector works after deploying an artifact containing that implementation.

- Database adapters must implement the repositories in `src/modules/ports.ts`, `src/modules/admin/admin.ports.ts` and `src/modules/catalog/products.port.ts`. Preserve atomic publication, private drafts, gallery references, cleanup retries, atomic stock reservation, price checks, order idempotency, invitation consumption and session revocation. Provide dialect-specific schema and migration tooling. MySQL and SQL Server are not included.
- Admin authentication uses local Argon2id password hashes and a separate `AdminTokens` adapter. The API checks JWT expiry, audience, issuer and a revocable session record on each protected request. Changing the signing key invalidates all admin tokens. Changing the customer identity provider does not change how admins sign in.
- Identity adapters must return a verified issuer, stable subject and email. Interactive redirect flows may require a further protocol beyond the current password contract. Preserve the internal account ID when migrating. Revoke existing app sessions at cutover or account suspension. Supabase sign-out alone cannot revoke independent app sessions.
- Storage adapters implement put, get and delete. Keep provider URLs and keys private, use stable IDs and preserve ownership metadata. Amazon S3, Cloudinary, GCS, Azure and other hosted services need adapters.

Before a migration, back up the source, map accounts, copy schema/data and files separately, verify counts and checksums, pause or reconcile writes, test the target in staging and plan rollback. Restart with the target configuration and smoke-test sign-in, inventory changes, file access and checkout before accepting traffic.

## Release checks

- Run the tests against staging with a dedicated project. The local SDK fixture cannot establish hosted credentials, real email delivery, network policy, bucket settings or role grants.
- Configure edge rate limits and shared throttling for multiple API replicas. The current in-memory throttle sees the reverse proxy as the remote peer. Review proxy trust and enforce upload limits upstream.
- Session IDs are stored hashed. Writes require an allowed Origin and a custom header. Use different production hostnames for the storefront and admin. MFA remains a deployment consideration. See [OWASP session guidance](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html) and [CSRF guidance](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html).
- Uploads currently buffer bounded files and check type signatures. Add malware scanning, image decoding, streaming for large videos, object cleanup retries and retention policies before opening uploads to untrusted users. See [OWASP upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html).
- Review alerts and backup restoration, concurrency handling for admin stock edits, data retention, fulfillment and checkout requirements before taking real orders. Never log request bodies, session cookies, credentials or customer addresses.
