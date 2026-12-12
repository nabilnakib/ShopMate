# Development checkpoint — 12 Dec 2026

## Implemented in this pass
- Added Prisma models and a migration for order status history, inventory movements, shipments/tracking events, return requests, reviews, and support tickets.
- Added admin KPI and summary-report endpoints.
- Added inventory adjustment ledger endpoints and ensured the existing stock-adjust endpoint also writes ledger movements.
- Added shipment creation, valid shipment status transitions, carrier tracking events, and customer tracking data in order history.
- Added an order-level return lifecycle with approval, receiving, inspection, refund-status recording, and restock only for resellable returns.
- Added customer review submission and admin moderation endpoints.
- Added support ticket creation and admin replies/resolution.
- Added a configurable server-side ChatterMate gateway for storefront, customer, and admin surfaces. The vendor payload/response field names must be confirmed and configured from the user's ChatterMate account docs; no API key is exposed to the browser.
- Added customer return/support screens, admin returns/shipping/support/reviews/reports screens, and a shared assistant panel across all three frontends.
- Expanded deterministic product seeding to 1,000 generated catalog entries plus the original sample products; optional first-admin seeding uses environment-provided credentials.
- Added development Postgres/Redis compose file, CI workflow, README, health/readiness/version endpoints, and environment template.
- Removed the previously embedded local database password/JWT secret from the environment file and added ignore rules.

## Validation performed
- All 51 TypeScript/TSX source files passed TypeScript parser syntax diagnostics.
- JSON package manifests parsed successfully. Existing tsconfig files use JSONC comments/trailing commas.
- Secret-string scan found no copy of the previously embedded database credential.

## Not yet verified / remaining
- A full dependency install, Prisma Client generation, database migration execution, and production builds were not run in this environment because the project dependencies were not available and package registry access was unavailable.
- The ChatterMate request/response mapping must be confirmed against the account-specific vendor API documentation before enabling live calls.
- The supplied blueprint still calls for multi-warehouse inventory/reservations, item-level returns, complete catalog taxonomy/variants, wishlist, addresses, shipping methods, CMS/FAQ/banners, notifications/outbox, staff RBAC/MFA, audit logs, CSV import/export, full AI usage persistence/Redis quotas, automated API/E2E/accessibility/load tests, and production deployment hardening.
- The repository remains Express + Prisma rather than the FastAPI + SQLAlchemy stack in the blueprint; the current architecture was retained to avoid a high-risk rewrite of the existing code.


## Increment 2 — customer utilities, storefront content, audit trail (2026-12-12)

Added:
- Customer wishlist API with user-scoped reads and writes.
- Customer address book API with ownership checks, default-address handling, and transactional default switching.
- Public CMS page, banner, and FAQ read endpoints.
- Admin CMS page, banner, and FAQ management endpoints.
- Audit log records for CMS writes, plus a read-only admin audit-log endpoint.
- PostgreSQL transactional outbox event table as the durable foundation for email/SMS/background notifications.
- Admin portal Content screen for creating, editing, and deleting pages, FAQs, and banners.

Database:
- Added Prisma models and migration `20261212210000_customer_content_audit`.
- Apply the new migration before using the added endpoints.

Validation:
- Parsed all 54 TypeScript/TSX source files successfully with Babel's TypeScript/JSX parser.
- Full TypeScript typecheck, Prisma schema validation/client generation, migration execution, and browser/database tests remain outstanding because the local dependency installation does not include the TypeScript/Prisma CLI binaries in this environment.
- The outbox table is currently a persistence foundation; a worker/provider integration is still required to deliver notifications.
- Fine-grained staff RBAC/MFA and multiwarehouse stock reservations are still outstanding.


## Increment 3 — customer account screens and release checks (2026-12-12)

Added:
- Customer-facing Wishlist screen with saved product details and remove action.
- Customer Address Book screen with create/edit/delete and default-address selection.
- Added both sections to desktop and mobile customer navigation.
- Made default-address deletion and reassignment transactional.
- Added a repository-wide TypeScript/TSX syntax-check script and wired it into CI.
- Updated README with current implemented modules, customer utilities, and explicit release blockers.

Validation:
- TypeScript compiler parser parsed all 55 `.ts`/`.tsx` source files with zero syntax diagnostics.
- Full API typecheck was attempted but cannot complete because workspace dependencies/types (including Express and Prisma Client) are not installed in this runtime. This is an environment limitation, not a passing typecheck.
- Prisma validation/client generation, migration execution, app builds, and database/browser integration tests remain unverified.


## Increment 4 — fulfilment, inventory and checkout integration (2026-12-12)

