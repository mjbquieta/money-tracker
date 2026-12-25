# Prospera v2 — Subcategories, Category Drilldown & Quick-Fill Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add optional 1-level Subcategories (`Category.parentId`), automatic parent rollup with month-over-month deltas, an interactive Category Drilldown slide-over drawer, 1-tap Quick-Fill presets + `N` hotkey in `+ New`, and two live UI/PWA polish fixes.

**Architecture:** Strictly additive schema migration on live PostgreSQL (`categories.parent_id` self-FK), extending `CategoryService` and `TransactionService` in `apps/api` with zero breaking changes to existing transactions/recurring rules/CSV format, paired with a reusable 2-tier `<UiCategoryPicker />`, global `<TransactionCategoryInsightsDrawer />`, and updates across `Overview`, `Budgets`, `Activity`, `Recurring`, and `Settings` in `apps/web`.

**Tech Stack:** NestJS 11, Prisma 7 (`@prisma/adapter-pg`, PostgreSQL), Jest, Nuxt 4, Vue 3, Pinia, Tailwind CSS, `@heroicons/vue`.

**Spec:** [2026-12-23-subcategories-drilldown-quickfill-design.md](file:///Users/development/Development/personal/money-tracker/docs/superpowers/specs/2026-12-23-subcategories-drilldown-quickfill-design.md)

## Global Constraints

- **Live DB additive migration only:** Never reset or drop existing tables. New migration `apps/api/prisma/migrations/20261223000000_add_category_parent_id/migration.sql` contains strictly `ALTER TABLE "categories" ADD COLUMN "parent_id" TEXT;`, index creation, and self-referencing FK (`ON DELETE SET NULL`).
- **1-level hierarchy & parent-only budgets:** `parentId` may only point to an active, same-user, same-`type` top-level category (`parent.parentId === null`). `monthlyLimit` is rejected (`400`) on subcategories. `isDefault: true` categories cannot be demoted to subcategories (`400`). Deleting a parent with active subcategories is blocked (`409`).
- **Monetary & calendar invariants:** Preserve `Decimal(12, 2)` → 2-decimal `number` via `decimalToNumber`, strict `YYYY-MM-DD` dates, and `@ClientTimezone()` + `resolveLocalToday`.
- **Tailwind v3 opacity safety:** Never use `var(--...)/opacity` modifiers (Tailwind v3 drops them on hex CSS vars). Use explicit light/dark color tokens (`bg-slate-50/85 dark:bg-obsidian-950/85`).

## Review Focus

1. **Attempting 2-level nesting or cross-type parenting** (e.g., creating a subcategory under a subcategory, or putting an `INCOME` child under an `EXPENSE` parent) must be rejected with `400 BadRequestException` on both `create` and `update`. *(Pinned in Task 1)*
2. **Deleting a parent category that has active subcategories** must fail with `409 ConflictException` so children are never silently orphaned to top-level. *(Pinned in Task 1)*
3. **Orphaned/soft-deleted child spend during rollup & Activity filtering:** Transactions pointing to a soft-deleted child whose `parentId` points to an active parent must still roll up into the parent in `getSummary`, `getCategoryInsights`, and `findAll({ categoryId: parentId })` so historical totals never silently vanish. *(Pinned in Task 2)*
4. **Category insights when passed a child `categoryId` or a month with `prevMonthSpent === 0`:** Passing a subcategory ID resolves to its parent cleanly without 404, and `prevMonthSpent === 0` returns `deltaPercent: null` (never `Infinity`/`NaN`). *(Pinned in Task 2)*
5. **Desktop `n` hotkey firing while typing or with modals open:** Pressing `n` inside an `<input>`, `<textarea>`, `<select>`, `[contenteditable]`, with Cmd/Ctrl/Alt modifiers, or while any drawer/modal is open must NOT hijack typing or open `+ New`. *(Pinned in Task 3)*

---

## File Structure

### Backend (`apps/api`)
- Modify: `prisma/schema.prisma`, `src/common/testing/test-factory.ts`
- Create: `prisma/migrations/20261223000000_add_category_parent_id/migration.sql`
- Modify: `src/category/{category.dto.ts,category.service.ts,category.service.spec.ts}`
- Modify: `src/recurring/recurring.service.ts` (include `parentId` + `parent: { id, name }` in `CATEGORY_SUMMARY_SELECT`)
- Modify: `src/transaction/{transaction.dto.ts,transaction.service.ts,transaction.controller.ts,transaction.service.spec.ts}`

### Frontend (`apps/web`)
- Modify: `nuxt.config.ts`, `app/types/index.ts`, `app/utils/format.ts`, `app/layouts/default.vue`
- Modify: `app/stores/{category.ts,transaction.ts}`
- Create: `app/stores/categoryInsights.ts`
- Create: `app/components/ui/CategoryPicker.vue`
- Create: `app/components/transaction/CategoryInsightsDrawer.vue`
- Modify: `app/components/transaction/TransactionDrawer.vue`, `app/components/recurring/RecurringDrawer.vue`
- Modify: `app/pages/{overview.vue,budgets.vue,activity.vue,recurring.vue,settings.vue}`

---

### Task 1: Additive Prisma Migration & Subcategory Backend (`apps/api`)

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/20261223000000_add_category_parent_id/migration.sql`
- Modify: `apps/api/src/common/testing/test-factory.ts`
- Modify: `apps/api/src/category/category.dto.ts`
- Modify: `apps/api/src/category/category.service.ts`
- Modify: `apps/api/src/recurring/recurring.service.ts`
- Test: `apps/api/src/category/category.service.spec.ts`

**Interfaces:**
- Produces:
  - `Category.parentId: string | null` in Prisma schema & `CategoryResponse`
  - `CreateCategoryDto`: optional `parentId?: string | null`; `color` & `icon` optional when `parentId` is provided (inherit from parent)
  - `UpdateCategoryDto`: optional `parentId?: string | null`
  - `RecurringRuleCategorySummary`: adds `parentId: string | null` and `parent?: { id: string; name: string } | null`

- [ ] **Step 1: Update `schema.prisma`, create additive migration SQL, regenerate Prisma Client, and update `test-factory.ts`**

Add `parentId String? @map("parent_id")`, self-relation `parent`/`children` (`"CategoryHierarchy"`, `onDelete: SetNull`), and `@@index([userId, parentId])` to `Category` in `apps/api/prisma/schema.prisma`. Create `apps/api/prisma/migrations/20261223000000_add_category_parent_id/migration.sql` with strictly additive `ALTER TABLE` + `CREATE INDEX` + `ADD CONSTRAINT`. Add `parentId: null` default to `createTestCategory` in `test-factory.ts`. Run `pnpm --filter @money-tracker/api run db:generate`.

- [ ] **Step 2: Write failing TDD tests in `apps/api/src/category/category.service.spec.ts`**

```ts
describe('subcategories (parentId)', () => {
  it('creates a subcategory inheriting parent color and icon when omitted', async () => {
    prisma.category.findFirst.mockResolvedValue(createTestCategory({ id: 'parent-1', userId, type: 'EXPENSE', color: '#38BDF8', icon: 'car', parentId: null }));
    prisma.category.findUnique.mockResolvedValue(null);
    prisma.category.create.mockImplementation(({ data }: any) => Promise.resolve(createTestCategory({ ...data })));

    const created = await service.create(userId, { name: 'Gasoline', type: 'EXPENSE', parentId: 'parent-1' });
    expect(created.parentId).toBe('parent-1');
    expect(created.color).toBe('#38BDF8');
    expect(created.icon).toBe('car');
  });

  it('rejects 2-level nesting and cross-type parent with BadRequestException', async () => {
    prisma.category.findFirst.mockResolvedValueOnce(createTestCategory({ id: 'child-1', userId, type: 'EXPENSE', parentId: 'parent-1' }));
    await expect(service.create(userId, { name: 'Premium Gas', type: 'EXPENSE', parentId: 'child-1' })).rejects.toThrow(BadRequestException);

    prisma.category.findFirst.mockResolvedValueOnce(createTestCategory({ id: 'inc-1', userId, type: 'INCOME', parentId: null }));
    await expect(service.create(userId, { name: 'Gasoline', type: 'EXPENSE', parentId: 'inc-1' })).rejects.toThrow(BadRequestException);
  });

  it('rejects monthlyLimit on a subcategory on create and update', async () => {
    prisma.category.findFirst.mockResolvedValue(createTestCategory({ id: 'parent-1', userId, type: 'EXPENSE', parentId: null }));
    await expect(service.create(userId, { name: 'Gasoline', type: 'EXPENSE', parentId: 'parent-1', monthlyLimit: 200 })).rejects.toThrow(BadRequestException);
  });

  it('rejects demoting a default category or a parent with active subcategories, but allows atomic cap-clear + demotion', async () => {
    prisma.category.findFirst.mockResolvedValueOnce(createTestCategory({ id: 'def-1', userId, type: 'EXPENSE', isDefault: true, parentId: null }));
    await expect(service.update(userId, 'def-1', { parentId: 'parent-2' })).rejects.toThrow(BadRequestException);

    prisma.category.findFirst.mockResolvedValueOnce(createTestCategory({ id: 'cat-1', userId, type: 'EXPENSE', isDefault: false, parentId: null, monthlyLimit: 500 }));
    prisma.category.count.mockResolvedValueOnce(1); // active children
    await expect(service.update(userId, 'cat-1', { parentId: 'parent-2', monthlyLimit: null })).rejects.toThrow(BadRequestException);
  });

  it('blocks deleting a parent category that has active subcategories with ConflictException', async () => {
    prisma.category.findFirst.mockResolvedValue(createTestCategory({ id: 'parent-1', userId, isDefault: false, parentId: null }));
    prisma.transaction.count.mockResolvedValue(0);
    prisma.recurringRule.count.mockResolvedValue(0);
    prisma.category.count.mockResolvedValue(2);
    await expect(service.remove(userId, 'parent-1')).rejects.toThrow(ConflictException);
  });
});
```

- [ ] **Step 3: Run test to verify RED**

Run: `pnpm --filter @money-tracker/api run test -- category.service`
Expected: FAIL

- [ ] **Step 4: Implement subcategory rules in `category.dto.ts`, `category.service.ts`, and parent select in `recurring.service.ts`**

- In `CreateCategoryDto`: add `@IsOptional() @IsUUID() parentId?: string | null`; make `color` and `icon` `@ValidateIf((o) => !o.parentId || o.color !== undefined)` so subcategories can omit them and inherit from parent (still required when creating a top-level category).
- In `UpdateCategoryDto`: add `@IsOptional() @ValidateIf((_, v) => v !== null && v !== undefined) @IsUUID() parentId?: string | null`.
- In `CategoryService`: validate parent ownership, active status, `parent.type === type`, `parent.parentId === null`, reject self-parenting (`parentId === id`), reject `monthlyLimit` when effective `parentId !== null`, reject demoting `isDefault` or a category with active children, update `parentId` on soft-delete restore, and check active children count in `remove` (`409 ConflictException`).
- In `RecurringService`: add `parentId: true` and `parent: { select: { id: true, name: true } }` to `CATEGORY_SUMMARY_SELECT` and `RecurringRuleCategorySummary`.

- [ ] **Step 5: Verify tests & build pass**

Run: `pnpm --filter @money-tracker/api run test -- category.service recurring.service && pnpm --filter @money-tracker/api run build`
Expected: PASS, `nest build` exits 0.

- [ ] **Step 6: Commit**

```bash
git add apps/api/prisma apps/api/src/category apps/api/src/recurring apps/api/src/common/testing/test-factory.ts
git commit -m "feat(api): add optional 1-level Category subcategories with parentId migration"
```

---

### Task 2: Parent Rollup, MoM Deltas, Category Insights & Quick-Fill API (`apps/api/src/transaction`)

**Files:**
- Modify: `apps/api/src/transaction/transaction.dto.ts`
- Modify: `apps/api/src/transaction/transaction.service.ts`
- Modify: `apps/api/src/transaction/transaction.controller.ts`
- Test: `apps/api/src/transaction/transaction.service.spec.ts`

**Interfaces:**
- Consumes: `Category.parentId` from Task 1, `RecurringService.materializeDue`, `date.helper.ts`, `@ClientTimezone()`
- Produces:
  - `TransactionCategorySummary`: adds `parentId: string | null`, `parent?: { id: string; name: string } | null`
  - `CategoryBudgetSummary` (inside `GET /api/v1/transactions/summary`): top-level active `EXPENSE` categories with rolled-up child spend, plus `prevMonthSpent: number`, `deltaPercent: number | null`, `subcategoryCount: number`
  - `GET /api/v1/transactions/category-insights/:categoryId?month=YYYY-MM` → `CategoryInsightsResponse`: `{ category, month, totalSpent, prevMonthSpent, deltaPercent, percentUsed, remaining, trend: Array<{ month, label, spent }>, breakdown: Array<{ categoryId, name, color, icon, isDirectParent, spent, sharePercent, transactionCount }>, transactions: TransactionResponse[] }`
  - `GET /api/v1/transactions/suggestions?type=EXPENSE|INCOME` → `TransactionSuggestion[]`: `Array<{ name, amount, categoryId, category: TransactionCategorySummary, count }>`

- [ ] **Step 1: Write failing TDD tests in `apps/api/src/transaction/transaction.service.spec.ts`**

```ts
describe('subcategories rollup, insights & suggestions', () => {
  it('filters by parent categoryId including direct parent and child subcategory transactions (even soft-deleted children)', async () => {
    prisma.category.findFirst.mockResolvedValue(createTestCategory({ id: 'parent-1', userId, parentId: null }));
    prisma.category.findMany.mockResolvedValue([{ id: 'child-1' }, { id: 'child-2' }]);
    prisma.transaction.findMany.mockResolvedValue([]);
    prisma.transaction.count.mockResolvedValue(0);
    prisma.transaction.groupBy.mockResolvedValue([]);

    await service.findAll(userId, { categoryId: 'parent-1' }, '2026-12-23');
    expect(prisma.transaction.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ categoryId: { in: ['parent-1', 'child-1', 'child-2'] } }),
      }),
    );
  });

  it('rolls up child subcategory spend into parent in getSummary and computes prevMonthSpent, deltaPercent, and subcategoryCount', async () => {
    // Transport (parent-1, limit 8000) + Gasoline (child-1, parentId: parent-1)
    // Current month: Transport direct 500 + Gasoline 3500 = 4000; Prev month: Gasoline 2000 -> deltaPercent = +100%
    // Verify summary.categories contains ONLY Transport (not Gasoline) with spent=4000, prevMonthSpent=2000, deltaPercent=100, subcategoryCount=1, percentUsed=50
  });

  it('returns 6-month trend, subcategory breakdown, and month transactions in getCategoryInsights and resolves child ID to parent', async () => {
    // Passing child-1 resolves to parent-1; prevMonthSpent=0 yields deltaPercent=null; breakdown includes direct parent row + child rows sorted by spent DESC
  });

  it('returns top 6 manual transaction suggestions from last 90 days ranked by frequency then recency', async () => {
    // Includes only recurringRuleId: null; groups case-insensitively by (name, categoryId); uses most recent amount & casing
  });
});
```

- [ ] **Step 2: Run test to verify RED**

Run: `pnpm --filter @money-tracker/api run test -- transaction.service`
Expected: FAIL

- [ ] **Step 3: Implement rollup, `getCategoryInsights`, and `getSuggestions` in `transaction.dto.ts`, `transaction.service.ts`, and `transaction.controller.ts`**

- Declare `GET /api/v1/transactions/suggestions` and `GET /api/v1/transactions/category-insights/:categoryId` BEFORE parameterized `:id` routes in `TransactionController`.
- Add `SuggestionsQueryDto` (`@IsEnum(TransactionType) type: TransactionType`) and reuse `SummaryQueryDto` (`month?`) for `category-insights`.
- Update `CATEGORY_SUMMARY_SELECT` to include `parentId: true, parent: { select: { id: true, name: true } }`.
- In `getSummary`: fetch all `EXPENSE` categories (active + soft-deleted `parentId` map) so even transactions under a soft-deleted child roll up cleanly into their active parent; compute `prevMonthSpent` from the 6-month window already fetched; return only active top-level (`parentId === null`) expense categories in `summary.categories`.
- In `getCategoryInsights`: materialize due recurring rules first; look up `categoryId` for `userId` (if it has `parentId`, resolve to its parent); compute 6-month trend, `prevMonthSpent`, `deltaPercent`, `breakdown` (direct parent row only when `directSpent > 0`, plus active children & any soft-deleted children with spend in that month), and month transactions.
- In `getSuggestions`: compute `windowStart = localToday - 90 days` via pure UTC math, query `where: { userId, type, deletedAt: null, recurringRuleId: null, date: { gte, lte } }` ordered by `date DESC, createdAt DESC`, group by `${tx.name.trim().toLowerCase()}::${tx.categoryId}`, sort by `count DESC` then latest `date DESC`, slice top 6.

- [ ] **Step 4: Run full backend test suite & build**

Run: `pnpm --filter @money-tracker/api run test && pnpm --filter @money-tracker/api run build`
Expected: All Jest suites PASS (0 failures), `nest build` exits 0.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/transaction
git commit -m "feat(api): add parent category rollup, MoM deltas, category insights, and quick-fill suggestions"
```

