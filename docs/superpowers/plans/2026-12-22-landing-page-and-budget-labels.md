# Prospera Obsidian Bento Landing Page & Budget Label Clarity Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a tight, dark-first **Obsidian Bento** landing page at `/` and clarify `spent` vs. `Limit` labels on capped budget cards.

**Architecture:** Pure frontend change in `apps/web`: replace the redirect-only `apps/web/app/pages/index.vue` with a standalone (`layout: false`) Obsidian Bento product showcase featuring an auth-aware header, interactive-styled product preview bento, 4-feature bento grid, closing CTA, and minimal footer; refine the card subtitle in `apps/web/app/pages/budgets.vue` so spent and limit amounts are explicitly labeled.

**Tech Stack:** Nuxt 4, Vue 3, Tailwind CSS, Pinia (`useAuthStore`), `useTheme`, `@heroicons/vue`.

**Spec:** [2026-12-22-landing-page-and-budget-labels-design.md](file:///Users/development/Development/personal/money-tracker/docs/superpowers/specs/2026-12-22-landing-page-and-budget-labels-design.md)

## Global Constraints

- **Obsidian Bento tokens:** Use `--bg-canvas`, `--bg-surface`, `--bg-elevated`, `--bg-pill`, `--text-primary`, `--text-secondary`, `--text-muted`, `.bento-card`, `.border-hairline`, `.eyebrow`, `.hero-figure`, `.tabular-nums`, and `mint` / `coral` / `amber` classes so both Dark (default) and Light companion modes render cleanly.
- **No bloat / zero new dependencies:** No pricing tables, fake user counts/testimonials, `/about`/`/feedback` pages, or new npm packages.
- **Auth-aware `/`:** Signed-in visitors see the landing page with `Open Overview →` CTAs; signed-out visitors see `Log in` and `Get started`.

## Review Focus

1. **SSR hydration mismatch on auth state & theme toggle (`index.vue`):** Reading `localStorage` or `isDark` during SSR causes Vue hydration mismatch warnings; gate auth-dependent CTA switching and theme-icon toggle on a client `mounted` ref (or `ClientOnly`) while keeping SSR markup valid for logged-out dark-default visitors. *(Pinned in Task 1)*
2. **Overflow on narrow mobile viewports (`375px`):** Tabular numbers, the preview bento grid, and the top bar (`Prospera` + theme toggle + CTA) must stay within viewport width without horizontal scrolling. *(Pinned in Task 1)*
3. **Long currency numbers on Budgets cards (`budgets.vue`):** Explicit `spent` + `Limit` labels must wrap gracefully on narrow cards (`md:grid-cols-2 xl:grid-cols-3`) without clipping or overflowing the card header. *(Pinned in Task 2)*

---

## File Structure

- Modify: `apps/web/app/pages/index.vue` — Obsidian Bento landing page (`layout: false`).
- Modify: `apps/web/app/pages/budgets.vue:548-560` — explicit `spent` & `Limit` labels on capped category cards.

---

### Task 1: Build Obsidian Bento Landing Page (`apps/web/app/pages/index.vue`)

**Files:**
- Modify: `apps/web/app/pages/index.vue`

**Interfaces:**
- Consumes: `useAuthStore` (`hydrateFromStorage`, `isAuthenticated`), `useTheme` (`isDark`, `toggleTheme`), Obsidian Bento CSS variables & utilities (`main.css`, `tailwind.config.ts`)
- Produces: Public `/` landing route (`layout: false`)

- [ ] **Step 1: Implement `apps/web/app/pages/index.vue`**

Build the 4-part tight Obsidian Bento showcase:
1. **Sticky Top Bar:** `Prospera` brand mark (`/prospera-icon.png` + wordmark), subtle dark/light theme toggle button (`SunIcon` / `MoonIcon`, hydration-safe via `mounted`), and auth-aware actions (`Open Overview →` when `mounted && isSignedIn`, else `Log in` + Mint `Get started`).
2. **Above-the-Fold Hero + Live-Styled Obsidian Bento Preview:**
   - Left/top editorial copy: restrained eyebrow (`CONTINUOUS PERSONAL FINANCE`), sharp headline (`Know where your money goes, without the spreadsheet ceremony.`), 1–2 sentence subcopy grounded in actual features (no periods to configure, instant entry, automatic recurring, calm monthly caps), primary Mint CTA (`Start tracking free` or `Open Overview →`) + secondary link (`Sign in` when signed out).
   - Right/below **Obsidian Bento App Preview** (static realistic UI card built with the exact `.bento-card` / `.eyebrow` / `.tabular-nums` / Mint & Coral system): mini pill header (`Overview · Activity · Budgets · Recurring`), Net Cash Flow hero (`+$2,480.00`, `47.6% saved`, 6-month mini bar visual), Monthly Caps progress bars (`Food & Dining`, `Bills & Utilities`, `Entertainment`), and 3 realistic Activity rows — plus an interactive preview toggle (`Overview` / `Quick Add`) so visitors can feel the sub-3-second `+ New` flow right on the landing page.
3. **Compact 4-Card Capability Bento (`grid-cols-1 sm:grid-cols-2 lg:grid-cols-4`):**
   - `Continuous Activity` — Log income & expenses in under 3 seconds with real dates, instant search, and CSV import/export.
   - `Monthly Budgets` — Category caps that roll forward automatically with clear month-pacing indicators.
   - `Auto Recurring` — Regular paychecks, rent, and subscriptions post automatically on schedule without double-entry.
   - `Private & Secure` — Dark-first interface, zero ads, optional two-factor authentication and session control.
4. **Minimal Closing CTA & Footer:** Compact single-row closing bento CTA + minimal footer (`Prospera` mark + `Built for calm, continuous money tracking.`).

- [ ] **Step 2: Verify TypeScript & Nuxt production build**

Run:
- `HOME=/tmp NUXT_TELEMETRY_DISABLED=1 pnpm --filter @money-tracker/web exec nuxi prepare`
- `pnpm --filter @money-tracker/web exec tsc --noEmit -p apps/web/.nuxt/tsconfig.app.json`
- `HOME=/tmp NUXT_TELEMETRY_DISABLED=1 pnpm --filter @money-tracker/web run build`
Expected: 0 TypeScript errors, production build exits 0.

- [ ] **Step 3: Commit**

```bash
git add apps/web/app/pages/index.vue
git commit -m "feat(web): add Obsidian Bento landing page at root route"
```

---

### Task 2: Clarify Spent vs. Limit Labels on Budgets Cards (`apps/web/app/pages/budgets.vue`)

**Files:**
- Modify: `apps/web/app/pages/budgets.vue:548-560`

**Interfaces:**
- Consumes: `CategoryBudgetSummary` (`spent`, `monthlyLimit`, `percentUsed`), `formatCurrency`
- Produces: Unambiguous `spent` and `Limit` display on every capped category card

- [ ] **Step 1: Update capped category card amounts in `apps/web/app/pages/budgets.vue:548-560`**

Replace the ambiguous `{{ spent }} / {{ limit }}` single line with an explicit two-part flex-wrap readout:
- `{{ formatCurrency(cat.spent, currency) }} spent` (coral when `> 100%`, primary/secondary otherwise)
- `·`
- `Limit {{ formatCurrency(cat.monthlyLimit ?? 0, currency) }}` (muted tabular text)

- [ ] **Step 2: Verify TypeScript & Nuxt production build**

Run:
- `pnpm --filter @money-tracker/web exec tsc --noEmit -p apps/web/.nuxt/tsconfig.app.json`
- `HOME=/tmp NUXT_TELEMETRY_DISABLED=1 pnpm --filter @money-tracker/web run build`
Expected: 0 TypeScript errors, production build exits 0.

- [ ] **Step 3: Commit**

```bash
git add apps/web/app/pages/budgets.vue
git commit -m "fix(web): clarify spent and monthly limit labels on Budgets cards"
```
