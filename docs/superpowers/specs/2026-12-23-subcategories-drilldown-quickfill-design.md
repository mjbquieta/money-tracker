# Prospera Money Tracking v2 — Subcategories, Category Drilldown & Quick-Fill

**Date:** 2026-12-23  
**Size:** Project  
**Status:** Approved

---

## 1. Intent & Why

Live v1 delivers a calm, continuous cashflow workflow (`Overview`, `Activity`, `Budgets`, `Recurring`) without the old app's bloated silos. However, flat single-level categories force an awkward compromise when tracking granular real-world costs like **Gasoline**, **Car PMS**, **Tolls**, and **Participation Fees**: users either lump everything into `Transport` (losing visibility) or clutter their top-level categories and budgets with dozens of micro-buckets.

This project adds **optional 1-level Subcategories**, an interactive **Category Drilldown** (6-month category trend + subcategory breakdown + month transactions), **1-tap Quick-Fill** presets in `+ New`, **month-over-month category deltas**, and two small live UI/PWA polish fixes — all while keeping the exact same 4 clean top-level views and zero risk to the live production database.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Optional 1-level Subcategories (`Parent → Child`):** Add child categories under any Expense or Income category (e.g. `Transport → Gasoline, Car PMS, Toll, Participation Fee`), without cluttering top-level views.
- **Automatic Parent Rollup:** `Overview`, `Budgets`, and `Activity` parent-category filters automatically include all subcategory spending under the parent category, with monthly budget caps staying on parent categories only.
- **Interactive Category Drilldown:** Clicking any category in **Overview → Spending Breakdown** or **Budgets** opens a slide-over drawer showing that category's 6-month trend, subcategory breakdown, and transactions for the selected month.
- **Faster Daily Logging:** Show top 1-tap **Quick-Fill** recent/frequent manual entries in `+ New` (plus desktop `N` hotkey when not typing), and inline `+ Subcategory` creation right inside `+ New`.
- **Month-over-Month Context:** Display subtle MoM spend deltas (`+14% vs Nov`) on Overview Spending Breakdown bars.
- **Live Polish Fixes:** Fix `layouts/default.vue` sticky header opacity under Tailwind v3 and remove the harmless SSR `workbox: non-precached-url "/"` console error.

### Non-Goals
- Multi-level category nesting (depth > 1).
- Vehicle-specific odometer, fuel liters, or km/L economy calculators.
- Individual budget caps on subcategories.
- Public `/roadmap` and feature-request board (scoped separately as Project 2).

### Anti-Goals
- **Budget double-counting:** Never allow caps on both a parent and its subcategory simultaneously.
- **Destructive DB changes:** Must deploy cleanly onto the live EC2 Postgres database via automated `prisma migrate deploy` with zero data loss.
- **Navigation bloat:** Do not add new top-level navigation tabs.

---

## 3. Constraints

- **Live production DB:** Prisma migration must be purely additive (`ALTER TABLE categories ADD COLUMN parent_id ...`). Existing `Transaction` and `RecurringRule` rows, CSV import/export format (`date,type,name,category,amount,note`), and API authentication stay 100% backward-compatible.
- **Obsidian Bento design system:** Dark-first default (`#0B0E14` / `#131822` / Mint / Coral / Amber) + Light companion, `Inter` + `tabular-nums`, avoiding Tailwind v3 hex CSS-variable opacity modifiers (`var(--...)/opacity`).
- **Automated CI/CD:** Must pass `pnpm --filter @money-tracker/api run test`, `pnpm --filter @money-tracker/api run build`, `tsc --noEmit`, and `nuxt build`.

---

## 4. Approaches Considered

### Approach A: Self-Referential `Category.parentId` *(Selected)*
Add a single nullable `parentId` column on `Category` referencing `Category.id` (`onDelete: SetNull`), enforcing 1-level depth in `CategoryService`. `Transaction` and `RecurringRule` tables remain unchanged (`categoryId` points to either a parent or child category).
- **Trade-offs:** Minimal schema surface (1 additive column), zero duplicate CRUD or CSV column churn, automatic parent rollup everywhere. Moving a subcategory to another parent naturally shifts its historical rollup to the new parent.

### Approach B: Separate `Subcategory` Table + Nullable `Transaction.subcategoryId`
Create a dedicated `Subcategory` table and add `subcategoryId` columns to `Transaction` and `RecurringRule`.
- **Trade-offs:** Enforces parent/child separation at the SQL column level, but duplicates CRUD/DTOs/soft-delete logic, complicates CSV import/export, and requires syncing `(categoryId, subcategoryId)` across every mutation.