---

### Task 3: Frontend Types, Stores, Hotkey & Live Polish Fixes (`apps/web`)

**Files:**
- Modify: `apps/web/nuxt.config.ts`
- Modify: `apps/web/app/types/index.ts`
- Modify: `apps/web/app/utils/format.ts`
- Modify: `apps/web/app/stores/category.ts`
- Modify: `apps/web/app/stores/transaction.ts`
- Create: `apps/web/app/stores/categoryInsights.ts`
- Modify: `apps/web/app/layouts/default.vue`

**Interfaces:**
- Consumes: Task 1 & Task 2 backend APIs
- Produces:
  - `formatCategoryLabel(cat?: { name: string; parent?: { id: string; name: string } | null } | null): string` (`"Transport › Gasoline"` or `"Transport"`)
  - `useCategoryStore`: adds `parentExpenseCategories`, `parentIncomeCategories`, `getSubcategories(parentId)`, `getRootCategoryId(id)`
  - `useTransactionStore`: adds `fetchCategoryInsights(categoryId, month)` and `fetchSuggestions(type)`
  - `useCategoryInsightsStore`: `isOpen`, `categoryId`, `open(categoryId)`, `close()`

- [ ] **Step 1: Update `types/index.ts`, `utils/format.ts`, `nuxt.config.ts`**

