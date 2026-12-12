# ShopMate release readiness handoff

This file distinguishes implemented repository work from checks that require a real development environment or third-party account access. A feature being present in source code is not proof that it passes end-to-end acceptance.

## Implemented in this repository

- Three application surfaces: Astro storefront, React customer portal, and React admin portal.
- Express/TypeScript API with Prisma/PostgreSQL data model and migrations.
- Customer registration/login, product browsing, cart, checkout/order creation, customer profile, order history, wishlist, addresses, support, and return-request flows.
- Admin product/customer/inventory/order/content/logistics/returns/support/reviews/reports/staff workflows.
- Warehouse stock levels, reservations, stock ledger, inter-warehouse transfers, partial shipment allocation, shipment tracking events, line-item returns, and simulated refund records.
- Checkout idempotency scoped to customer and key.
- CMS pages, banners, FAQs, audit records, and notification outbox/worker integration.
- Server-side ChatterMate adapter with configurable payload mapping; vendor-specific configuration is intentionally not guessed.
- API security headers, explicit CORS allow-list, request body size limits, role/permission checks, and process-local throttling for registration and login.
- Development Docker Compose, environment templates, workspace scripts, CI workflow, seed script, and project documentation.

## Important architecture deviation

The supplied assignment blueprint describes FastAPI + SQLAlchemy + Alembic. The supplied working repository is built on Express + TypeScript + Prisma. This delivery preserves the existing implementation rather than silently replacing the backend framework. If strict framework compliance is part of grading, the backend must be migrated and revalidated separately; the current repository is not a FastAPI implementation.

## Required before calling this a verified release

These items cannot be truthfully marked complete in this environment:

1. Install workspace dependencies using the pinned pnpm version. The package registry was unreachable during this pass, so package installation and normal workspace scripts could not be executed.
2. Start PostgreSQL/Redis (if enabled in the final deployment), generate Prisma Client, validate the Prisma schema, and apply every migration to a clean database.
3. Run API and all three frontend builds and typechecks, then fix any type/build errors they reveal.
4. Execute integration and browser tests for customer registration/login, cart persistence, checkout, duplicate idempotency requests, stock reservation/commit/release, partial shipment, tracking, returns/restock/refund workflow, staff permissions, CMS, and support.
5. Verify the ChatterMate account's actual endpoint, authentication header, request schema, response schema, rate limits, and data-handling terms. Only then configure its server-side API key and enable live assistant traffic.
6. Configure a real notification receiver/provider and verify delivery, retries, and dead-letter behavior end to end.
7. Add production session hardening (short-lived access plus refresh rotation in secure HttpOnly cookies, CSRF protection where cookie-authenticated mutations are used), staff MFA, and persistent/distributed login/AI rate limits. The included login/register limiter is process-local and is not sufficient for multi-instance production deployment.
8. Configure HTTPS, production secrets, backups/restore drills, monitoring, alerting, log retention, and deployment rollback.
9. Complete the remaining blueprint acceptance checks for the catalog (full taxonomy/brands/variants/options, search/facets, media pipeline and bulk CSV tools), accessibility, and performance.

## Validation performed in this delivery pass

- TypeScript/TSX parser transpilation: 60 source files parsed with zero syntax diagnostics.
- Package manifests and workspace configuration are JSON/YAML source files and were inspected; dependency installation was not possible because pnpm could not be downloaded from the package registry.
- No successful full typecheck, Prisma validation, migration run, production build, database-backed integration test, browser test, or external ChatterMate test is claimed.

## Security notes

- The new registration/login rate limiter is in-memory per API process. It reduces simple repeated attempts on a single instance but resets on restart and does not coordinate across replicas. Replace with Redis-backed counters before production.
- JWTs use `JWT_EXPIRES_IN` (15 minutes in the supplied environment template) instead of a hard-coded seven-day lifetime. Existing clients still receive a bearer token; refresh-token rotation and cookie/CSRF flow remain future work.
- Never commit real `.env` files or ChatterMate/notification secrets. Keep all vendor keys server-side.
- Payment gateway/card processing is not implemented; the blueprint's no-gateway/simulated workflow remains in place.
