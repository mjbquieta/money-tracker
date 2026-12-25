# Prospera Public Roadmap & Feature Requests (`/roadmap`) — Design

**Date:** 2026-12-23  
**Size:** Project  
**Status:** Approved

---

## 1. Intent & Why

Prospera now has a polished Obsidian Bento landing page at `/` and an active v2 money-tracking core. Giving visitors and users a dedicated **`/roadmap`** page — linked directly from the landing page — lets them see what Prospera has shipped, what's in progress, and what's planned next, while giving signed-in users a frictionless way to submit feature requests and upvote ideas that matter to them.

---

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Publicly browsable `/roadmap`:** Anyone (logged-out visitors or signed-in users) can browse Prospera's roadmap (`In Progress`, `Planned`, `Shipped`) and community feature requests (`Requested`) without needing an account.
- **Authenticated submission & 1-vote-per-user upvoting:** Signed-in users can submit a new feature request (auto-upvoted by the author) and toggle upvotes on any active item. Signed-out clicks on **Request a feature** or an upvote button route cleanly to `/auth/login?redirect=/roadmap`.
- **Inline founder curation (Admin):** Users whose signed-in account email matches `ADMIN_EMAIL` / `ADMIN_EMAILS` (or whose user ID matches optional `ADMIN_USER_IDS`) get clean inline status controls (`Requested → Planned → In Progress → Shipped`), edit, and delete controls directly on `/roadmap` — zero separate `/admin` portal required.
- **Alive on Day 1:** The additive Prisma migration seeds 6 authentic Prospera items (`Shipped` & `Planned`) so `/roadmap` is immediately informative on first deploy.
- **Native Obsidian Bento feel:** Matches `/` and the app shell (dark-first default + light mode toggle, 1px hairline cards, mint/amber/coral status accents, `tabular-nums`).

### Non-Goals
- Comments / threaded discussions on feature requests.
- Anonymous/unauthenticated submissions or CAPTCHA systems.
- Multi-role RBAC (`UserRole` enum) or a separate `/admin` dashboard.
- Email notifications on status changes.

### Anti-Goals
- **Breaking guest browsing with 401 redirects:** Visiting `/roadmap` while signed out (or with an expired cookie) must NEVER redirect to `/auth/login` or flash an auth error.
- **Partial 2FA token elevation:** A user mid-2FA (`tokenType === 'partial'`) must never be treated as authenticated or admin on `/roadmap`.
- **Destructive DB changes:** Must deploy cleanly onto the live EC2 Postgres database via automated `prisma migrate deploy`.

---

## 3. Constraints

- **Live production DB:** Strictly additive Prisma migration adding `FeatureRequestStatus` enum, `FeatureRequestArea` enum, `feature_requests` table, `feature_votes` table, and idempotent seed rows (`ON CONFLICT DO NOTHING`).
- **Environment config:** Admin access configured via `ADMIN_EMAILS` (comma-separated emails), `ADMIN_EMAIL` (single email), and/or optional `ADMIN_USER_IDS` (comma-separated UUIDs) in `apps/api`. If none are set, `isAdmin` defaults safely to `false` for all users. **Security note:** Because Prospera does not have email-verification signup yet, only configure emails that are already registered by you (like your existing production account) — or pin your UUID via `ADMIN_USER_IDS`.
- **Tailwind v3 opacity safety:** Avoid `var(--...)/opacity` modifiers; use explicit light/dark color tokens (`bg-slate-50/85 dark:bg-obsidian-950/85`).

---

## 4. Approach

**Dedicated `roadmap` NestJS Module + `FeatureRequest` & `FeatureVote` Tables + `ADMIN_EMAIL` Guard *(Selected)***

