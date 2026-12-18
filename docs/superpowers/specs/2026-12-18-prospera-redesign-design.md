# Prospera Redesign — Continuous Obsidian Bento Money Tracker

**Date:** 2026-12-18  
**Status:** Approved

---

## 1. Intent & Why

Prospera grew into a sprawling collection of loosely connected modules (Budget Periods, Expense Groups, Personal Budgets, Financial Goals, Debts, Vehicles, Tags, Templates, Notifications, Onboarding Tour, Command Palette, Marketing pages). The core workflow — logging money coming in and going out — was buried behind mandatory "Budget Period" setup ceremony and a 3,800-line detail page.

This redesign strips Prospera back to its single real purpose: **a fast, calm, premium personal money tracker**. It replaces period containers with a **continuous transaction timeline** and rebuilds the interface in a dark-first **Obsidian Bento** aesthetic inspired by modern fintech tools (Copilot / Linear).

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Continuous cashflow model:** Record income or expenses at any time with real dates — zero container/period setup beforehand.
- **Sub-3-second entry:** A global `+ New` transaction drawer accessible from every screen.
- **Glanceable clarity:** A bento Overview showing monthly net cash flow, income vs. expenses, daily average spend, 6-month trend, monthly budget progress, and latest activity.
- **Effortless automation:** Recurring income and expense rules automatically post transactions on their due dates with zero manual clicks.
- **Focused surface area:** Only 4 core views (`Overview`, `Activity`, `Budgets`, `Recurring`) plus `Settings` and clean Auth screens.
- **Premium Obsidian Bento UI:** Dark-first obsidian surfaces, crisp 1px borders, electric mint & coral accents, tabular numbers, responsive desktop + mobile navigation, and a light-mode companion.
- **Zero legacy dead weight:** Complete removal of retired Prisma models, NestJS modules, Pinia stores, components, and pages.

### Non-Goals
- **Accounts / Wallets & Transfers:** Pure cashflow only (no checking/cash/card balance reconciliation).
- **Bank sync / Plaid integration:** Manual entry + CSV import/export + recurring rules.
- **Multi-currency conversion per transaction:** Single user-level display currency in Settings.
- **Retired modules:** Budget Periods, Expense Groups, Personal Budgets (wishlists), Financial Goals, Debts, Vehicles, Tags, Expense Templates, Notifications center, Onboarding tour, Command palette, Keyboard shortcuts modal, and Public marketing/about/feedback pages.

### Anti-Goals
- **Hidden period wrappers:** Never auto-create invisible `BudgetPeriod` rows behind the scenes to fake a continuous flow.
- **Duplicate recurring entries:** Auto-posting must be strictly idempotent; deleting an auto-posted transaction must not cause it to reappear.
- **Cluttered SaaS chrome:** No dismissible info banners, tutorial popups, redundant quick-action grids, or multi-column form sprawl.

---

## 3. Constraints

- **Stack:** Existing pnpm monorepo — `apps/api` (NestJS 11, Prisma 7, PostgreSQL, Jest) and `apps/web` (Nuxt 4, Vue 3, Pinia, Tailwind CSS, Chart.js, Heroicons, `@vite-pwa/nuxt`).
- **Clean database reset:** No existing users or production data exist; a full Prisma schema reset and fresh initial migration are approved.
- **Auth & mail reuse:** Preserve the existing NestJS auth/JWT/refresh-cookie/mailer infrastructure (`apps/api/src/auth`, `apps/api/src/user`, `apps/api/src/mail`), removing only stale references to deleted models.
- **UI design tooling:** `UI UX Pro Max` is not installed in the current environment; the Obsidian Bento visual system specified here will be implemented directly (optionally guided by `design-taste-frontend` unless the user installs `UI UX Pro Max` prior to implementation).

---

## 4. Approaches Considered

### Approach A: Clean In-Place Rebuild *(Selected)*
Keep the monorepo, Dockerfiles, and working NestJS auth/cookie/mailer/Jest foundation. Delete all 11 retired backend modules and legacy Prisma tables; introduce a lean 4-model core (`Transaction`, `Category`, `RecurringRule`, `Settings`). Wipe legacy frontend pages/stores/components and build the Obsidian Bento design system and 4 views cleanly from scratch.
- **Trade-offs:** Requires a one-time Prisma reset (explicitly approved since no users exist). Delivers a spotless codebase with zero dead code while avoiding an unnecessary rewrite of working auth and email flows.

