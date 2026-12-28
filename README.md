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

## Customer delivery addresses

Sign in and open **Your account → My addresses**, or add an address at checkout. Type the area and street directly. Try PIN **401107** in the demo to fill in Thane and Maharashtra. When a PIN covers multiple districts, select the correct district. The first address is the default. Deleting the default promotes the oldest remaining address. A customer can save up to 20 addresses.

The API reads the [offline Indian PIN directory](apps/api/data/README.md). Include `apps/api/data` in the API deployment and run `pnpm db:migrate` before deploying the API and client together. The restricted PostgreSQL runtime role is `commerce_app`. Its address queries set the customer ID within the transaction for row-level security.

Both order creation and online payment start take an `address` object containing the saved address's `id` and `revision`. The API verifies ownership and saves the delivery details with the order. Changing or deleting the saved address leaves earlier orders intact. Only the selected address ID is remembered in the customer's browser tab.

## Set up the admin panel

1. Configure the backend and run migrations using the [provider guide](docs/providers.md). Use `pnpm dev` for persistent data.
2. In another terminal, run `pnpm admin:setup` from the workspace root. Keep the printed code private. It expires after 15 minutes. Running the command again replaces the old code until the first account exists.
3. Open [Admin](http://127.0.0.1:3001), choose **Set up first admin**, enter the code and choose your own details. Sign in with your username or email and password.
4. Under **Users**, choose **Add user** for direct creation. Every admin has the same store access. Signup starts off. Enable it to issue one-time invitation codes that expire in 24 hours. Share a code privately with one trusted person. Switching off cancels unused invitations and keeps existing active accounts working.
5. Use **Change password** for your own account. Users can reset another admin's password or deactivate their account. Either action ends that person's sessions. Choose at least 12 characters for new passwords.

Customer authentication and cookies are separate. Changing the admin signup setting has no effect on the shop.

## Where to change things

| Concern                                      | Location                                                                  |
| -------------------------------------------- | ------------------------------------------------------------------------- |
| Storefront and product routes                | `apps/client/src/app`                                                     |
| Product list, editor and attributes          | `apps/admin/src/components/products` and `apps/admin/src/lib/products.ts` |
| Product contracts and gallery selection      | `packages/types/src/products.ts` and `packages/ui/src/gallery.tsx`        |
| Inventory                                    | `apps/admin/src/components/inventory`                                     |
| Admin sign-in, sidebar and users             | `apps/admin/src/components/{auth,layout,users}`                           |
| Admin security and storage contracts         | `apps/api/src/modules/admin` and `packages/types/src/admin.ts`            |
| Frontend requests                            | `apps/*/src/api` and `packages/api-client/src`                            |
| Local types and helpers                      | `apps/*/src/types` and `apps/client/src/lib`                              |
| Shared request validation and response types | `packages/types/src`                                                      |
| Shared controls, dialogs and account UI      | `packages/ui/src`                                                         |
| Brand, colour modes, type and spacing tokens | `packages/theme/src/globals.css`                                          |
| Compiler and Next configuration              | `packages/config`                                                         |
| API features and repository interfaces       | `apps/api/src/modules`                                                    |
| Environment validation                       | `apps/api/src/config/environment.ts`                                      |
| Provider factories and implementations       | `apps/api/src/adapters`                                                   |
| Database schema and sample catalog           | `apps/api/supabase/migrations` and `apps/api/src/database/seed.ts`        |

Use `@/` within each app and `@nivo/*` for shared packages. Shared TypeScript contracts compile before root dev, test and build commands. Run `pnpm prepare:types` after changing shared contracts during development.

## Checks and deployment

For all three apps on Vercel, use the [Vercel deployment guide](docs/vercel.md). It covers the database migration, project roots, environment variables, scheduled jobs and upload checks.

- `pnpm lint` checks formatting, imports and lint rules. `pnpm format` applies safe fixes.
- `pnpm typecheck` checks workspace packages and applications.
- `pnpm test` exercises Nest over HTTP, embedded PostgreSQL, configuration validation, the real Supabase SDK against a local HTTP fixture and local disk storage.
- `pnpm test:e2e` uses installed Chrome and a running `pnpm demo`. It refuses to mutate a non-demo backend. These tests change disposable sample orders and inventory.
- `pnpm build` compiles all three applications. Supply each Next app's `API_ORIGIN` before building. Deploy the Next apps independently with `pnpm --filter @nivo/client start` and `pnpm --filter @nivo/admin start`. Use `pnpm --filter @nivo/api start` for the compiled API. Include the API's `public/art` folder if using the example catalog.

Read the [HTTP API guide](docs/api.md) for routes, access requirements and checkout rules. See [provider setup and migration](docs/providers.md) before connecting hosted infrastructure. The [design asset notes](docs/images.md) include the original image prompts.

## Managing products

Open **Admin → Products** and select a name or **Add product**. The action menu also offers direct links to media and variants, duplication, archiving and deletion. Use **Inventory** for quick edits to published SKUs. Set `NEXT_PUBLIC_STOREFRONT_URL` in the admin environment before building to enable storefront links.

1. Enter the product name, category, brand and description. Use **Variants** for price, MRP and available units, even for a single SKU.
2. Add attributes or reuse templates from **Products → Attributes**. Select which attributes change images. Regenerate combinations after changing values. Matching options retain their SKU data. New combinations start with zero stock. Select multiple SKUs for bulk updates.
3. In **Media**, choose the default gallery, an option such as a colour, or an individual SKU. Upload multiple photos, reuse an existing photo or replace one. Drag or use the arrows to reorder them. The first photo is the cover. Use the trash button and confirm to remove an image from that gallery.
4. Use **Preview** to check configurations. **Save draft** keeps changes private. **Publish** updates the storefront and requires an image for every configuration. A SKU gallery takes priority over the first matching visual attribute gallery, followed by the default gallery.

Archive to hide a product and publish it again later. Permanent deletion keeps past order receipts. After a 24-hour grace period, the API checks for unused product uploads every 15 minutes locally or every 30 minutes on Vercel. Files referenced by any draft, archived or live product remain available to the editor.

## Payments

See [Payment setup](docs/payments.md) for optional Razorpay test checkout, webhook configuration, reservations and refunds. Use **Admin → Settings → Payments** to control which configured methods are offered. The standalone demo uses cash on delivery.

## Current scope

The workspace supports catalog browsing, search and sorting, variant selection, a local wishlist and bag, sign-in, registration, cash-on-delivery and online orders, payment history, refunds and admin product management. New categories still come from imports or seed data. Carrier integration, tax rules, physical returns and transactional email remain separate work. This workspace has not been deployed or load tested.