- Update `types/index.ts` with `parentId`, `parent`, `prevMonthSpent`, `deltaPercent`, `subcategoryCount`, `CategoryInsights`, `CategoryInsightsBreakdownItem`, `TransactionSuggestion`.
- Add `formatCategoryLabel` to `utils/format.ts`.
- In `nuxt.config.ts:77`, set `navigateFallback: null` under `pwa.workbox` to silence the SSR `workbox: non-precached-url "/"` console error.

- [ ] **Step 2: Update `stores/category.ts`, `stores/transaction.ts`, create `stores/categoryInsights.ts`**

Implement the exact getters/actions above; include monotonic sequence guard on `fetchCategoryInsights`.

- [ ] **Step 3: Update `layouts/default.vue` (sticky header opacity fix + desktop `n` hotkey)**

- Replace `bg-[var(--bg-canvas)]/85` on line 89 with `bg-slate-50/85 dark:bg-obsidian-950/85`.
- Add desktop `n` hotkey in `handleKeydown`: trigger `drawerStore.openNew('EXPENSE')` ONLY when `event.key === 'n'`, `!event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey`, no drawer/insights/dialog (`document.querySelector('[role="dialog"]')`) is open, and `event.target` is NOT an `INPUT`, `TEXTAREA`, `SELECT`, or `isContentEditable` element.