### Approach B: UI-Only Redesign Over Existing Schema
Keep `BudgetPeriod`, `Income`, and `Expense` tables intact and auto-create hidden monthly periods behind the scenes while hiding unused screens.
- **Trade-offs:** Leaves 10+ dead tables and 11 unused modules in the repo, complicates cross-month search and recurring auto-posting, and violates the goal of a clean continuous architecture.

### Approach C: Collapse Into Single Nuxt Full-Stack App
Delete `apps/api` and move Prisma + API routes into Nuxt's Nitro `server/api/` directory.
- **Trade-offs:** Simplifies deployment to a single service, but discards working NestJS auth, refresh-token rotation, rate limiting, Swagger, and Jest test infrastructure.

**Decision:** User selected **Approach A**.

---

## 5. Decisions Log (User Decisions vs. Agent Calls)

### User Decisions
- Replace Budget Periods with a **continuous flow** (no period setup).
- **Pure cashflow** scope (no Wallets/Accounts); lean 4 views (`Overview`, `Activity`, `Budgets`, `Recurring`) + `Settings`; cut all other modules and marketing pages.
- **Total schema clean-out** (no data migration needed).
- **Obsidian Bento (Dark-First)** visual direction (deep obsidian canvas, 1px borders, mint/coral accents, top pill bar, bento cards).
- **Recurring transactions:** Fully automatic posting on due dates.
- **Build approach:** Approach A (Clean In-Place Rebuild).

### Agent Calls *(for user confirmation while reviewing)*
- **Auth & Security in Settings:** Keep working email/password auth, refresh-token cookies, forgot/reset password, plus existing 2FA and active session management tucked neatly inside `Settings → Security` (rather than ripping out tested security code).
- **Monetary storage:** Use PostgreSQL `Decimal(12, 2)` in Prisma for `Transaction.amount`, `RecurringRule.amount`, and `Category.monthlyLimit`, serialized to standard JS `number` (2 decimal precision) in API JSON responses to avoid floating-point drift.
- **Calendar dates & local timezone:** Store all transaction and recurring dates as date-only PostgreSQL `@db.Date` columns and transmit them as strict `YYYY-MM-DD` strings in API DTOs/responses (eliminating timezone day-shift bugs). The frontend `useApi` composable automatically attaches the browser's IANA timezone via an `X-Timezone` header (with safe `UTC` fallback on the server) so automatic recurring posting and monthly pacing (`dailyAvgSpend`, `% of month elapsed`) always match the user's local calendar date — with no extra timezone setting required.
- **Lazy idempotent recurring posting:** Materialize due recurring transactions automatically on authenticated reads (`Overview`, `Activity`, `Recurring`) guarded by a unique constraint `(recurringRuleId, occurrenceDate)`, avoiding the need for a separate cron worker container.
- **Month switcher scope:** Global `‹ Month YYYY ›` header switcher controls `Overview` and `Budgets`. `Activity` defaults to the selected month with an instant toggle to search across **All Time** or a custom date range.
- **Category budgeting model:** Store `monthlyLimit` directly on expense `Category` rows (applies each month automatically without per-month setup; categories with `monthlyLimit = null` are tracked in spending breakdowns without a cap).
- **Category deletion rule:** Soft-deleting a category that still has active transactions is blocked with `409 Conflict` (telling the user how many transactions use it) so historical spending never becomes orphaned; default categories can be renamed or have limits set, and custom categories with zero transactions can be deleted.
- **Root route `/`:** Redirect unauthenticated visitors to `/auth/login` and authenticated users to `/overview` (keep `/dashboard` as a redirect to `/overview` for bookmark safety).
- **Light mode:** Supported as an optional toggle in `Settings → Appearance`, with **Dark** as the default for new sessions.

---

## 6. Data Model (Prisma / PostgreSQL)

### Enums
- `UserStatus`: `ACTIVE | INACTIVE | PENDING | BLOCKED | DELETED` (preserved)
- `TransactionType`: `INCOME | EXPENSE`
- `RecurrenceFrequency`: `DAILY | WEEKLY | BIWEEKLY | MONTHLY | YEARLY`

### Kept Models (Cleaned)
- `User`: Existing fields, relations reduced to `settings`, `categories`, `transactions`, `recurringRules`, `refreshTokens`, `twoFactorBackupCodes`.
- `RefreshToken`: Preserved as-is.
- `TwoFactorBackupCode`: Preserved as-is.
- `Settings`: `id`, `userId` (`@unique`), `currency` (default `"USD"`), `createdAt`, `updatedAt`, `deletedAt`. (`includeVehicleExpenses` removed.)

