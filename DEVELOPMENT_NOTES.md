# Development pass v8

## Changes in this pass

- Replaced credentialed CORS wildcard/reflection behavior with an exact-origin allowlist.
  `CORS_ORIGIN` is now required for deployed browser origins; localhost development
  origins are added only outside production.
- Limited CORS methods and request headers to the API's expected surface.
- Raised the new-customer password minimum to 12 characters and aligned the customer
  portal form's HTML validation with the API.
- Normalized registration, login, and profile-update email addresses to lowercase.
- Removed online payment from the checkout request contract. V1 checkout accepts
  cash-on-delivery only, matching the supplied blueprint's explicit no-gateway scope.
- Updated the shared API client type, environment example, and setup/limitations docs.

## Verification

- TypeScript/TSX parser: 46 source files checked, 0 syntax diagnostics.
- Archive integrity will be checked after packaging.
- A complete dependency-backed TypeScript typecheck, app build, database migration,
  API integration suite, and browser E2E suite have not been run in this environment.


## v9 continuation (13 December 2026)

- Rebuilt the public storefront homepage with a distinctive editorial product direction: warm neutral palette, indigo accent, typographic hierarchy, curated collection tiles, product shortlist, and responsive layouts.
- Replaced generic promotional claims and emoji-led hero content with product-led composition using the project’s local product photography.
- Retained and refined client-side search, category filtering, cart quantity controls, local cart persistence, and checkout navigation.
- Restored the v7 project baseline before applying this pass because v8 had been generated from the original archive and omitted the v7 staff/RBAC UI, staff API route, and staff migration.
- Carried forward v8's strict CORS allowlist behavior while preserving v7's additional API routers; aligned customer portal password input minimum with the 12-character baseline.
- Validation performed: inline storefront JavaScript passes `node --check`; referenced local product images exist; ZIP integrity checked after packaging.
- Not run: full pnpm build/typecheck, database migration against a live PostgreSQL instance, API integration tests, browser/E2E tests, or visual QA in a real browser. The available Node runtime is below the storefront package's declared engine requirement.


## v10 API additions
- `GET /api/admin/shipments` — staff shipment queue (`orders:read`).
- `POST /api/admin/shipments` — create a shipment; body: `{ orderId, carrier, trackingNumber, items: [{ orderItemId, quantity }] }` (`orders:write`). Partial shipments are supported and total shipped quantity cannot exceed ordered quantity.
- `POST /api/admin/shipments/:id/events` — append a tracking event (`orders:write`); status values: `LABEL_CREATED`, `PICKED_UP`, `IN_TRANSIT`, `OUT_FOR_DELIVERY`, `DELIVERED`, `EXCEPTION`, `RETURNED_TO_SENDER`.
- `POST /api/orders/:orderId/returns` — customer return request; body: `{ reason, details?, items: [{ orderItemId, quantity }] }`. Only the owner of a delivered order can request a return.
- `GET /api/my/returns` — authenticated customer's return history.
- `GET /api/admin/returns` — staff RMA queue (`orders:read`).
- `PATCH /api/admin/returns/:id/status` — staff workflow update (`orders:write`); valid transitions are enforced. Inspection requires `RESTOCKABLE`, `DAMAGED`, or `UNSELLABLE`; refund recording requires `refundAmount`.
- Refunds are simulated records only. No payment provider or money transfer is invoked.


## v11 — first dependency-backed verification (13 Dec 2026)

Fixed:
- `routes/orders.ts`: `requirePermission` was passed uncalled, so `GET /api/orders` and `PATCH /api/orders/:id/status` hung forever. Now `requirePermission("orders:read"/"orders:write")`.
- `routes/content.ts`: Express 5 param typing; router type annotations in 5 route files (declaration emit).
- Customer portal `App.tsx`: missing `CustomerSupport` / `AssistantPanel` imports (runtime crash).
- Admin portal: unused variable; admin Returns screen now calls `/admin/returns`.
- `.env.example`: removed SSLCommerz leftovers.

Verified (real Postgres 16, 7 migrations applied from scratch, seed of 1,008 products):
- API, both portals typecheck; both portals and storefront build.
- E2E: register/login, checkout, idempotent replay, oversell rejection, customer blocked from admin routes, process -> ship -> track -> deliver, return -> approve -> receive -> inspect -> refund -> close, dashboard, reports, ledger, audit logs.
- Note: tested with Prisma's driver-adapter client because Prisma engine downloads were blocked in the sandbox; run `prisma migrate deploy`/`validate` yourself.

Known open issues:
- `operations.ts` and `logistics.ts` both define shipment/return routes (operations wins; vocab RESELLABLE vs RESTOCKABLE differs). Consolidate.
- Idempotency keys are globally unique; a collision across customers returns a raw Prisma error (should be scoped per customer).
- Order statuses are simpler than the blueprint (no confirmed/on_hold/partially_shipped/completed, no payment/fulfillment axes).
- Still missing: MFA, cookie/CSRF/refresh tokens, password reset/email verify, brands/variants/tags, CSV import/export, persisted AI quotas, automated tests, Dockerfile/deploy config, ChatterMate contract confirmation.
