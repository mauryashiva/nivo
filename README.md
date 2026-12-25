# Nivo commerce

A pnpm workspace with an independent Next.js storefront, a Next.js inventory console and a NestJS API. Prices are integer paise in the database and API. Both frontends format amounts in Indian rupees.

## Try the local demo

Use Node.js 24.7 or newer and pnpm 11.21.0. From the workspace root run the following in PowerShell. The copy commands only create missing frontend configuration.

```powershell
pnpm install --frozen-lockfile
if (!(Test-Path apps/client/.env)) { Copy-Item apps/client/.env.example apps/client/.env }
if (!(Test-Path apps/admin/.env)) { Copy-Item apps/admin/.env.example apps/admin/.env }
pnpm demo
```

Open [the shop](http://localhost:3000) and [inventory](http://127.0.0.1:3001). Using separate hostnames keeps their local browser cookies separate. The demo API listens on loopback port 4000. Keep both local API origins set to the values in the example files.

1. Open Mobiles, choose S1 Pro 5G and change RAM, colour or storage. Black with 12 GB and 512 GB is intentionally unavailable.
2. Add a different SKU to the bag. Continue as the demo shopper at checkout and use a fictional delivery address. This creates a local cash-on-delivery order.
3. Open the admin console as the demo admin and select Products. Expand a product, edit one variant and refresh its product page in the shop.
4. The palette control changes the shared theme. On mobile you can find it under Account.

Demo mode loads `apps/api/.env.demo` explicitly. Its embedded PostgreSQL database and uploaded files reset at API restart. Bag, wishlist, postcode and appearance are local to the browser. Never expose the local demo publicly. No real payment or delivery is triggered.

## Set up the admin panel

1. Configure the backend and run migrations using the [provider guide](docs/providers.md). Use `pnpm dev` for persistent data.
2. In another terminal, run `pnpm admin:setup` from the workspace root. Keep the printed code private. It expires after 15 minutes. Running the command again replaces the old code until the first account exists.
3. Open [Admin](http://127.0.0.1:3001), choose **Set up first admin**, enter the code and choose your own details. Sign in with your username or email and password.
4. Under **Users**, choose **Add user** for direct creation. Every admin has the same store access. Signup starts off. Enable it to issue one-time invitation codes that expire in 24 hours. Share a code privately with one trusted person. Switching off cancels unused invitations and keeps existing active accounts working.
5. Use **Change password** for your own account. Users can reset another admin's password or deactivate their account. Either action ends that person's sessions. Choose at least 12 characters for new passwords.

Customer authentication and cookies are separate. Changing the admin signup setting has no effect on the shop.

## Where to change things

| Concern                                      | Location                                                           |
| -------------------------------------------- | ------------------------------------------------------------------ |
| Storefront and product routes                | `apps/client/src/app`                                              |
| Inventory                                    | `apps/admin/src/components/inventory`                              |
| Admin sign-in, sidebar and users             | `apps/admin/src/components/{auth,layout,users}`                    |
| Admin security and storage contracts         | `apps/api/src/modules/admin` and `packages/types/src/admin.ts`     |
| Frontend requests                            | `apps/*/src/api` and `packages/api-client/src`                     |
| Local types and helpers                      | `apps/*/src/types` and `apps/client/src/lib`                       |
| Shared request validation and response types | `packages/types/src`                                               |
| Shared controls, dialogs and account UI      | `packages/ui/src`                                                  |
| Brand, colour modes, type and spacing tokens | `packages/theme/src/globals.css`                                   |
| Compiler and Next configuration              | `packages/config`                                                  |
| API features and repository interfaces       | `apps/api/src/modules`                                             |
| Environment validation                       | `apps/api/src/config/environment.ts`                               |
| Provider factories and implementations       | `apps/api/src/adapters`                                            |
| Database schema and sample catalog           | `apps/api/supabase/migrations` and `apps/api/src/database/seed.ts` |

Use `@/` within each app and `@nivo/*` for shared packages. Shared TypeScript contracts compile before root dev, test and build commands. Run `pnpm prepare:types` after changing shared contracts during development.

## Checks and deployment

- `pnpm lint` checks formatting, imports and lint rules. `pnpm format` applies safe fixes.
- `pnpm typecheck` checks workspace packages and applications.
- `pnpm test` exercises Nest over HTTP, embedded PostgreSQL, configuration validation, the real Supabase SDK against a local HTTP fixture and local disk storage.
- `pnpm test:e2e` uses installed Chrome and a running `pnpm demo`. It refuses to mutate a non-demo backend. These tests change disposable sample orders and inventory.
- `pnpm build` compiles all three applications. Supply each Next app's `API_ORIGIN` before building. Deploy the Next apps independently with `pnpm --filter @nivo/client start` and `pnpm --filter @nivo/admin start`. Use `pnpm --filter @nivo/api start` for the compiled API. Include the API's `public/art` folder if using the example catalog.

Read the [HTTP API guide](docs/api.md) for routes, access requirements and checkout rules. See [provider setup and migration](docs/providers.md) before connecting hosted infrastructure. The [design asset notes](docs/images.md) include the original image prompts.

## Current scope

The working vertical slice includes catalog browsing, search and sorting, variant selection, local wishlist and bag, sign-in, registration, cash-on-delivery orders, order history and admin inventory editing. New products and categories currently come from database imports or seed data. Product creation UI, online payment processing, shipping, tax rules, returns, transactional mail and the remaining admin modules are separate work. This workspace has not been deployed or load tested.