Implemented from the supplied blueprint's operational workflow sections:
- Added warehouse and warehouse-level inventory models, reserved quantity constraints, stock reservation records, shipping methods/rates, shipment line allocations, return line allocations, and refund records.
- Added a migration for those models and the order idempotency key.
- Added admin APIs and a portal screen for warehouse creation, stock adjustment, inter-warehouse transfers, and shipping-method setup.
- Checkout reserves available warehouse stock. Moving a pending order to processing commits the reservation; cancelling releases the reservation. Legacy products without warehouse levels retain the previous aggregate stock behavior.
- Shipment creation now accepts order-line quantities, supports partial shipments, and derives shipped/delivered order state from all allocated/delivered shipment lines.
- Return requests accept item quantities and only restock the inspected return lines. Refunds remain status-only records; no funds are transferred.
- Added an outbox webhook worker with claim/retry/backoff behavior. It leaves events pending if no webhook URL is configured.
- Added shipping-method selection and server-backed order creation to storefront checkout, with a sign-in form and persisted Idempotency-Key. Featured storefront product IDs now map to seeded database products.
- Mounted previously imported-but-unmounted operations and AI routers, tightened CORS to an explicit origin allowlist, added `/healthz` and DB-backed `/readyz`, and raised new-customer password minimum to 12 characters.

Validation performed:
- All TypeScript/TSX files passed parser syntax validation.
- Inline JavaScript in the storefront home and checkout Astro pages passed JavaScript syntax parsing.
- Full TypeScript typecheck/build, Prisma schema validation/client generation, PostgreSQL migration execution, and API/browser/concurrency tests are still not run because dependencies and a PostgreSQL service are not available in this runtime.

Known release gaps:
- The blueprint's FastAPI/SQLAlchemy backend is not implemented; Express/Prisma remains.
- Staff roles/permission bundles and mandatory MFA are not implemented.
- Authentication still uses browser-stored bearer JWTs with the existing 7-day token behavior; refresh rotation, httpOnly cookies, CSRF and lockout controls remain.
- The notification worker delivers only to a configured webhook; a real email/SMS provider receiver is still required.
- The featured storefront grid is still a static four-product presentation; the checkout API is live, but a complete searchable/faceted dynamic catalog, variants/options, media pipeline and CSV import/export remain.
- The ChatterMate API contract and AI quotas/usage persistence remain unverified/incomplete.
- Automated unit, integration, E2E, accessibility, load, and security tests remain required before production.


## Increment 5 — checkout, stock reservations and CI migration checks (2026-12-12)

- Added `StockReservation` records linked to order lines and warehouse inventory levels.
- Checkout now allocates/reserves available units across active warehouses (primary warehouse first) and reduces aggregate available-to-promise stock. Legacy unallocated products retain the fallback stock deduction.
- Moving an order to PROCESSING commits its reservations by reducing on-hand and reserved together. Cancelling a pending order releases reservations and restores available stock.
- Product stock adjustments now reconcile against the primary warehouse while respecting reservations; warehouse adjustments/transfers recompute aggregate available stock.
- Return requests now prevent cumulative over-return of an order line across multiple return requests. Inspected damaged/unsellable returns can still have status-only refunds, but are not restocked; only resellable lines are restocked.
- Storefront product IDs/prices now map to seeded records; checkout authenticates the customer, loads shipping methods, and calls the real API. Client-side promo discounts are disabled rather than falsely applying a discount the server does not validate.
- Added checkout idempotency-key persistence and duplicate-request lookup.
- CI now provisions PostgreSQL, validates the Prisma schema, generates the client, applies migrations, and builds/typechecks API and portals.
- Outbox worker now reclaims expired PROCESSING leases after a worker interruption.

Validation remains parser-only in this runtime: TypeScript/TSX and Astro inline scripts pass syntax parsing. CI has been configured to perform Prisma/database/build checks on GitHub, but that CI workflow has not yet run here.


## Final pass validation note

- Parsed all 58 TypeScript/TSX files: zero syntax diagnostics.
- Parsed inline JavaScript in `apps/storefront/src/pages/index.astro` and `checkout.astro`: zero syntax diagnostics.
- Validated the edited workspace/API/portal package manifests as JSON.
- Confirmed no real `.env` files are included.
- Verified the release archive with ZIP integrity testing.
- Attempted to obtain the pinned pnpm runtime via Corepack, but the environment cannot reach the npm registry. Therefore dependency installation, generated Prisma Client, schema validation, database migration, and full application builds could not be executed in this session. The GitHub Actions workflow is configured to run those checks with a PostgreSQL service.

## Payment integration pass (2026-12-12)

- Added a PaymentAttempt model and migration for transaction references, provider status, amount/currency, gateway URL, expiry and validation payload.
- Added SSLCommerz checkout initialization and server-side validation callbacks. A payment is only marked paid after validating gateway status, transaction ID, amount and BDT currency.
- Online orders are blocked from entering PROCESSING until a verified payment exists. Failed, cancelled or invalid payment callbacks cancel the pending order and release its stock reservations.
- Updated storefront checkout and payment-result page to redirect to SSLCommerz and show verified payment state; formatted storefront/admin/customer monetary values as BDT.
- Live gateway behavior still requires merchant credentials and a publicly reachable HTTPS callback URL. Automated gateway refunds and an expiry sweeper remain outstanding.


