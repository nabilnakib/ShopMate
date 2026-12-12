SHOPMATE CATALOG + PHOTO UPGRADE

Apply this patch to the ShopMate_Final_Delivery project root (the same folder containing apps/ and services/). Extract and allow the four files to replace their matching files.

What changes:
- Storefront homepage now shows 24 curated products across Audio, Wearables, Everyday carry and Home sound.
- Each curated product has its own distinct Unsplash product photograph.
- Cart and checkout use the same stable database product IDs.
- Product seeder now creates/updates the same 24 curated products and inventory levels.
- Existing 1,000 supplementary deterministic catalog entries and all other seed setup are retained.
- The repaired storefront stylesheet is included.

After extraction, from PowerShell at the project root run:
  pnpm --filter @shopmate/api db:seed
  pnpm dev

No database reset or migration is required. The seeder uses upserts and preserves the existing database volume.

Note: Product photos are remotely hosted by Unsplash and require an internet connection.

Image repair: replaced the broken image URLs for Classic Turntable, Portable Bluetooth Speaker, and Wireless Charging Stand in the storefront, checkout fallback catalog, and database seed data.