**Decision:** User selected **Approach A**.

---

## 5. Decisions Log (User Decisions vs. Agent Calls)

### User Decisions
- Solve gasoline / Car PMS / participation fee tracking with **optional 1-level Subcategories + Category Drilldown + Quick-Fill & Polish** (skipping a separate Vehicles/odometer module).
- **Parent-only budget caps** (all subcategory spend rolls up automatically into the parent category's monthly cap).
- **Approach A** (`Category.parentId`).
- Ship Project 1 first, then brainstorm/ship Project 2 (`/roadmap`) separately.

### Agent Calls *(for user review)*
- **Subcategory invariants:**
  - Max depth is strictly 1: a category with `parentId != null` must reference an active (`deletedAt: null`), same-user, same-`type` category whose own `parentId === null`.
  - `monthlyLimit` is rejected (`400 BadRequestException`) on any subcategory (`parentId != null`), and converting a top-level category that is a default category (`isDefault: true`), has active subcategories, or has a non-null `monthlyLimit` (unless `monthlyLimit: null` is sent in the same `PATCH` request) into a subcategory is rejected (`400`).
  - Deleting a parent category that still has active subcategories is blocked with `409 ConflictException` (just like categories referenced by active transactions/rules).
  - Creating a subcategory with omitted `color` or `icon` inherits the parent's `color` and `icon` (so adding `Gasoline` under `Transport` only requires a name).
  - Keep existing `@@unique([userId, name, type])` constraint intact (zero live DB index churn, unambiguous CSV category lookup by name). Restoring a soft-deleted category via `create` updates `parentId` to the requested value.
- **Activity parent-category filter:** Passing a parent `categoryId` to `GET /api/v1/transactions` matches both direct parent transactions and all transactions belonging to its child subcategories (including soft-deleted children so historical views never lose items). Passing a subcategory `categoryId` matches only that exact subcategory.
- **Parent metadata on transaction/recurring responses:** Include optional `parent: { id, name } | null` on `TransactionCategorySummary` and `RecurringRuleCategorySummary` so the UI renders `Transport › Gasoline` cleanly everywhere without client-side joins.
- **Quick-Fill suggestions algorithm:** `GET /api/v1/transactions/suggestions?type=EXPENSE|INCOME` inspects manual (`recurringRuleId: null`), non-deleted transactions from the past 90 days (anchored to `localToday`), groups by `(lowercase trimmed name, categoryId)`, ranks by count DESC then most recent `date` DESC, uses the most recent transaction's `amount` and casing, and returns the top 6 suggestions.
- **Category Drilldown endpoint:** `GET /api/v1/transactions/category-insights/:categoryId?month=YYYY-MM` resolves a child `categoryId` to its parent automatically (if a subcategory ID is passed) and returns the parent category's 6-month trend, current-month subcategory breakdown (including a `"General"` / direct-parent row if transactions were logged directly on the parent), MoM delta, budget status, and month transactions.
- **Keyboard shortcut:** Pressing `n` (lowercase, no modifier keys, when no input/textarea/select/contenteditable is focused and no drawer/modal is open) opens the global `+ New` drawer.
- **Live polish calls:** Fix `apps/web/app/layouts/default.vue:89` (`bg-slate-50/85 dark:bg-obsidian-950/85`) and set `pwa.workbox.navigateFallback: null` in `apps/web/nuxt.config.ts` to eliminate the harmless `workbox: non-precached-url "/"` console error on SSR.

---

## 6. Data Model & Prisma Migration (`apps/api`)

### `Category` Schema Addition
```prisma
model Category {
  id           String          @id @default(uuid())
  userId       String          @map("user_id")
  parentId     String?         @map("parent_id")
  name         String
  type         TransactionType
  color        String
  icon         String
  monthlyLimit Decimal?        @map("monthly_limit") @db.Decimal(12, 2)
  isDefault    Boolean         @default(false) @map("is_default")
  createdAt    DateTime        @default(now()) @map("created_at")
  updatedAt    DateTime        @updatedAt @map("updated_at")
  deletedAt    DateTime?       @map("deleted_at")

  user           User            @relation(fields: [userId], references: [id], onDelete: Cascade)
  parent         Category?       @relation("CategoryHierarchy", fields: [parentId], references: [id], onDelete: SetNull)
  children       Category[]      @relation("CategoryHierarchy")
  transactions   Transaction[]
  recurringRules RecurringRule[]

  @@unique([userId, name, type])
  @@index([userId, type])
  @@index([userId, parentId])
  @@map("categories")
}
```

- **Additive migration:** Create `apps/api/prisma/migrations/<timestamp>_add_category_parent_id/migration.sql` containing ONLY `ALTER TABLE "categories" ADD COLUMN "parent_id" TEXT;`, `CREATE INDEX ...`, and `ALTER TABLE "categories" ADD CONSTRAINT ... FOREIGN KEY ("parent_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;`.

---

## 7. Backend API Changes (`apps/api`)

### `Category` (`/api/v1/categories`)
- `CategoryResponse` adds `parentId: string | null`.
- `CreateCategoryDto`: adds optional `@IsUUID() parentId?: string | null`; `color` and `icon` become optional when `parentId` is provided (defaulting to parent's `color`/`icon`).
- `UpdateCategoryDto`: adds optional `parentId?: string | null` (validates depth ≤ 1, same user/type; rejects setting `parentId` on `isDefault: true` categories, on categories with active children, or on categories with a non-null effective `monthlyLimit` — if `monthlyLimit: null` is passed in the same `PATCH`, clearing the cap and demoting succeeds atomically).
- `DELETE /api/v1/categories/:id`: also checks active child count (`where: { parentId: id, deletedAt: null }`) and throws `409 ConflictException` if `> 0`.

### `Transaction` (`/api/v1/transactions`)
- `TransactionCategorySummary` (and `RecurringRuleCategorySummary`) includes `parentId: string | null` and `parent: { id: string; name: string } | null`.
- `GET /api/v1/transactions`: when `categoryId` belongs to a top-level category (`parentId === null`), filter `categoryId: { in: [categoryId, ...childIds] }`.
- `GET /api/v1/transactions/summary?month=YYYY-MM`:
  - Rolls up every expense transaction to its top-level parent category (`cat.parentId ?? cat.id`).
  - Only top-level active `EXPENSE` categories appear in `summary.categories` (Budgets & Overview Spending Breakdown stay uncluttered and never double-count).
  - Each `CategoryBudgetSummary` adds:
    - `prevMonthSpent: number`
    - `deltaPercent: number | null` (`null` when `prevMonthSpent === 0`)
    - `subcategoryCount: number` (number of active child subcategories under this parent)
- **NEW `GET /api/v1/transactions/category-insights/:categoryId?month=YYYY-MM`** (declared before `:id` routes; triggers `materializeDue` first):
  - Resolves `categoryId` (if it's a subcategory, resolves to its parent). Throws `404` if not found for `userId`.
  - Returns:
    - `category`: `{ id, name, type, color, icon, monthlyLimit }`
    - `month`: `YYYY-MM`
    - `totalSpent`: `number` (sum of direct parent + all child transactions in `month`)
    - `prevMonthSpent`: `number`
    - `deltaPercent`: `number | null`
    - `percentUsed`: `number | null` (for `EXPENSE` with `monthlyLimit`)
    - `remaining`: `number | null`
    - `trend`: 6-month array ending at `month`: `[{ month, label, spent }]`
    - `breakdown`: array of `{ categoryId, name, color, icon, isDirectParent, spent, sharePercent, transactionCount }`, sorted by `spent DESC` (includes direct parent only if `directSpent > 0`, plus all active children with spend or configured children with `spent: 0`)
    - `transactions`: month's transactions for parent + children, ordered `date DESC, createdAt DESC`
- **NEW `GET /api/v1/transactions/suggestions?type=EXPENSE|INCOME`** (declared before `:id` routes):
  - Queries manual (`recurringRuleId: null`), non-deleted transactions in `[localToday - 90d, localToday]` for `userId` and `type`.
  - Groups by `(name.trim().toLowerCase(), categoryId)`, orders by frequency DESC then latest `date` DESC then `createdAt` DESC, returns top 6: `[{ name, amount, categoryId, category: TransactionCategorySummary, count }]`.

---

## 8. Frontend UX & Polish (`apps/web`)

### 1. `+ New` / Edit Transaction Drawer (`TransactionDrawer.vue`)
- **Quick-Fill strip (create mode only):** Shows up to 5–6 compact clickable pills above the amount input (fetched via `GET /transactions/suggestions?type=...`), e.g. `Shell Gas · ₱1,500`. Clicking one prefills `name`, `amount`, and selects the matching parent + subcategory chips immediately.
- **2-tier Category Picker:**
  - Row 1 shows top-level categories for the active type (`Expense` or `Income`) + inline `+ New`.
  - Selecting a top-level category that has subcategories (or clicking `+ Subcategory`) smoothly expands a compact secondary chip row right below showing its children (e.g., `General (Transport)`, `Gasoline`, `Car PMS`, `Toll`, `Participation Fee`, `+ Subcategory`). Picking a child sets `categoryId` to that child; leaving it on `General` keeps `categoryId` on the parent.
  - Inline `+ Subcategory` creates a child under the selected parent with just a name (inheriting parent color/icon by default).
- **Desktop hotkey:** In `layouts/default.vue`, pressing `n` (when not focused in an input/textarea/select/contenteditable and no drawer/modal is open) opens `+ New`.

### 2. Interactive Category Drilldown Drawer (`CategoryInsightsDrawer.vue`)
- Triggered by clicking any category bar in **Overview → Spending Breakdown** or clicking a category header/card area in **Budgets** (separate from the edit-limit pencil button).
- Obsidian Bento right slide-over (bottom sheet on mobile) showing:
  - Header: `<UiCategoryIcon>`, category name, selected month (`Dec 2026`), total spent + MoM delta badge (`+14% vs Nov`), and budget cap progress bar if capped.
  - **6-Month Category Trend:** Clean mini bar chart (Chart.js or crisp Obsidian Bento bars) highlighting the selected month.
  - **Subcategory Breakdown:** Horizontal bars showing each subcategory (`Gasoline`, `Car PMS`, `Participation Fee`, plus `General` if logged directly on the parent) with amount, `%` share, and transaction count. Clicking a subcategory filters the drawer's transaction list below (toggleable).
  - **Transactions This Month:** Clickable rows opening `TransactionDrawer` to edit, plus a `View in Activity →` link (`/activity?categoryId=<id>`).

### 3. Overview, Activity, Budgets, Recurring & Settings Updates
- **Overview (`overview.vue`):**
  - Spending Breakdown rows become interactive buttons opening `CategoryInsightsDrawer` on click, with a subtle MoM delta pill (`+14%` coral / `-8%` mint, hidden when `deltaPercent === null`) and a subtle chevron hint.
  - Latest Activity rows display `Parent › Subcategory` when `tx.category?.parent` is present.
- **Budgets (`budgets.vue`):**
  - Displays top-level expense categories (already rolled up by backend), shows a subtle subcategory count hint (e.g., `3 subcategories`) when `subcategoryCount > 0`, and clicking the category title/progress area opens `CategoryInsightsDrawer` (while the pencil icon keeps inline limit editing).
- **Activity (`activity.vue`):**
  - Support `?categoryId=` URL query param on load (so `View in Activity →` from Drilldown pre-filters cleanly).
  - Category filter dropdown groups subcategories indented beneath their parent (`Transport`, `  ↳ Gasoline`, `  ↳ Car PMS`).
  - Transaction rows display `Transport › Gasoline` cleanly.
- **Recurring (`RecurringDrawer.vue` & `recurring.vue`):**
  - Supports the same 2-tier parent → subcategory chip picker in `RecurringDrawer.vue` and displays `Parent › Subcategory` on recurring rows.
- **Settings (`settings.vue`):**
  - Under **Categories**, each parent category row lists its nested subcategories right underneath with an inline `+ Subcategory` button, plus edit/delete for each subcategory (deleting a parent with active subcategories surfaces the `409 Conflict` alert cleanly).
  - The Settings Create/Edit Category modal includes a **Parent Category** selector (`None — Top-level` or any active top-level category of the same type excluding self), locked to top-level when editing a default category (`isDefault: true`) or a parent with active subcategories. Selecting a parent hides the `Monthly Limit` input (and automatically sends `monthlyLimit: null` if converting an existing capped custom category into a subcategory).

### 4. Live Polish Fixes
- `apps/web/app/layouts/default.vue:89`: replace `bg-[var(--bg-canvas)]/85` with `bg-slate-50/85 dark:bg-obsidian-950/85` so the sticky app header has proper backdrop tint in Tailwind v3.
- `apps/web/nuxt.config.ts:77`: set `workbox.navigateFallback: null` to eliminate the `workbox: non-precached-url "/"` console error in production.

---

## 9. Left to the Builder

- Exact component decomposition for the 2-tier category chip selector (shared reusable component `<UiCategoryPicker />` used by both `TransactionDrawer` and `RecurringDrawer` is encouraged).
- Exact bar chart implementation inside `CategoryInsightsDrawer` (Chart.js vs responsive SVG/CSS bars matching Overview).
- Exact Pinia store helper getters (`parentCategories`, `getSubcategories(parentId)`, `getCategoryDisplayName(cat)`).
- Unit test file organization covering subcategory validation, parent rollup, MoM deltas, category insights, and suggestions ranking.
