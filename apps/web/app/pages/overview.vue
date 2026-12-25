<script setup lang="ts">
import {
  ArrowDownRightIcon,
  ArrowPathIcon,
  ArrowRightIcon,
  ArrowTrendingUpIcon,
  ArrowUpRightIcon,
  BanknotesIcon,
  ChartBarIcon,
  ChartPieIcon,
  ChevronRightIcon,
  PlusIcon,
  ScaleIcon,
} from '@heroicons/vue/24/outline';
import type { CashflowChartType } from '~/components/charts/CashflowTrendChart.vue';
import type { CategoryBudgetSummary, Transaction } from '~/types';
import {
  formatCategoryLabel,
  formatCurrency,
  formatShortDate,
  getLocalTodayString,
} from '~/utils/format';

definePageMeta({
  middleware: 'auth',
});

useHead({
  title: 'Overview',
});

const monthStore = useMonthStore();
const transactionStore = useTransactionStore();
const drawerStore = useTransactionDrawerStore();
const insightsStore = useCategoryInsightsStore();
const authStore = useAuthStore();

const initialFetchPending = ref(true);

const CHART_TYPE_STORAGE_KEY = 'prospera.overview.cashflowChartType';
const cashflowChartType = ref<CashflowChartType>('pie');

const chartViewOptions: Array<{ value: CashflowChartType; label: string }> = [
  { value: 'pie', label: 'Pie' },
  { value: 'bar', label: 'Bar' },
  { value: 'line', label: 'Line' },
];

function setCashflowChartType(type: CashflowChartType) {
  cashflowChartType.value = type;
  if (import.meta.client) {
    try {
      localStorage.setItem(CHART_TYPE_STORAGE_KEY, type);
    } catch {
      // Ignore storage errors (private mode / quota)
    }
  }
}

const currency = computed(() => authStore.currency || 'USD');
const summary = computed(() => {
  const s = transactionStore.summary;
  return s && s.month === monthStore.currentMonth ? s : null;
});

const showSkeleton = computed(
  () => (initialFetchPending.value || transactionStore.summaryLoading) && !summary.value,
);

const isRefreshing = computed(
  () => transactionStore.summaryLoading && Boolean(summary.value),
);

const isMonthEmpty = computed(() => {
  const s = summary.value;
  if (!s) return false;
  return s.income === 0 && s.expenses === 0 && s.recentTransactions.length === 0;
});

const errorMessage = computed(() => {
  const err = transactionStore.error;
  if (!err) return null;
  return Array.isArray(err.message) ? err.message[0] ?? 'Unable to load overview.' : err.message;
});

const LONG_MONTHS = [
  'JANUARY',
  'FEBRUARY',
  'MARCH',
  'APRIL',
  'MAY',
  'JUNE',
  'JULY',
  'AUGUST',
  'SEPTEMBER',
  'OCTOBER',
  'NOVEMBER',
  'DECEMBER',
] as const;

const heroEyebrow = computed(() => {
  const monthStr = summary.value?.month || monthStore.currentMonth;
  const [yearStr, monthPart] = monthStr.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthPart) - 1;
  const monthName = LONG_MONTHS[monthIndex] ?? monthStr.toUpperCase();
  const currentYear = new Date().getFullYear();
  if (Number.isFinite(year) && year !== currentYear) {
    return `${monthName} ${year} NET CASH FLOW`;
  }
  return `${monthName} NET CASH FLOW`;
});

const chartEyebrow = computed(() => {
  if (cashflowChartType.value !== 'pie') {
    return '6-MONTH CASHFLOW';
  }
  const monthStr = summary.value?.month || monthStore.currentMonth;
  const [, monthPart] = monthStr.split('-');
  const monthIndex = Number(monthPart) - 1;
  const monthName = LONG_MONTHS[monthIndex] ?? monthStr.toUpperCase();
  return `${monthName} CASHFLOW SPLIT`;
});

const emptyStateEyebrow = computed(() => {
  const [yearStr, monthPart] = monthStore.currentMonth.split('-');
  const monthIndex = Number(monthPart) - 1;
  const monthName = LONG_MONTHS[monthIndex] ?? monthStore.currentMonth.toUpperCase();
  return `${monthName} ${yearStr ?? ''}`.trim();
});

