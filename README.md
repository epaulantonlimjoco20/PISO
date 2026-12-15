# piso.

Every peso has a purpose. PISO is a personal finance platform for Filipinos, built as one Next.js App Router application.

## Current status

Phase 8 release hardening adds complete account JSON exports, cancellable deletion requests and a reviewed operator deletion tool, durable abuse controls, release configuration checks, safe operational logging and CI source. **Public release is NO-GO pending live-service, dependency, operational and device acceptance. No production deployment or real account deletion was performed.** See [production-readiness report](docs/PRODUCTION_READINESS.md), [deployment/recovery](docs/DEPLOYMENT.md), [testing](docs/TESTING.md) and [account data](docs/ACCOUNT_DATA.md). Earlier phases remain implemented with live acceptance limitations recorded below.

Phase 8 checkpoint: 296 framework tests and 57 core tests passed, plus lint/types/schema/build and bundle checks. Its running-app browser attempt returned 30 passed, 9 failed and 18 skipped; corrections still require a permitted production rerun. Phase 8 is not complete; test discovery and skipped cases do not count as passing acceptance.

Phase 9 implements personal-history category suggestions for new expenses, with explicit acceptance and no external AI. Try the synthetic demo at `/preview/category-suggestions` after starting the app. The latest full suite passes 317 tests, plus 57 core tests and lint/types/build/bundle checks. All 33 external database cases remain skipped. See [implementation report](docs/PHASE9_REPORT.md) for the six-case development browser result and the blocked final production rerun. The [proposal](docs/PHASE9_PROPOSAL.md) records deferred options; Phase 8 release blockers still apply.

Phase 1 preserved: public website, clearly labeled `/preview` with synthetic records, responsive navigation, design tokens, reusable controls, theme support, exact bigint money utilities, and the original migration. All three supplied design reference images were inspected during Phase 2. Live database verification remains a prerequisite to release; current build and test results are recorded in VERIFICATION.md.

Implemented in Phase 2 source:

- `/signup`, `/login`, `/forgot-password`, `/reset-password`, `/verify-email`; `/register` redirects to signup.
- Supabase SSR HttpOnly cookies, Next.js 16 proxy refresh, server-verified identities, verification/PKCE callbacks, global logout, password recovery, and durable email-request cooldowns.
- Idempotent profiles keyed by verified Supabase UUID; profile and account preferences in PostgreSQL.
- Six-step onboarding with saved navigation progress, optional skips, validation, exact centavos, optimistic version checks, and atomic finalization.
- One initial wallet per owner, configurable income routines including two calendar paydays, priorities, optional budget dates, planned expense, and savings intention.
- Personalized `/app`, Settings, and a setup editor. Private dashboards never import sample fixtures.
- Setup plans reserve no funds and expected income never credits a wallet.

Implemented in Phase 3 source:

- Multiple owned wallets, icons, spending eligibility, rename/edit, archive/restore and immutable opening balances.
- Income, expenses and single-event transfers; exact derived balances with no mutable balance cache.
- Customizable per-user default categories and custom categories, including archive/restore.
- Searchable, filtered, sorted transaction history with server pagination, details, safe edits and audited soft deletion.
- Permanent reconciliation events with previous/target balances, confirmation and stale-balance rejection.
- Dashboard month-to-date income, expenses, net cash flow and recent activity from one database snapshot.
- Filtered UTF-8 CSV export with formula-injection protection and a clear 5,000-record limit.
- Server-derived ownership, composite foreign keys, owner-row locks, optimistic versions and persistent idempotency keys.

See [financial rules and implementation inventory](docs/FINANCIAL_ENGINE.md). `/wallets` and `/transactions` redirect into `/app`; categories live at `/app/categories`, and mobile Quick Add uses `/app/add`.

Implemented in Phase 4 source:

- Make My Money Last at `/app/budgets`: owned cycles, selected wallets, suggested income-date endpoint, full calculation, expenses, inclusive calendar days and exact rounded daily guidance.
- Create/edit/release single-wallet reservations with distinct planned, funded and unfunded amounts. Funded money is protected from subsequent spending and transfers without changing tracked wallet balances.
- Atomic cycle restart/close, permanent closure-time snapshots and paginated cycle/released-reservation history.
- Can I Afford This at `/app/affordability`: descriptive purchase outcomes, wallet and reservation remainders and revised daily spending, without recording a purchase.
- Real dashboard guide from the same database snapshot as wallet balances; mobile planning navigation, accessible progress and existing PISO styling.
- Shared finance/planning owner locks, optimistic versions, persistent retry keys, composite ownership keys and an additive fourth migration.