### New Core Models

#### `Category` (`categories`)
| Field | Type | Notes |
|-------|------|-------|
| `id` | `String @id @default(uuid())` | |
| `userId` | `String` | FK → `User` (Cascade) |
| `name` | `String` | Trimmed, non-empty |
| `type` | `TransactionType` | `INCOME` or `EXPENSE` |
| `color` | `String` | Hex color for icon/badge tint (e.g. `#34D399`) |
| `icon` | `String` | Icon key (from curated Heroicons map, e.g. `utensils`, `home`, `car`, `briefcase`) |
| `monthlyLimit` | `Decimal? @db.Decimal(12, 2)` | Nullable; only valid for `EXPENSE` categories |
| `isDefault` | `Boolean @default(false)` | Seeded on user registration |
| `createdAt` / `updatedAt` / `deletedAt` | `DateTime` | Soft delete |

- Unique constraint: `@@unique([userId, name, type])` (active/scoped — handle soft-deleted recreation cleanly in service).
- Index: `@@index([userId, type])`.

**Default categories seeded on registration:**
- **Expense:** `Food & Dining`, `Bills & Utilities`, `Transport`, `Shopping`, `Entertainment`, `Health`, `Other`
- **Income:** `Salary`, `Freelance`, `Investments`, `Other`

#### `Transaction` (`transactions`)
| Field | Type | Notes |
|-------|------|-------|
| `id` | `String @id @default(uuid())` | |
| `userId` | `String` | FK → `User` (Cascade) |
| `type` | `TransactionType` | Must match `category.type` |
| `name` | `String` | Merchant or short title (e.g. "Whole Foods", "Payroll") |
| `note` | `String?` | Optional note |
| `amount` | `Decimal @db.Decimal(12, 2)` | Always positive (`> 0`) |
| `date` | `DateTime @db.Date` | Calendar date (`YYYY-MM-DD` in API DTOs/responses) |
| `categoryId` | `String` | FK → `Category` |
| `recurringRuleId` | `String?` | Optional FK → `RecurringRule` (`onDelete: SetNull`) |
| `occurrenceDate` | `DateTime? @db.Date` | Scheduled calendar date (`YYYY-MM-DD`) if auto-posted from a recurring rule |
| `createdAt` / `updatedAt` / `deletedAt` | `DateTime` | Soft delete |

- Unique constraint: `@@unique([recurringRuleId, occurrenceDate])` — Postgres allows multiple `NULL`s, so manual transactions are unaffected while recurring occurrences are strictly idempotent.
- Indexes: `@@index([userId, date])`, `@@index([userId, categoryId])`, `@@index([userId, type, date])`.

#### `RecurringRule` (`recurring_rules`)
| Field | Type | Notes |
|-------|------|-------|
| `id` | `String @id @default(uuid())` | |
| `userId` | `String` | FK → `User` (Cascade) |
| `type` | `TransactionType` | Must match `category.type` |
| `name` | `String` | Transaction title to post |
| `note` | `String?` | Optional note copied onto posted transactions |
| `amount` | `Decimal @db.Decimal(12, 2)` | Always positive (`> 0`) |
| `categoryId` | `String` | FK → `Category` |
| `frequency` | `RecurrenceFrequency` | `DAILY | WEEKLY | BIWEEKLY | MONTHLY | YEARLY` |
| `startDate` | `DateTime @db.Date` | Anchor calendar date (`YYYY-MM-DD`) for schedule calculation |
| `endDate` | `DateTime? @db.Date` | Optional inclusive stop calendar date (`YYYY-MM-DD`) |
| `nextRunDate` | `DateTime @db.Date` | Next scheduled occurrence date (`YYYY-MM-DD`) |
| `lastRunDate` | `DateTime? @db.Date` | Most recent posted occurrence date (`YYYY-MM-DD`) |
| `isActive` | `Boolean @default(true)` | Pause/resume toggle |
| `createdAt` / `updatedAt` / `deletedAt` | `DateTime` | Soft delete |

- Index: `@@index([userId, isActive, nextRunDate])`.

