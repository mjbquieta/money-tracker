# Prospera Continuous Obsidian Bento Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Rebuild Prospera from a multi-module Budget Period app into a lean, continuous cashflow money tracker (`Overview`, `Activity`, `Budgets`, `Recurring`, `Settings`) with automatic recurring posting and a dark-first **Obsidian Bento** UI.

**Architecture:** Clean in-place rebuild on the existing NestJS 11 + Prisma 7/PostgreSQL (`apps/api`) and Nuxt 4 + Vue 3 + Pinia + Tailwind CSS (`apps/web`) monorepo. Preserve working JWT/refresh-cookie/2FA/mailer infrastructure, remove all 12 retired backend modules and legacy frontend screens, replace the schema with a 4-model cashflow core (`Category`, `Transaction`, `RecurringRule`, `Settings`), and build the Obsidian Bento UI around a global month switcher and slide-over `+ New` drawer.

**Tech Stack:** NestJS 11, Prisma 7 (`@prisma/adapter-pg`, PostgreSQL), Jest, `class-validator`, `csv-parse`, `json2csv`, Nuxt 4, Vue 3, Pinia, Tailwind CSS, Chart.js (`vue-chartjs`), `@heroicons/vue`.

**Spec:** [2026-12-18-prospera-redesign-design.md](file:///Users/development/Development/personal/money-tracker/docs/superpowers/specs/2026-12-18-prospera-redesign-design.md)

## Global Constraints

- **Database reset:** No existing users/data — perform a clean Prisma schema replacement (no data migrations).
- **Monetary storage:** PostgreSQL `Decimal(12, 2)` for `Transaction.amount`, `RecurringRule.amount`, and `Category.monthlyLimit`, serialized to 2-decimal JS `number` in API JSON responses.
- **Calendar dates & timezone:** All transaction and recurring dates are date-only (`@db.Date` in Postgres, strict `YYYY-MM-DD` in API DTOs/responses). Frontend `useApi` automatically sends `X-Timezone` (IANA name); backend validates it and falls back to `'UTC'`.
- **Auth preservation:** Keep existing `/api/v1/auth/*`, `/api/v1/users/*`, `TwoFactorAuthGuard`, `ResponseInterceptor`, `GlobalExceptionFilter`, and `MailModule`.
- **Obsidian Bento palette (Dark default):** Canvas `#0B0E14`, Surface `#131822`, Elevated `#1A2130`, Active Pill `#1E2636`, Hairline Border `rgba(255,255,255,0.07)`, Primary Text `#F8FAFC`, Secondary `#94A3B8`, Muted `#64748B`, Mint `#10B981` / `#34D399`, Coral `#FB7185`, Amber `#FBBF24`. Light companion: Canvas `#F8FAFC`, Surface `#FFFFFF`, Border `#E2E8F0`, Ink `#0F172A`, Emerald `#059669`, Rose `#E11D48`, Amber `#D97706`.
- **Typography:** `Inter` with `font-variant-numeric: tabular-nums` on every financial figure, percentage, and date column.
- **No retired chrome:** No marketing landing/about/feedback pages, no notifications bell, no onboarding tour (`driver.js`), no command palette, no shortcuts modal, no wallets/transfers.

## Review Focus

1. **Invalid or missing `X-Timezone` header** (e.g. `"Mars/Olympus"` or omitted) must fall back safely to `'UTC'` without throwing `RangeError` from `Intl.DateTimeFormat`. *(Pinned in Task 1)*
2. **Recreating a soft-deleted category name** for the same `(userId, name, type)` must restore/reactivate the soft-deleted row with the new color/icon/limit instead of crashing with Prisma `P2002`. *(Pinned in Task 2)*
3. **Resuming a paused recurring rule after months paused, or creating a rule with a far-past `startDate`** must fast-forward `nextRunDate` on resume without backfilling skipped dates, and cap catch-up at 100 occurrences per pass so requests never hang. *(Pinned in Task 3)*
4. **Deleting an auto-posted recurring transaction** must soft-delete it while retaining its `(recurringRuleId, occurrenceDate)` row so the next `materializeDue` call never re-creates it. *(Pinned in Task 3)*
5. **Summary & CSV edge cases:** future months return `dailyAvgSpend: 0`, zero previous-month net returns `netDeltaPercent: null` (never `Infinity`/`NaN`), and CSV import skips invalid rows with clear feedback while importing valid rows and auto-creating missing categories. *(Pinned in Task 4)*

---

## File Structure

### Backend (`apps/api`)
- **Delete directories:** `src/budget-period`, `src/expense`, `src/expense-group`, `src/income`, `src/personal-budget`, `src/expense-template`, `src/recurring-expense`, `src/tag`, `src/financial-goal`, `src/debt`, `src/export`, `src/notification`, `src/vehicle`.
- **Modify:** `prisma/schema.prisma`, `src/app.module.ts`, `src/settings/settings.dto.ts`, `src/common/testing/prisma-mock.helper.ts`, `src/common/testing/test-factory.ts`.
- **Create / Rebuild:**
  - `src/common/helpers/date.helper.ts` + `date.helper.spec.ts` — timezone-safe `YYYY-MM-DD` helpers & recurrence date stepping.
  - `src/common/decorators/timezone.decorator.ts` — `@ClientTimezone()` parameter decorator reading `X-Timezone`.
  - `src/category/*` (`category.dto.ts`, `category.service.ts`, `category.controller.ts`, `category.module.ts`, `category.service.spec.ts`).
  - `src/recurring/*` (`recurring.dto.ts`, `recurring.service.ts`, `recurring.controller.ts`, `recurring.module.ts`, `recurring.service.spec.ts`).
  - `src/transaction/*` (`transaction.dto.ts`, `transaction.service.ts`, `transaction.controller.ts`, `transaction.module.ts`, `transaction.service.spec.ts`).

### Frontend (`apps/web`)
- **Delete:** Legacy pages (`about.vue`, `feedback.vue`, `metrics.vue`, `budget-periods/`, `personal-budgets/`, `financial-goals.vue`, `debts.vue`, `vehicles.vue`, `expense-templates.vue`, `recurring-expenses.vue`), legacy stores (all except `auth.ts`), legacy composables (`useExpenseFilters.ts`, `useKeyboardShortcuts.ts`, `useOnboarding.ts`, `usePagination.ts`), legacy components (`charts/`, `dashboard/`, `forms/`, `layout/`, `settings/TagManager.vue`, legacy `ui/` except `BaseAlert.vue`, `ConfirmModal.vue`, `SessionExpiredModal.vue`).
- **Modify:** `package.json` (remove `driver.js`), `tailwind.config.ts`, `nuxt.config.ts`, `app/composables/useTheme.ts`, `app/composables/useApi.ts`, `app/stores/auth.ts`, `app/types/index.ts`, `app/layouts/default.vue`, `app/layouts/auth.vue`, `app/pages/index.vue`, `app/pages/dashboard.vue`, `app/pages/auth/*`, `app/pages/settings.vue`, `app/components/settings/TwoFactorSetup.vue`, `app/components/settings/ActiveSessions.vue`.
- **Create:**
  - `app/assets/css/main.css` — Obsidian Bento tokens & tabular utility classes.
  - `app/utils/format.ts` — currency formatter, `YYYY-MM-DD` date utilities, curated category icons & colors map.
  - `app/stores/month.ts`, `category.ts`, `transaction.ts`, `recurring.ts`, `transactionDrawer.ts`.
  - `app/components/ui/CategoryIcon.vue`, `MonthSwitcher.vue`.
  - `app/components/transaction/TransactionDrawer.vue`, `CsvImportModal.vue`.
  - `app/components/charts/CashflowTrendChart.vue`.
  - `app/components/recurring/RecurringDrawer.vue`.
  - `app/pages/overview.vue`, `app/pages/activity.vue`, `app/pages/budgets.vue`, `app/pages/recurring.vue`.

---

### Task 1: Schema Reset, Date/Timezone Helper & Legacy Backend Removal

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Modify: `apps/api/src/settings/settings.dto.ts`
- Modify: `apps/api/src/app.module.ts`
- Modify: `apps/api/src/common/testing/prisma-mock.helper.ts`
- Modify: `apps/api/src/common/testing/test-factory.ts`
- Delete: `apps/api/src/{budget-period,expense,expense-group,income,personal-budget,expense-template,recurring-expense,tag,financial-goal,debt,export,notification,vehicle}`
- Create: `apps/api/src/common/helpers/date.helper.ts`
- Create: `apps/api/src/common/decorators/timezone.decorator.ts`
- Test: `apps/api/src/common/helpers/date.helper.spec.ts`

**Interfaces:**
- Produces in `src/common/helpers/date.helper.ts`:
  - `resolveLocalToday(timezone?: string, now?: Date): string` (returns `YYYY-MM-DD`, invalid/missing timezone falls back to `'UTC'`)
  - `parseCalendarDate(dateStr: string): Date` (`YYYY-MM-DD` → UTC midnight `Date`)
  - `formatCalendarDate(date: Date): string` (`Date` → `YYYY-MM-DD` using UTC parts)
  - `getMonthBounds(month: string): { start: Date; end: Date; startStr: string; endStr: string; daysInMonth: number }` (`month` = `YYYY-MM`)
  - `getPreviousMonth(month: string, offset?: number): string`
  - `advanceRecurrenceDate(currentDateStr: string, anchorDateStr: string, frequency: RecurrenceFrequency): string`
  - `decimalToNumber(value: unknown): number` (converts Prisma `Decimal` / number to 2-decimal rounded JS `number`)
- Produces in `src/common/decorators/timezone.decorator.ts`:
  - `ClientTimezone()` decorator reading `req.headers['x-timezone']` (string | undefined)

- [ ] **Step 1: Write failing tests in `apps/api/src/common/helpers/date.helper.spec.ts`**

```ts
describe('date.helper', () => {
  it('resolves local date in Asia/Manila (+08:00) vs UTC', () => {
    const utcEvening = new Date('2026-12-17T20:00:00.000Z');
    expect(resolveLocalToday('Asia/Manila', utcEvening)).toBe('2026-12-18');
    expect(resolveLocalToday('UTC', utcEvening)).toBe('2026-12-17');
  });

  it('falls back to UTC when timezone header is missing or invalid', () => {
    const now = new Date('2026-12-17T20:00:00.000Z');
    expect(resolveLocalToday(undefined, now)).toBe('2026-12-17');
    expect(resolveLocalToday('Mars/Olympus', now)).toBe('2026-12-17');
  });

  it('clamps MONTHLY anchor day 31 across short and leap months', () => {
    expect(advanceRecurrenceDate('2026-01-31', '2026-01-31', 'MONTHLY')).toBe('2026-02-28');
    expect(advanceRecurrenceDate('2026-02-28', '2026-01-31', 'MONTHLY')).toBe('2026-03-31');
    expect(advanceRecurrenceDate('2024-01-31', '2024-01-31', 'MONTHLY')).toBe('2024-02-29');
  });

  it('clamps YEARLY Feb 29 anchor to Feb 28 in non-leap year', () => {
    expect(advanceRecurrenceDate('2024-02-29', '2024-02-29', 'YEARLY')).toBe('2025-02-28');
  });

  it('steps DAILY, WEEKLY, BIWEEKLY accurately across month boundaries', () => {
    expect(advanceRecurrenceDate('2026-01-31', '2026-01-31', 'DAILY')).toBe('2026-02-01');
    expect(advanceRecurrenceDate('2026-01-28', '2026-01-28', 'WEEKLY')).toBe('2026-02-04');
    expect(advanceRecurrenceDate('2026-01-20', '2026-01-20', 'BIWEEKLY')).toBe('2026-02-03');
  });

  it('computes month bounds and previous months', () => {
    const bounds = getMonthBounds('2026-02');
    expect(bounds.startStr).toBe('2026-02-01');
    expect(bounds.endStr).toBe('2026-02-28');
    expect(bounds.daysInMonth).toBe(28);
    expect(getPreviousMonth('2026-01', 1)).toBe('2025-12');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @money-tracker/api run test -- date.helper`
Expected: FAIL (`Cannot find module './date.helper'`)

- [ ] **Step 3: Implement `date.helper.ts` and `timezone.decorator.ts`**

Implement the exact exported functions above using `Intl.DateTimeFormat('en-CA', { timeZone })` wrapped in `try/catch` (fallback `'UTC'`), pure UTC date math (`Date.UTC`), and `Math.min(anchorDay, lastDayOfTargetMonth)` for `MONTHLY`/`YEARLY` stepping.

- [ ] **Step 4: Run `date.helper` tests to verify they pass**

Run: `pnpm --filter @money-tracker/api run test -- date.helper`
Expected: PASS (all 6 tests green)

- [ ] **Step 5: Replace `apps/api/prisma/schema.prisma` with the clean 4-model core and regenerate Prisma client**

Update `schema.prisma` per Spec Section 6 (`User`, `RefreshToken`, `TwoFactorBackupCode`, `Settings` without `includeVehicleExpenses`, `Category`, `Transaction` with `@@unique([recurringRuleId, occurrenceDate])`, `RecurringRule`; enums `UserStatus`, `TransactionType`, `RecurrenceFrequency`; `@db.Decimal(12, 2)` on amounts/limits; `@db.Date` on all calendar dates). Delete old migration folder `apps/api/prisma/migrations` if present, and run:
`pnpm --filter @money-tracker/api run db:generate`
Expected: Prisma Client generated cleanly with zero schema errors.

- [ ] **Step 6: Delete all 13 legacy backend module directories and update `SettingsDto`, `AppModule`, `prisma-mock.helper.ts`, `test-factory.ts`**

- Delete: `apps/api/src/{budget-period,expense,expense-group,income,personal-budget,expense-template,recurring-expense,tag,financial-goal,debt,export,notification,vehicle}`
- Remove `includeVehicleExpenses` from `apps/api/src/settings/settings.dto.ts`.
- Remove deleted module imports from `apps/api/src/app.module.ts` (keep `UserModule`, `AuthModule`, `PrismaModule`, `SettingsModule`, `CategoryModule`, `MailModule`).
- Update `createMockPrismaService()` in `prisma-mock.helper.ts` to expose `user`, `settings`, `category`, `transaction`, `recurringRule`, `refreshToken`, `twoFactorBackupCode` (and pass the SAME mock instance into `$transaction` callback so callers can assert inner `tx` calls).
- Clean `test-factory.ts` to export `createTestUser`, `createTestCategory`, `createTestTransaction`, `createTestRecurringRule`.

- [ ] **Step 7: Verify existing auth tests pass**

Run: `pnpm --filter @money-tracker/api run test -- auth`
Expected: PASS (`refresh-token.service.spec.ts` and `two-factor.service.spec.ts` green)

- [ ] **Step 8: Commit**

```bash
git add -A apps/api
git commit -m "refactor(api): reset schema to continuous cashflow core and remove legacy modules"
```

---

### Task 2: Categories Backend Module (`apps/api/src/category`)

**Files:**
- Modify: `apps/api/src/category/category.dto.ts`
- Modify: `apps/api/src/category/category.service.ts`
- Modify: `apps/api/src/category/category.controller.ts`
- Modify: `apps/api/src/category/category.module.ts`
- Test: `apps/api/src/category/category.service.spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `decimalToNumber` from Task 1
- Produces:
  - `CategoryService.createDefaultCategories(userId: UUID, tx?: Prisma.TransactionClient): Promise<void>` (called by `UserService.createUser`)
  - `CategoryService.findAll(userId: string, type?: TransactionType): Promise<CategoryResponse[]>`
  - `CategoryService.create(userId: string, dto: CreateCategoryDto): Promise<CategoryResponse>`
  - `CategoryService.update(userId: string, id: string, dto: UpdateCategoryDto): Promise<CategoryResponse>`
  - `CategoryService.remove(userId: string, id: string): Promise<{ deleted: true }>`
  - `CategoryService.findOrCreateByName(userId: string, name: string, type: TransactionType): Promise<{ category: CategoryResponse; created: boolean }>` (consumed by Task 4 CSV import)
  - Routes: `GET/POST /api/v1/categories`, `PATCH/DELETE /api/v1/categories/:id`

- [ ] **Step 1: Write failing tests in `apps/api/src/category/category.service.spec.ts`**

```ts
describe('CategoryService', () => {
  it('seeds 7 default EXPENSE and 4 default INCOME categories on registration', async () => {
    await service.createDefaultCategories(userId as UUID);
    const call = prisma.category.createMany.mock.calls[0][0];
    expect(call.data).toHaveLength(11);
    expect(call.data.filter((c: any) => c.type === 'EXPENSE')).toHaveLength(7);
    expect(call.data.filter((c: any) => c.type === 'INCOME')).toHaveLength(4);
  });

  it('rejects setting monthlyLimit on an INCOME category with BadRequestException', async () => {
    await expect(
      service.create(userId, { name: 'Bonus', type: 'INCOME', color: '#34D399', icon: 'banknotes', monthlyLimit: 500 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('restores a soft-deleted category when recreated with the same name and type', async () => {
    prisma.category.findUnique.mockResolvedValue(createTestCategory({ userId, name: 'Coffee', type: 'EXPENSE', deletedAt: new Date() }));
    prisma.category.update.mockResolvedValue(createTestCategory({ userId, name: 'Coffee', type: 'EXPENSE', color: '#F59E0B', deletedAt: null }));
    const result = await service.create(userId, { name: 'Coffee', type: 'EXPENSE', color: '#F59E0B', icon: 'shopping-bag' });
    expect(prisma.category.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ deletedAt: null }) }));
    expect(result.name).toBe('Coffee');
  });

  it('blocks deleting a default category with BadRequestException', async () => {
    prisma.category.findFirst.mockResolvedValue(createTestCategory({ userId, isDefault: true }));
    await expect(service.remove(userId, 'cat-1')).rejects.toThrow(BadRequestException);
  });

  it('blocks deleting a category referenced by active transactions or recurring rules with ConflictException', async () => {
    prisma.category.findFirst.mockResolvedValue(createTestCategory({ userId, isDefault: false }));
    prisma.transaction.count.mockResolvedValue(3);
    prisma.recurringRule.count.mockResolvedValue(0);
    await expect(service.remove(userId, 'cat-1')).rejects.toThrow(ConflictException);
  });

  it('soft-deletes an unused custom category', async () => {
    prisma.category.findFirst.mockResolvedValue(createTestCategory({ userId, isDefault: false }));
    prisma.transaction.count.mockResolvedValue(0);
    prisma.recurringRule.count.mockResolvedValue(0);
    await service.remove(userId, 'cat-1');
    expect(prisma.category.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ deletedAt: expect.any(Date) }) }));
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @money-tracker/api run test -- category.service`
Expected: FAIL (old category implementation lacks `type`, `color`, `icon`, `monthlyLimit`)

- [ ] **Step 3: Implement `category.dto.ts`, `category.service.ts`, and `category.controller.ts`**

- DTOs: `CreateCategoryDto` (`name`, `type: TransactionType`, `color` hex regex, `icon`, optional `monthlyLimit` `> 0`), `UpdateCategoryDto` (optional `name`, `color`, `icon`, `monthlyLimit: number | null`).
- Default presets per Spec Section 6:
  - Expense: `Food & Dining`, `Bills & Utilities`, `Transport`, `Shopping`, `Entertainment`, `Health`, `Other`
  - Income: `Salary`, `Freelance`, `Investments`, `Other`
- Serialize `monthlyLimit` via `decimalToNumber` (`null` when unset).
- On `create`, check `findUnique({ where: { userId_name_type } })`: if active → `ConflictException`; if soft-deleted → `update` setting `deletedAt: null` + new fields.
- On `remove`, reject `isDefault` (`400`) and check both `transaction.count` and `recurringRule.count` where `deletedAt: null` (`409` with count message).

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @money-tracker/api run test -- category.service`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/category
git commit -m "feat(api): rebuild Category module with income/expense types, colors, icons, and monthly limits"
```

---

### Task 3: Recurring Rules & Lazy Idempotent Auto-Posting (`apps/api/src/recurring`)

**Files:**
- Create: `apps/api/src/recurring/recurring.dto.ts`
- Create: `apps/api/src/recurring/recurring.service.ts`
- Create: `apps/api/src/recurring/recurring.controller.ts`
- Create: `apps/api/src/recurring/recurring.module.ts`
- Modify: `apps/api/src/app.module.ts` (register `RecurringModule`)
- Test: `apps/api/src/recurring/recurring.service.spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `date.helper.ts`, `@ClientTimezone()` from Task 1
- Produces:
  - `RecurringService.materializeDue(userId: string, localToday: string): Promise<{ createdCount: number }>` (consumed by Task 4 `TransactionService`)
  - `RecurringService.findAll(userId: string, localToday: string): Promise<{ items: RecurringRuleResponse[]; monthlyIncomeTotal: number; monthlyExpenseTotal: number }>`
  - `RecurringService.create(userId: string, dto: CreateRecurringRuleDto, localToday: string): Promise<RecurringRuleResponse>`
  - `RecurringService.update(userId: string, id: string, dto: UpdateRecurringRuleDto, localToday: string): Promise<RecurringRuleResponse>`
  - `RecurringService.remove(userId: string, id: string): Promise<{ deleted: true }>`
  - Routes: `GET/POST /api/v1/recurring`, `PATCH/DELETE /api/v1/recurring/:id`

- [ ] **Step 1: Write failing tests in `apps/api/src/recurring/recurring.service.spec.ts`**

```ts
describe('RecurringService', () => {
  it('materializes missed monthly occurrences with anchor-day clamping and skipDuplicates', async () => {
    prisma.recurringRule.findMany.mockResolvedValue([
      createTestRecurringRule({
        userId,
        frequency: 'MONTHLY',
        startDate: parseCalendarDate('2026-01-31'),
        nextRunDate: parseCalendarDate('2026-01-31'),
        endDate: null,
      }),
    ]);
    prisma.transaction.createMany.mockResolvedValue({ count: 3 });

    const res = await service.materializeDue(userId, '2026-03-31');
    expect(res.createdCount).toBe(3);
    const createdRows = prisma.transaction.createMany.mock.calls[0][0].data;
    expect(createdRows.map((r: any) => formatCalendarDate(r.occurrenceDate))).toEqual([
      '2026-01-31', '2026-02-28', '2026-03-31',
    ]);
    expect(prisma.transaction.createMany.mock.calls[0][0].skipDuplicates).toBe(true);
    expect(prisma.recurringRule.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          lastRunDate: parseCalendarDate('2026-03-31'),
          nextRunDate: parseCalendarDate('2026-04-30'),
        }),
      }),
    );
  });

  it('caps catch-up at 100 occurrences per rule per pass', async () => {
    prisma.recurringRule.findMany.mockResolvedValue([
      createTestRecurringRule({
        userId,
        frequency: 'DAILY',
        startDate: parseCalendarDate('2025-01-01'),
        nextRunDate: parseCalendarDate('2025-01-01'),
      }),
    ]);
    prisma.transaction.createMany.mockResolvedValue({ count: 100 });

    await service.materializeDue(userId, '2026-12-18');
    expect(prisma.transaction.createMany.mock.calls[0][0].data).toHaveLength(100);
  });

  it('deactivates a rule once nextRunDate passes endDate', async () => {
    prisma.recurringRule.findMany.mockResolvedValue([
      createTestRecurringRule({
        userId,
        frequency: 'MONTHLY',
        startDate: parseCalendarDate('2026-11-01'),
        nextRunDate: parseCalendarDate('2026-12-01'),
        endDate: parseCalendarDate('2026-12-01'),
      }),
    ]);
    prisma.transaction.createMany.mockResolvedValue({ count: 1 });

    await service.materializeDue(userId, '2026-12-18');
    expect(prisma.recurringRule.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ isActive: false }) }),
    );
  });

  it('fast-forwards nextRunDate on resume without backfilling skipped paused occurrences', async () => {
    prisma.recurringRule.findFirst.mockResolvedValue(
      createTestRecurringRule({
        userId,
        isActive: false,
        frequency: 'MONTHLY',
        startDate: parseCalendarDate('2026-01-10'),
        nextRunDate: parseCalendarDate('2026-03-10'),
      }),
    );
    prisma.recurringRule.update.mockImplementation(({ data }: any) => Promise.resolve({ ...createTestRecurringRule(), ...data }));

    await service.update(userId, 'rule-1', { isActive: true }, '2026-12-18');
    expect(prisma.recurringRule.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          isActive: true,
          nextRunDate: parseCalendarDate('2027-01-10'),
        }),
      }),
    );
  });

  it('rejects category/type mismatch on create with BadRequestException', async () => {
    prisma.category.findFirst.mockResolvedValue(createTestCategory({ userId, type: 'EXPENSE' }));
    await expect(
      service.create(userId, { type: 'INCOME', name: 'Salary', amount: 3000, categoryId: 'cat-1', frequency: 'MONTHLY', startDate: '2026-12-01' }, '2026-12-18'),
    ).rejects.toThrow(BadRequestException);
  });

  it('never respawns a soft-deleted auto-posted transaction because occurrenceDate stays unique and nextRunDate advances', async () => {
    prisma.recurringRule.findMany.mockResolvedValue([
      createTestRecurringRule({
        userId,
        frequency: 'MONTHLY',
        startDate: parseCalendarDate('2026-12-01'),
        nextRunDate: parseCalendarDate('2026-12-01'),
      }),
    ]);
    // Postgres skips duplicate due to existing soft-deleted (recurringRuleId, occurrenceDate)
    prisma.transaction.createMany.mockResolvedValue({ count: 0 });

    const res = await service.materializeDue(userId, '2026-12-18');
    expect(res.createdCount).toBe(0);
    expect(prisma.recurringRule.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: expect.objectContaining({ nextRunDate: parseCalendarDate('2027-01-01') }) }),
    );
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @money-tracker/api run test -- recurring.service`
Expected: FAIL (`Cannot find module './recurring.service'`)

- [ ] **Step 3: Implement `recurring.dto.ts`, `recurring.service.ts`, `recurring.controller.ts`, `recurring.module.ts`, and register in `AppModule`**

- Monthly equivalent multipliers for baseline totals (active rules only): `DAILY × 30`, `WEEKLY × (52/12)`, `BIWEEKLY × (26/12)`, `MONTHLY × 1`, `YEARLY / 12`, rounded to 2 decimals.
- On `create`: validate `category.type === dto.type`, set `nextRunDate = startDate`, then if `startDate <= localToday` invoke `materializeDue(userId, localToday)`.
- On `update`: when transitioning `isActive: false → true`, advance `nextRunDate` via `advanceRecurrenceDate` until `nextRunDate >= localToday`.

- [ ] **Step 4: Run tests to verify they pass**

Run: `pnpm --filter @money-tracker/api run test -- recurring.service`
Expected: PASS

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/recurring apps/api/src/app.module.ts
git commit -m "feat(api): add RecurringRule module with lazy idempotent auto-posting"
```

---

### Task 4: Unified Transactions, Monthly Summary & CSV Import/Export (`apps/api/src/transaction`)

**Files:**
- Create: `apps/api/src/transaction/transaction.dto.ts`
- Create: `apps/api/src/transaction/transaction.service.ts`
- Create: `apps/api/src/transaction/transaction.controller.ts`
- Create: `apps/api/src/transaction/transaction.module.ts`
- Modify: `apps/api/src/app.module.ts` (register `TransactionModule`)
- Test: `apps/api/src/transaction/transaction.service.spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `RecurringService.materializeDue`, `CategoryService.findOrCreateByName`, `date.helper.ts`, `@ClientTimezone()`
- Produces:
  - `GET /api/v1/transactions` (`month?`, `startDate?`, `endDate?`, `type?`, `categoryId?`, `search?`, `page?`, `limit?`) → `{ items, pagination: { page, limit, total, hasMore }, totals: { income, expenses, net } }`
  - `POST /api/v1/transactions` → `TransactionResponse`
  - `PATCH /api/v1/transactions/:id` → `TransactionResponse`
  - `DELETE /api/v1/transactions/:id` → `{ deleted: true }`
  - `GET /api/v1/transactions/summary?month=YYYY-MM` → `{ month, income, expenses, net, savingsRate, dailyAvgSpend, daysElapsed, daysInMonth, netDeltaPercent, trend, categories, recentTransactions }`
  - `GET /api/v1/transactions/export?month=YYYY-MM` → `text/csv` attachment
  - `POST /api/v1/transactions/import` (`{ csvText }`) → `{ importedCount, categoriesCreated, skippedRows: Array<{ row: number; reason: string }> }`

- [ ] **Step 1: Write failing tests in `apps/api/src/transaction/transaction.service.spec.ts`**

```ts
describe('TransactionService', () => {
  it('calls recurringService.materializeDue before listing transactions and returns aggregates', async () => {
    prisma.transaction.findMany.mockResolvedValue([createTestTransaction({ type: 'EXPENSE', amount: 50, date: parseCalendarDate('2026-12-18') })]);
    prisma.transaction.count.mockResolvedValue(1);
    prisma.transaction.groupBy.mockResolvedValue([{ type: 'EXPENSE', _sum: { amount: 50 } }]);

    const res = await service.findAll(userId, { month: '2026-12' }, '2026-12-18');
    expect(recurringService.materializeDue).toHaveBeenCalledWith(userId, '2026-12-18');
    expect(res.totals).toEqual({ income: 0, expenses: 50, net: -50 });
  });

  it('rejects transaction when category.type does not match transaction type', async () => {
    prisma.category.findFirst.mockResolvedValue(createTestCategory({ userId, type: 'INCOME' }));
    await expect(
      service.create(userId, { type: 'EXPENSE', name: 'Coffee', amount: 5, date: '2026-12-18', categoryId: 'cat-1' }),
    ).rejects.toThrow(BadRequestException);
  });

  it('computes summary dailyAvgSpend using elapsed local days for current month, 0 for future month, and null netDeltaPercent when prev net is 0', async () => {
    // Current month (Dec 18 -> 18 elapsed days)
    const current = await runSummaryWithTotals({ month: '2026-12', localToday: '2026-12-18', income: 1000, expenses: 360, prevNet: 0 });
    expect(current.dailyAvgSpend).toBe(20);
    expect(current.daysElapsed).toBe(18);
    expect(current.netDeltaPercent).toBeNull();

    // Future month -> 0 elapsed days, dailyAvgSpend = 0
    const future = await runSummaryWithTotals({ month: '2027-01', localToday: '2026-12-18', income: 0, expenses: 0, prevNet: 500 });
    expect(future.dailyAvgSpend).toBe(0);
    expect(future.daysElapsed).toBe(0);
  });

  it('imports valid CSV rows, auto-creates missing categories, and reports skipped invalid rows without failing the batch', async () => {
    const csv = [
      'date,type,name,amount,category,note',
      '2026-12-15,EXPENSE,Whole Foods,84.20,Groceries,Weekly shop',
      'bad-date,EXPENSE,Broken,-5,Food,',
      '2026-12-16,INCOME,Freelance Gig,500,Freelance,',
    ].join('\n');

    categoryService.findOrCreateByName
      .mockResolvedValueOnce({ category: createTestCategory({ name: 'Groceries', type: 'EXPENSE' }), created: true })
      .mockResolvedValueOnce({ category: createTestCategory({ name: 'Freelance', type: 'INCOME' }), created: false });
    prisma.transaction.createMany.mockResolvedValue({ count: 2 });

    const res = await service.importCsv(userId, csv);
    expect(res.importedCount).toBe(2);
    expect(res.categoriesCreated).toBe(1);
    expect(res.skippedRows).toHaveLength(1);
    expect(res.skippedRows[0].row).toBe(3);
  });

  it('exports CSV with header date,type,name,category,amount,note and escapes commas/quotes', async () => {
    prisma.transaction.findMany.mockResolvedValue([
      createTestTransaction({
        date: parseCalendarDate('2026-12-18'),
        type: 'EXPENSE',
        name: 'Cafe, "Downtown"',
        amount: 12.5,
        note: 'Lunch',
        category: { name: 'Food & Dining' },
      }),
    ]);
    const csv = await service.exportCsv(userId, { month: '2026-12' });
    expect(csv).toContain('date,type,name,category,amount,note');
    expect(csv).toContain('2026-12-18,EXPENSE,"Cafe, ""Downtown""",Food & Dining,12.50,Lunch');
  });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm --filter @money-tracker/api run test -- transaction.service`
Expected: FAIL (`Cannot find module './transaction.service'`)

- [ ] **Step 3: Implement `transaction.dto.ts`, `transaction.service.ts`, `transaction.controller.ts`, `transaction.module.ts`, and register in `AppModule`**

- Validate `date` with `@Matches(/^\d{4}-\d{2}-\d{2}$/)` and `amount` with `@IsNumber() @IsPositive()`.
- In `getSummary`: query 6-month window in one `groupBy` / `findMany` pass, compute `trend` (6 months ending at requested `month`), `categories` (all active `EXPENSE` categories with month spend, `monthlyLimit`, `percentUsed`, `remaining`), and `recentTransactions` (top 5 in requested month).
- In `exportCsv`: set `Content-Type: text/csv; charset=utf-8` and `Content-Disposition: attachment; filename="prospera-transactions.csv"` using `@Res()` (bypassing `ResponseInterceptor` cleanly).
- In `importCsv`: parse with `csv-parse/sync` (`columns: true, skip_empty_lines: true, trim: true`), validate `YYYY-MM-DD`, `type` (`INCOME|EXPENSE`, case-insensitive), `amount > 0`, non-empty `name` & `category`, auto-create missing categories via `CategoryService.findOrCreateByName`.

- [ ] **Step 4: Run full backend test suite and build**

Run: `pnpm --filter @money-tracker/api run test && pnpm --filter @money-tracker/api run build`
Expected: All Jest suites PASS, `nest build` exits 0.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/transaction apps/api/src/app.module.ts
git commit -m "feat(api): add unified Transaction module with monthly summary and CSV import/export"
```

---

### Task 5: Frontend Clean Slate, Obsidian Bento Tokens & Core Stores (`apps/web`)

**Files:**
- Delete: Legacy pages, stores, composables, and components listed in File Structure above
- Modify: `apps/web/package.json` (remove `driver.js`)
- Modify: `apps/web/tailwind.config.ts`
- Modify: `apps/web/nuxt.config.ts`
- Create: `apps/web/app/assets/css/main.css`
- Create: `apps/web/app/utils/format.ts`
- Modify: `apps/web/app/types/index.ts`
- Modify: `apps/web/app/composables/useTheme.ts`
- Modify: `apps/web/app/composables/useApi.ts`
- Modify: `apps/web/app/stores/auth.ts`
- Create: `apps/web/app/stores/month.ts`
- Create: `apps/web/app/stores/category.ts`
- Create: `apps/web/app/stores/transaction.ts`
- Create: `apps/web/app/stores/recurring.ts`
- Create: `apps/web/app/stores/transactionDrawer.ts`

**Interfaces:**
- Produces:
  - `useApi()` adds `X-Timezone: Intl.DateTimeFormat().resolvedOptions().timeZone` on every request + `downloadCsv(endpoint: string, filename: string): Promise<void>`.
  - `useMonthStore()`: `currentMonth` (`YYYY-MM`), `label` (`Dec 2026`), `isCurrentMonth`, `prevMonth()`, `nextMonth()`, `resetToCurrentMonth()`.
  - `useCategoryStore()`: `categories`, `expenseCategories`, `incomeCategories`, `fetchCategories()`, `createCategory(dto)`, `updateCategory(id, dto)`, `deleteCategory(id)`.
  - `useTransactionStore()`: `summary`, `items`, `totals`, `pagination`, `loading`, `fetchSummary(month)`, `fetchTransactions(query, append?)`, `createTransaction(dto)`, `updateTransaction(id, dto)`, `deleteTransaction(id)`, `importCsv(csvText)`, `exportCsv(params)`.
  - `useRecurringStore()`: `rules`, `monthlyIncomeTotal`, `monthlyExpenseTotal`, `fetchRules()`, `createRule(dto)`, `updateRule(id, dto)`, `deleteRule(id)`.
  - `useTransactionDrawerStore()`: `isOpen`, `editingTransaction`, `defaultType`, `openNew(type?)`, `openEdit(tx)`, `close()`.
  - `app/utils/format.ts`: `formatCurrency(amount, currency, options?)`, `getLocalTodayString()`, `formatDateGroupHeader(dateStr, todayStr)`, `CATEGORY_ICONS`, `CATEGORY_COLORS`.

- [ ] **Step 1: Remove retired frontend files and unused `driver.js` dependency**

Remove retired pages, stores, composables, and components listed in File Structure, and remove `"driver.js"` from `apps/web/package.json`.

- [ ] **Step 2: Configure Obsidian Bento theme in `tailwind.config.ts`, `nuxt.config.ts`, `main.css`, and `useTheme.ts`**

- `tailwind.config.ts`: Define semantic tokens mapped to Obsidian Bento (`obsidian: { 950: '#0B0E14', 900: '#131822', 850: '#1A2130', 800: '#1E2636' }`, `mint: { 400: '#34D399', 500: '#10B981', 600: '#059669' }`, `coral: { 400: '#FB7185', 500: '#F43F5E', 600: '#E11D48' }`, `amber: { 400: '#FBBF24', 500: '#F59E0B', 600: '#D97706' }`), `fontFamily.sans: ['Inter', 'system-ui', 'sans-serif']`.
- `nuxt.config.ts`: Add Google Fonts `Inter` (`400;500;600;700`), register `css: ['~/assets/css/main.css']`, update `theme-color` to `#0B0E14`, and update inline boot script so `'dark'` is the default unless `localStorage.getItem('theme-preference') === 'light'`.
- `useTheme.ts`: Change default preference from `'system'` to `'dark'`.
- `main.css`: Define `.tabular-nums`, hairline border/card utility classes (`.bento-card`, `.eyebrow`), and smooth base styles for dark (`#0B0E14`) and light (`#F8FAFC`) modes.

- [ ] **Step 3: Update `types/index.ts`, `useApi.ts`, `stores/auth.ts`, and create `utils/format.ts`**

- Replace `types/index.ts` with clean interfaces matching Task 2–4 API responses (`TransactionType`, `RecurrenceFrequency`, `Category`, `Transaction`, `MonthlySummary`, `RecurringRule`, `User`, `Settings`, `ApiError`).
- Add `X-Timezone` header and `downloadCsv` to `useApi.ts`.
- Update `stores/auth.ts` logout redirect to `/auth/login` and remove any legacy settings fields.
- Create `app/utils/format.ts` with currency formatting (`Intl.NumberFormat`), local `YYYY-MM-DD` helpers, and curated 12-icon / 10-color category palettes.

- [ ] **Step 4: Create the 5 core Pinia stores (`month.ts`, `category.ts`, `transaction.ts`, `recurring.ts`, `transactionDrawer.ts`)**

Implement the exact interfaces defined above; ensure mutations in `useTransactionStore` support clean refresh hooks so Overview/Activity/Budgets stay immediately in sync.

- [ ] **Step 5: Verify TypeScript compiles on stores & utils**

Run: `pnpm --filter @money-tracker/web exec nuxi prepare && pnpm --filter @money-tracker/web exec vue-tsc --noEmit` (or check via `nuxt typecheck` if configured; note any missing pages expected until Task 6–10).

- [ ] **Step 6: Commit**

```bash
git add -A apps/web
git commit -m "refactor(web): clear legacy screens, add Obsidian Bento tokens and cashflow stores"
```

---

### Task 6: Obsidian Bento App Shell, Auth Screens & Global `+ New` Drawer (`apps/web`)

**Files:**
- Create: `apps/web/app/components/ui/CategoryIcon.vue`
- Create: `apps/web/app/components/ui/MonthSwitcher.vue`
- Create: `apps/web/app/components/transaction/TransactionDrawer.vue`
- Modify: `apps/web/app/layouts/default.vue`
- Modify: `apps/web/app/layouts/auth.vue`
- Modify: `apps/web/app/pages/index.vue`
- Modify: `apps/web/app/pages/dashboard.vue`
- Modify: `apps/web/app/pages/auth/{login,register,forgot-password,reset-password,two-factor}.vue`
- Modify: `apps/web/app/components/ui/{BaseAlert,ConfirmModal,SessionExpiredModal}.vue`

**Interfaces:**
- Consumes: `useAuthStore`, `useMonthStore`, `useCategoryStore`, `useTransactionStore`, `useTransactionDrawerStore`, `format.ts`
- Produces:
  - `<UiCategoryIcon :icon="string" :color="string" :size="'sm'|'md'|'lg'" />`
  - `<UiMonthSwitcher />` (bound to `useMonthStore`)
  - `<TransactionDrawer />` mounted once in `layouts/default.vue`, listens to `useTransactionDrawerStore`, emits/triggers store refresh on save/delete.

- [ ] **Step 1: Build `CategoryIcon.vue`, `MonthSwitcher.vue`, and restyle shared modals (`BaseAlert`, `ConfirmModal`, `SessionExpiredModal`)**

Use crisp 1px hairline dark/light surfaces, rounded icon tiles tinted at 14% opacity of the category hex color, and `‹ Dec 2026 ›` pill with a subtle `Today` chip when viewing a non-current month.

- [ ] **Step 2: Build `TransactionDrawer.vue` (Global `+ New` / Edit Slide-Over & Mobile Sheet)**

Implement per Spec Section 9:
1. Expense / Income segmented toggle (coral active vs. mint active).
2. Auto-focused oversized centered `tabular-nums` amount input with currency symbol prefix.
3. Category quick-pick chips filtered by selected type + inline `+ New` chip to create a category immediately without closing the drawer.
4. Title/Merchant input + Date picker (`YYYY-MM-DD`, defaults to `getLocalTodayString()`).
5. Optional Note input.
6. Primary Mint/Coral submit button + Delete confirmation when editing an existing transaction.
7. Escape key closes drawer; on save/delete, refreshes `transactionStore.fetchSummary(monthStore.currentMonth)` and active transaction list.

- [ ] **Step 3: Rebuild `layouts/default.vue` and `layouts/auth.vue`**

- Desktop (`>= md`): Sticky 60px top bar — Prospera mark left, centered compact pill nav (`Overview`, `Activity`, `Budgets`, `Recurring`), right side (`MonthSwitcher`, solid Mint `+ New` button, user initials avatar dropdown with `Settings` & `Log out`).
- Mobile (`< md`): Slim top bar (brand + `MonthSwitcher` + avatar link to `/settings`) + fixed bottom tab bar (`Overview`, `Activity`, centered elevated Mint `+` trigger, `Budgets`, `Recurring`).
- Mount `<TransactionDrawer />` and `<UiSessionExpiredModal />` in `layouts/default.vue`.

- [ ] **Step 4: Update root redirects (`index.vue`, `dashboard.vue`) and restyle all `/auth/*` pages**

- `index.vue`: Client-side redirect to `/overview` if authenticated, else `/auth/login`.
- `dashboard.vue`: Redirect to `/overview`.
- Restyle `login.vue`, `register.vue` (single clean form with Name, Username, Email, Password, Currency), `forgot-password.vue`, `reset-password.vue`, and `two-factor.vue` to Obsidian Bento centered cards; redirect to `/overview` after login/2FA.

- [ ] **Step 5: Commit**

```bash
git add apps/web
git commit -m "feat(web): build Obsidian Bento shell, auth screens, and global transaction drawer"
```

---

### Task 7: Overview Bento Screen & 6-Month Cashflow Chart (`apps/web`)

**Files:**
- Create: `apps/web/app/components/charts/CashflowTrendChart.vue`
- Create: `apps/web/app/pages/overview.vue`

**Interfaces:**
- Consumes: `useMonthStore`, `useTransactionStore`, `useTransactionDrawerStore`, `useAuthStore`, `useTheme`, `CashflowTrendChart`
- Produces: `/overview` route (default authenticated home screen)

- [ ] **Step 1: Build `CashflowTrendChart.vue`**

Chart.js grouped bar chart showing 6 months of Income (mint `#34D399` highlighted on selected month, 35% opacity on prior months) vs. Expenses (coral `#FB7185` highlighted on selected month, 35% opacity on prior months). Minimal horizontal hairline gridlines, zero chart chrome clutter, formatted currency tooltips, reactive to `useTheme().isDark`.

- [ ] **Step 2: Build `apps/web/app/pages/overview.vue`**

Implement the exact Spec Section 9 bento grid:
- Reactive watcher on `monthStore.currentMonth` calling `transactionStore.fetchSummary(month)`.
- **Hero Cashflow Bento (~60%):** Eyebrow (`DECEMBER NET CASH FLOW`), large `tabular-nums` signed net amount, savings rate + `netDeltaPercent` badge (hidden gracefully when `null`), 3-KPI strip (`Income`, `Expenses`, `Daily Avg Spend`), and `<ChartsCashflowTrendChart />`.
- **Monthly Budgets Bento (~40%):** Top 5 budgeted expense categories showing `spent / limit` and hairline progress bar (mint `< 80%`, amber `80–100%`, coral `> 100%`) + `Manage →` link to `/budgets`. Clean CTA when no category limits are set.
- **Bottom 2-column Bento:**
  - Left: **Spending Breakdown** — horizontal category bars ranked by month spend with % share and currency amount.
  - Right: **Latest Activity** — 5 most recent transactions in the month with `<UiCategoryIcon>`, relative/short date, signed tabular amount, click to open edit drawer, `View all →` link to `/activity`.
- **Empty State:** When month has zero transactions, render a sleek Obsidian Bento card inviting `+ Record your first transaction` via `drawerStore.openNew()`.

- [ ] **Step 3: Commit**

```bash
git add apps/web/app/components/charts/CashflowTrendChart.vue apps/web/app/pages/overview.vue
git commit -m "feat(web): build Overview bento screen and 6-month cashflow trend chart"
```

---

### Task 8: Activity Continuous Ledger & CSV Import/Export (`apps/web`)

**Files:**
- Create: `apps/web/app/components/transaction/CsvImportModal.vue`
- Create: `apps/web/app/pages/activity.vue`

**Interfaces:**
- Consumes: `useMonthStore`, `useCategoryStore`, `useTransactionStore`, `useTransactionDrawerStore`, `useApi`
- Produces: `/activity` route

- [ ] **Step 1: Build `CsvImportModal.vue`**

Modal supporting file upload (`.csv`) or raw paste with expected format hint (`date,type,name,amount,category,note`), submit to `transactionStore.importCsv(csvText)`, and result summary displaying `importedCount`, `categoriesCreated`, and any `skippedRows` with row numbers + reasons.

- [ ] **Step 2: Build `apps/web/app/pages/activity.vue`**

Implement per Spec Section 9:
- **Filter toolbar:** Debounced search input (300ms), Type segmented pills (`All`, `Expenses`, `Income`), Category filter select, Date scope toggle (`Selected Month` / `All Time` / `Custom Range` with start/end date inputs), and CSV `Import` / `Export` actions.
- **Filtered Summary Strip:** Compact horizontal strip showing filtered Income, Expenses, Net, and total count in `tabular-nums`.
- **Date-Grouped Feed:** Group `items` by `tx.date` under uppercase eyebrow headers (`TODAY · DEC 18`, `YESTERDAY · DEC 17`, `DEC 15, 2026`). Each row displays `<UiCategoryIcon>`, title, category name + subtle `Recurring` pill when `recurringRuleId` is present, optional note preview, and right-aligned signed tabular amount. Clicking opens `drawerStore.openEdit(tx)`.
- **Pagination:** `Load more` button when `pagination.hasMore` is true.

- [ ] **Step 3: Commit**

```bash
git add apps/web/app/components/transaction/CsvImportModal.vue apps/web/app/pages/activity.vue
git commit -m "feat(web): build Activity continuous ledger with search, filters, and CSV import/export"
```

---

### Task 9: Budgets & Recurring Screens (`apps/web`)

**Files:**
- Create: `apps/web/app/pages/budgets.vue`
- Create: `apps/web/app/components/recurring/RecurringDrawer.vue`
- Create: `apps/web/app/pages/recurring.vue`

**Interfaces:**
- Consumes: `useMonthStore`, `useCategoryStore`, `useTransactionStore`, `useRecurringStore`, `UiCategoryIcon`
- Produces: `/budgets` and `/recurring` routes

- [ ] **Step 1: Build `apps/web/app/pages/budgets.vue`**

Implement per Spec Section 9:
- Watch `monthStore.currentMonth` → `transactionStore.fetchSummary(month)`.
- **Top Summary Bento:** Total budgeted across capped categories, total spent in those categories, remaining/overage amount, and a **Month Pacing Indicator** comparing `% of month elapsed` (`daysElapsed / daysInMonth`) against `% of total budget spent`.
- **Budgeted Categories Grid:** Cards for expense categories with `monthlyLimit != null` showing icon, name, `spent / limit`, mint/amber/coral progress bar, remaining/overage label, and inline edit form to update or clear (`null`) the monthly limit via `categoryStore.updateCategory`.
- **Unbudgeted Categories Section:** Compact list of expense categories with `monthlyLimit === null` showing month spend + 1-click inline `+ Set limit` input.

- [ ] **Step 2: Build `RecurringDrawer.vue` and `apps/web/app/pages/recurring.vue`**

- `RecurringDrawer.vue`: Slide-over / bottom sheet matching `TransactionDrawer.vue` aesthetics — Expense/Income toggle, Amount, Title, Category chips, Frequency pills (`Daily`, `Weekly`, `Biweekly`, `Monthly`, `Yearly`), Start Date (`YYYY-MM-DD`), optional End Date, optional Note, Save & Delete.
- `recurring.vue`:
  - Top baseline strip: Est. Monthly Recurring Income (mint), Est. Monthly Recurring Bills (coral), Net Recurring Baseline.
  - Filter pills (`All`, `Income`, `Expenses`) + `+ Add Rule` button.
  - Clean rows showing `<UiCategoryIcon>`, name, category, frequency + `Next: MMM D` (or `Paused`), signed amount, Active/Paused toggle switch (`recurringStore.updateRule(id, { isActive })`), click row to edit in `RecurringDrawer`.

- [ ] **Step 3: Commit**

```bash
git add apps/web/app/pages/budgets.vue apps/web/app/components/recurring/RecurringDrawer.vue apps/web/app/pages/recurring.vue
git commit -m "feat(web): build Budgets monthly caps and Recurring automation screens"
```

---

### Task 10: Settings Screen, Cleanup & Full Verification

**Files:**
- Modify: `apps/web/app/pages/settings.vue`
- Modify: `apps/web/app/components/settings/TwoFactorSetup.vue`
- Modify: `apps/web/app/components/settings/ActiveSessions.vue`
- Modify: `.gitignore` (add `.superpowers/`)

**Interfaces:**
- Consumes: `useAuthStore`, `useCategoryStore`, `useTheme`, `CATEGORY_ICONS`, `CATEGORY_COLORS`
- Produces: `/settings` route + verified end-to-end build & tests

- [ ] **Step 1: Rebuild `apps/web/app/pages/settings.vue` and restyle `TwoFactorSetup.vue` & `ActiveSessions.vue`**

Implement clean Obsidian Bento sections:
- **General:** Currency selector (8 supported currencies) + Appearance segmented toggle (`Dark` / `Light`).
- **Categories:** Split into `Expense Categories` and `Income Categories` with inline create/edit modal or form (name, color swatch picker, icon picker, optional monthly limit for expenses) and delete button with clear 409 error alert when category is in use.
- **Account & Security:** Profile (name, username), Change Password, `<SettingsTwoFactorSetup />`, and `<SettingsActiveSessions />`.

- [ ] **Step 2: Add `.superpowers/` to `.gitignore`**

Append `.superpowers/` to root `.gitignore` so brainstorm mockups stay untracked.

- [ ] **Step 3: Run full backend + frontend build and test verification**

Run:
- `pnpm --filter @money-tracker/api run test`
- `pnpm --filter @money-tracker/api run build`
- `pnpm --filter @money-tracker/web run build`
Expected: All backend Jest tests PASS, API compiles with 0 errors, Nuxt production build exits 0 with 0 missing imports/components.

- [ ] **Step 4: Commit**

```bash
git add .gitignore apps/web/app/pages/settings.vue apps/web/app/components/settings
git commit -m "feat(web): rebuild Settings in Obsidian Bento and finalize cleanup"
```
