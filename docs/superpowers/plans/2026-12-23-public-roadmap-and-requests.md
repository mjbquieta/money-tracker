# Prospera Public Roadmap & Feature Requests (`/roadmap`) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a publicly browsable, Obsidian Bento **`/roadmap`** page backed by PostgreSQL (`FeatureRequest` + `FeatureVote`), with signed-in feature submissions, 1-vote-per-user upvoting, inline admin curation via `ADMIN_EMAIL` / `ADMIN_EMAILS` / `ADMIN_USER_IDS`, and entry links from `/` and the app menu.

**Architecture:** Strictly additive Prisma migration creating `FeatureRequestStatus` / `FeatureRequestArea` enums, `feature_requests` and `feature_votes` tables, and 6 idempotent Day-1 seeded milestones; a new `apps/api/src/roadmap` module using `OptionalTwoFactorAuthGuard` (public reads with optional `hasVoted`/`isAdmin`) and `AdminGuard`; `optionalAuth` support in `useApi.ts`; a Pinia `useRoadmapStore`; and a standalone `apps/web/app/pages/roadmap.vue` (`layout: false`).

**Tech Stack:** NestJS 11, Prisma 7 (`@prisma/adapter-pg`, PostgreSQL), `@nestjs/throttler`, Jest, Nuxt 4, Vue 3, Pinia, Tailwind CSS, `@heroicons/vue`.

