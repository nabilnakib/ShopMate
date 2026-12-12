# ShopMate Commerce

A single-retailer commerce monorepo with an Astro storefront, React customer/admin portals, and a TypeScript/Express API backed by PostgreSQL and Prisma.

## Current implementation

- Storefront: Astro product landing page and cart drawer; checkout signs the customer in, loads configured delivery methods and creates real API-backed orders with idempotency protection.
- Customer portal: registration/login, profile, cart, order history, returns, support, wishlist and address book UI.
- Admin portal: dashboard, product/customer/inventory pages, order management, warehouse and multi-location stock management, inter-warehouse transfers, shipping-method setup, shipment workflow, return processing, support replies and review moderation.
- API: authentication, products, customers, profile, cart, idempotent orders, stock reservations/commit/release, multi-warehouse inventory ledger, partial shipments, line-item returns, shipping methods/rates, reviews, support tickets, wishlist/address book, CMS, audit history, dashboard KPIs, health/readiness, simulated no-gateway checkout, staff management with role-based permissions, and a server-side ChatterMate adapter.
- Database: Prisma schema and migrations for warehouses, inventory levels, stock reservations, shipment items, return items, refund records, shipping methods/rates, outbox events, and audit history.

## Quick start

Requirements: Node.js 22+, Corepack/pnpm, Docker Desktop or Docker Engine.

1. Start local data services:

   ```bash
   docker compose -f infra/docker-compose.dev.yml up -d
   ```

2. Install workspace packages:

   ```bash
   corepack enable
   pnpm install
   ```

3. Configure the API:

   ```bash
   cp services/api/.env.example services/api/.env
   ```

   Update `DATABASE_URL`, set a unique `JWT_SECRET` (at least 32 random characters), and set `ADMIN_EMAIL` plus a unique `ADMIN_PASSWORD` (at least 12 characters) for the first admin account. The API reads this file from `services/api/.env`.

4. Generate Prisma Client and apply migrations:

   ```bash
   pnpm --filter @shopmate/api db:generate
   pnpm --filter @shopmate/api db:deploy
   pnpm --filter @shopmate/api db:seed
   ```

5. Start all apps in separate terminals:

   ```bash
   pnpm --filter @shopmate/api dev
   pnpm --filter @shopmate/api worker:outbox
   pnpm --filter storefront dev
   pnpm --filter @shopmate/customer-portal dev
   pnpm --filter admin-portal dev
   ```

   API: `http://localhost:8000`; storefront: Astro's local URL (normally `http://localhost:4321`); portals: Vite's local URLs (normally `http://localhost:5174` and `http://localhost:5175`).

6. Check API status at `/healthz` and `/readyz`.

## ChatterMate.ai configuration

The API key is server-side only. Set `CHATTERMATE_BASE_URL`, `CHATTERMATE_CHAT_PATH`, `CHATTERMATE_AUTH_HEADER`, `CHATTERMATE_AUTH_PREFIX`, `CHATTERMATE_API_KEY`, `CHATTERMATE_TIMEOUT_S`, and the payload/response mapping fields `CHATTERMATE_MESSAGES_FIELD`, `CHATTERMATE_SYSTEM_FIELD`, `CHATTERMATE_CONTEXT_FIELD`, `CHATTERMATE_METADATA_FIELD`, and `CHATTERMATE_RESPONSE_FIELD` in `services/api/.env` only after confirming the endpoint, request body, auth header, and response shape for your ChatterMate account. Never add the key to a frontend `PUBLIC_*` variable or commit it.

The payload mapping variables must match the exact ChatterMate account API contract; the adapter does not assume vendor field names. The storefront chat endpoint is `POST /api/ai/storefront/chat` with `{ "messages": [{ "role": "user", "content": "..." }] }`. Private account/admin assistant routes intentionally remain unavailable until their account-scoped grounding and the vendor API contract are verified. The guest limit in this first pass is an in-memory per-IP counter; production must move quotas and usage logs to Redis/PostgreSQL.

## Important implementation notes

- This repository currently uses Express + Prisma, not the FastAPI + SQLAlchemy stack in the supplied architecture blueprint. The existing architecture was retained; a framework rewrite has not been performed.
- Inventory now supports warehouse-level on-hand/reserved quantities, reservation at checkout, commit when an order enters processing, release on cancellation, audited adjustments, and inter-warehouse transfers. Legacy products without warehouse levels continue to use the aggregate product stock field.
- Shipments can allocate individual order lines and quantities, so one order can be fulfilled by multiple shipments. Order status moves to shipped only when all order quantities have been allocated, and to delivered only when all shipments are delivered.
- Return requests can specify order lines and quantities. If omitted by an older client, all order lines are requested. Resellable inspection restocks only the requested lines and creates a refund record. Refund records update workflow status only; no money movement or gateway refunds occur in v1.
- Shipping methods can be configured in the admin portal and selected at checkout. The server currently charges the configured base price; weight/zone rates are not yet integrated. Promotional discounts are deliberately disabled until server-side discount rules exist.
- Payment gateways and card handling are out of scope for v1. Checkout places orders without a gateway; payment status is simulated for workflow testing. The v1 storefront uses USD.
- The outbox worker posts events to `NOTIFICATION_WEBHOOK_URL` with optional `NOTIFICATION_WEBHOOK_TOKEN`. If no URL is configured it leaves events pending. A receiving notification service/provider must still be configured; the worker does not itself send SMTP/SMS.
- MFA, refresh-token rotation, CSRF protection for cookie-authenticated mutations, email verification/password reset, full catalog variants/brands/tags, CSV bulk tools, persistent AI quotas/usage analytics, and production observability/backups remain outstanding. Registration and login now have process-local request throttling; production must use a shared Redis-backed limiter.
- ChatterMate is not enabled for live traffic until its account-specific API contract has been verified. The API key must remain server-side.
- The API checkout requires customer authentication. The storefront checkout includes a sign-in form because browser local storage is not shared across the storefront and customer portal origins.