const budgetedCategories = computed<CategoryBudgetSummary[]>(() => {
  const list = summary.value?.categories ?? [];
  return list
    .filter((cat) => cat.monthlyLimit !== null && cat.monthlyLimit > 0)
    .slice(0, 5);
});

const totalBudgetedCount = computed(() => {
  const list = summary.value?.categories ?? [];
  return list.filter((cat) => cat.monthlyLimit !== null && cat.monthlyLimit > 0).length;
});

const spendingCategories = computed<
  Array<CategoryBudgetSummary & { sharePercent: number }>
>(() => {
  const s = summary.value;
  if (!s || s.expenses <= 0) return [];
  return [...s.categories]
    .filter((cat) => cat.spent > 0)
    .sort((a, b) => b.spent - a.spent)
    .slice(0, 6)
    .map((cat) => ({
      ...cat,
      sharePercent: (cat.spent / s.expenses) * 100,
    }));
});

function getBudgetBarClass(percentUsed: number | null): string {
  const pct = percentUsed ?? 0;
  if (pct > 100) return 'bg-coral-600 dark:bg-coral-400';
  if (pct >= 80) return 'bg-amber-500 dark:bg-amber-400';
  return 'bg-mint-600 dark:bg-mint-400';
}

function getSafeColor(hex: string): string {
  const cleaned = hex.trim();
  if (/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(cleaned)) {
    return cleaned;
  }
  return '#94A3B8';
}

function getDeltaPillClass(deltaPercent: number): string {
  if (deltaPercent > 0) {
    return 'bg-coral-500/10 text-coral-600 dark:text-coral-400 border-coral-500/20';
  }
  if (deltaPercent < 0) {
    return 'bg-mint-500/10 text-mint-600 dark:text-mint-400 border-mint-500/20';
  }
  return 'bg-[var(--bg-elevated)] text-[var(--text-muted)] border-hairline';
}

function formatCompactDelta(deltaPercent: number): string {
  const rounded = Math.round(deltaPercent);
  return `${rounded > 0 ? '+' : ''}${rounded}%`;
}

function formatActivityDate(dateStr: string): string {
  const todayStr = getLocalTodayString();
  if (dateStr === todayStr) return 'Today';

  const [y, m, d] = todayStr.split('-').map(Number);
  if (y && m && d) {
    const yesterday = new Date(Date.UTC(y, m - 1, d - 1));
    const yYear = yesterday.getUTCFullYear();
    const yMonth = String(yesterday.getUTCMonth() + 1).padStart(2, '0');
    const yDay = String(yesterday.getUTCDate()).padStart(2, '0');
    if (dateStr === `${yYear}-${yMonth}-${yDay}`) {
      return 'Yesterday';
    }
  }

  return formatShortDate(dateStr);
}

function formatSignedAmount(tx: Transaction): string {
  return tx.type === 'INCOME'
    ? formatCurrency(tx.amount, currency.value, { showSign: true })
    : formatCurrency(-tx.amount, currency.value);
}

async function loadSummary(month: string) {
  const result = await transactionStore.fetchSummary(month);
  if (!result.stale) {
    initialFetchPending.value = false;
  }
}

onMounted(() => {
  try {
    const saved = localStorage.getItem(CHART_TYPE_STORAGE_KEY);
    if (saved === 'bar' || saved === 'line' || saved === 'pie') {
      cashflowChartType.value = saved;
    }
  } catch {
    // Ignore storage errors
  }
  loadSummary(monthStore.currentMonth);
});