### Removed Models
Delete completely from `schema.prisma`: `BudgetPeriod`, `Income`, `Expense`, `ExpenseGroup`, `Tag`, `ExpenseTag`, `PersonalBudget`, `PersonalBudgetItem`, `ExpenseTemplate`, `RecurringExpense`, `FinancialGoal`, `GoalContribution`, `Debt`, `DebtPayment`, `Vehicle`, `VehicleExpense`, `Notification` (and enums `DefaultCategory`, `GoalStatus`, `DebtType`, `DebtStatus`, `VehicleExpenseType`, `NotificationType`).

---

## 7. Recurring Auto-Posting Behavior

- **Trigger:** `RecurringService.materializeDue(userId, localToday)` runs at the start of `GET /transactions`, `GET /transactions/summary`, and `GET /recurring` (single indexed query; no-op in <2ms when nothing is due). `localToday` (`YYYY-MM-DD`) is computed from the request's `X-Timezone` header (validated IANA timezone, falling back to `UTC`).
- **Catch-up logic:** For every active, non-deleted rule where `nextRunDate <= localToday`:
  1. Generate occurrences from `nextRunDate` through `min(localToday, endDate)` (capped at 100 occurrences per rule per pass as a safety guard).
  2. Insert each occurrence into `Transaction` using `createMany({ skipDuplicates: true })` relying on `@@unique([recurringRuleId, occurrenceDate])`.
  3. Advance `lastRunDate` and `nextRunDate`. For `MONTHLY` / `YEARLY`, clamp to the last day of shorter months using `startDate`'s day-of-month as anchor (e.g., anchor day 31 → Jan 31, Feb 28/29, Mar 31). If `nextRunDate > endDate`, set `isActive = false`.
- **Edit / Delete semantics:**
  - Editing or deleting a `Transaction` created by a recurring rule only affects that single transaction. Because deletion is a soft delete (`deletedAt` set), the unique `(recurringRuleId, occurrenceDate)` row still exists, preventing the deleted occurrence from respawning.
  - Editing a `RecurringRule` (amount, category, frequency) affects future occurrences only.
  - Pausing (`isActive = false`) stops posting; resuming advances `nextRunDate` to the next date `>= today` without backfilling skipped paused periods.

---

## 8. Backend API Surface (`apps/api`)

All protected routes use `TwoFactorAuthGuard` and existing response interceptor (`{ success, data }`) and exception filter.

### Preserved Modules
- `auth` (`/api/v1/auth/*`): login, refresh, logout, logout-all, forgot-password, reset-password, sessions, 2FA endpoints.
- `user` (`/api/v1/users/*`): register (seeds default expense + income categories & `USD` or chosen currency settings), update profile, change password.
- `settings` (`/api/v1/settings`): `GET`, `PATCH` (`{ currency }`).
- `mail` & `prisma`: preserved.

### New / Rebuilt Modules
- **`category` (`/api/v1/categories`)**
  - `GET /` — List user's active categories (optional `?type=INCOME|EXPENSE`).
  - `POST /` — Create custom category (`name`, `type`, `color`, `icon`, optional `monthlyLimit`).
  - `PATCH /:id` — Update `name`, `color`, `icon`, `monthlyLimit` (nullable to remove budget cap).
  - `DELETE /:id` — Soft-delete custom category; returns `409 Conflict` if referenced by active transactions or recurring rules.
- **`transaction` (`/api/v1/transactions`)**
  - `GET /` — Materialize due recurring rules, then return paginated transactions (`month=YYYY-MM` OR `startDate` & `endDate`, plus optional `type`, `categoryId`, `search`, `page`, `limit`), ordered by `date DESC, createdAt DESC`, along with filtered `totalIncome`, `totalExpenses`, and `net` aggregates for the query.
  - `POST /` — Create transaction (`type`, `name`, `amount`, `date`, `categoryId`, optional `note`). Validates `category.type === type`.
  - `PATCH /:id` — Update transaction fields (re-validating category type match).
  - `DELETE /:id` — Soft-delete transaction.
  - `GET /summary` — Materialize due recurring rules, then return Overview & Budgets payload for `?month=YYYY-MM` (defaults to current month):
    - `month` totals: `income`, `expenses`, `net`, `savingsRate`, `dailyAvgSpend` (divided by days elapsed in current month, or full days for past months), `netDeltaPercent` vs. previous month.
    - `trend`: 6-month array ending at requested month (`[{ month, label, income, expenses, net }]`).
    - `categories`: expense category breakdown for the month (`[{ categoryId, name, color, icon, spent, monthlyLimit, percentUsed, remaining }]`), sorted by budget utilization / spend.
    - `recentTransactions`: latest 5 transactions in the requested month.
  - `GET /export` — Stream CSV (`date,type,name,category,amount,note`) filtered by optional `month` or `startDate`/`endDate`.
  - `POST /import` — Parse CSV payload (multipart or raw text), validate rows (`date`, `type`, `name`, `amount`, `category`, optional `note`), auto-create missing categories with sensible default colors/icons, and bulk-insert transactions; returns `{ importedCount, categoriesCreated, skippedRows }`.
