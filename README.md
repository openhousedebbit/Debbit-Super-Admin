# debbit OS — Super Admin Portal

Platform-level dashboard for debbit's owners: registered businesses, usage,
and who's paying vs. on trial. Separate from the main debbit app — its own
login (Supabase Auth, gated by the `super_admins` allowlist table), its own
deployment.

## Stack

- React + Vite + React Router, deployed to Vercel
- Supabase (Auth for login, Postgres for data, Edge Functions for every
  cross-tenant query — the browser only ever holds the anon key, never the
  service-role key)

## Local development

```bash
npm install
cp .env.example .env.local   # fill in VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY
npm run dev
```

## Database & Edge Functions

`supabase/migrations/` and `supabase/functions/` are kept in sync with the
`debbit-os` Supabase project via its GitHub integration (Project Settings →
Integrations → GitHub) — every push to `main` applies new migrations and
redeploys changed functions automatically.

Every `admin-*` Edge Function starts by calling `requireSuperAdmin()`,
which verifies the caller's Supabase session belongs to an active row in
`super_admins` before touching any cross-business data with the
service-role key.

## debbit Pro shops (`/pro`)

Pro keeps each shop in its own ERPNext site, behind the Pro gateway (`openhousedebbit/debbitOG`). The **Pro shops** pages read it
through the `admin-pro` Edge Function, which checks `super_admins` and then calls the gateway's read-only admin API
(debbitOG `docs/SUPER-ADMIN-API.md`). Counts, dates and statuses only; nothing here changes a Pro shop.

Set two Edge Function secrets (Supabase → Project Settings → Edge Functions → Secrets):

| Secret | Value |
|---|---|
| `PRO_GATEWAY_URL` | the Pro gateway, e.g. `https://pro-gateway.onrender.com` (no trailing slash) |
| `PRO_ADMIN_KEY` | the same value as `DEBBIT_ADMIN_KEY` on the gateway |

Without them the page says Pro is not connected.

### Paid or not

Pro has no billing of its own. Each Pro shop's plan, price, "paid until" date and the payments debbit received are entered by hand on
the shop's page and kept in `pro_subscriptions` and `pro_payments` (monorepo `supabase/migrations/095_pro_subscriptions.sql`), through
the `admin-pro-billing` Edge Function. Only that function reaches the tables (RLS on, no policies). A saved payment cannot be changed
or deleted; recording one moves "paid until" forward, never back. Until migration 095 is applied, the pages say so and everything else
works as before.

### Customer records

What debbit itself knows about each Pro customer is kept here in Supabase only, never in the shop: a customer card (owner, contact,
country, stage, tags, account manager, AI consent), a notes timeline and a change log of everything any Super Admin saves. Tables
`pro_customers`, `pro_notes` and `super_admin_log` (migration `supabase/migrations/20261107180000_pro_customer_records.sql`), reached only
by the `admin-pro-crm` Edge Function. RLS is on with no policies; notes and the log are append-only (a trigger refuses edits and deletes).
Payments and plan changes in `admin-pro-billing` are written to the same log.

**The separation rule:** Super Admin's backend is Supabase only. It never connects to a shop's ERPNext database, the VPS or Render, and
it never changes a shop. Its only link to Pro is the gateway's read-only admin feed.

### Trends

Opening the Pro customers list saves that day's headline counts for each shop once in `pro_snapshots` (migration
`20261107190000_pro_snapshots.sql`, counts only). Nothing polls the shops. The customer page draws 90-day lines from these rows.

### New business (`/pro/new`)

A super admin fills in one form (kind, business name, id, country, financial year, owner, tax number, sales tax or not, AI agreed). The
six kinds are debbit Pro's own: shop, wholesale, transport, LPG, pharmacy and dental. They live in `supabase/functions/_shared/businessKinds.ts`,
and the countries ERPNext knows in `_shared/countries.ts`; the page and the function read the same two files. A new kind in debbitOG
(`debbit_core/business_types/`) needs one entry there, then a redeploy of the function and the page. `admin-pro-onboard` saves a job in
`pro_business_jobs` (migration `20261130180000_pro_business_jobs.sql`) and starts the customer card. A worker on the Pro VPS (debbitOG
`infra/vps/onboard-worker.sh`) takes the job through `pro-onboard-worker` with its own key, runs `infra/vps/new-business.sh` and
reports each step. The page shows the steps and, once, the owner's set-password link (it is then cleared from the table). The website
never reaches the server; the server only calls out.

**Kind of business** on a customer's page changes the kind of an existing business, and is the only place that can: debbit Pro shows the
kind but has no button for it. `admin-pro-onboard` (`op: 'kind'`) asks the Pro gateway which site the business is on and saves a job
with `details.op = 'kind'`; the same worker runs `infra/vps/change-kind.sh`. Update the Pro server before using it: an older worker does
not know this job. Nothing the business recorded is removed.

To switch it on:

1. Apply the migration in the Super Admin Supabase project.
2. Deploy both functions: `supabase functions deploy admin-pro-onboard` and `supabase functions deploy pro-onboard-worker --no-verify-jwt`
   (the worker has no Supabase login; its key is the check).
3. Make a key (`openssl rand -hex 32`) and set it as the Edge Function secret `PRO_ONBOARD_WORKER_KEY`, and on the VPS as described
   in debbitOG `docs/NEW-BUSINESS.md`.