- [ ] **Step 4: Verify TypeScript compiles cleanly**

Run: `HOME=/tmp NUXT_TELEMETRY_DISABLED=1 pnpm --filter @money-tracker/web exec nuxi prepare && pnpm --filter @money-tracker/web exec tsc --noEmit -p .nuxt/tsconfig.app.json`
Expected: 0 errors.

- [ ] **Step 5: Commit**

```bash
git add apps/web/nuxt.config.ts apps/web/app/types/index.ts apps/web/app/utils/format.ts apps/web/app/stores apps/web/app/layouts/default.vue
git commit -m "feat(web): add subcategory types/stores, N hotkey, and sticky header + PWA polish"
```

---

### Task 4: Reusable 2-Tier `CategoryPicker`, Quick-Fill in `TransactionDrawer` & `RecurringDrawer` (`apps/web`)

**Files:**
- Create: `apps/web/app/components/ui/CategoryPicker.vue`
- Modify: `apps/web/app/components/transaction/TransactionDrawer.vue`
- Modify: `apps/web/app/components/recurring/RecurringDrawer.vue`
- Modify: `apps/web/app/pages/recurring.vue`

**Interfaces:**
- Consumes: `useCategoryStore`, `useTransactionStore.fetchSuggestions`, `formatCategoryLabel`
- Produces:
  - `<UiCategoryPicker v-model="categoryId" :type="TransactionType" :allow-create="boolean" />`