**Spec:** [2026-12-23-public-roadmap-and-requests-design.md](file:///Users/development/Development/personal/money-tracker/docs/superpowers/specs/2026-12-23-public-roadmap-and-requests-design.md)

## Global Constraints

- **Live DB additive migration only:** Migration `apps/api/prisma/migrations/20261223120000_add_roadmap_feature_requests/migration.sql` only creates the 2 enums, 2 tables, indexes, FKs, and 6 idempotent `INSERT ... ON CONFLICT ("id") DO NOTHING` seed rows. Never drop/alter existing user financial tables.
- **No partial 2FA elevation & no guest 401 redirect:** `OptionalTwoFactorAuthGuard` returns `null` for missing/invalid/expired tokens OR `user.tokenType === 'partial'`. `useApi({ optionalAuth: true })` never redirects to `/auth/login` or triggers `SessionExpiredModal`.
- **No user email leakage:** `RoadmapItemResponse.authorName` returns `author.name || author.username || 'Prospera'`, never `author.email`.
- **Admin defaults safely to false:** When `ADMIN_EMAIL`, `ADMIN_EMAILS`, and `ADMIN_USER_IDS` are all unset/empty, `isAdminUser()` returns `false` for everyone.
- **Tailwind v3 opacity safety:** Never use `var(--...)/opacity` modifiers (use `bg-slate-50/85 dark:bg-obsidian-950/85` etc.).

## Review Focus

1. **Partial 2FA token sent to `GET /api/v1/roadmap`:** Must be treated as unauthenticated (`hasVoted: false`, `isAdmin: false`), never granting admin UI or leaking voted state before 2FA completes. *(Pinned in Task 1)*
2. **Concurrent double-click on `POST /api/v1/roadmap/:id/vote` or voting on `SHIPPED` items:** Concurrent insert hitting `P2002` must resolve cleanly as voted (not 500), and voting on a `SHIPPED` item must fail with `400 BadRequestException`. *(Pinned in Task 2)*
3. **Non-admin attempting to set `status` on `POST /api/v1/roadmap` or delete an already-`PLANNED` request:** Must fail with `403 ForbiddenException`. *(Pinned in Task 2)*
4. **Expired refresh cookie on `/roadmap` while signed out or stale `localStorage.user`:** `useApi.get('/api/v1/roadmap', { optionalAuth: true })` must fall back to an anonymous `GET` without redirecting to `/auth/login` or popping `SessionExpiredModal`. *(Pinned in Task 3)*
5. **SSR hydration & 375px mobile layout on `/roadmap`:** Auth-aware CTAs and theme toggle must be `mounted`-gated, and the 2-tab header + 3-column board / request cards must have zero horizontal overflow on 375px viewports. *(Pinned in Task 4)*

---

## File Structure

### Backend (`apps/api`)
- Modify: `prisma/schema.prisma`, `src/app.module.ts`, `src/common/testing/prisma-mock.helper.ts`, `src/common/testing/test-factory.ts`
- Create: `prisma/migrations/20261223120000_add_roadmap_feature_requests/migration.sql`
- Create: `src/auth/optional-two-factor-auth.guard.ts` + `optional-two-factor-auth.guard.spec.ts`
- Create: `src/roadmap/{admin.guard.ts,admin.guard.spec.ts,roadmap.dto.ts,roadmap.service.ts,roadmap.controller.ts,roadmap.module.ts,roadmap.service.spec.ts}`

### Frontend (`apps/web`)
- Modify: `app/composables/useApi.ts`, `app/types/index.ts`, `app/pages/index.vue`, `app/layouts/default.vue`
- Create: `app/stores/roadmap.ts`, `app/pages/roadmap.vue`

---

### Task 1: Additive Prisma Migration & Optional/Admin Auth Guards (`apps/api`)

**Files:**
- Modify: `apps/api/prisma/schema.prisma`
- Create: `apps/api/prisma/migrations/20261223120000_add_roadmap_feature_requests/migration.sql`
- Modify: `apps/api/src/common/testing/prisma-mock.helper.ts`
- Modify: `apps/api/src/common/testing/test-factory.ts`
- Create: `apps/api/src/auth/optional-two-factor-auth.guard.ts`
- Create: `apps/api/src/roadmap/admin.guard.ts`
- Test: `apps/api/src/auth/optional-two-factor-auth.guard.spec.ts`, `apps/api/src/roadmap/admin.guard.spec.ts`

**Interfaces:**
- Produces:
  - Prisma models `FeatureRequest`, `FeatureVote`, enums `FeatureRequestStatus`, `FeatureRequestArea`
  - `OptionalTwoFactorAuthGuard` (extends `AuthGuard`, returns `null` on missing/invalid/expired JWT or `user.tokenType === 'partial'`)
  - `isAdminUser(user: { id?: string; email?: string; tokenType?: string } | null | undefined, configService: ConfigService): boolean`
  - `AdminGuard` (`CanActivate`, throws `ForbiddenException` when `!isAdminUser(req.user, configService)`)

- [ ] **Step 1: Update `schema.prisma`, create additive migration SQL with 6 idempotent seeded milestones, regenerate Prisma Client, update test helpers**

Add `FeatureRequestStatus`, `FeatureRequestArea`, `FeatureRequest`, `FeatureVote`, and `User` relations per Spec Section 6. Create `apps/api/prisma/migrations/20261223120000_add_roadmap_feature_requests/migration.sql` (verify DDL against `prisma migrate diff` and append the 6 `INSERT INTO "feature_requests" ... ON CONFLICT ("id") DO NOTHING` rows for the 3 `SHIPPED` + 3 `PLANNED` milestones from Spec Section 5). Add `featureRequest` and `featureVote` mocks to `prisma-mock.helper.ts`, and `createTestFeatureRequest` / `createTestFeatureVote` to `test-factory.ts`. Run `pnpm --filter @money-tracker/api run db:generate`.

- [ ] **Step 2: Write failing TDD tests in `optional-two-factor-auth.guard.spec.ts` and `admin.guard.spec.ts`**

```ts
describe('OptionalTwoFactorAuthGuard', () => {
  it('returns null on missing/invalid JWT or partial 2FA token and returns user on full JWT', () => {
    expect(guard.handleRequest(null, false, null)).toBeNull();
    expect(guard.handleRequest(new Error('expired'), null, null)).toBeNull();
    expect(guard.handleRequest(null, { id: 'u1', email: 'a@b.com', tokenType: 'partial' }, null)).toBeNull();
    expect(guard.handleRequest(null, { id: 'u1', email: 'a@b.com' }, null)).toEqual({ id: 'u1', email: 'a@b.com' });
  });
});

describe('AdminGuard / isAdminUser', () => {
  it('defaults to false when no admin env vars are configured', () => {
    expect(isAdminUser({ id: 'u1', email: 'founder@example.com' }, mockConfig({}))).toBe(false);
  });
  it('matches ADMIN_EMAIL, comma-separated ADMIN_EMAILS case-insensitively, and ADMIN_USER_IDS', () => {
    expect(isAdminUser({ id: 'u1', email: 'Founder@Example.com' }, mockConfig({ ADMIN_EMAIL: 'founder@example.com' }))).toBe(true);
    expect(isAdminUser({ id: 'u1', email: 'b@x.com' }, mockConfig({ ADMIN_EMAILS: 'a@x.com, B@X.COM ' }))).toBe(true);
    expect(isAdminUser({ id: 'u-admin', email: 'other@x.com' }, mockConfig({ ADMIN_USER_IDS: 'u-admin' }))).toBe(true);
  });
  it('rejects partial 2FA tokens even if email matches ADMIN_EMAIL', () => {
    expect(isAdminUser({ id: 'u1', email: 'founder@example.com', tokenType: 'partial' }, mockConfig({ ADMIN_EMAIL: 'founder@example.com' }))).toBe(false);
  });
});
```

- [ ] **Step 3: Run tests to verify RED, implement guards, re-run to verify GREEN**

Run: `pnpm --filter @money-tracker/api run test -- optional-two-factor-auth.guard admin.guard`
Expected: PASS

- [ ] **Step 4: Commit**

```bash
git add apps/api/prisma apps/api/src/auth/optional-two-factor-auth.guard* apps/api/src/roadmap/admin.guard* apps/api/src/common/testing
git commit -m "feat(api): add roadmap Prisma schema, seeded migration, and optional/admin auth guards"
```

---

### Task 2: Roadmap NestJS Module (`apps/api/src/roadmap`)

**Files:**
- Create: `apps/api/src/roadmap/roadmap.dto.ts`
- Create: `apps/api/src/roadmap/roadmap.service.ts`
- Create: `apps/api/src/roadmap/roadmap.controller.ts`
- Create: `apps/api/src/roadmap/roadmap.module.ts`
- Modify: `apps/api/src/app.module.ts` (register `RoadmapModule`)
- Test: `apps/api/src/roadmap/roadmap.service.spec.ts`

**Interfaces:**
- Consumes: `PrismaService`, `OptionalTwoFactorAuthGuard`, `TwoFactorAuthGuard`, `AdminGuard`, `isAdminUser` from Task 1
- Produces:
  - `GET /api/v1/roadmap?status?&area?&sort=votes|newest` → `{ isAdmin: boolean, items: RoadmapItemResponse[] }`
  - `POST /api/v1/roadmap` (`@Throttle({ default: { limit: 5, ttl: 60000 } })`) → `RoadmapItemResponse`
  - `POST /api/v1/roadmap/:id/vote` → `{ id: string, voteCount: number, hasVoted: boolean }`
  - `PATCH /api/v1/roadmap/:id` (Admin only) → `RoadmapItemResponse`
  - `DELETE /api/v1/roadmap/:id` (Admin or author while `REQUESTED`) → `{ deleted: true }`

- [ ] **Step 1: Write failing TDD tests in `apps/api/src/roadmap/roadmap.service.spec.ts`**

Cover:
1. `findAll` for anonymous guest (`user = null` → `isAdmin: false`, `hasVoted: false`, `isAuthor: false`, `authorName` uses `name || username || 'Prospera'`, never leaks `email`).
2. `findAll` for signed-in admin (`isAdmin: true`, computes `hasVoted` & `isAuthor`, sorts by `votes` DESC then `createdAt` DESC or `newest`).
3. `create` creates item + initial `FeatureVote` inside `$transaction` (`voteCount: 1, hasVoted: true`); rejects non-admin attempting to specify `status` other than `REQUESTED` with `ForbiddenException`; allows admin to create directly in `PLANNED`/`IN_PROGRESS`/`SHIPPED`.
4. `toggleVote` adds vote when missing, removes when present, handles `P2002` duplicate race gracefully as voted, rejects `SHIPPED` items with `BadRequestException`, throws `NotFoundException` on deleted/missing item.
5. `update` updates active item fields (`404` if missing).
6. `remove` allows author to delete own `REQUESTED` item, blocks author from deleting own `PLANNED` item (`403`), blocks non-author (`403`), allows admin to delete any status.

- [ ] **Step 2: Run test to verify RED**

Run: `pnpm --filter @money-tracker/api run test -- roadmap.service`
Expected: FAIL

- [ ] **Step 3: Implement `roadmap.dto.ts`, `roadmap.service.ts`, `roadmap.controller.ts`, `roadmap.module.ts`, register in `AppModule`**

- DTO validation: `title` trimmed 3–120 chars, `description` trimmed 10–1000 chars, `area` enum (default `CORE`), optional `status` enum.
- Never select or return `author.email` in `findAll`/`create`/`update` queries (select only `author: { select: { id: true, name: true, username: true } }`).
- In `toggleVote`: fetch item (`deletedAt: null`), check `status !== 'SHIPPED'`, check existing vote, delete or create (catching `P2002` cleanly), count votes (`prisma.featureVote.count`), return `{ id, voteCount, hasVoted }`.

- [ ] **Step 4: Run full API test suite, lint on new files, and build**

Run: `pnpm --filter @money-tracker/api run test && pnpm --filter @money-tracker/api run build && pnpm --filter @money-tracker/api exec eslint "src/roadmap/**/*.ts" "src/auth/optional-two-factor-auth.guard*.ts"`
Expected: 100% suites PASS, `nest build` exits 0, ESLint 0 errors/warnings.

- [ ] **Step 5: Commit**

```bash
git add apps/api/src/roadmap apps/api/src/app.module.ts
git commit -m "feat(api): add Roadmap & Feature Requests module with upvoting and admin curation"
```

---

### Task 3: Frontend `optionalAuth` Support, Roadmap Types & Store (`apps/web`)

**Files:**
- Modify: `apps/web/app/composables/useApi.ts`
- Modify: `apps/web/app/types/index.ts`
- Create: `apps/web/app/stores/roadmap.ts`

**Interfaces:**
- Consumes: Task 2 `/api/v1/roadmap*` endpoints
- Produces:
  - `useApi().get<T>(endpoint, { optionalAuth?: boolean })` — attaches/refreshes Bearer token only when a session exists; on refresh failure or 401, retries anonymously without redirecting to `/auth/login` or triggering `SessionExpiredModal`.
  - Types: `FeatureRequestStatus`, `FeatureRequestArea`, `RoadmapItem`, `RoadmapListResponse`, `CreateRoadmapItemPayload`, `UpdateRoadmapItemPayload`, `ToggleVoteResponse`
  - `useRoadmapStore()`: `items`, `isAdmin`, `loading`, `error`, `votingIds`, `fetchRoadmap(query?)`, `createItem(payload)`, `toggleVote(id)` (optimistic with rollback on error), `updateItem(id, payload)`, `deleteItem(id)`

- [ ] **Step 1: Add `optionalAuth` mode to `apps/web/app/composables/useApi.ts`**

When `optionalAuth: true`:
- Check if a token is in memory (`getAccessToken()`) OR `import.meta.client && localStorage.getItem('user')`.
- If yes and token is missing/expired, call `refreshAccessToken()` without showing `SessionExpiredModal` or redirecting on failure — if refresh returns `null`, proceed without `Authorization`.
- If the request returns `401` with a token attached, try one silent refresh retry; if still `401` or refresh fails, retry once WITHOUT `Authorization` so public endpoints always succeed for visitors with stale sessions!

- [ ] **Step 2: Add Roadmap types in `apps/web/app/types/index.ts` and implement `apps/web/app/stores/roadmap.ts`**

Implement monotonic request-sequence guard in `fetchRoadmap`, optimistic vote toggle with per-item in-flight guard (`votingIds`) and clean rollback on error, and immediate local state sync on `createItem`/`updateItem`/`deleteItem`.

- [ ] **Step 3: Verify TypeScript compilation**

Run: `HOME=/tmp NUXT_TELEMETRY_DISABLED=1 pnpm --filter @money-tracker/web exec nuxi prepare && pnpm --filter @money-tracker/web exec tsc --noEmit -p .nuxt/tsconfig.app.json`
Expected: 0 errors.

- [ ] **Step 4: Commit**

```bash
git add apps/web/app/composables/useApi.ts apps/web/app/types/index.ts apps/web/app/stores/roadmap.ts
git commit -m "feat(web): add optionalAuth API mode and Roadmap Pinia store"
```

---

### Task 4: Obsidian Bento `/roadmap` Page, Landing Page & App Nav Entry Points (`apps/web`)

**Files:**
- Create: `apps/web/app/pages/roadmap.vue`
- Modify: `apps/web/app/pages/index.vue` (add `Roadmap` link in sticky header & footer)
- Modify: `apps/web/app/layouts/default.vue` (add `Roadmap` link in desktop avatar dropdown & mobile account access)

**Interfaces:**
- Consumes: `useRoadmapStore`, `useAuthStore`, `useTheme`, `<UiBaseAlert />`, `<UiConfirmModal />`
- Produces: Public `/roadmap` route + navigation links from `/` and in-app menu

- [ ] **Step 1: Build `apps/web/app/pages/roadmap.vue` (`layout: false`)**

Implement per Spec Section 8:
- Sticky top bar matching `index.vue` (`bg-slate-50/85 dark:bg-obsidian-950/85`, Prospera brand → `/`, `Roadmap` active label, `mounted`-gated Dark/Light toggle, `mounted`-gated `Open Overview →` vs `Log in` + `Get started`).
- Page header: `PRODUCT ROADMAP` eyebrow, `What we're building next` title, subtitle, subtle `Admin` badge when `roadmapStore.isAdmin`, primary Mint `+ Request a feature` button (opens modal if signed in, or `navigateTo('/auth/login?redirect=/roadmap')` if signed out).
- 2-tab switcher (`Roadmap` default vs `Feature Requests` with count badge):
  - **Roadmap tab:** 3 clean Obsidian Bento columns (`In Progress` amber dot, `Planned` mint dot, `Shipped` emerald check) stacking cleanly to 1 column on mobile. Interactive upvote pill on `In Progress`/`Planned` (read-only vote badge on `Shipped`); clicking upvote while signed out routes to `/auth/login?redirect=/roadmap`.
  - **Feature Requests tab:** Area filter pills (`All`, `Core`, `Budgets`, `Analytics`, `Recurring`, `Mobile`, `Other`), sort segmented toggle (`Top Voted` / `Newest`), clean request rows with left upvote button, title, description, area badge, author name, and Delete button (for admin or `item.isAuthor && item.status === 'REQUESTED'`).
- **Inline Admin Controls (`isAdmin === true`):** Compact status `<select>` (`Requested`, `Planned`, `In Progress`, `Shipped`) on each card calling `roadmapStore.updateItem(item.id, { status })`, plus Edit and Delete icons (using `<UiConfirmModal>`).
- **Submit / Edit Modal (`role="dialog"`, Escape closes, body scroll lock):** Title (`3–120`), Area chips, Description (`10–1000`), and Status selector (shown only when `isAdmin`).
- Zero `var(--...)/opacity` Tailwind v3 modifiers, zero horizontal overflow on 375px!

- [ ] **Step 2: Add `/roadmap` entry links to `apps/web/app/pages/index.vue` and `apps/web/app/layouts/default.vue`**

- `index.vue`: Add subtle `Roadmap` link in sticky top bar (hidden on ultra-narrow `< 380px` only if needed, or clean compact link fitting within 375px!) and in the footer.
- `layouts/default.vue`: Add `Roadmap` link inside desktop avatar dropdown (above `Settings`, closing dropdown on click) and make sure mobile users can reach `/roadmap` cleanly (e.g. subtle link inside Settings or mobile header without cluttering the 4-tab bottom bar).

- [ ] **Step 3: Run full end-to-end verification (API + Web)**

Run:
- `pnpm --filter @money-tracker/api run test`
- `pnpm --filter @money-tracker/api run build`
- `HOME=/tmp NUXT_TELEMETRY_DISABLED=1 pnpm --filter @money-tracker/web exec nuxi prepare`
- `pnpm --filter @money-tracker/web exec tsc --noEmit -p .nuxt/tsconfig.app.json`
- `HOME=/tmp NUXT_TELEMETRY_DISABLED=1 pnpm --filter @money-tracker/web run build`
Expected: 100% API tests PASS, API build exits 0, Web `tsc` 0 errors, Web production build exits 0.

- [ ] **Step 4: Commit**

```bash
git add apps/web/app/pages/roadmap.vue apps/web/app/pages/index.vue apps/web/app/layouts/default.vue
git commit -m "feat(web): build Obsidian Bento /roadmap page and link from landing and app menu"
```