## Increment 6 — staff role and permission foundation (2026-12-12)

- Added staff role enum values for catalog, order, inventory and support managers while retaining ADMIN compatibility.
- Added a centralized permission map and `requirePermission` middleware.
- Added admin-only staff listing, creation and role-change endpoints with password hashing and audit log entries.
- Applied catalog-write permissions to product CRUD and inventory-write permission to product stock adjustment.
- Added migration `20261212233000_staff_rbac`.
- TypeScript/TSX parser validation: 60 files, zero syntax diagnostics.
- Remaining RBAC work: wire permissions into all operations/logistics/content/customer route handlers, add staff-management UI, implement MFA and account suspension/session revocation, then run database-backed authorization tests. This increment is a foundation, not a claim that RBAC is complete.


## v7 — Blueprint scope alignment and staff administration

- Added an Admin → Staff & Permissions screen to create staff accounts and change their roles.
- Expanded the shared API client user-role type to include the four staff roles.
- Applied role permissions across order, customer, content, inventory/logistics, shipping, returns, review, ticket, and reporting API routes.
- Added a last-administrator demotion guard and kept role-change audit logging in the same database transaction as the role update.
- Re-aligned the checkout surface with the blueprint: removed the SSLCommerz choice and initialization flow, unmounted the payment-gateway API, and restricted new orders to the no-gateway cash-on-delivery workflow.
- Changed storefront, customer portal, and admin portal monetary formatting to USD, consistent with the v1 scope.
- Remaining release blockers: install dependencies and run full builds/typechecks; apply Prisma migrations to PostgreSQL; run API and Playwright tests; verify ChatterMate API contract and credentials; implement/verify the remaining variants, brands, complete returns/support/customer workflows, notifications/outbox, reports, observability, security, and deployment checklist. The current API stack is Express/Prisma rather than the blueprint's FastAPI stack.


## v10 — shipment execution and returns/RMA workflows
- Added staff shipment queue, partial-shipment creation with per-order-item quantity caps, unique tracking numbers, initial label events, and chronological tracking-event updates.
- Tracking transitions now update shipment timestamps and synchronize order status; an order is marked delivered only after all its shipments are delivered.
- Added customer return requests restricted to their own delivered orders, with per-item return quantity limits across active requests.
- Added staff return queue and guarded RMA transitions: requested → approved/rejected → received → inspected → simulated refunded/closed.
- Restockable inspection outcomes add stock back to an active warehouse (or legacy product stock), update the inventory ledger, and audit the operation. Refunds are recorded as workflow status only; no money is moved.
- Customer order detail responses now include shipment events, order status history, and return/refund records.
- Validation remains pending against a live PostgreSQL database and dependency-backed TypeScript build.


## Final handoff — 13 Dec 2026

- Scoped order idempotency uniqueness to `(userId, idempotencyKey)` so one customer's key cannot collide with another customer's order. Added a forward-only Prisma migration; existing order data is preserved.
- Updated the project README with an explicit architecture-deviation statement and release status so the implementation is not misrepresented as the FastAPI/SQLAlchemy blueprint.
- Before deployment, apply all migrations including `20261213010000_scope_order_idempotency_per_customer`, generate Prisma Client, and run the CI workflow on a clean PostgreSQL database.
- Remaining blueprint gaps are still release blockers: production-grade cookie/refresh/CSRF auth and staff MFA; complete product taxonomy/variants/media and CSV tools; persistent Redis AI quotas/usage analytics; verified ChatterMate API contract; production notification provider; automated API/browser/accessibility/load/security suites; production secrets, backups, monitoring and deployment configuration.

## Final hardening and handoff pass (2026-12-13)

- Added process-local rate limiting to customer registration (5 attempts / 15 minutes) and login (10 attempts / 15 minutes), with standard rate-limit response headers and bounded in-memory bucket cleanup.
- Normalized validated registration/login email addresses to lowercase and capped email length at 254 characters.
- Changed newly issued access JWT lifetime to the configured `JWT_EXPIRES_IN` value (15 minutes in `.env.example`) instead of a hard-coded seven days.
- Added `Cache-Control: no-store` and `Pragma: no-cache` to authentication responses.
- Added `RELEASE_READINESS.md` documenting implementation scope, the Express/Prisma deviation from the FastAPI blueprint, validations actually performed, and external/environment-dependent release gates.
- Validation: 60 TypeScript/TSX source files passed TypeScript transpile/parser diagnostics with zero syntax errors.
- Environment limitation: package registry was unreachable, so pnpm could not be provisioned. Full install, typecheck, Prisma validation/generation, migrations, builds, database-backed tests, browser tests, and ChatterMate contract verification were not possible and are not claimed as passed.