- [ ] **Step 1: Build `apps/web/app/components/ui/CategoryPicker.vue`**

2-tier chip selector:
- Row 1: top-level categories for `type` (`parentExpenseCategories` / `parentIncomeCategories`) + optional `+ New` chip (inline top-level category creator with name, color swatches, icon grid).
- Row 2 (shown when a top-level parent is selected): compact secondary chip strip containing `General (<Parent name>)` (selects the parent ID itself), all child subcategories under that parent (`getSubcategories(selectedParentId)`), and inline `+ Subcategory` chip (requires only a name input — inherits parent color/icon automatically!).
- Properly resolves initial `modelValue` whether it points to a parent or a subcategory (auto-highlighting both the parent and child chips when editing an existing transaction/rule!).

- [ ] **Step 2: Update `TransactionDrawer.vue` with Quick-Fill strip & `<UiCategoryPicker />`**

- In create mode (`!isEditing`), fetch `transactionStore.fetchSuggestions(form.type)` when drawer opens or type switches. Render up to 6 compact Quick-Fill pills (`Shell Gas · ₱1,500`) above the amount input; clicking one sets `form.name`, `form.amount`, and `form.categoryId` immediately.
- Replace the flat category chip loop & inline category block with `<UiCategoryPicker v-model="form.categoryId" :type="form.type" allow-create />`.