- Two normalized Postgres tables (`feature_requests` and `feature_votes` with `@@unique([featureRequestId, userId])`) guarantee race-safe, idempotent 1-vote-per-user toggling.
- Rejected alternatives: JSON voter arrays (concurrency/query fragility), full RBAC + `/admin` portal (overkill for single-founder curation), and third-party widgets like Canny/Nolt (breaks Obsidian Bento visual identity and adds external dependencies).

---

## 5. Decisions Log (User Decisions vs. Agent Calls)

### User Decisions
- **Option A:** Live DB-backed `/roadmap` page with roadmap columns + community feature requests + upvoting + inline admin curation.
- Linked from the Obsidian Bento landing page (`/`).
- Dedicated `roadmap` NestJS module + `FeatureRequest`/`FeatureVote` tables + `ADMIN_EMAIL` guard.

### Agent Calls *(for user review)*
- **Feature areas (tags):** Fixed curated `FeatureRequestArea` enum (`CORE`, `BUDGETS`, `ANALYTICS`, `RECURRING`, `MOBILE`, `OTHER`) for clean pill filtering and visual scannability.
- **Allowed editing/deleting:** Admins can change status, edit title/description/area, or soft-delete any item. Non-admin authors can soft-delete their own item ONLY while its status is still `REQUESTED` (cannot alter items already accepted into `PLANNED`/`IN_PROGRESS`/`SHIPPED`).
- **Voting on `SHIPPED` items:** Users can upvote `REQUESTED`, `PLANNED`, and `IN_PROGRESS` items; `SHIPPED` items display their final vote count in a read-only badge (`400 BadRequestException` if API receives a vote toggle on a `SHIPPED` item).
- **Rate limiting on submissions:** Apply `@Throttle({ default: { limit: 5, ttl: 60000 } })` on `POST /api/v1/roadmap` (5 submissions/min per client) on top of global throttling to prevent accidental/malicious spam.
- **Optional auth in `useApi`:** Add `optionalAuth?: boolean` option to `useApi.request` / `api.get`: when `true`, attaches/refreshes the Bearer token if a session exists, but silently falls back to an unauthenticated request if no token/session exists or refresh fails — never redirecting to `/auth/login` or triggering `SessionExpiredModal`.
- **Navigation links:** Link `/roadmap` from:
  1. Landing page (`/`) sticky top bar (`Roadmap` link) and footer.
  2. In-app desktop avatar dropdown & mobile Settings/account menu (`Roadmap & Requests`), so signed-in users can also reach it without adding a 5th top-level pill tab.
- **Seeded Day-1 items (6 authentic Prospera items in migration):**
  - *Shipped (3):* `Continuous Cashflow & Obsidian Bento UI` (`CORE`), `Automatic Recurring Transactions` (`RECURRING`), `Subcategories & Category Drilldown` (`ANALYTICS`).
  - *Planned (3):* `Bank CSV Format Presets` (`CORE`), `Scheduled Monthly PDF & CSV Digest` (`ANALYTICS`), `Offline-First Mobile Entry Queue` (`MOBILE`).

---

## 6. Data Model & Additive Migration (`apps/api`)

### Enums
```prisma
enum FeatureRequestStatus {
  REQUESTED
  PLANNED
  IN_PROGRESS
  SHIPPED
}

enum FeatureRequestArea {
  CORE
  BUDGETS
  ANALYTICS
  RECURRING
  MOBILE
  OTHER
}
```

### Models
```prisma
model FeatureRequest {
  id          String               @id @default(uuid())
  title       String
  description String
  status      FeatureRequestStatus @default(REQUESTED)
  area        FeatureRequestArea   @default(CORE)
  userId      String?              @map("user_id")
  createdAt   DateTime             @default(now()) @map("created_at")
  updatedAt   DateTime             @updatedAt @map("updated_at")
  deletedAt   DateTime?            @map("deleted_at")

  author User?         @relation(fields: [userId], references: [id], onDelete: SetNull)
  votes  FeatureVote[]

  @@index([status, deletedAt])
  @@index([createdAt])
  @@map("feature_requests")
}

model FeatureVote {
  id               String   @id @default(uuid())
  featureRequestId String   @map("feature_request_id")
  userId           String   @map("user_id")
  createdAt        DateTime @default(now()) @map("created_at")

  featureRequest FeatureRequest @relation(fields: [featureRequestId], references: [id], onDelete: Cascade)
  user           User           @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@unique([featureRequestId, userId])
  @@index([userId])
  @@map("feature_votes")
}
```

