<script setup lang="ts">
import {
  ArrowPathIcon,
  ArrowRightIcon,
  ArrowsRightLeftIcon,
  ChartPieIcon,
  CheckCircleIcon,
  MoonIcon,
  PlusIcon,
  ShieldCheckIcon,
  SunIcon,
} from '@heroicons/vue/24/outline';

definePageMeta({
  layout: false,
});

useHead({
  title: 'Prospera | Continuous Personal Finance',
  titleTemplate: '%s',
  meta: [
    {
      name: 'description',
      content:
        'Know where your money goes, without the spreadsheet ceremony. Continuous monthly cashflow tracking, category caps, and automatic recurring transactions.',
    },
  ],
});

const authStore = useAuthStore();
const { isDark, toggleTheme, hydrateTheme } = useTheme();

// Gate client-only state (auth session + theme icon) behind mounted for zero SSR hydration warnings
const mounted = ref(false);
const isSignedIn = computed(() => mounted.value && authStore.isAuthenticated);

onMounted(() => {
  hydrateTheme();
  authStore.hydrateFromStorage();
  mounted.value = true;
});

// Interactive Obsidian Bento preview state
type PreviewTab = 'overview' | 'quick-add';
type PreviewTxType = 'EXPENSE' | 'INCOME';

interface PreviewCap {
  id: string;
  name: string;
  icon: string;
  color: string;
  spent: number;
  limit: number;
}

interface PreviewActivity {
  id: string;
  name: string;
  categoryId: string;
  categoryName: string;
  icon: string;
  color: string;
  dateLabel: string;
  amount: number;
  type: PreviewTxType;
  recurring?: boolean;
}

interface QuickCategory {
  id: string;
  name: string;
  icon: string;
  color: string;
  type: PreviewTxType;
  sampleName: string;
}

const INITIAL_INCOME = 5210;
const INITIAL_EXPENSES = 2730;

const INITIAL_CAPS: PreviewCap[] = [
  {
    id: 'food',
    name: 'Food & Dining',
    icon: 'utensils',
    color: '#F59E0B',
    spent: 412,
    limit: 600,
  },
  {
    id: 'bills',
    name: 'Bills & Utilities',
    icon: 'bolt',
    color: '#38BDF8',
    spent: 285,
    limit: 320,
  },
  {
    id: 'entertainment',
    name: 'Entertainment',
    icon: 'film',
    color: '#A78BFA',
    spent: 94,
    limit: 150,
  },
];

const INITIAL_ACTIVITIES: PreviewActivity[] = [
  {
    id: 'act-1',
    name: 'Blue Bottle Coffee',
    categoryId: 'food',
    categoryName: 'Food & Dining',
    icon: 'utensils',
    color: '#F59E0B',
    dateLabel: 'Today',
    amount: 8.5,
    type: 'EXPENSE',
  },
  {
    id: 'act-2',
    name: 'City Power & Fiber',
    categoryId: 'bills',
    categoryName: 'Bills & Utilities',
    icon: 'bolt',
    color: '#38BDF8',
    dateLabel: 'Yesterday',
    amount: 128,
    type: 'EXPENSE',
    recurring: true,
  },
  {
    id: 'act-3',
    name: 'Product Design Payroll',
    categoryId: 'salary',
    categoryName: 'Salary',
    icon: 'banknotes',
    color: '#34D399',
    dateLabel: 'Dec 15',
    amount: 2605,
    type: 'INCOME',
    recurring: true,
  },
];

const QUICK_CATEGORIES: QuickCategory[] = [
  {
    id: 'food',
    name: 'Food & Dining',
    icon: 'utensils',
    color: '#F59E0B',
    type: 'EXPENSE',
    sampleName: 'Neighborhood bistro lunch',
  },
  {
    id: 'bills',
    name: 'Bills & Utilities',
    icon: 'bolt',
    color: '#38BDF8',
    type: 'EXPENSE',
    sampleName: 'Cloud storage renewal',
  },
  {
    id: 'entertainment',
    name: 'Entertainment',
    icon: 'film',
    color: '#A78BFA',
    type: 'EXPENSE',
    sampleName: 'Cinema tickets',
  },
  {
    id: 'transport',
    name: 'Transport',
    icon: 'car',
    color: '#FB7185',
    type: 'EXPENSE',
    sampleName: 'Metro pass reload',
  },
  {
    id: 'salary',
    name: 'Salary',
    icon: 'banknotes',
    color: '#34D399',
    type: 'INCOME',
    sampleName: 'Mid-month paycheck',
  },
  {
    id: 'freelance',
    name: 'Freelance',
    icon: 'briefcase',
    color: '#34D399',
    type: 'INCOME',
    sampleName: 'Design sprint retainer',
  },
];

