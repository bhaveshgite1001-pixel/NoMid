# NoMid — Dish-First India Food Map (MVP v1)

A minimalist, visual-first discovery map where every pin represents an **iconic single dish** rather than a restaurant. Zero star ratings, zero ads, zero bloated menus, zero mandatory logins.

Starter city: **Bengaluru** (42 curated dishes, including co-located stacked pins on VV Puram Food Street, CTR Shri Sagar, and Vidyarthi Bhavan).

## Quick Start (Zero-Config Local Mode)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. When Supabase environment variables are unset, NoMid runs cleanly on the bundled Bengaluru seed dataset (and keeps test submissions strictly in a `pending` in-memory queue so they never leak onto the live map).

## Connecting Supabase (PostgreSQL + PostGIS + Storage)

1. Copy `.env.example` to `.env.local` and fill in your Supabase keys and a random `IP_HASH_SALT`.
2. Run the SQL migrations in order in the Supabase SQL Editor:
   - [0001_init_schema.sql](supabase/migrations/0001_init_schema.sql)
   - [0002_rpc_and_views.sql](supabase/migrations/0002_rpc_and_views.sql)
   - [0003_rate_limits.sql](supabase/migrations/0003_rate_limits.sql)
3. Create a public Storage bucket named `dish-media` (public read, server-only writes via `SUPABASE_SERVICE_ROLE_KEY`).
4. Optionally seed approved Bengaluru dishes with [starter_city.sql](supabase/seed/starter_city.sql).

### Moderation Workflow

- All submissions enter `dishes` with `status = 'pending'`.
- Flip `status` to `'approved'` in Supabase Table Editor to publish.
- Query the `dishes_needing_review` view to spot stalls with 2+ independent `closed` reports in `dish_reports`.

## Verification Commands

```bash
npm test          # Unit tests (maps-link SSRF, clustering, Zod, EXIF/WebP budgets, seed validation)
npm run lint      # ESLint
npm run build     # Next.js production build & TypeScript check
```