- [ ] **Step 3: Update `RecurringDrawer.vue` & `recurring.vue`**

- Replace the flat category chips in `RecurringDrawer.vue` with `<UiCategoryPicker v-model="form.categoryId" :type="form.type" allow-create />`.
- Display `formatCategoryLabel(rule.category)` on rows in `recurring.vue`.

- [ ] **Step 4: Verify TypeScript & Nuxt build**

Run: `pnpm --filter @money-tracker/web exec tsc --noEmit -p .nuxt/tsconfig.app.json && HOME=/tmp NUXT_TELEMETRY_DISABLED=1 pnpm --filter @money-tracker/web run build`
Expected: 0 errors, build exits 0.

- [ ] **Step 5: Commit**

```bash
git add apps/web/app/components/ui/CategoryPicker.vue apps/web/app/components/transaction/TransactionDrawer.vue apps/web/app/components/recurring/RecurringDrawer.vue apps/web/app/pages/recurring.vue
git commit -m "feat(web): add 2-tier CategoryPicker and Quick-Fill suggestions to transaction drawers"
```

---

### Task 5: Category Drilldown Drawer, Overview MoM Deltas, Budgets & Activity Integration (`apps/web`)

**Files:**
- Create: `apps/web/app/components/transaction/CategoryInsightsDrawer.vue`
- Modify: `apps/web/app/layouts/default.vue` (mount `<TransactionCategoryInsightsDrawer />`)
- Modify: `apps/web/app/pages/overview.vue`
- Modify: `apps/web/app/pages/budgets.vue`
- Modify: `apps/web/app/pages/activity.vue`

**Interfaces:**
- Consumes: `useCategoryInsightsStore`, `useTransactionStore`, `useMonthStore`, `useTransactionDrawerStore`, `formatCategoryLabel`
- Produces: Global interactive Category Drilldown slide-over + Overview MoM deltas + Activity `?categoryId=` deep link & grouped dropdown

- [ ] **Step 1: Build `apps/web/app/components/transaction/CategoryInsightsDrawer.vue` and mount in `layouts/default.vue`**

Obsidian Bento right slide-over (mobile bottom sheet, Escape closes, body scroll lock):
- Watches `[insightsStore.isOpen, insightsStore.categoryId, monthStore.currentMonth, transactionStore.mutationVersion]` to keep data live (including right after editing a transaction from inside the drawer!).
- Renders:
  1. Header: `<UiCategoryIcon>`, category name, month label, total spent (`tabular-nums`), MoM delta pill (`+14% vs prev` coral / `-8% vs prev` mint, hidden when `deltaPercent === null`), and budget progress bar when `monthlyLimit !== null`.
  2. **6-Month Trend:** Clean 6-column Obsidian Bento bar strip highlighting the selected month with amount labels on hover/top and zero overflow.
  3. **Subcategory Breakdown:** Horizontal bars for each item in `insights.breakdown` (`Gasoline`, `Car PMS`, `General`, etc.) with amount, `%` share, and count. Clicking a breakdown row toggles local filtering of the transaction list below.
  4. **Month Transactions:** Clickable rows opening `drawerStore.openEdit(tx)` + `View in Activity →` `<NuxtLink :to="`/activity?categoryId=${activeCategoryId}`">` closing the drawer.