- **`recurring` (`/api/v1/recurring`)**
  - `GET /` — Materialize due rules, then list all active/paused recurring rules with category details and computed monthly equivalent totals (`monthlyIncomeTotal`, `monthlyExpenseTotal`).
  - `POST /` — Create recurring rule (`type`, `name`, `amount`, `categoryId`, `frequency`, `startDate`, optional `endDate`, optional `note`). Sets `nextRunDate = startDate` and immediately materializes if `startDate <= today`.
  - `PATCH /:id` — Update rule fields or toggle `isActive` (with resume fast-forward behavior).
  - `DELETE /:id` — Soft-delete rule (keeps historical posted transactions intact).

### Removed Backend Modules
Delete directories & `AppModule` imports for: `budget-period`, `expense`, `expense-group`, `income`, `personal-budget`, `expense-template`, `recurring-expense`, `tag`, `financial-goal`, `debt`, `export` (folded into `transaction`), `notification`, `vehicle`.

---

## 9. Frontend Design & Flows (`apps/web`)

### Visual System — Obsidian Bento (Dark-First)
- **Dark Palette (Default):**
  - Canvas background: `#0B0E14`
  - Card surface: `#131822`
  - Elevated / Hover surface: `#1A2130`
  - Active nav pill: `#1E2636`
  - Hairline borders: `rgba(255, 255, 255, 0.07)` (focus/hover: `rgba(255, 255, 255, 0.14)`)
  - Text: Primary `#F8FAFC`, Secondary `#94A3B8`, Muted `#64748B`
  - Accents: Primary / Income Mint `#10B981` (text `#34D399`), Expense / Over-budget Coral `#FB7185`, Warning Amber `#FBBF24`
- **Light Mode Companion (Optional toggle in Settings):**
  - Canvas `#F8FAFC`, Surface `#FFFFFF`, Borders `#E2E8F0`, Primary Text `#0F172A`, Secondary `#475569`, Mint `#059669`, Coral `#E11D48`, Amber `#D97706`.
- **Typography:** `Inter` with `font-variant-numeric: tabular-nums` on every currency figure, percentage, and date column. Tight negative tracking (`-0.03em`) on hero figures; uppercase `10.5px` (`tracking-widest`) muted eyebrows on bento cards.
- **No clutter rule:** Flat 1px hairline cards (no heavy drop shadows), restrained micro-transitions (150ms), clean empty states with a single clear CTA.

### Navigation Shell
- **Desktop (`>= md`):** Single sticky 60px top bar:
  - Left: Prospera mark + wordmark.
  - Center: Compact segmented pill nav (`Overview`, `Activity`, `Budgets`, `Recurring`).
  - Right: Global Month Switcher (`‹ Dec 2026 ›` with quick "Today" reset when viewing another month), solid mint `+ New` button, and user initials avatar menu (`Settings`, `Log out`).
- **Mobile (`< md`):**
  - Top bar: Prospera mark, compact Month Switcher, avatar link to Settings.
  - Fixed bottom bar: `Overview`, `Activity`, centered elevated mint `+` button, `Budgets`, `Recurring`.

### Global `+ New` / Edit Transaction Drawer
- Slide-over panel on desktop (bottom sheet on mobile), triggered from header `+ New`, mobile `+`, or clicking any transaction row to edit.
- **Fields in exact tab/visual order:**
  1. Segmented toggle: `Expense` (coral active) / `Income` (mint active).
  2. Oversized centered tabular amount input (auto-focused on open).
  3. Category quick-pick chips (filtered by selected type, color-tinted active state, plus inline `+ New` chip to create a category on the fly).
  4. Title / Merchant input + Date picker (defaults to Today; or month-matched if desired — Today is default).
  5. Optional Note input.
  6. Primary submit (`Save Expense` / `Save Income`) + subtle `Delete` action when editing.