const SIX_MONTH_TREND = [
  { month: 'Jul', income: 4800, expenses: 3120 },
  { month: 'Aug', income: 4950, expenses: 2890 },
  { month: 'Sep', income: 5100, expenses: 3250 },
  { month: 'Oct', income: 4880, expenses: 2780 },
  { month: 'Nov', income: 5150, expenses: 2940 },
] as const;

const previewTab = ref<PreviewTab>('overview');
const demoIncome = ref(INITIAL_INCOME);
const demoExpenses = ref(INITIAL_EXPENSES);
const demoCaps = ref<PreviewCap[]>(INITIAL_CAPS.map((cap) => ({ ...cap })));
const demoActivities = ref<PreviewActivity[]>(
  INITIAL_ACTIVITIES.map((act) => ({ ...act })),
);
const lastLoggedLabel = ref<string | null>(null);

// Quick Add form state
const quickType = ref<PreviewTxType>('EXPENSE');
const quickAmount = ref('24.50');
const quickCategoryId = ref('food');
const quickName = ref('Neighborhood bistro lunch');

const filteredQuickCategories = computed(() =>
  QUICK_CATEGORIES.filter((cat) => cat.type === quickType.value),
);

const presetAmounts = computed(() =>
  quickType.value === 'EXPENSE'
    ? ['12.50', '24.50', '68.00', '145.00']
    : ['350.00', '850.00', '2605.00'],
);

const demoNet = computed(() => demoIncome.value - demoExpenses.value);

const demoSavingsRate = computed(() => {
  if (demoIncome.value <= 0) return 0;
  return (demoNet.value / demoIncome.value) * 100;
});

const previewTrendBars = computed(() => {
  const all = [
    ...SIX_MONTH_TREND.map((m) => ({ ...m, current: false })),
    {
      month: 'Dec',
      income: demoIncome.value,
      expenses: demoExpenses.value,
      current: true,
    },
  ];
  const maxVal = Math.max(
    ...all.flatMap((m) => [m.income, m.expenses]),
    1,
  );
  return all.map((m) => ({
    ...m,
    incomePct: Math.max(Math.round((m.income / maxVal) * 100), 10),
    expensePct: Math.max(Math.round((m.expenses / maxVal) * 100), 10),
  }));
});

const parsedQuickAmount = computed(() => {
  const cleaned = quickAmount.value.replace(/[^0-9.]/g, '');
  const val = Number.parseFloat(cleaned);
  return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : 0;
});

function selectQuickType(type: PreviewTxType) {
  quickType.value = type;
  const firstCat = QUICK_CATEGORIES.find((cat) => cat.type === type);
  if (firstCat) {
    quickCategoryId.value = firstCat.id;
    quickName.value = firstCat.sampleName;
  }
  quickAmount.value = type === 'EXPENSE' ? '24.50' : '850.00';
}

function selectQuickCategory(cat: QuickCategory) {
  quickCategoryId.value = cat.id;
  quickName.value = cat.sampleName;
}

function handleQuickAmountInput(event: Event) {
  const raw = (event.target as HTMLInputElement).value;
  const sanitized = raw.replace(/[^0-9.]/g, '');
  const parts = sanitized.split('.');
  quickAmount.value =
    parts.length > 2
      ? `${parts[0]}.${parts.slice(1).join('').slice(0, 2)}`
      : parts.length === 2
        ? `${parts[0]}.${parts[1]!.slice(0, 2)}`
        : sanitized;
}

function submitQuickPreview() {
  const amount = parsedQuickAmount.value;
  if (amount <= 0) return;

  const cat =
    QUICK_CATEGORIES.find((c) => c.id === quickCategoryId.value) ??
    filteredQuickCategories.value[0];
  if (!cat) return;

  const entryName = quickName.value.trim() || cat.name;

  if (quickType.value === 'INCOME') {
    demoIncome.value = Math.round((demoIncome.value + amount) * 100) / 100;
  } else {
    demoExpenses.value = Math.round((demoExpenses.value + amount) * 100) / 100;
    const cap = demoCaps.value.find((c) => c.id === cat.id);
    if (cap) {
      cap.spent = Math.round((cap.spent + amount) * 100) / 100;
    }
  }

  demoActivities.value = [
    {
      id: `demo-${Date.now()}`,
      name: entryName,
      categoryId: cat.id,
      categoryName: cat.name,
      icon: cat.icon,
      color: cat.color,
      dateLabel: 'Just now',
      amount,
      type: quickType.value,
    },
    ...demoActivities.value,
  ].slice(0, 3);

  lastLoggedLabel.value = `${entryName} (${quickType.value === 'INCOME' ? '+' : '-'}${formatUsd(amount)})`;
  previewTab.value = 'overview';
}