## Useful commands

```bash
pnpm check:syntax
pnpm --filter @shopmate/api db:validate
pnpm --filter @shopmate/api typecheck
pnpm --filter @shopmate/api build
pnpm --filter @shopmate/customer-portal build
pnpm --filter admin-portal build
pnpm --filter storefront build
```


## Added customer and content endpoints

- `GET /api/customer-data/wishlist`, `POST/DELETE /api/customer-data/wishlist/:productId`
- `GET/POST /api/customer-data/addresses`, `PATCH/DELETE /api/customer-data/addresses/:id`
- Public: `GET /api/content/pages`, `GET /api/content/pages/:slug`, `GET /api/content/banners`, `GET /api/content/faqs`
- Admin (ADMIN token): `/api/content/admin/pages`, `/banners`, `/faqs` with GET/POST/PATCH/DELETE
- Admin audit history: `GET /api/content/admin/audit-logs?limit=50`

Customer data endpoints require a customer/admin JWT and scope address and wishlist operations to the authenticated user. CMS write endpoints require an ADMIN JWT. The address model defaults to Bangladesh to suit the initial local setup; international shipping remains outside v1.


## Customer account utilities

The customer portal now exposes **Wishlist** and **Addresses** sections in the sidebar and mobile navigation. Customers can review/remove saved products and create, edit, delete, and select a default delivery address. Address and wishlist records are scoped to the authenticated account; the API never accepts a customer ID from the browser for these operations.

## Validation and release status

Run `pnpm check:syntax` for a fast TypeScript/TSX parser check. CI runs this before the package builds. This is not a substitute for a successful dependency install, typecheck, Prisma validation, database migration, or browser test.

The project is a substantial development implementation, not yet a production-certified release. See `RELEASE_READINESS.md` for the implementation boundary, architecture deviation, validation performed, and required release gates. Before launch, complete and verify:
- Install dependencies with the pinned pnpm version; run Prisma Client generation, `prisma validate`, migrations against a clean PostgreSQL instance, and all workspace builds.
- Add automated API integration, browser/E2E, accessibility, concurrency, and load tests.
- Complete catalog categories/brands/variants/options, dynamic search/facets and media pipeline, and wire weight/zone shipping rates into live checkout pricing.
- Configure and contract-test a real notification webhook receiver/email/SMS provider, then verify retries and delivery end to end.
- Complete staff roles/permissions and MFA, cookie/CSRF/refresh-token hardening, persistent AI usage/quota accounting, and production observability/backups.
- Verify ChatterMate's actual account-specific API contract before enabling live assistant traffic.
- Decide whether to retain Express/Prisma or fund a separate migration to the blueprint's FastAPI/SQLAlchemy architecture. This codebase intentionally retains Express/Prisma; it is not a drop-in implementation of the blueprint backend.


## Logistics and fulfilment endpoints

- Public delivery options: `GET /api/shipping-methods`
- Admin shipping methods: `GET/POST /api/admin/shipping-methods`, `PATCH /api/admin/shipping-methods/:id`, and `POST /api/admin/shipping-methods/:id/rates`
- Admin warehouses: `GET/POST /api/admin/warehouses`, `PATCH /api/admin/warehouses/:id`
- Admin warehouse inventory: `GET /api/admin/inventory/levels`, `POST /api/admin/inventory/levels/adjust`, `POST /api/admin/inventory/transfer`
- Shipment creation accepts optional `items: [{ orderItemId, quantity }]`; omitted items allocate every remaining unshipped quantity.
- Return creation accepts optional `items: [{ orderItemId, quantity }]`; omitted items request the full order quantity.
- Checkout accepts `shippingMethodId` and an `Idempotency-Key` header. Repeating the same key for the same customer returns the original order.

## Outbox worker

Set `NOTIFICATION_WEBHOOK_URL` (and optionally `NOTIFICATION_WEBHOOK_TOKEN`) in the API environment, then run:

```bash
pnpm --filter @shopmate/api worker:outbox
```

The receiver gets a JSON event with `id`, `type`, `aggregateId`, and `payload`, plus an `X-ShopMate-Event` header. Failed delivery retries with exponential backoff and moves to `FAILED` after eight attempts. The event receiver must be idempotent by event ID.



## Blueprint alignment and implementation notes

- v1 checkout does not integrate a payment gateway or handle card data. Orders use the no-gateway workflow; payment status is for simulation/workflow testing only.
- v1 currency is USD. Promotions, coupons, gift cards, sales-tax calculation, and non-USD currencies are out of scope.
- Staff role management is available to administrators at Admin → Staff & Permissions. The API records staff creation and role-change audit events and prevents self-demotion and demotion of the last administrator.
- RBAC permissions are enforced in the product, order, inventory/logistics, customer, content, review, ticket, shipment, return, and reporting API routes. The admin portal UI remains administrator-only; role-specific staff portal navigation is not yet implemented.
- The current repository uses an Express/TypeScript API and Prisma, rather than the FastAPI/SQLAlchemy/Alembic stack described in the architecture blueprint. This is an implementation deviation, not a completed migration.
- ChatterMate adapter/API details, live credentials, database migration execution, deployment, and end-to-end acceptance still require environment-specific verification.
