# Nivo payments

## Local checkout

Use `pnpm dev` with the settings in `apps/api/.env`. The isolated `pnpm demo` profile uses a disposable catalog and cash on delivery. It does not load your Razorpay credentials.

1. Apply the pending migrations with `pnpm db:migrate` for a new environment. The payment migration extends existing orders with cash on delivery as the default. If you created a runtime role after migrating, apply the grants at the bottom of the migration to that role.
2. Set `COD_ENABLED=true`, `ONLINE_PAYMENT_ENABLED=true`, `PAYMENT_PROVIDER=razorpay` and `PAYMENT_MODE=test`. Add a matching test key ID and secret in `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET`. Generate a separate high-entropy `RAZORPAY_WEBHOOK_SECRET`. Never put secrets in Next.js, source control or logs.
3. Restart the API. Check `GET /api/payments/methods` for the enabled methods and mode. In **Admin → Settings → Payments**, enable the desired methods. Environment flags limit what admins can enable.
4. Sign in to the storefront, select **Buy now** or check out from the bag, enter an address and select **Pay online**. Use [Razorpay test methods](https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/) only. Test checkout against a staging database. Test mode simulates money movement but still creates orders and updates inventory on the configured database. Test orders cannot advance to shipping.
5. Check **Your account → Recent orders** to resume an interrupted payment. **Admin → Orders** shows reservation and payment status. **Payments** shows attempts recorded during verification, webhook processing or reconciliation. Select **Issue refund** to return all or part of a captured payment. **Refunds** lists refund progress. Refunds do not automatically restock merchandise.

## Webhook setup

Configure the [Razorpay webhook](https://razorpay.com/docs/webhooks/validate-test/) separately for each environment. Use a public HTTPS URL pointing to the exact backend path `/api/payments/webhook`. Localhost is not reachable from Razorpay. Keep request bytes unchanged and forward the signature and event ID headers. Use the same webhook secret as the API for that environment. Subscribe to `payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.created`, `refund.processed` and `refund.failed`. Configure automatic capture for these orders.

For a launch, verify successful delivery and retries in staging, review outstanding reservations and refunds, complete merchant activation and use HTTPS with production credentials and a fresh webhook secret. Keep test and live databases separate. Do not change providers or invalidate keys with unsettled transactions.

## Server flow

- The signed-in customer sends SKU IDs, quantities, expected prices, address and a unique checkout key. The API checks current prices and inventory inside one transaction. Amounts are integer INR paise. Cash on delivery goes through `POST /api/orders`.
- `POST /api/payments/start` creates a pending order and reserves stock. Repeat the same checkout key and unchanged payload after a timeout. The server provides a public key ID and a gateway order reference. Only the payment adapter calls the provider.
- `POST /api/payments/:id/verify` checks the browser signature against the server's order reference and fetches current provider data. A matching captured payment confirms the order. An authorization alone keeps the order pending. `POST /api/payments/:id/resume` rechecks status before reopening checkout.
- Pending reservations use `PAYMENT_HOLD_MINUTES` (default 15). A periodic worker checks expired holds and restores stock once for unpaid orders. A failed gateway check leaves the hold in place until a later check succeeds. A capture discovered after release is flagged for review. Resolve it manually or issue a refund before taking another payment. Keep webhooks active. The API runs the worker on a local timer or via the [authenticated serverless schedule](vercel.md).
- Signed webhooks use raw request bytes and stable event IDs. Refund requests use a separate unique request ID and reuse that identity on retries. Investigate long-running requested refunds in the provider dashboard before initiating another refund.
- The provider contract is in `apps/api/src/modules/payments`. Database operations live in `apps/api/src/adapters/database/postgres/payments.repository.ts`. The browser checkout adapter lives in `apps/client/src/lib/payments`. A new provider needs an adapter on each side, configuration validation, registration and tests.