- Submitting refreshes the active view's store immediately so Overview/Activity/Budgets update without a full reload.

### Screens

1. **Overview (`/overview`)** — Bento Grid:
   - **Hero Cashflow Bento (left, ~60% width):** Selected month net cash flow (`+$2,480.00`), savings rate & month-over-month delta badge, 3-item KPI strip (`Income`, `Expenses`, `Daily Avg Spend`), and a clean 6-month Income vs. Expense bar chart (`Chart.js` styled to Obsidian Bento).
   - **Monthly Budgets Bento (right, ~40% width):** Top budgeted categories showing `spent / limit` and hairline progress bars (mint `< 80%`, amber `80–100%`, coral `> 100%`) with `Manage →` link to `/budgets`. Empty state invites setting your first category limit.
   - **Bottom Row (2-column split):**
     - **Spending Breakdown:** Clean horizontal category bars (or minimal doughnut) showing where money went this month with % share.
     - **Latest Activity:** Most recent 5 transactions in the selected month with category badge, relative/short date, tabular amount, and `View all →` link to `/activity`. Clicking any row opens the Edit drawer.

2. **Activity (`/activity`)** — Continuous Transaction Ledger:
   - Top bar: Search input, Type filter pills (`All`, `Expenses`, `Income`), Category dropdown, Date scope toggle (`Selected Month` / `All Time` / `Custom Range`), and `Import / Export CSV` menu.
   - Summary strip for current filter: filtered Income, Expenses, Net, and transaction count.
   - **Date-grouped list:** Grouped under clean sticky date headers (`TODAY · DEC 18`, `YESTERDAY · DEC 17`, etc.) with category icon tile, title, category + recurring badge (if auto-posted), and right-aligned signed tabular amount. Clicking any row opens the Edit drawer; pagination / "Load more" at bottom.

3. **Budgets (`/budgets`)** — Monthly Category Caps:
   - Top summary bento: Total monthly budgeted vs. total spent across budgeted categories, total remaining, and pacing indicator (% of month elapsed vs. % of budget used).
   - Grid of expense category cards:
     - Categories *with* a `monthlyLimit`: category badge, spent vs. limit, progress bar (mint/amber/coral), remaining/overage amount, inline edit button to adjust or clear the limit.
     - Unbudgeted categories section below with 1-click `+ Set limit` inline action so users can add a cap without leaving the page.

4. **Recurring (`/recurring`)** — Automated Income & Bills:
   - Top summary strip: Estimated monthly recurring income, estimated monthly recurring bills, and net recurring baseline.
   - Clean list split or filterable by `All / Income / Expenses`: each row shows title, category badge, frequency, next scheduled date, signed amount, Active/Paused switch, and Edit/Delete actions.
   - `+ Add Rule` opens a slide-over drawer matching the `+ New` transaction aesthetic (Type, Amount, Name, Category, Frequency, Start Date, optional End Date, optional Note).

5. **Settings (`/settings`)** — Clean Tabbed/Sectioned Preferences:
   - **General:** Currency selector (USD, EUR, GBP, PHP, JPY, AUD, CAD, SGD) + Appearance toggle (Dark / Light).
   - **Categories:** Two clean lists (`Expense Categories`, `Income Categories`) with color swatch, icon, optional monthly limit, create/edit/delete actions.
   - **Account & Security:** Profile (name, username), Change Password, Two-Factor Authentication setup/disable, and Active Sessions management.

6. **Auth Screens (`/auth/*`)**:
   - Minimal centered Obsidian Bento card on `#0B0E14` canvas for Login, Register (Name, Username, Email, Password + Currency on one clean form — no multi-step wizard needed unless kept minimal), Forgot Password, Reset Password, and 2FA Verification.

---

## 10. Left to the Builder

The following implementation details are intentionally left to the engineer during planning and execution:
- Exact Tailwind token naming and CSS custom property structure.
- Vue component decomposition and Pinia store organization (e.g. `useTransactionStore`, `useCategoryStore`, `useRecurringStore`, `useMonthStore`, `useAuthStore`).
- Curated Heroicon mapping list and preset category color palette (10–12 balanced dark-mode-safe hues).
- Exact Chart.js tooltip/grid styling details and responsive breakpoints.
- Exact CSV import validation error wording and preview table UX.
- Unit and integration test file structure (ensuring core recurring materialization, category deletion guard, and monthly summary math are well-tested).