See [planning rules, files and manual verification](docs/BUDGET_INTELLIGENCE.md). Expected income is never treated as available money. Phase 6 bills can link existing ordinary reservations without allocating money again.

Implemented in Phase 5 source:

- Category expense budgets at `/app/budgets/categories` with weekly/calendar-month/custom periods, actual gross spending, remaining amounts, progress, editing, archive/restore, explicit renewal and period history.
- Configurable 50/75/90/100%/exceeded in-app warnings, persisted dismissal and unique receipts per threshold/period; existing global notification preferences apply.
- Savings goals at `/app/savings` with targets/dates, wallet allocation/withdrawal, completion, archive/restore and paginated contribution history.
- Savings use Phase 4 reservations only: no extra cash balance, duplicate reservation, income or transfer. Completion retains protection and withdrawal releases it.
- Exact, ceiling-rounded weekly/monthly contribution suggestions, dashboard budget/savings/milestone summaries and simulator-to-goal creation.
- Additive fifth migration, owned financial commands and new unit/API/SQL/component/layout/external integration/browser test source.

See [Phase 5 rules, file inventory and manual verification](docs/CATEGORY_BUDGETS_AND_SAVINGS.md). Budget periods renew explicitly; forecasts never become funded money.

Implemented in Phase 6 source:

- Bills, anchored recurrence and occurrence history, payment confirmation, skip, corrections and archive/restore.
- Atomic exactly-once bill expense accounting with optional reservation consumption and audited reversals.
- Filtered Insights with exact income/expense/net/adjustment totals, Recharts charts and accessible reports.
- Notification center, unread count, read actions, independent preferences and deduplicated bill/budget/savings/account updates.
- Protected paginated reminder job and retrying scheduler runner; **no deployed scheduler or background delivery is verified**.
- Additive sixth migration and new financial, API, SQL, component/layout and opt-in live test source.

See [Phase 6 accounting, scheduler setup, file inventory and manual verification](docs/BILLS_INSIGHTS_NOTIFICATIONS.md).

Implemented in Phase 7 source:

- Polished public copy, navigation, FAQ, canonical/social metadata, sitemap and installation guidance at `/install`.
- Desktop sidebar/detail highlights, a mobile More drawer with all account sections and logout, prominent Quick Add, responsive totals and financial forms.
- Persisted light/dark/system appearance, theme-aware lazy-loaded charts, reduced motion, labeled errors/hints and improved native dialog keyboard/focus behavior.
- Standalone manifest, raster/maskable/Apple icons, production-only worker and a generic offline fallback. Only public offline assets are cached; financial pages, APIs and mutations are never cached or queued.
- Connectivity/stale-data messaging, manual reconnect refresh, shared offline save protection and an owned header balance-privacy control.
- Account loading/error states and profile saves that preserve independent notification preferences. No migration or new runtime dependency.

See [responsive/PWA behavior, browser checks, HTTPS configuration and known accessibility limits](docs/RESPONSIVE_PWA.md). Source implementation does not establish successful installation on a physical device.

## Stack and local setup

Node 22.12+ (observed Node 24.20), npm, Next.js 16, React 19, TypeScript, Tailwind 4, Supabase Auth (`@supabase/ssr`, `@supabase/supabase-js`), Prisma 7 with pg adapter, PostgreSQL, Vitest, Playwright.

```powershell
cd C:\Users\jlimj\Desktop\piso
npm.cmd install
# Only when .env does not exist yet:
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
# Fill in .env locally; never commit credentials.
npm.cmd run db:generate
npm.cmd run db:validate
# After reviewing migrations and configuring a development database:
npm.cmd run db:deploy
npm.cmd run dev
```

Open http://localhost:3000. Public pages and the labeled preview need no credentials. Account forms stay unavailable until Supabase and DATABASE_URL are present. Always use the exact origin in NEXT_PUBLIC_APP_URL; mixing localhost and 127.0.0.1 breaks origin checks and PKCE cookies.

The public demo now includes clickable `/preview/budgets`, `/preview/savings`, `/preview/bills`, `/preview/affordability`, and `/preview/insights` pages. Try category limits, cycle dates, savings allocations, confirmed bill payments, purchase simulations, and report filters. Sample wallet balances, reservations, dashboard totals, and transactions stay consistent while navigating. Demo financial changes live in memory and reset on reload or through **Preferences → Reset demo data**; they never call account mutation APIs. The example day remains June 15, 2026.