function resetDemoPreview() {
  demoIncome.value = INITIAL_INCOME;
  demoExpenses.value = INITIAL_EXPENSES;
  demoCaps.value = INITIAL_CAPS.map((cap) => ({ ...cap }));
  demoActivities.value = INITIAL_ACTIVITIES.map((act) => ({ ...act }));
  lastLoggedLabel.value = null;
}

function formatUsd(value: number, showSign = false): string {
  const abs = Math.abs(value);
  const formatted = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(abs);
  if (value < 0) return `-${formatted}`;
  if (showSign && value > 0) return `+${formatted}`;
  return formatted;
}

function formatCompactUsd(value: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

function getCapPercent(cap: PreviewCap): number {
  if (cap.limit <= 0) return 0;
  return (cap.spent / cap.limit) * 100;
}

function getCapBarClass(percent: number): string {
  if (percent > 100) return 'bg-coral-600 dark:bg-coral-400';
  if (percent >= 80) return 'bg-amber-500 dark:bg-amber-400';
  return 'bg-mint-600 dark:bg-mint-400';
}

function getCapTextClass(percent: number): string {
  if (percent > 100) return 'text-coral-600 dark:text-coral-400';
  if (percent >= 80) return 'text-amber-600 dark:text-amber-400';
  return 'text-[var(--text-muted)]';
}

const previewNavItems = ['Overview', 'Activity', 'Budgets', 'Recurring'] as const;

const capabilities = [
  {
    title: 'Continuous Activity',
    description:
      'Log income & expenses in under 3 seconds with real dates, instant search, and CSV import/export.',
    icon: ArrowsRightLeftIcon,
  },
  {
    title: 'Monthly Budgets',
    description:
      'Category caps that roll forward automatically with clear month-pacing indicators.',
    icon: ChartPieIcon,
  },
  {
    title: 'Auto Recurring',
    description:
      'Regular paychecks, rent, and subscriptions post automatically on schedule without double-entry.',
    icon: ArrowPathIcon,
  },
  {
    title: 'Private & Secure',
    description:
      'Dark-first interface, zero ads, optional two-factor authentication and session control.',
    icon: ShieldCheckIcon,
  },
] as const;
</script>

<template>
  <div
    class="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col overflow-x-clip"
  >
    <!-- 1. Sticky Top Bar -->
    <header
      class="sticky top-0 z-40 h-14 sm:h-[60px] bg-slate-50/85 dark:bg-obsidian-950/85 backdrop-blur-md border-b border-hairline"
    >
      <div
        class="max-w-6xl mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4"
      >
        <!-- Brand + Navigation -->
        <div class="flex items-center gap-4 sm:gap-6 min-w-0">
          <NuxtLink
            to="/"
            class="inline-flex items-center gap-2.5 group flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 rounded-lg"
          >
            <img
              src="/prospera-icon.png"
              alt="Prospera"
              class="w-7 h-7 rounded-lg transition-transform duration-150 group-hover:scale-105"
            />
            <span
              class="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]"
            >
              Prospera
            </span>
          </NuxtLink>

          <NuxtLink
            to="/roadmap"
            class="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
          >
            Roadmap
          </NuxtLink>
        </div>

        <!-- Actions: Theme Toggle + Auth-Aware CTA -->
        <div class="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
          <button
            type="button"
            :aria-label="
              mounted
                ? isDark
                  ? 'Switch to light mode'
                  : 'Switch to dark mode'
                : 'Toggle color theme'
            "
            class="w-8 h-8 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-hairline hover:border-hairline-hover text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
            @click="toggleTheme"
          >
            <SunIcon v-if="mounted && isDark" class="w-4 h-4" />
            <MoonIcon v-else-if="mounted && !isDark" class="w-4 h-4" />
            <span v-else class="w-4 h-4 block" aria-hidden="true" />
          </button>

          <NuxtLink
            v-if="isSignedIn"
            to="/overview"
            class="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-xs tracking-tight whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
          >
            <span>Open Overview</span>
            <ArrowRightIcon class="w-3.5 h-3.5 stroke-[2.25]" />
          </NuxtLink>

          <template v-else>
            <NuxtLink
              to="/auth/login"
              class="px-2.5 sm:px-3 py-1.5 rounded-full text-xs sm:text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
            >
              Log in
            </NuxtLink>
            <NuxtLink
              to="/auth/register"
              class="inline-flex items-center gap-1.5 h-8 px-3 sm:px-3.5 rounded-full bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-xs tracking-tight whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
            >
              <span>Get started</span>
            </NuxtLink>
          </template>
        </div>
      </div>
    </header>

    <main class="flex-1">
      <!-- 2. Above-the-Fold Hero + Interactive Obsidian Bento Preview -->
      <section class="relative">
        <div
          class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-12 sm:pt-14 sm:pb-16 lg:pt-16 lg:pb-20"
        >
          <div class="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-center">
            <!-- Left Editorial Copy -->
            <div class="lg:col-span-5 space-y-5">
              <p class="eyebrow text-mint-600 dark:text-mint-400">
                CONTINUOUS PERSONAL FINANCE
              </p>

              <h1
                class="text-[30px] sm:text-[40px] lg:text-[42px] font-semibold tracking-[-0.03em] leading-[1.09] text-[var(--text-primary)]"
              >
                Know where your money goes, without the spreadsheet ceremony.
              </h1>

              <p
                class="text-[15px] sm:text-base text-[var(--text-secondary)] leading-relaxed max-w-[44ch]"
              >
                No budget periods to configure and no clutter. Log expenses in
                seconds, let recurring bills post on schedule, and watch your
                monthly caps stay on pace.
              </p>

              <!-- Primary & Secondary CTAs -->
              <div class="pt-1 flex flex-wrap items-center gap-3">
                <NuxtLink
                  v-if="isSignedIn"
                  to="/overview"
                  class="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-sm tracking-tight transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
                >
                  <span>Open Overview</span>
                  <ArrowRightIcon class="w-4 h-4 stroke-[2.25]" />
                </NuxtLink>

                <template v-else>
                  <NuxtLink
                    to="/auth/register"
                    class="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-sm tracking-tight transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
                  >
                    <span>Start tracking free</span>
                    <ArrowRightIcon class="w-4 h-4 stroke-[2.25]" />
                  </NuxtLink>

                  <NuxtLink
                    to="/auth/login"
                    class="inline-flex items-center h-10 px-4 rounded-full border border-hairline hover:border-hairline-hover bg-[var(--bg-surface)] text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
                  >
                    Sign in
                  </NuxtLink>
                </template>
              </div>

              <!-- Grounded Product Facts Strip -->
              <div
                class="pt-6 border-t border-hairline grid grid-cols-3 gap-3 max-w-md"
              >
                <div class="min-w-0">
                  <p
                    class="text-sm font-semibold tabular-nums text-[var(--text-primary)]"
                  >
                    &lt; 3 sec
                  </p>
                  <p class="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                    Quick entry
                  </p>
                </div>
                <div class="min-w-0 pl-3 border-l border-hairline">
                  <p
                    class="text-sm font-semibold text-[var(--text-primary)] truncate"
                  >
                    Auto-roll
                  </p>
                  <p class="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                    Monthly caps
                  </p>
                </div>
                <div class="min-w-0 pl-3 border-l border-hairline">
                  <p
                    class="text-sm font-semibold text-[var(--text-primary)] truncate"
                  >
                    CSV &amp; 2FA
                  </p>
                  <p class="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                    Private data
                  </p>
                </div>
              </div>
            </div>

            <!-- Right: Live-Styled Obsidian Bento App Preview -->
            <div class="lg:col-span-7 min-w-0">
              <div
                class="bento-card shadow-elevated overflow-hidden"
                role="region"
                aria-label="Interactive Prospera app preview"
              >
                <!-- Mini App Top Chrome -->
                <div
                  class="px-3.5 sm:px-4 py-3 border-b border-hairline bg-slate-50/70 dark:bg-obsidian-950/70 flex flex-wrap items-center justify-between gap-2.5"
                >
                  <!-- Mini Pill Navigation (mirrors layouts/default.vue) -->
                  <div
                    class="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[var(--bg-surface)] border border-hairline max-w-full overflow-x-auto"
                    aria-hidden="true"
                  >
                    <span
                      v-for="(item, idx) in previewNavItems"
                      :key="item"
                      :class="[
                        'px-2 sm:px-2.5 py-1 rounded-full text-[11px] leading-none whitespace-nowrap',
                        idx === 0
                          ? 'bg-[var(--bg-pill)] text-[var(--text-primary)] font-medium'
                          : 'text-[var(--text-muted)]',
                      ]"
                    >
                      {{ item }}
                    </span>
                  </div>

                  <!-- Interactive Preview Toggle: Overview / Quick Add -->
                  <div
                    role="tablist"
                    aria-label="Preview mode"
                    class="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[var(--bg-surface)] border border-hairline"
                  >
                    <button
                      type="button"
                      role="tab"
                      :aria-selected="previewTab === 'overview'"
                      :class="[
                        'px-2.5 py-1 rounded-full text-[11px] font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                        previewTab === 'overview'
                          ? 'bg-[var(--bg-pill)] text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                      ]"
                      @click="previewTab = 'overview'"
                    >
                      Overview
                    </button>
                    <button
                      type="button"
                      role="tab"
                      :aria-selected="previewTab === 'quick-add'"
                      :class="[
                        'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                        previewTab === 'quick-add'
                          ? 'bg-mint-500 text-obsidian-950'
                          : 'text-mint-600 dark:text-mint-400 hover:bg-mint-500/10',
                      ]"
                      @click="previewTab = 'quick-add'"
                    >
                      <PlusIcon class="w-3 h-3 stroke-[2.5]" />
                      <span>Quick Add</span>
                    </button>
                  </div>
                </div>

                <!-- Preview Body: Overview Tab -->
                <div
                  v-if="previewTab === 'overview'"
                  class="p-3.5 sm:p-4 space-y-3.5"
                >
                  <!-- Live feedback strip after user logs a demo entry -->
                  <div
                    v-if="lastLoggedLabel"
                    class="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl bg-mint-500/10 border border-mint-500/20 text-xs"
                  >
                    <div
                      class="inline-flex items-center gap-1.5 text-mint-600 dark:text-mint-400 font-medium min-w-0"
                    >
                      <CheckCircleIcon class="w-4 h-4 flex-shrink-0" />
                      <span class="truncate">Added {{ lastLoggedLabel }}</span>
                    </div>
                    <button
                      type="button"
                      class="text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] underline underline-offset-2 flex-shrink-0"
                      @click="resetDemoPreview"
                    >
                      Reset sample
                    </button>
                  </div>

                  <!-- Top Row: Net Cash Flow + Monthly Caps -->
                  <div class="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
                    <!-- Net Cash Flow Card -->
                    <div
                      class="sm:col-span-7 rounded-xl bg-[var(--bg-canvas)] border border-hairline p-4 flex flex-col justify-between gap-4 min-w-0"
                    >
                      <div>
                        <p class="eyebrow">DECEMBER NET CASH FLOW</p>
                        <div class="mt-1.5 flex flex-wrap items-baseline gap-2">
                          <p
                            :class="[
                              'text-2xl sm:text-[28px] leading-none font-semibold hero-figure',
                              demoNet < 0
                                ? 'text-coral-600 dark:text-coral-400'
                                : 'text-[var(--text-primary)]',
                            ]"
                          >
                            {{ formatUsd(demoNet, true) }}
                          </p>
                          <span
                            :class="[
                              'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium tabular-nums border',
                              demoSavingsRate >= 0
                                ? 'bg-mint-500/10 text-mint-600 dark:text-mint-400 border-mint-500/20'
                                : 'bg-coral-500/10 text-coral-600 dark:text-coral-400 border-coral-500/20',
                            ]"
                          >
                            {{ demoSavingsRate.toFixed(1) }}% saved
                          </span>
                        </div>

                        <!-- Compact Income / Expenses strip -->
                        <div
                          class="mt-3.5 pt-3 border-t border-hairline grid grid-cols-2 gap-3"
                        >
                          <div class="min-w-0">
                            <p class="text-[11px] text-[var(--text-muted)]">
                              Income
                            </p>
                            <p
                              class="text-sm font-semibold tabular-nums text-mint-600 dark:text-mint-400 truncate"
                            >
                              {{ formatUsd(demoIncome) }}
                            </p>
                          </div>
                          <div
                            class="min-w-0 pl-3 border-l border-hairline"
                          >
                            <p class="text-[11px] text-[var(--text-muted)]">
                              Expenses
                            </p>
                            <p
                              class="text-sm font-semibold tabular-nums text-coral-600 dark:text-coral-400 truncate"
                            >
                              {{ formatUsd(demoExpenses) }}
                            </p>
                          </div>
                        </div>
                      </div>

                      <!-- 6-Month Mini Bar Visual -->
                      <div class="pt-3 border-t border-hairline space-y-2">
                        <div class="flex items-center justify-between gap-2">
                          <span class="eyebrow">6-MONTH CASHFLOW</span>
                          <div
                            class="flex items-center gap-2.5 text-[10.5px] text-[var(--text-muted)]"
                          >
                            <span class="inline-flex items-center gap-1">
                              <span
                                class="w-1.5 h-1.5 rounded-full bg-mint-400"
                              />
                              In
                            </span>
                            <span class="inline-flex items-center gap-1">
                              <span
                                class="w-1.5 h-1.5 rounded-full bg-coral-400"
                              />
                              Out
                            </span>
                          </div>
                        </div>

                        <div
                          class="grid grid-cols-6 gap-1.5 sm:gap-2 items-end h-[64px] pt-1"
                        >
                          <div
                            v-for="bar in previewTrendBars"
                            :key="bar.month"
                            class="flex flex-col items-center gap-1.5 h-full justify-end"
                          >
                            <div
                              class="w-full flex items-end justify-center gap-1 flex-1 min-h-0"
                            >
                              <div
                                :class="[
                                  'w-2 sm:w-2.5 rounded-t-sm transition-all duration-300',
                                  bar.current
                                    ? 'bg-mint-500 dark:bg-mint-400'
                                    : 'bg-mint-500/40 dark:bg-mint-400/35',
                                ]"
                                :style="{ height: `${bar.incomePct}%` }"
                              />
                              <div
                                :class="[
                                  'w-2 sm:w-2.5 rounded-t-sm transition-all duration-300',
                                  bar.current
                                    ? 'bg-coral-500 dark:bg-coral-400'
                                    : 'bg-coral-500/40 dark:bg-coral-400/35',
                                ]"
                                :style="{ height: `${bar.expensePct}%` }"
                              />
                            </div>
                            <span
                              :class="[
                                'text-[10px] tabular-nums leading-none',
                                bar.current
                                  ? 'font-semibold text-[var(--text-primary)]'
                                  : 'text-[var(--text-muted)]',
                              ]"
                            >
                              {{ bar.month }}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <!-- Monthly Caps Card -->
                    <div
                      class="sm:col-span-5 rounded-xl bg-[var(--bg-canvas)] border border-hairline p-4 flex flex-col justify-between gap-3.5 min-w-0"
                    >
                      <div class="flex items-center justify-between gap-2">
                        <p class="eyebrow">MONTHLY CAPS</p>
                        <span class="text-[11px] text-[var(--text-muted)]">
                          3 active
                        </span>
                      </div>

                      <div class="space-y-3.5">
                        <div
                          v-for="cap in demoCaps"
                          :key="cap.id"
                          class="space-y-1.5"
                        >
                          <div
                            class="flex items-center justify-between gap-2 min-w-0"
                          >
                            <div class="flex items-center gap-2 min-w-0">
                              <UiCategoryIcon
                                :icon="cap.icon"
                                :color="cap.color"
                                size="sm"
                              />
                              <span
                                class="text-xs font-medium text-[var(--text-primary)] truncate"
                              >
                                {{ cap.name }}
                              </span>
                            </div>
                            <span
                              :class="[
                                'text-[11px] font-medium tabular-nums flex-shrink-0',
                                getCapTextClass(getCapPercent(cap)),
                              ]"
                            >
                              {{ Math.round(getCapPercent(cap)) }}%
                            </span>
                          </div>

                          <div
                            class="h-1.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden"
                          >
                            <div
                              :class="[
                                'h-full rounded-full transition-all duration-300',
                                getCapBarClass(getCapPercent(cap)),
                              ]"
                              :style="{
                                width: `${Math.min(getCapPercent(cap), 100)}%`,
                              }"
                            />
                          </div>

                          <div
                            class="flex items-center justify-between gap-2 text-[11px] tabular-nums"
                          >
                            <span
                              :class="[
                                'font-medium',
                                getCapPercent(cap) > 100
                                  ? 'text-coral-600 dark:text-coral-400'
                                  : 'text-[var(--text-secondary)]',
                              ]"
                            >
                              {{ formatCompactUsd(cap.spent) }} spent
                            </span>
                            <span class="text-[var(--text-muted)]">
                              Limit {{ formatCompactUsd(cap.limit) }}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <!-- Bottom Row: Latest Activity -->
                  <div
                    class="rounded-xl bg-[var(--bg-canvas)] border border-hairline p-4 space-y-2.5"
                  >
                    <div class="flex items-center justify-between gap-2">
                      <p class="eyebrow">LATEST ACTIVITY</p>
                      <button
                        type="button"
                        class="inline-flex items-center gap-1 text-[11px] font-medium text-mint-600 dark:text-mint-400 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 rounded"
                        @click="previewTab = 'quick-add'"
                      >
                        <PlusIcon class="w-3 h-3 stroke-[2.25]" />
                        <span>Try Quick Add</span>
                      </button>
                    </div>

                    <div class="divide-y divide-[var(--border-hairline)]">
                      <div
                        v-for="act in demoActivities"
                        :key="act.id"
                        class="flex items-center justify-between gap-3 py-2 first:pt-0.5 last:pb-0"
                      >
                        <div class="flex items-center gap-2.5 min-w-0">
                          <UiCategoryIcon
                            :icon="act.icon"
                            :color="act.color"
                            size="sm"
                          />
                          <div class="min-w-0">
                            <div class="flex items-center gap-1.5">
                              <p
                                class="text-[13px] font-medium text-[var(--text-primary)] truncate"
                              >
                                {{ act.name }}
                              </p>
                              <span
                                v-if="act.recurring"
                                title="Automatic recurring entry"
                                class="inline-flex"
                              >
                                <ArrowPathIcon
                                  class="w-3 h-3 text-[var(--text-muted)] flex-shrink-0"
                                  role="img"
                                  aria-label="Automatic recurring entry"
                                />
                              </span>
                            </div>
                            <p
                              class="text-[11px] text-[var(--text-muted)] truncate"
                            >
                              {{ act.categoryName }} · {{ act.dateLabel }}
                            </p>
                          </div>
                        </div>

                        <span
                          :class="[
                            'text-[13px] font-semibold tabular-nums flex-shrink-0',
                            act.type === 'INCOME'
                              ? 'text-mint-600 dark:text-mint-400'
                              : 'text-[var(--text-primary)]',
                          ]"
                        >
                          {{
                            act.type === 'INCOME'
                              ? formatUsd(act.amount, true)
                              : formatUsd(-act.amount)
                          }}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>

                <!-- Preview Body: Interactive Quick Add Tab -->
                <form
                  v-else
                  class="p-4 sm:p-5 space-y-4"
                  @submit.prevent="submitQuickPreview"
                >
                  <div class="flex items-center justify-between gap-2">
                    <div>
                      <p class="eyebrow">QUICK ADD PREVIEW</p>
                      <p class="text-xs text-[var(--text-secondary)] mt-0.5">
                        Log a sample entry and watch the overview update live.
                      </p>
                    </div>
                    <span
                      class="px-2 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bg-elevated)] border border-hairline text-[var(--text-secondary)] flex-shrink-0"
                    >
                      Today
                    </span>
                  </div>

                  <!-- Expense / Income Segmented Switch -->
                  <div
                    class="grid grid-cols-2 p-1 rounded-xl bg-[var(--bg-canvas)] border border-hairline"
                  >
                    <button
                      type="button"
                      :class="[
                        'py-1.5 text-xs font-semibold rounded-lg transition-colors duration-150',
                        quickType === 'EXPENSE'
                          ? 'bg-coral-500/15 text-coral-600 dark:text-coral-400 border border-coral-500/30'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent',
                      ]"
                      @click="selectQuickType('EXPENSE')"
                    >
                      Expense
                    </button>
                    <button
                      type="button"
                      :class="[
                        'py-1.5 text-xs font-semibold rounded-lg transition-colors duration-150',
                        quickType === 'INCOME'
                          ? 'bg-mint-500/15 text-mint-600 dark:text-mint-400 border border-mint-500/30'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent',
                      ]"
                      @click="selectQuickType('INCOME')"
                    >
                      Income
                    </button>
                  </div>

                  <!-- Centered Tabular Amount Input + Quick Presets -->
                  <div
                    class="rounded-xl bg-[var(--bg-canvas)] border border-hairline focus-within:border-mint-500/60 transition-colors duration-150 px-4 py-4 space-y-3"
                  >
                    <div class="flex items-baseline justify-center gap-1">
                      <span
                        :class="[
                          'text-xl font-medium tabular-nums select-none',
                          quickType === 'INCOME'
                            ? 'text-mint-600 dark:text-mint-400'
                            : 'text-coral-600 dark:text-coral-400',
                        ]"
                      >
                        $
                      </span>
                      <input
                        :value="quickAmount"
                        type="text"
                        inputmode="decimal"
                        maxlength="12"
                        aria-label="Sample transaction amount"
                        placeholder="0.00"
                        class="w-36 sm:w-44 bg-transparent text-center text-3xl sm:text-[34px] font-semibold tracking-tight tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-muted)] placeholder:opacity-45 focus:outline-none"
                        @input="handleQuickAmountInput"
                      />
                    </div>

                    <div class="flex flex-wrap items-center justify-center gap-1.5">
                      <button
                        v-for="preset in presetAmounts"
                        :key="preset"
                        type="button"
                        :class="[
                          'px-2.5 py-1 rounded-full text-[11px] font-medium tabular-nums border transition-colors duration-150',
                          quickAmount === preset
                            ? 'bg-[var(--bg-pill)] border-hairline-hover text-[var(--text-primary)]'
                            : 'bg-[var(--bg-surface)] border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                        ]"
                        @click="quickAmount = preset"
                      >
                        ${{ preset }}
                      </button>
                    </div>
                  </div>

                  <!-- Category Quick-Pick Chips -->
                  <div class="space-y-2">
                    <p class="eyebrow">CATEGORY</p>
                    <div class="flex flex-wrap gap-1.5">
                      <button
                        v-for="cat in filteredQuickCategories"
                        :key="cat.id"
                        type="button"
                        :class="[
                          'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-colors duration-150',
                          quickCategoryId === cat.id
                            ? 'bg-[var(--bg-pill)] border-hairline-hover text-[var(--text-primary)] font-semibold'
                            : 'bg-[var(--bg-canvas)] border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                        ]"
                        @click="selectQuickCategory(cat)"
                      >
                        <span
                          class="w-2 h-2 rounded-full flex-shrink-0"
                          :style="{ backgroundColor: cat.color }"
                        />
                        <span>{{ cat.name }}</span>
                      </button>
                    </div>
                  </div>

                  <!-- Description + Submit -->
                  <div class="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2.5 pt-1">
                    <input
                      v-model="quickName"
                      type="text"
                      maxlength="48"
                      aria-label="Sample transaction description"
                      placeholder="What was this for?"
                      class="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
                    />
                    <button
                      type="submit"
                      :disabled="parsedQuickAmount <= 0"
                      class="inline-flex items-center justify-center gap-1.5 h-[42px] px-5 rounded-xl bg-mint-500 hover:bg-mint-400 disabled:opacity-40 disabled:cursor-not-allowed text-obsidian-950 font-semibold text-xs tracking-tight whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
                    >
                      <PlusIcon class="w-3.5 h-3.5 stroke-[2.5]" />
                      <span>Log to preview</span>
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- 3. Compact 4-Card Capability Bento -->
      <section class="border-t border-hairline">
        <div
          class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-6"
        >
          <div class="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <p class="eyebrow">BUILT FOR EVERYDAY CLARITY</p>
              <h2
                class="mt-1.5 text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]"
              >
                Four calm primitives. Zero spreadsheet upkeep.
              </h2>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <article
              v-for="item in capabilities"
              :key="item.title"
              class="bento-card p-5 flex flex-col justify-between gap-4"
            >
              <div
                class="w-9 h-9 rounded-xl bg-[var(--bg-elevated)] border border-hairline text-[var(--text-primary)] flex items-center justify-center"
              >
                <component :is="item.icon" class="w-[18px] h-[18px]" />
              </div>

              <div>
                <h3
                  class="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]"
                >
                  {{ item.title }}
                </h3>
                <p
                  class="mt-1.5 text-[13px] text-[var(--text-secondary)] leading-relaxed"
                >
                  {{ item.description }}
                </p>
              </div>
            </article>
          </div>
        </div>
      </section>

      <!-- 4. Minimal Closing CTA -->
      <section class="pb-12 sm:pb-16">
        <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div
            class="bento-card p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5"
          >
            <div class="space-y-1.5 max-w-xl">
              <p class="eyebrow text-mint-600 dark:text-mint-400">
                START IN SECONDS
              </p>
              <h2
                class="text-lg sm:text-xl font-semibold tracking-tight text-[var(--text-primary)]"
              >
                Keep your monthly cashflow clear from day one.
              </h2>
              <p class="text-sm text-[var(--text-secondary)]">
                Default categories are ready automatically. Just pick your
                currency and log your first entry.
              </p>
            </div>

            <div class="flex flex-wrap items-center gap-3 flex-shrink-0">
              <NuxtLink
                v-if="isSignedIn"
                to="/overview"
                class="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-sm tracking-tight whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
              >
                <span>Open Overview</span>
                <ArrowRightIcon class="w-4 h-4 stroke-[2.25]" />
              </NuxtLink>

              <template v-else>
                <NuxtLink
                  to="/auth/register"
                  class="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-sm tracking-tight whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
                >
                  <span>Create free account</span>
                  <ArrowRightIcon class="w-4 h-4 stroke-[2.25]" />
                </NuxtLink>

                <NuxtLink
                  to="/auth/login"
                  class="inline-flex items-center h-10 px-4 rounded-full border border-hairline hover:border-hairline-hover bg-[var(--bg-canvas)] text-sm font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
                >
                  Sign in
                </NuxtLink>
              </template>
            </div>
          </div>
        </div>
      </section>
    </main>

    <!-- Minimal Footer -->
    <footer class="border-t border-hairline">
      <div
        class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5"
      >
        <div class="inline-flex items-center gap-4">
          <div class="inline-flex items-center gap-2">
            <img
              src="/prospera-icon.png"
              alt="Prospera"
              class="w-5 h-5 rounded-md"
            />
            <span
              class="text-xs font-semibold tracking-tight text-[var(--text-primary)]"
            >
              Prospera
            </span>
          </div>

          <NuxtLink
            to="/roadmap"
            class="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 rounded"
          >
            Roadmap
          </NuxtLink>
        </div>

        <p class="text-xs text-[var(--text-muted)]">
          Built for calm, continuous money tracking.
        </p>
      </div>
    </footer>
  </div>
</template>
