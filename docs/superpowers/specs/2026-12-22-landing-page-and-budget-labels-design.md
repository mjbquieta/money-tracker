# Prospera Obsidian Bento Landing Page & Budget Label Clarity — Short Design

**Date:** 2026-12-22  
**Size:** Small change  
**Status:** Approved

## Intent & Why
Give Prospera a crisp, restrained public front door at `/` that matches the **Obsidian Bento** app experience (zero generic SaaS bloat), and fix the ambiguity on the **Budgets** page where `₱5,000.00 / ₱4,500.00` made it easy to confuse *spent* with *monthly limit*.

## Goals, Non-Goals & Anti-Goals
- **Goals:**
  - Public landing page at `/` (`apps/web/app/pages/index.vue`, `layout: false`) in Obsidian Bento (respecting the app's dark-first / light companion theme tokens).
  - Clear `spent` vs. `Limit` labels on capped category cards in `apps/web/app/pages/budgets.vue`.
- **Non-Goals:** Separate `/about`, `/feedback`, pricing tables, testimonials, or multi-page marketing site; backend changes.
- **Anti-Goals:** Generic AI-slop gradients, floating stock illustrations, fake social proof ("trusted by 50,000 users"), or loud multi-color SaaS chrome.

## Constraints
- Existing Nuxt 4 + Tailwind CSS + Obsidian Bento CSS variables (`--bg-canvas`, `--bg-surface`, `--bg-elevated`, `--text-*`, `.bento-card`, `.eyebrow`, `.tabular-nums`, `mint`/`coral`/`amber`).
- Responsive across desktop & mobile, zero new npm dependencies.

## Approaches Considered
- **A. Tight Obsidian Bento Showcase *(Selected)*:** Minimal sticky top bar, sharp above-the-fold hero with an interactive-feeling live-styled Obsidian Bento app preview (showing Net Cash Flow, Monthly Caps, and Latest Activity), a compact 4-card feature bento (`Continuous Activity`, `Monthly Budgets`, `Auto Recurring`, `Private & Fast`), closing CTA, and minimal footer. *Trade-off:* Compact and high-signal; no FAQ or long-form storytelling.
- **B. Full Public Marketing Page:** Multi-section walkthrough, security deep-dive, and FAQ. *Rejected* as unnecessary marketing bloat for a focused personal money tracker.

## Design & Calls
- **User decided:** Option A (Tight Obsidian Bento Showcase) + clearer spent/limit labels on Budgets cards.
- **Agent calls:**
  - **Signed-in visitors at `/`:** Show the landing page with `Open Overview →` in the top bar and hero (instead of hard-redirecting away) so you can always view `/` while signed in; the in-app logo already routes to `/overview`.
  - **Theme behavior:** Inherit the app's existing dark/light theme tokens (dark-first default) plus a subtle dark/light toggle in the landing top bar so visitors can preview both.
  - **Budgets card copy (`budgets.vue`):** Change `₱5,000.00 / ₱4,500.00` to an explicit two-part display: `₱5,000.00 spent` alongside `Limit ₱4,500.00` (and keep the `%` and `left`/`over` readout right below the progress bar).

## Left to the Builder
Exact responsive spacing, subtle CSS reveal transitions, sample figures inside the static Obsidian Bento preview, and component structure inside `index.vue`.