- Add `featureRequests FeatureRequest[]` and `featureVotes FeatureVote[]` relations on `User`.
- Migration `apps/api/prisma/migrations/<timestamp>_add_roadmap_feature_requests/migration.sql` creates enums, tables, indexes, FKs, and inserts the 6 initial Prospera items with fixed UUIDs using `INSERT ... ON CONFLICT ("id") DO NOTHING`.

---

## 7. Backend API (`apps/api/src/roadmap`)

### Auth Guards
- **`OptionalTwoFactorAuthGuard`** (`apps/api/src/auth/optional-two-factor-auth.guard.ts`): Extends `AuthGuard` (`jwt`); if JWT is missing, invalid, expired, or `user.tokenType === 'partial'`, returns `null` without throwing.
- **`AdminGuard`** (`apps/api/src/roadmap/admin.guard.ts` + shared `isAdminUser(user)` helper in `RoadmapService`): Reads `ADMIN_EMAILS`, `ADMIN_EMAIL`, and optional `ADMIN_USER_IDS` from `ConfigService`, normalizes emails to lowercase trimmed set, and allows access if `user.id` is in `ADMIN_USER_IDS` or `user.email.toLowerCase()` is in the admin email set (otherwise throws `403 ForbiddenException`). Requires full auth (`TwoFactorAuthGuard` runs first so partial 2FA tokens are always rejected).