- [ ] **Step 2: Update `overview.vue`, `budgets.vue`, and `activity.vue`**

- `overview.vue`: Spending Breakdown rows become `<button type="button">` triggering `insightsStore.open(cat.categoryId)` with subtle MoM delta pill (`+14%` / `-8%`) and chevron icon; Latest Activity rows show `formatCategoryLabel(tx.category)`.
- `budgets.vue`: Show subtle `N subcategories` tag when `cat.subcategoryCount > 0`; clicking the category header/progress area opens `insightsStore.open(cat.categoryId)` while keeping the pencil icon strictly for inline limit editing (`@click.stop`).
- `activity.vue`: Initialize `selectedCategoryId` from `route.query.categoryId` (and watch route query changes), render grouped `<option>` items in the category filter (`Transport`, `  ↳ Gasoline`, `  ↳ Car PMS`), and show `formatCategoryLabel(tx.category)` on transaction rows.

- [ ] **Step 3: Verify TypeScript & Nuxt build**

Run: `pnpm --filter @money-tracker/web exec tsc --noEmit -p .nuxt/tsconfig.app.json && HOME=/tmp NUXT_TELEMETRY_DISABLED=1 pnpm --filter @money-tracker/web run build`
Expected: 0 errors, build exits 0.

- [ ] **Step 4: Commit**

```bash
git add apps/web/app/components/transaction/CategoryInsightsDrawer.vue apps/web/app/layouts/default.vue apps/web/app/pages/overview.vue apps/web/app/pages/budgets.vue apps/web/app/pages/activity.vue
git commit -m "feat(web): add Category Drilldown drawer, Overview MoM deltas, and hierarchical Activity filtering"
```

---

### Task 6: Nested Subcategories & Re-Parenting in Settings + Final Verification (`apps/web`)

**Files:**
- Modify: `apps/web/app/pages/settings.vue`

**Interfaces:**
- Consumes: `useCategoryStore` (`parentExpenseCategories`, `parentIncomeCategories`, `getSubcategories`, `createCategory`, `updateCategory`, `deleteCategory`)

- [ ] **Step 1: Update `apps/web/app/pages/settings.vue` Categories section & modal**

- Under `Expense Categories` and `Income Categories`, render each top-level parent card/row with an inline `+ Subcategory` button and a nested indented list of its child subcategories right underneath (each with Edit and Delete buttons).
- In the Create/Edit Category modal:
  - Add a **Parent Category** `<select>` (`None — Top-level` + active top-level categories of the matching `type`, excluding `editingCategory.id`).
  - Lock the Parent selector to `None — Top-level` with a subtle helper note when editing a default category (`isDefault: true`) or a parent that currently has active subcategories (`getSubcategories(id).length > 0`).
  - When a parent is selected: hide `Monthly Limit` input (and if editing a previously capped custom category, automatically include `monthlyLimit: null` in the `updateCategory` payload so demotion succeeds atomically!). When creating via `+ Subcategory`, pre-select that parent and default `color`/`icon` to the parent's `color`/`icon`.

- [ ] **Step 2: Run full end-to-end verification (API + Web)**

Run:
- `pnpm --filter @money-tracker/api run test`
- `pnpm --filter @money-tracker/api run build`
- `HOME=/tmp NUXT_TELEMETRY_DISABLED=1 pnpm --filter @money-tracker/web exec nuxi prepare`
- `pnpm --filter @money-tracker/web exec tsc --noEmit -p .nuxt/tsconfig.app.json`
- `HOME=/tmp NUXT_TELEMETRY_DISABLED=1 pnpm --filter @money-tracker/web run build`
Expected: 100% API tests pass, API build exits 0, Web `tsc` 0 errors, Web production build exits 0.

- [ ] **Step 3: Commit**

```bash
git add apps/web/app/pages/settings.vue
git commit -m "feat(web): add nested subcategory management and re-parenting in Settings"
```
