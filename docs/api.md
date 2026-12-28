# HTTP API

Both Next applications use the same-origin `/api` prefix. The shared client sends the application session cookie automatically. A mutation needs an exact allowed `Origin` and `X-Nivo-Request: 1`. Send JSON except when uploading a binary object. Validation schemas and return types live in [packages/types](../packages/types/src/index.ts).

| Request                            | Access                                     | Purpose                                                               |
| ---------------------------------- | ------------------------------------------ | --------------------------------------------------------------------- |
| `GET /api/auth/session`            | Public                                     | Current user or null and whether demo mode is enabled                 |
| `POST /api/auth/register`          | Public                                     | Register an email and password with the selected identity provider    |
| `POST /api/auth/login`             | Public                                     | Exchange email and password for an HTTP-only application session      |
| `POST /api/auth/logout`            | Public                                     | Revoke the current application session and expire its cookie          |
| `GET /api/catalog`                 | Public                                     | Categories, paginated products with variants, total matching products |
| `GET /api/catalog/changes/version` | Public                                     | Catalog revision used by open storefronts                             |
| `GET /api/catalog/:id`             | Public                                     | Product including each SKU, options, specs, stock, price and image    |
| `PATCH /api/admin/variants/:id`    | Admin                                      | Set price, MRP, stock and optional product image                      |
| `POST /api/admin/files`            | Admin                                      | Store a product image                                                 |
| `DELETE /api/admin/files/:id`      | Admin                                      | Remove an unreferenced product image                                  |
| `POST /api/files?kind=avatar`      | Signed in                                  | Store a private profile picture                                       |
| `POST /api/files?kind=document`    | Signed in                                  | Store a private PDF                                                   |
| `POST /api/files?kind=video`       | Signed in                                  | Store a private MP4                                                   |
| `GET /api/files/:id`               | Public for product images, otherwise owner | Stream the stored content to the browser                              |
| `DELETE /api/files/:id`            | Customer who owns the private file         | Delete an unreferenced private asset                                  |
| `POST /api/orders`                 | Signed in                                  | Place a cash-on-delivery order                                        |
| `GET /api/orders`                  | Signed in                                  | Get the 50 most recent orders for the signed-in account               |

## Admin

All admin paths below use `/api/admin` and require the `X-Nivo-Request: 1` header except authenticated image previews. Send mutations from an allowed admin origin. Sign-in sets a separate HTTP-only cookie scoped to the admin API. Customer sessions confer no admin privileges.

| Request                                                   | Purpose                                                                                 |
| --------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `GET /auth/session`                                       | Read current admin, first setup, signup and demo flags                                  |
| `GET /products/setup`                                     | Categories, brands and attribute templates                                              |
| `GET /products?q=&category=&status=&page=1`               | Search by name, brand or SKU, including drafts                                          |
| `GET /products/:id`                                       | Editable document with its current revision and stock baseline                          |
| `POST /products/attributes`                               | Save a reusable attribute template and suggested categories                             |
| `POST /products`                                          | Save a private draft or publish with `{document, publish}`                              |
| `POST /products/:id/action`                               | Send `revision` and an `action` of `archive`, `discard` or `delete`                     |
| `GET /files/:id`                                          | Preview a product image with the admin cookie                                           |
| `POST /auth/signup`                                       | Redeem a setup or invitation code with a validated admin profile and confirmed password |
| `POST /auth/login`, `POST /auth/logout`                   | Sign in by username or email and password, or end this session                          |
| `GET /users?q=&page=1`, `POST /users`, `PATCH /users/:id` | Search, add and edit admin users                                                        |
| `PATCH /users/:id/status`, `PATCH /users/:id/password`    | Activate, deactivate or reset another account                                           |
| `PATCH /password`                                         | Verify the current password and set a new one                                           |
| `PATCH /signup`, `POST /invitations`                      | Change the invitation signup setting or issue a one-time code                           |
| `GET /summary`, `GET /orders?page=1`                      | Dashboard counts and recent order receipts                                              |

All requests outside `/auth` in this section require an active admin session. Admin schemas are in [admin.ts](../packages/types/src/admin.ts). Send the ten national mobile digits. Stored numbers include +91.

## Catalog

Only active products and their published images appear publicly. Product writes use the [shared schemas](../packages/types/src/products.ts). Use revision 0 and fresh UUIDs for new products. A stale revision returns HTTP 409. Reopen the document after saving. Published variant IDs stay stable for unchanged combinations. Prices use paise and the editor supports up to 500 SKUs per product.

Supported filters are `q`, `category`, `deals=yes` and `sort` with `featured`, `low` or `high`. Pages start at 1. The default page size is 24 and the maximum is 60. Categories include descendants. Prices use integer paise. A product has at least one variant in the seed data. Use an empty option object for a single configuration. Variant combinations are unique per product and SKUs are globally unique.

An inventory edit sends the previous snapshot alongside the new values. The API compares the old price, MRP, stock and image before applying the change. A conflicting edit returns HTTP 409. Reload that variant and reconcile changes. Never silently overwrite the new inventory.

## Uploads

For a large file, ask for an upload plan before sending bytes. Use the same signed-in account for the plan and completion.

1. Send `POST /api/admin/files/uploads` with `{ "size": 5242880 }` for product images, or `POST /api/files/uploads` with `{ "kind": "avatar", "size": 5242880 }` for a customer file. Size is in bytes.
2. If `direct` is false, use the ordinary binary upload below. If true, send the file by HTTP PUT to the returned `url` with the file's content type. Omit credentials, application headers and cookies. Keep the signed URL private.
3. After a successful PUT, send an empty JSON object by POST to the same planning path with `/<id>` appended. The API validates the staged object and returns the final asset. Only the final asset ID belongs in the product or account. If completion fails, start with a new ticket.

For the two scheduled GET routes, see [serverless operations](vercel.md#4-deploy-and-verify).

In the product editor store each uploaded ID as `/api/files/<id>` in the ordered media array. Use `all`, `option:<name>=<value>` or `variant:<id>` for its scope. The preview URL uses `/api/admin/files/<id>` until publication. Removing a gallery entry detaches that reference on save. The cleanup worker checks both drafts and published references before deleting expired uploads and retries failed storage deletions.

Send raw bytes with `Content-Type: application/octet-stream`. The API generates the object ID. Pass the returned `id` as `fileId` in the variant adjustment. The original filename stays on the client. Images can be JPEG, PNG or WebP. File sizes are bounded by `UPLOAD_MAX_BYTES`. Asset deletion returns a conflict while a variant still references a file.

## Orders

Online payments and admin refunds are documented in the [payment guide](payments.md). Use `GET /api/payments/methods` to decide which checkout controls to display. The existing `POST /api/orders` endpoint is for cash on delivery and returns a conflict if that method is disabled. A pending online order is a stock reservation and must not be fulfilled.

Generate a random UUID `key` for each checkout attempt. Reuse it when retrying the same order after a network interruption. Each item includes `variantId`, the last displayed `price` and a positive `quantity`. Include a complete `address`. A request can have up to 50 distinct variants and 99 units per line.

The transaction checks the current price and stock, decrements stock and creates a receipt together. A changed price or unavailable item returns HTTP 409 and rolls back every line. The browser should show the updated catalog before requesting a new order. Replaying a successful key for the same account returns the original receipt.

## Errors

Handled API errors include a user-facing message and a request ID. The API logs the ID and error type on server failures. Correlate logs using the ID without copying customer data or secrets.