### Endpoints (`/api/v1/roadmap`)
- **`GET /api/v1/roadmap`** (`@UseGuards(OptionalTwoFactorAuthGuard)`):
  - Optional query params: `status` (`REQUESTED | PLANNED | IN_PROGRESS | SHIPPED`), `area`, `sort` (`votes` default | `newest`).
  - Returns `{ isAdmin: boolean, items: RoadmapItemResponse[] }` where each item contains:
    `{ id, title, description, status, area, voteCount, hasVoted, isAuthor, authorName, createdAt, updatedAt }`
    *(Note: `authorName` shows author's display first name/username or `'Prospera'` for seeded items — never exposes user emails!)*
- **`POST /api/v1/roadmap`** (`@UseGuards(TwoFactorAuthGuard)`, `@Throttle({ default: { limit: 5, ttl: 60000 } })`):
  - Body (`CreateFeatureRequestDto`): `title` (`3–120` chars), `description` (`10–1000` chars), `area` (`FeatureRequestArea`, default `CORE`).
  - Inside a Prisma transaction: creates `FeatureRequest` with `status: 'REQUESTED'`, `userId`, and creates the author's initial `FeatureVote` (`voteCount: 1, hasVoted: true`).
  - Admins can optionally pass `status` on create (`CreateFeatureRequestDto.status?`, ignored or rejected with `403` for non-admins — cleanly allow admins to create directly in `PLANNED`/`IN_PROGRESS`/`SHIPPED`!).
- **`POST /api/v1/roadmap/:id/vote`** (`@UseGuards(TwoFactorAuthGuard)`):
  - Verifies item exists and `deletedAt === null` (`404`).
  - Rejects if `item.status === 'SHIPPED'` (`400 BadRequestException`).
  - Atomically toggles vote: checks `featureVote.findUnique({ where: { featureRequestId_userId } })`; if present deletes it (`voted: false`), else creates it (`voted: true`, catching `P2002` safely for concurrent clicks), and returns `{ id, voteCount, hasVoted }`.
- **`PATCH /api/v1/roadmap/:id`** (`@UseGuards(TwoFactorAuthGuard, AdminGuard)`):
  - Body (`UpdateFeatureRequestDto`): optional `title`, `description`, `status`, `area`.
  - Updates active item (`404` if missing) and returns updated `RoadmapItemResponse`.
- **`DELETE /api/v1/roadmap/:id`** (`@UseGuards(TwoFactorAuthGuard)`):
  - Allowed if caller is Admin OR (`item.userId === userId && item.status === 'REQUESTED'`); otherwise `403 ForbiddenException`.
  - Soft-deletes item (`deletedAt: new Date()`) and returns `{ deleted: true }`.

---

## 8. Frontend UX (`/roadmap`, Landing Page & App Links)

### Standalone Page (`apps/web/app/pages/roadmap.vue`, `layout: false`)
- **Sticky Top Bar** (matching `index.vue` Obsidian Bento aesthetic):
  - Left: Prospera logo + wordmark linking to `/`, plus subtle `Roadmap` active link.
  - Right: Dark/Light theme toggle (`mounted`-gated for SSR hydration safety) + auth-aware CTA (`Open Overview →` when signed in; `Log in` + Mint `Get started` when signed out).
- **Page Header:**
  - Eyebrow (`PRODUCT ROADMAP`), title (`What we're building next`), 1-line subtitle (`Vote on upcoming improvements or suggest a feature to shape Prospera.`), and primary Mint **`+ Request a feature`** button (opens submit modal if signed in, or redirects to `/auth/login?redirect=/roadmap` if signed out).
- **View Switcher (clean 2-tab layout):**
  - **Tab 1 — Roadmap** (default): 3 clean Obsidian Bento status columns (`In Progress` amber dot, `Planned` mint dot, `Shipped` emerald check) displaying each item's title, description, area badge, and interactive upvote pill (read-only count pill on `Shipped`).
  - **Tab 2 — Feature Requests** (showing `REQUESTED` items count badge): Filter by area pills (`All`, `Core`, `Budgets`, `Analytics`, `Recurring`, `Mobile`, `Other`), sort toggle (`Top Voted` / `Newest`), crisp vertical list with left upvote counter button (optimistic toggle with rollback on error), title, description, area pill, author label, and delete icon for author/admin.
- **Inline Admin Controls (`isAdmin === true`):**
  - Subtle `Admin` indicator badge in the header.
  - Each card shows a compact status `<select>` (`Requested`, `Planned`, `In Progress`, `Shipped`) that updates status immediately via `PATCH /api/v1/roadmap/:id`, plus subtle Edit and Delete icons (with `<UiConfirmModal>`).
  - Admin's `+ Request a feature` modal also exposes a `Status` selector so the founder can post directly to `Planned`, `In Progress`, or `Shipped`.
- **Submit / Edit Modal:**
  - Obsidian Bento modal (`role="dialog"`, Escape closes) with Title (`3–120`), Area selector pills, Description (`10–1000`), and optional Status (admin only).

### Entry Points
- **`apps/web/app/pages/index.vue`:** Add `Roadmap` link in sticky top bar and footer.
- **`apps/web/app/layouts/default.vue`:** Add `Roadmap` link inside the desktop avatar dropdown menu (above `Settings`) and mobile settings/header affordance so signed-in users can jump there anytime without adding a 5th main tab.

---

## 9. Left to the Builder

- Exact Pinia store (`useRoadmapStore`) structure and optimistic vote rollback implementation.
- Exact card spacing, empty states, and skeleton shimmer markup on `/roadmap`.
- Exact fixed UUIDs for the 6 seeded migration rows.
- Unit tests in `roadmap.service.spec.ts` covering optional auth, `AdminGuard`, vote toggle idempotency (`P2002`), `SHIPPED` vote rejection, author-vs-admin delete permissions, and `authorName` email-leak prevention.