Dependencies were installed from the user?s Windows terminal and package-lock.json was generated. Use npm ci for repeatable subsequent installs. Three reviewed install scripts have approvals pinned to their installed versions in package.json. The reported nine high-severity dependency findings and ESLint end-of-support warning remain under review; no forced audit fix was applied. See [dependency review](docs/DEPENDENCY_REVIEW.md).

## Configuration

| Variable | Purpose |
| --- | --- |
| NEXT_PUBLIC_APP_URL | Canonical app origin; HTTPS in production |
| NEXT_PUBLIC_SUPABASE_URL | Supabase project URL |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Client-safe publishable key; never a service-role key |
| DATABASE_URL | Server-only runtime PostgreSQL URL, trusted application role |
| DIRECT_URL | Direct/session PostgreSQL connection for Prisma migrations |
| PISO_RUN_DB_TESTS | Optional: 1 only for disposable database integration tests |

No service-role key is needed. Configure Email/password Auth, confirmation policy, Site URL, exact redirect allowlist, email templates, SMTP and provider limits using [the authentication setup guide](docs/AUTH_SETUP.md). Missing SMTP/project/DB configuration blocks live acceptance, rather than enabling a mock account backend.

## Checks

```powershell
npm.cmd run test:core
npm.cmd run lint
npm.cmd run typecheck
npm.cmd test
npm.cmd run db:validate
npm.cmd run build
npm.cmd exec playwright install chromium
npm.cmd run test:e2e
# Disposable database only, with committed migrations already applied:
$env:PISO_RUN_DB_TESTS='1'
npm.cmd run test:integration
```

Verification results and test boundaries are recorded in VERIFICATION.md. The 28 opt-in external PostgreSQL tests skip without disposable infrastructure; skipped tests are not passes. Phases 2 through 6 still require live authentication, persistence, two-account isolation and real concurrent operations. Follow [Phase 6 manual acceptance](docs/BILLS_INSIGHTS_NOTIFICATIONS.md#manual-verification-and-limits) alongside earlier checklists.

To run the opt-in financial browser flow, configure an already-onboarded **disposable** Supabase account, set `PISO_RUN_LIVE_E2E=1`, `PISO_E2E_EMAIL` and `PISO_E2E_PASSWORD` locally, then run `test:e2e`. It creates audited financial fixtures in that account. Never commit test credentials. Existing Windows Edge can be selected with `PISO_BROWSER_CHANNEL=msedge`; see VERIFICATION.md for server startup instructions.

## Database and deployment

Six migration files: foundation, auth/onboarding, financial engine, budget intelligence, budgets/savings and additive `20261018000100_bills_insights_notifications`. The migration chain was executed against isolated PostgreSQL WASM with existing-row preservation checks. **None was deployed to an external database.** No reset, destructive migration, or db push was used. Use db:deploy for committed migrations; use db:migrate -- --name descriptive_name only against development infrastructure when authoring a new migration.

Prisma uses a server-only trusted PostgreSQL role. All business queries derive ownership from verified identity. RLS denies browser-role access to app tables; Supabase Auth does not authorize Prisma queries automatically. See [database](docs/DATABASE.md) and [security](docs/SECURITY.md).

Before deployment, resolve Phase 1–3 verification gates, configure separate development/production services and HTTPS, test migrations on disposable PostgreSQL, review connection privileges and email abuse controls, and finish operator/privacy/support details. No deployment was performed.

## Documentation

[Architecture](docs/ARCHITECTURE.md) · [Database](docs/DATABASE.md) · [Auth setup](docs/AUTH_SETUP.md) · [Security](docs/SECURITY.md) · [Design system](docs/DESIGN_SYSTEM.md) · [Roadmap](docs/ROADMAP.md) · [Verification](docs/VERIFICATION.md) · [Acceptance](docs/PHASE2_ACCEPTANCE.md)

Phase 7 source is implemented at the user's explicit request; inherited live-service gates remain pending. See [Phase 7 setup and verification](docs/RESPONSIVE_PWA.md) and [Phase 6 scheduling](docs/BILLS_INSIGHTS_NOTIFICATIONS.md). Complete live authentication, financial workflows, device installation/offline checks and scheduler acceptance before release.

## Phase 8 local and staging setup

Copy .env.example only to a private local .env and configure the matching disposable Auth/database services. The example keeps registration closed; set PISO_REGISTRATION_ENABLED=true only when intentionally testing signup in that isolated environment, and review provider-side signup settings separately. Production remains closed until release approval. Run the commands in [TESTING.md](docs/TESTING.md) and the environment check before considering deployment. The web app never needs an Auth admin key; deletion processing uses a separate reviewed operator environment.