watch(
  () => monthStore.currentMonth,
  (month) => {
    loadSummary(month);
  },
);
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5">
    <!-- Error Alert -->
    <div v-if="errorMessage && !transactionStore.summaryLoading" class="space-y-3">
      <UiBaseAlert type="error" :message="errorMessage" />
      <div class="flex justify-end">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--bg-surface)] border border-hairline hover:border-hairline-hover text-[var(--text-primary)] transition-colors duration-150"
          @click="loadSummary(monthStore.currentMonth)"
        >
          <ArrowPathIcon class="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    </div>

    <!-- Skeleton Loading State -->
    <template v-if="showSkeleton">
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5 animate-pulse">
        <div class="lg:col-span-7 bento-card p-6 space-y-6">
          <div class="space-y-3">
            <div class="h-3 w-40 rounded bg-[var(--bg-elevated)]" />
            <div class="h-10 w-56 rounded-lg bg-[var(--bg-elevated)]" />
            <div class="flex gap-2">
              <div class="h-5 w-24 rounded-full bg-[var(--bg-elevated)]" />
              <div class="h-5 w-28 rounded-full bg-[var(--bg-elevated)]" />
            </div>
          </div>
          <div class="grid grid-cols-3 gap-3 pt-4 border-t border-hairline">
            <div v-for="i in 3" :key="i" class="space-y-2">
              <div class="h-3 w-16 rounded bg-[var(--bg-elevated)]" />
              <div class="h-6 w-24 rounded bg-[var(--bg-elevated)]" />
            </div>
          </div>
          <div class="h-[200px] w-full rounded-xl bg-[var(--bg-elevated)]" />
        </div>

        <div class="lg:col-span-5 bento-card p-6 space-y-5">
          <div class="flex items-center justify-between">
            <div class="h-3 w-32 rounded bg-[var(--bg-elevated)]" />
            <div class="h-3 w-16 rounded bg-[var(--bg-elevated)]" />
          </div>
          <div v-for="i in 5" :key="i" class="space-y-2">
            <div class="flex justify-between">
              <div class="h-4 w-28 rounded bg-[var(--bg-elevated)]" />
              <div class="h-4 w-24 rounded bg-[var(--bg-elevated)]" />
            </div>
            <div class="h-1.5 w-full rounded-full bg-[var(--bg-elevated)]" />
          </div>
        </div>
      </div>

      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5 animate-pulse">
        <div class="bento-card p-6 space-y-4">
          <div class="h-3 w-36 rounded bg-[var(--bg-elevated)]" />
          <div v-for="i in 4" :key="i" class="space-y-2">
            <div class="h-4 w-full rounded bg-[var(--bg-elevated)]" />
            <div class="h-1.5 w-4/5 rounded-full bg-[var(--bg-elevated)]" />
          </div>
        </div>
        <div class="bento-card p-6 space-y-4">
          <div class="h-3 w-32 rounded bg-[var(--bg-elevated)]" />
          <div v-for="i in 5" :key="i" class="flex items-center justify-between py-1.5">
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-[var(--bg-elevated)]" />
              <div class="space-y-1.5">
                <div class="h-4 w-32 rounded bg-[var(--bg-elevated)]" />
                <div class="h-3 w-24 rounded bg-[var(--bg-elevated)]" />
              </div>
            </div>
            <div class="h-4 w-16 rounded bg-[var(--bg-elevated)]" />
          </div>
        </div>
      </div>
    </template>

    <!-- Empty State for Month with Zero Transactions -->
    <section
      v-else-if="summary && isMonthEmpty"
      class="bento-card px-6 py-12 sm:px-10 sm:py-16 text-center transition-opacity duration-150"
      :class="isRefreshing ? 'opacity-60' : 'opacity-100'"
    >
      <div class="max-w-md mx-auto flex flex-col items-center">
        <div
          class="w-12 h-12 rounded-2xl bg-mint-500/10 border border-mint-500/20 text-mint-600 dark:text-mint-400 flex items-center justify-center mb-5"
        >
          <BanknotesIcon class="w-6 h-6" />
        </div>

        <p class="eyebrow mb-2">{{ emptyStateEyebrow }}</p>
        <h1 class="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
          No transactions in {{ monthStore.label }}
        </h1>
        <p class="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
          Log income or expenses as they happen, and your cashflow summary, category breakdown, and 6-month trend update automatically.
        </p>

        <div class="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            class="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-sm tracking-tight transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
            @click="drawerStore.openNew('EXPENSE')"
          >
            <PlusIcon class="w-4 h-4 stroke-[2.25]" />
            <span>Record your first transaction</span>
          </button>
        </div>
      </div>
    </section>

    <!-- Populated Bento Grid -->
    <div
      v-else-if="summary"
      class="space-y-5 transition-opacity duration-150"
      :class="isRefreshing ? 'opacity-70' : 'opacity-100'"
    >
      <!-- Top Row: Hero Cashflow (~60%) + Monthly Budgets (~40%) -->
      <div class="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <!-- Hero Cashflow Bento -->
        <section class="lg:col-span-7 bento-card p-5 sm:p-6 flex flex-col justify-between gap-6">
          <div class="space-y-5">
            <!-- Hero Header -->
            <div class="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p class="eyebrow">{{ heroEyebrow }}</p>
                <div class="mt-2 flex flex-wrap items-baseline gap-3">
                  <h1
                    :class="[
                      'text-3xl sm:text-[40px] leading-none font-semibold hero-figure',
                      summary.net < 0
                        ? 'text-coral-600 dark:text-coral-400'
                        : 'text-[var(--text-primary)]',
                    ]"
                  >
                    {{ formatCurrency(summary.net, currency, { showSign: true }) }}
                  </h1>
                </div>

                <!-- Savings Rate & MoM Delta Badges -->
                <div class="mt-3 flex flex-wrap items-center gap-2">
                  <span
                    v-if="summary.income > 0"
                    :class="[
                      'inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium tabular-nums border',
                      summary.savingsRate >= 0
                        ? 'bg-mint-500/10 text-mint-600 dark:text-mint-400 border-mint-500/20'
                        : 'bg-coral-500/10 text-coral-600 dark:text-coral-400 border-coral-500/20',
                    ]"
                  >
                    {{ summary.savingsRate.toFixed(1) }}% savings rate
                  </span>

                  <span
                    v-if="summary.netDeltaPercent !== null"
                    :class="[
                      'inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium tabular-nums border',
                      summary.netDeltaPercent >= 0
                        ? 'bg-mint-500/10 text-mint-600 dark:text-mint-400 border-mint-500/20'
                        : 'bg-coral-500/10 text-coral-600 dark:text-coral-400 border-coral-500/20',
                    ]"
                  >
                    <ArrowUpRightIcon
                      v-if="summary.netDeltaPercent >= 0"
                      class="w-3 h-3 stroke-[2.25]"
                    />
                    <ArrowDownRightIcon v-else class="w-3 h-3 stroke-[2.25]" />
                    <span>
                      {{ summary.netDeltaPercent > 0 ? '+' : '' }}{{ summary.netDeltaPercent.toFixed(1) }}% vs last mo
                    </span>
                  </span>
                </div>
              </div>
            </div>

            <!-- 3-KPI Strip -->
            <div
              class="grid grid-cols-3 gap-3 sm:gap-4 pt-4 border-t border-hairline"
            >
              <div class="min-w-0">
                <p class="text-xs text-[var(--text-muted)]">Income</p>
                <p
                  class="mt-1 text-base sm:text-lg font-semibold tabular-nums text-mint-600 dark:text-mint-400 truncate"
                >
                  {{ formatCurrency(summary.income, currency) }}
                </p>
              </div>

              <div class="min-w-0 pl-3 sm:pl-4 border-l border-hairline">
                <p class="text-xs text-[var(--text-muted)]">Expenses</p>
                <p
                  class="mt-1 text-base sm:text-lg font-semibold tabular-nums text-coral-600 dark:text-coral-400 truncate"
                >
                  {{ formatCurrency(summary.expenses, currency) }}
                </p>
              </div>

              <div class="min-w-0 pl-3 sm:pl-4 border-l border-hairline">
                <p class="text-xs text-[var(--text-muted)] truncate">Daily Avg Spend</p>
                <p
                  class="mt-1 text-base sm:text-lg font-semibold tabular-nums text-[var(--text-primary)] truncate"
                >
                  {{ formatCurrency(summary.dailyAvgSpend, currency) }}
                </p>
              </div>
            </div>
          </div>

          <!-- Cashflow Chart (Bar / Line / Pie) -->
          <div class="pt-4 border-t border-hairline space-y-3">
            <div class="flex flex-wrap items-center justify-between gap-2.5">
              <span class="eyebrow">{{ chartEyebrow }}</span>

              <div class="flex items-center gap-3">
                <div
                  v-if="cashflowChartType !== 'pie'"
                  class="hidden sm:flex items-center gap-3 text-[11px] text-[var(--text-secondary)]"
                >
                  <span class="inline-flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full bg-[#34D399]" />
                    <span>Income</span>
                  </span>
                  <span class="inline-flex items-center gap-1.5">
                    <span class="w-2 h-2 rounded-full bg-[#FB7185]" />
                    <span>Expenses</span>
                  </span>
                </div>

                <!-- Segmented Chart Switcher -->
                <div
                  role="group"
                  aria-label="Cashflow chart view"
                  class="inline-flex items-center p-0.5 rounded-lg bg-[var(--bg-elevated)] border border-hairline"
                >
                  <button
                    v-for="option in chartViewOptions"
                    :key="option.value"
                    type="button"
                    :aria-pressed="cashflowChartType === option.value"
                    :title="`${option.label} chart`"
                    :class="[
                      'inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                      cashflowChartType === option.value
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-sm'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                    ]"
                    @click="setCashflowChartType(option.value)"
                  >
                    <ChartBarIcon
                      v-if="option.value === 'bar'"
                      class="w-3.5 h-3.5 shrink-0"
                    />
                    <ArrowTrendingUpIcon
                      v-else-if="option.value === 'line'"
                      class="w-3.5 h-3.5 shrink-0"
                    />
                    <ChartPieIcon
                      v-else
                      class="w-3.5 h-3.5 shrink-0"
                    />
                    <span>{{ option.label }}</span>
                  </button>
                </div>
              </div>
            </div>

            <ClientOnly>
              <ChartsCashflowTrendChart
                :trend="summary.trend"
                :selected-month="summary.month"
                :currency="currency"
                :chart-type="cashflowChartType"
                :income="summary.income"
                :expenses="summary.expenses"
              />
              <template #fallback>
                <div
                  class="w-full h-[196px] sm:h-[216px] rounded-xl bg-[var(--bg-elevated)] animate-pulse"
                />
              </template>
            </ClientOnly>
          </div>
        </section>

        <!-- Monthly Budgets Bento -->
        <section class="lg:col-span-5 bento-card p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div class="space-y-4">
            <div class="flex items-center justify-between gap-2">
              <p class="eyebrow">MONTHLY BUDGETS</p>
              <NuxtLink
                to="/budgets"
                class="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
              >
                <span>Manage</span>
                <ArrowRightIcon class="w-3.5 h-3.5" />
              </NuxtLink>
            </div>

            <div v-if="budgetedCategories.length > 0" class="space-y-4">
              <div
                v-for="cat in budgetedCategories"
                :key="cat.categoryId"
                class="space-y-2"
              >
                <div class="flex items-center justify-between gap-3">
                  <div class="flex items-center gap-2.5 min-w-0">
                    <UiCategoryIcon :icon="cat.icon" :color="cat.color" size="sm" />
                    <span class="text-sm font-medium text-[var(--text-primary)] truncate">
                      {{ cat.name }}
                    </span>
                  </div>

                  <div class="text-xs sm:text-[13px] tabular-nums flex-shrink-0 text-right">
                    <span
                      :class="[
                        'font-medium',
                        (cat.percentUsed ?? 0) > 100
                          ? 'text-coral-600 dark:text-coral-400'
                          : 'text-[var(--text-primary)]',
                      ]"
                    >
                      {{ formatCurrency(cat.spent, currency) }}
                    </span>
                    <span class="text-[var(--text-muted)]">
                      / {{ formatCurrency(cat.monthlyLimit ?? 0, currency) }}
                    </span>
                  </div>
                </div>

                <div class="flex items-center gap-2.5">
                  <div
                    class="flex-1 h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden"
                  >
                    <div
                      :class="[
                        'h-full rounded-full transition-all duration-300',
                        getBudgetBarClass(cat.percentUsed),
                      ]"
                      :style="{
                        width: `${Math.min(Math.max(cat.percentUsed ?? 0, 0), 100)}%`,
                      }"
                    />
                  </div>
                  <span
                    :class="[
                      'text-[11px] tabular-nums font-medium w-9 text-right',
                      (cat.percentUsed ?? 0) > 100
                        ? 'text-coral-600 dark:text-coral-400'
                        : (cat.percentUsed ?? 0) >= 80
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[var(--text-muted)]',
                    ]"
                  >
                    {{ Math.round(cat.percentUsed ?? 0) }}%
                  </span>
                </div>
              </div>
            </div>

            <!-- Empty Budgets CTA -->
            <div
              v-else
              class="py-10 px-4 rounded-xl bg-[var(--bg-elevated)]/45 border border-hairline text-center flex flex-col items-center justify-center"
            >
              <div
                class="w-10 h-10 rounded-xl bg-mint-500/10 border border-mint-500/20 text-mint-600 dark:text-mint-400 flex items-center justify-center mb-3"
              >
                <ScaleIcon class="w-5 h-5" />
              </div>
              <p class="text-sm font-medium text-[var(--text-primary)]">
                No category limits set
              </p>
              <p class="mt-1 text-xs text-[var(--text-secondary)] max-w-[240px] leading-relaxed">
                Set monthly caps on your expense categories to track pacing at a glance.
              </p>
              <NuxtLink
                to="/budgets"
                class="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-mint-500/10 text-mint-600 dark:text-mint-400 border border-mint-500/20 hover:bg-mint-500/20 transition-colors duration-150"
              >
                <span>Set category limits</span>
                <ArrowRightIcon class="w-3.5 h-3.5" />
              </NuxtLink>
            </div>
          </div>

          <!-- Footer note if more than 5 budgeted categories -->
          <div
            v-if="totalBudgetedCount > 5"
            class="pt-3 border-t border-hairline flex items-center justify-between text-xs text-[var(--text-muted)]"
          >
            <span>Showing top 5 of {{ totalBudgetedCount }} budgets</span>
            <NuxtLink
              to="/budgets"
              class="font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
            >
              See all
            </NuxtLink>
          </div>
        </section>
      </div>

      <!-- Bottom Row: 2-Column Bento (Spending Breakdown + Latest Activity) -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <!-- Left: Spending Breakdown -->
        <section class="bento-card p-5 sm:p-6 flex flex-col gap-4">
          <div class="flex items-center justify-between gap-2">
            <p class="eyebrow">SPENDING BREAKDOWN</p>
            <span
              v-if="summary.expenses > 0"
              class="text-xs font-medium tabular-nums text-[var(--text-secondary)]"
            >
              {{ formatCurrency(summary.expenses, currency) }} total
            </span>
          </div>

          <div v-if="spendingCategories.length > 0" class="-mx-2.5 space-y-1">
            <button
              v-for="cat in spendingCategories"
              :key="cat.categoryId"
              type="button"
              class="group w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--bg-elevated)] transition-colors duration-150 space-y-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
              @click="insightsStore.open(cat.categoryId)"
            >
              <div class="flex items-center justify-between gap-2.5">
                <div class="flex items-center gap-2.5 min-w-0">
                  <UiCategoryIcon :icon="cat.icon" :color="cat.color" size="sm" />
                  <span class="text-sm font-medium text-[var(--text-primary)] truncate">
                    {{ cat.name }}
                  </span>
                  <span
                    v-if="cat.subcategoryCount > 0"
                    class="hidden sm:inline-flex items-center px-1.5 py-0.5 rounded-full text-[10.5px] font-medium bg-[var(--bg-canvas)] border border-hairline text-[var(--text-muted)] flex-shrink-0 tabular-nums"
                  >
                    {{ cat.subcategoryCount }}
                    {{ cat.subcategoryCount === 1 ? 'sub' : 'subs' }}
                  </span>
                </div>

                <div class="flex items-center gap-2 flex-shrink-0 tabular-nums">
                  <span
                    v-if="cat.deltaPercent !== null"
                    :class="[
                      'inline-flex items-center px-1.5 py-0.5 rounded-full text-[10.5px] font-medium border',
                      getDeltaPillClass(cat.deltaPercent),
                    ]"
                  >
                    {{ formatCompactDelta(cat.deltaPercent) }}
                  </span>
                  <span class="text-xs text-[var(--text-muted)]">
                    {{ cat.sharePercent.toFixed(1) }}%
                  </span>
                  <span class="text-sm font-medium text-[var(--text-primary)]">
                    {{ formatCurrency(cat.spent, currency) }}
                  </span>
                  <ChevronRightIcon
                    class="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] group-hover:translate-x-0.5 transition-all duration-150 flex-shrink-0"
                  />
                </div>
              </div>

              <div class="h-1.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                <div
                  class="h-full rounded-full transition-all duration-300"
                  :style="{
                    width: `${Math.min(Math.max(cat.sharePercent, 2), 100)}%`,
                    backgroundColor: getSafeColor(cat.color),
                  }"
                />
              </div>
            </button>
          </div>

          <div
            v-else
            class="flex-1 py-8 px-4 rounded-xl bg-[var(--bg-elevated)]/45 border border-hairline text-center flex flex-col items-center justify-center"
          >
            <ChartBarIcon class="w-6 h-6 text-[var(--text-muted)] mb-2" />
            <p class="text-sm font-medium text-[var(--text-primary)]">
              No expenses this month
            </p>
            <p class="mt-1 text-xs text-[var(--text-secondary)]">
              Expense category distribution will appear here once you log a spend.
            </p>
          </div>
        </section>

        <!-- Right: Latest Activity -->
        <section class="bento-card p-5 sm:p-6 flex flex-col gap-4">
          <div class="flex items-center justify-between gap-2">
            <p class="eyebrow">LATEST ACTIVITY</p>
            <NuxtLink
              to="/activity"
              class="inline-flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
            >
              <span>View all</span>
              <ArrowRightIcon class="w-3.5 h-3.5" />
            </NuxtLink>
          </div>

          <div v-if="summary.recentTransactions.length > 0" class="-mx-2 space-y-1">
            <button
              v-for="tx in summary.recentTransactions"
              :key="tx.id"
              type="button"
              class="w-full flex items-center justify-between gap-3 px-2.5 py-2.5 rounded-xl hover:bg-[var(--bg-elevated)] text-left transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
              @click="drawerStore.openEdit(tx)"
            >
              <div class="flex items-center gap-3 min-w-0">
                <UiCategoryIcon
                  :icon="tx.category?.icon"
                  :color="tx.category?.color"
                  size="md"
                />
                <div class="min-w-0">
                  <div class="flex items-center gap-1.5">
                    <p class="text-sm font-medium text-[var(--text-primary)] truncate">
                      {{ tx.name }}
                    </p>
                    <ArrowPathIcon
                      v-if="tx.recurringRuleId"
                      class="w-3.5 h-3.5 text-[var(--text-muted)] flex-shrink-0"
                      title="Recurring transaction"
                    />
                  </div>
                  <p class="text-xs text-[var(--text-muted)] truncate mt-0.5">
                    <span>{{ formatCategoryLabel(tx.category) }}</span>
                    <span class="mx-1.5">·</span>
                    <span class="tabular-nums">{{ formatActivityDate(tx.date) }}</span>
                  </p>
                </div>
              </div>

              <span
                :class="[
                  'text-sm font-semibold tabular-nums flex-shrink-0',
                  tx.type === 'INCOME'
                    ? 'text-mint-600 dark:text-mint-400'
                    : 'text-[var(--text-primary)]',
                ]"
              >
                {{ formatSignedAmount(tx) }}
              </span>
            </button>
          </div>

          <div
            v-else
            class="flex-1 py-8 px-4 rounded-xl bg-[var(--bg-elevated)]/45 border border-hairline text-center flex flex-col items-center justify-center"
          >
            <p class="text-sm font-medium text-[var(--text-primary)]">
              No recent activity
            </p>
            <button
              type="button"
              class="mt-3 inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-mint-500/10 text-mint-600 dark:text-mint-400 border border-mint-500/20 hover:bg-mint-500/20 transition-colors duration-150"
              @click="drawerStore.openNew('EXPENSE')"
            >
              <PlusIcon class="w-3.5 h-3.5" />
              <span>Add transaction</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  </div>
</template>
