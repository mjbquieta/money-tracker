<script setup lang="ts">
import {
  ArrowDownRightIcon,
  ArrowPathIcon,
  ArrowRightIcon,
  ArrowUpRightIcon,
  ChartBarIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline';
import type {
  CategoryInsights,
  CategoryInsightsBreakdownItem,
  Transaction,
} from '~/types';
import {
  formatCategoryLabel,
  formatCurrency,
  formatMonthLabel,
  formatShortDate,
} from '~/utils/format';

const insightsStore = useCategoryInsightsStore();
const transactionStore = useTransactionStore();
const monthStore = useMonthStore();
const drawerStore = useTransactionDrawerStore();
const authStore = useAuthStore();

const insights = ref<CategoryInsights | null>(null);
const loading = ref(false);
const errorMessage = ref<string | null>(null);
const selectedBreakdownId = ref<string | null>(null);

const currency = computed(() => authStore.currency || 'USD');

const activeMonth = computed(
  () => insights.value?.month || monthStore.currentMonth,
);

const monthDisplayLabel = computed(() => formatMonthLabel(activeMonth.value));

const showSkeleton = computed(() => {
  if (!loading.value) return false;
  if (!insights.value) return true;
  return (
    insights.value.month !== monthStore.currentMonth ||
    (insightsStore.categoryId !== null &&
      insights.value.category.id !== insightsStore.categoryId &&
      !insights.value.breakdown.some(
        (item) => item.categoryId === insightsStore.categoryId,
      ))
  );
});

const isRefreshing = computed(
  () => loading.value && Boolean(insights.value) && !showSkeleton.value,
);

const hasSubcategories = computed(() =>
  Boolean(insights.value?.breakdown.some((item) => !item.isDirectParent)),
);

const maxTrendSpent = computed(() => {
  const trend = insights.value?.trend ?? [];
  const max = trend.reduce((acc, point) => Math.max(acc, point.spent), 0);
  return max > 0 ? max : 1;
});

const selectedBreakdownItem = computed<CategoryInsightsBreakdownItem | null>(
  () => {
    if (!selectedBreakdownId.value || !insights.value) return null;
    return (
      insights.value.breakdown.find(
        (item) => item.categoryId === selectedBreakdownId.value,
      ) ?? null
    );
  },
);

const filteredTransactions = computed<Transaction[]>(() => {
  const list = insights.value?.transactions ?? [];
  if (!selectedBreakdownId.value) return list;
  return list.filter((tx) => tx.categoryId === selectedBreakdownId.value);
});

const activeFilterOrRootId = computed(() => {
  return (
    selectedBreakdownId.value ||
    insights.value?.category.id ||
    insightsStore.categoryId ||
    ''
  );
});

const activityLink = computed(() => {
  if (!activeFilterOrRootId.value) return '/activity';
  return `/activity?categoryId=${encodeURIComponent(activeFilterOrRootId.value)}`;
});

function parseHexRgb(hex: string): [number, number, number] {
  const cleaned = hex.trim().replace(/^#/, '');
  if (/^[0-9a-fA-F]{3}$/.test(cleaned)) {
    return [
      parseInt(cleaned[0]! + cleaned[0]!, 16),
      parseInt(cleaned[1]! + cleaned[1]!, 16),
      parseInt(cleaned[2]! + cleaned[2]!, 16),
    ];
  }
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return [
      parseInt(cleaned.slice(0, 2), 16),
      parseInt(cleaned.slice(2, 4), 16),
      parseInt(cleaned.slice(4, 6), 16),
    ];
  }
  return [148, 163, 184];
}

function getSafeColor(hex: string): string {
  const cleaned = hex.trim();
  if (/^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(cleaned)) {
    return cleaned;
  }
  return '#94A3B8';
}

function getTrendBarStyle(spent: number, isSelected: boolean) {
  const categoryColor = insights.value?.category.color || '#34D399';
  const [r, g, b] = parseHexRgb(categoryColor);
  const rawPct = spent > 0 ? (spent / maxTrendSpent.value) * 100 : 0;
  const heightPct = spent > 0 ? Math.min(Math.max(rawPct, 10), 100) : 4;

  return {
    height: `${heightPct}%`,
    backgroundColor: isSelected
      ? getSafeColor(categoryColor)
      : spent > 0
        ? `rgba(${r}, ${g}, ${b}, 0.3)`
        : 'var(--bg-elevated)',
  };
}

function formatCompactAmount(amount: number): string {
  if (amount <= 0) return '-';
  return formatCurrency(amount, currency.value, {
    compact: true,
    maximumFractionDigits: 1,
  });
}

function formatDeltaBadge(deltaPercent: number): string {
  const rounded = Math.round(deltaPercent);
  const sign = rounded > 0 ? '+' : '';
  return `${sign}${rounded}% vs prev`;
}

function getDeltaPillClass(deltaPercent: number): string {
  if (deltaPercent > 0) {
    return 'bg-coral-500/10 text-coral-600 dark:text-coral-400 border-coral-500/20';
  }
  if (deltaPercent < 0) {
    return 'bg-mint-500/10 text-mint-600 dark:text-mint-400 border-mint-500/20';
  }
  return 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-hairline';
}

function getBudgetBarClass(percentUsed: number | null): string {
  const pct = percentUsed ?? 0;
  if (pct > 100) return 'bg-coral-600 dark:bg-coral-400';
  if (pct >= 80) return 'bg-amber-500 dark:bg-amber-400';
  return 'bg-mint-600 dark:bg-mint-400';
}

function getBudgetPercentClass(percentUsed: number | null): string {
  const pct = percentUsed ?? 0;
  if (pct > 100) return 'text-coral-600 dark:text-coral-400';
  if (pct >= 80) return 'text-amber-600 dark:text-amber-400';
  return 'text-mint-600 dark:text-mint-400';
}

function getBreakdownLabel(item: CategoryInsightsBreakdownItem): string {
  if (item.isDirectParent) {
    return hasSubcategories.value ? 'General' : item.name;
  }
  return item.name;
}

function formatTxCount(count: number): string {
  return count === 1 ? '1 tx' : `${count} txs`;
}

function toggleBreakdownFilter(categoryId: string) {
  selectedBreakdownId.value =
    selectedBreakdownId.value === categoryId ? null : categoryId;
}

function formatSignedAmount(tx: Transaction): string {
  return tx.type === 'INCOME'
    ? formatCurrency(tx.amount, currency.value, { showSign: true })
    : formatCurrency(-tx.amount, currency.value);
}

function syncBodyScrollLock() {
  if (!import.meta.client) return;
  if (insightsStore.isOpen || drawerStore.isOpen) {
    document.body.style.overflow = 'hidden';
  } else {
    document.body.style.overflow = '';
  }
}

async function loadInsights(categoryId: string, month: string) {
  const isSameContext =
    insights.value !== null &&
    insights.value.month === month &&
    (insights.value.category.id === categoryId ||
      insights.value.breakdown.some((item) => item.categoryId === categoryId));

  if (!isSameContext) {
    insights.value = null;
  }

  loading.value = true;
  errorMessage.value = null;

  const { data, error, stale } = await transactionStore.fetchCategoryInsights(
    categoryId,
    month,
  );

  if (stale) return;

  loading.value = false;

  if (error) {
    errorMessage.value = Array.isArray(error.message)
      ? (error.message[0] ?? 'Unable to load category insights.')
      : error.message;
    return;
  }

  insights.value = data;

  if (
    selectedBreakdownId.value &&
    !data?.breakdown.some((item) => item.categoryId === selectedBreakdownId.value)
  ) {
    selectedBreakdownId.value = null;
  }
}

function handleClose() {
  insightsStore.close();
}

function handleKeydown(event: KeyboardEvent) {
  if (!insightsStore.isOpen) return;
  if (event.key === 'Escape') {
    if (drawerStore.isOpen) return;
    handleClose();
  }
}

watch(
  [() => insightsStore.categoryId, () => monthStore.currentMonth],
  () => {
    selectedBreakdownId.value = null;
  },
);

watch(
  [
    () => insightsStore.isOpen,
    () => insightsStore.categoryId,
    () => monthStore.currentMonth,
    () => transactionStore.mutationVersion,
  ],
  ([isOpen, categoryId, month]) => {
    syncBodyScrollLock();

    if (!isOpen) {
      errorMessage.value = null;
      selectedBreakdownId.value = null;
      return;
    }

    if (categoryId) {
      void loadInsights(categoryId, month);
    }
  },
  { immediate: true },
);

watch(
  () => drawerStore.isOpen,
  () => {
    syncBodyScrollLock();
  },
);

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  if (import.meta.client && !drawerStore.isOpen) {
    document.body.style.overflow = '';
  }
});
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition duration-200 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="insightsStore.isOpen"
        class="fixed inset-0 z-[45] flex items-end sm:items-stretch sm:justify-end bg-black/60 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        :aria-label="
          insights ? `${insights.category.name} insights` : 'Category insights'
        "
        @click.self="handleClose"
      >
        <Transition
          appear
          enter-active-class="transition duration-200 ease-out"
          enter-from-class="translate-y-full sm:translate-y-0 sm:translate-x-full"
          enter-to-class="translate-y-0 sm:translate-x-0"
          leave-active-class="transition duration-150 ease-in"
          leave-from-class="translate-y-0 sm:translate-x-0"
          leave-to-class="translate-y-full sm:translate-y-0 sm:translate-x-full"
        >
          <div
            v-if="insightsStore.isOpen"
            class="w-full sm:max-w-[460px] max-h-[92dvh] sm:max-h-full sm:h-full bg-[var(--bg-surface)] border-t sm:border-t-0 sm:border-l border-hairline rounded-t-2xl sm:rounded-none flex flex-col shadow-elevated overflow-hidden"
          >
            <!-- Mobile sheet handle -->
            <div class="sm:hidden flex justify-center pt-2.5 pb-1">
              <div class="w-10 h-1 rounded-full bg-[var(--border-hairline-hover)]" />
            </div>

            <!-- Drawer Header -->
            <div class="flex items-center justify-between gap-3 px-5 py-3.5 sm:py-4 border-b border-hairline">
              <div class="flex items-center gap-3 min-w-0">
                <UiCategoryIcon
                  v-if="insights && !showSkeleton"
                  :icon="insights.category.icon"
                  :color="insights.category.color"
                  size="md"
                />
                <div
                  v-else
                  class="w-9 h-9 rounded-xl bg-[var(--bg-elevated)] animate-pulse flex-shrink-0"
                />

                <div class="min-w-0">
                  <p class="eyebrow">{{ monthDisplayLabel }}</p>
                  <h2
                    v-if="insights && !showSkeleton"
                    class="text-[15px] font-semibold text-[var(--text-primary)] tracking-tight truncate mt-0.5"
                  >
                    {{ insights.category.name }}
                  </h2>
                  <div
                    v-else
                    class="h-4 w-28 rounded bg-[var(--bg-elevated)] animate-pulse mt-1"
                  />
                </div>
              </div>

              <button
                type="button"
                aria-label="Close category insights"
                class="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150 flex-shrink-0"
                @click="handleClose"
              >
                <XMarkIcon class="w-[18px] h-[18px]" />
              </button>
            </div>

            <!-- Scrollable Body -->
            <div class="flex-1 overflow-y-auto px-5 py-5 space-y-5">
              <!-- Error State -->
              <div v-if="errorMessage && !loading" class="space-y-3">
                <UiBaseAlert type="error" :message="errorMessage" />
                <div class="flex justify-end">
                  <button
                    type="button"
                    class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--bg-canvas)] border border-hairline hover:border-hairline-hover text-[var(--text-primary)] transition-colors duration-150"
                    @click="
                      insightsStore.categoryId &&
                        loadInsights(insightsStore.categoryId, monthStore.currentMonth)
                    "
                  >
                    <ArrowPathIcon class="w-3.5 h-3.5" />
                    <span>Retry</span>
                  </button>
                </div>
              </div>

              <!-- Skeleton State -->
              <div v-if="showSkeleton" class="space-y-5 animate-pulse">
                <div class="p-4 rounded-2xl bg-[var(--bg-canvas)] border border-hairline space-y-3">
                  <div class="h-3 w-24 rounded bg-[var(--bg-elevated)]" />
                  <div class="h-8 w-36 rounded bg-[var(--bg-elevated)]" />
                  <div class="h-2 w-full rounded-full bg-[var(--bg-elevated)]" />
                </div>

                <div class="p-4 rounded-2xl bg-[var(--bg-canvas)] border border-hairline space-y-3">
                  <div class="h-3 w-28 rounded bg-[var(--bg-elevated)]" />
                  <div class="grid grid-cols-6 gap-2 items-end h-28 pt-4">
                    <div
                      v-for="i in 6"
                      :key="i"
                      class="rounded-t-md bg-[var(--bg-elevated)]"
                      :style="{ height: `${30 + (i % 4) * 18}%` }"
                    />
                  </div>
                </div>

                <div class="space-y-3">
                  <div class="h-3 w-36 rounded bg-[var(--bg-elevated)]" />
                  <div v-for="i in 3" :key="i" class="space-y-2">
                    <div class="h-4 w-full rounded bg-[var(--bg-elevated)]" />
                    <div class="h-1.5 w-3/4 rounded-full bg-[var(--bg-elevated)]" />
                  </div>
                </div>
              </div>

              <!-- Populated Insights -->
              <div
                v-else-if="insights"
                class="space-y-5 transition-opacity duration-150"
                :class="isRefreshing ? 'opacity-70' : 'opacity-100'"
              >
                <!-- 1. Spend Summary + MoM Delta + Budget Cap -->
                <section class="p-4 rounded-2xl bg-[var(--bg-canvas)] border border-hairline space-y-3.5">
                  <div class="flex flex-wrap items-baseline justify-between gap-2">
                    <div>
                      <p class="eyebrow">
                        {{ insights.category.type === 'INCOME' ? 'TOTAL RECEIVED' : 'TOTAL SPENT' }}
                      </p>
                      <p class="mt-1 text-2xl sm:text-[28px] leading-none font-semibold hero-figure text-[var(--text-primary)]">
                        {{ formatCurrency(insights.totalSpent, currency) }}
                      </p>
                    </div>

                    <span
                      v-if="insights.deltaPercent !== null"
                      :class="[
                        'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium tabular-nums border',
                        getDeltaPillClass(insights.deltaPercent),
                      ]"
                    >
                      <ArrowUpRightIcon
                        v-if="insights.deltaPercent > 0"
                        class="w-3 h-3 stroke-[2.25]"
                      />
                      <ArrowDownRightIcon
                        v-else-if="insights.deltaPercent < 0"
                        class="w-3 h-3 stroke-[2.25]"
                      />
                      <span>{{ formatDeltaBadge(insights.deltaPercent) }}</span>
                    </span>
                  </div>

                  <!-- Budget Progress Bar (when capped) -->
                  <div
                    v-if="insights.monthlyLimit !== null"
                    class="pt-3 border-t border-hairline space-y-2"
                  >
                    <div class="flex items-center justify-between gap-2 text-xs tabular-nums">
                      <span class="text-[var(--text-secondary)]">
                        Monthly limit
                        <span class="font-medium text-[var(--text-primary)]">
                          {{ formatCurrency(insights.monthlyLimit, currency) }}
                        </span>
                      </span>
                      <span
                        :class="[
                          'font-semibold',
                          getBudgetPercentClass(insights.percentUsed),
                        ]"
                      >
                        {{ Math.round(insights.percentUsed ?? 0) }}%
                      </span>
                    </div>

                    <div class="h-2 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        :class="[
                          'h-full rounded-full transition-all duration-300',
                          getBudgetBarClass(insights.percentUsed),
                        ]"
                        :style="{
                          width: `${Math.min(Math.max(insights.percentUsed ?? 0, 0), 100)}%`,
                        }"
                      />
                    </div>

                    <p class="text-xs tabular-nums">
                      <span
                        v-if="(insights.remaining ?? 0) >= 0"
                        class="text-[var(--text-muted)]"
                      >
                        <span class="font-medium text-[var(--text-secondary)]">
                          {{ formatCurrency(insights.remaining ?? 0, currency) }}
                        </span>
                        remaining
                      </span>
                      <span
                        v-else
                        class="font-medium text-coral-600 dark:text-coral-400"
                      >
                        {{ formatCurrency(Math.abs(insights.remaining ?? 0), currency) }}
                        over limit
                      </span>
                    </p>
                  </div>
                </section>

                <!-- 2. 6-Month Trend Strip -->
                <section class="p-4 rounded-2xl bg-[var(--bg-canvas)] border border-hairline space-y-3">
                  <div class="flex items-center justify-between gap-2">
                    <p class="eyebrow">6-MONTH TREND</p>
                    <span class="text-[11px] text-[var(--text-muted)] tabular-nums">
                      {{ monthDisplayLabel }}
                    </span>
                  </div>

                  <div class="grid grid-cols-6 gap-2 pt-1">
                    <div
                      v-for="point in insights.trend"
                      :key="point.month"
                      class="flex flex-col items-center gap-1.5 min-w-0"
                      :title="`${formatMonthLabel(point.month)}: ${formatCurrency(point.spent, currency)}`"
                    >
                      <span
                        :class="[
                          'text-[10px] tabular-nums leading-none max-w-full truncate',
                          point.month === insights.month
                            ? 'font-semibold text-[var(--text-primary)]'
                            : 'text-[var(--text-muted)]',
                        ]"
                      >
                        {{ formatCompactAmount(point.spent) }}
                      </span>

                      <div class="w-full h-24 flex items-end justify-center px-1">
                        <div
                          class="w-full max-w-[30px] rounded-t-md transition-all duration-300"
                          :style="
                            getTrendBarStyle(
                              point.spent,
                              point.month === insights.month,
                            )
                          "
                        />
                      </div>

                      <span
                        :class="[
                          'text-[11px] leading-none truncate',
                          point.month === insights.month
                            ? 'font-semibold text-[var(--text-primary)]'
                            : 'text-[var(--text-muted)]',
                        ]"
                      >
                        {{ point.label }}
                      </span>
                    </div>
                  </div>
                </section>

                <!-- 3. Subcategory Breakdown -->
                <section class="space-y-2.5">
                  <div class="flex items-center justify-between gap-2">
                    <p class="eyebrow">SUBCATEGORY BREAKDOWN</p>
                    <span
                      v-if="insights.breakdown.length > 0"
                      class="text-[11px] text-[var(--text-muted)]"
                    >
                      Click to filter
                    </span>
                  </div>

                  <div
                    v-if="insights.breakdown.length > 0"
                    class="space-y-1.5"
                  >
                    <button
                      v-for="item in insights.breakdown"
                      :key="item.categoryId"
                      type="button"
                      :aria-pressed="selectedBreakdownId === item.categoryId"
                      :class="[
                        'w-full text-left p-2.5 rounded-xl border transition-colors duration-150 space-y-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                        selectedBreakdownId === item.categoryId
                          ? 'bg-mint-500/10 border-mint-500/35'
                          : 'bg-[var(--bg-canvas)] border-hairline hover:border-hairline-hover hover:bg-[var(--bg-elevated)]',
                      ]"
                      @click="toggleBreakdownFilter(item.categoryId)"
                    >
                      <div class="flex items-center justify-between gap-2.5">
                        <div class="flex items-center gap-2.5 min-w-0">
                          <UiCategoryIcon
                            :icon="item.icon"
                            :color="item.color"
                            size="sm"
                          />
                          <div class="min-w-0">
                            <p class="text-sm font-medium text-[var(--text-primary)] truncate">
                              {{ getBreakdownLabel(item) }}
                            </p>
                          </div>
                          <span class="text-[11px] tabular-nums text-[var(--text-muted)] flex-shrink-0">
                            {{ formatTxCount(item.transactionCount) }}
                          </span>
                        </div>

                        <div class="flex items-center gap-2 flex-shrink-0 tabular-nums">
                          <span class="text-xs text-[var(--text-muted)]">
                            {{ Math.round(item.sharePercent) }}%
                          </span>
                          <span class="text-sm font-semibold text-[var(--text-primary)]">
                            {{ formatCurrency(item.spent, currency) }}
                          </span>
                        </div>
                      </div>

                      <div class="h-1.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                        <div
                          class="h-full rounded-full transition-all duration-300"
                          :style="{
                            width:
                              item.spent > 0
                                ? `${Math.min(Math.max(item.sharePercent, 2), 100)}%`
                                : '0%',
                            backgroundColor: getSafeColor(item.color),
                          }"
                        />
                      </div>
                    </button>
                  </div>

                  <div
                    v-else
                    class="py-6 px-4 rounded-xl bg-[var(--bg-canvas)] border border-hairline text-center flex flex-col items-center"
                  >
                    <ChartBarIcon class="w-5 h-5 text-[var(--text-muted)] mb-1.5" />
                    <p class="text-xs text-[var(--text-secondary)]">
                      No spending breakdown for {{ monthDisplayLabel }}.
                    </p>
                  </div>
                </section>

                <!-- 4. Transactions This Month -->
                <section class="space-y-2.5">
                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="flex items-center gap-2">
                      <p class="eyebrow">TRANSACTIONS THIS MONTH</p>
                      <span class="text-[11px] tabular-nums text-[var(--text-muted)]">
                        {{ filteredTransactions.length }}
                      </span>
                    </div>

                    <button
                      v-if="selectedBreakdownItem"
                      type="button"
                      class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-medium bg-mint-500/10 text-mint-600 dark:text-mint-400 border border-mint-500/25 hover:bg-mint-500/20 transition-colors duration-150"
                      @click="selectedBreakdownId = null"
                    >
                      <span>Filtered by {{ getBreakdownLabel(selectedBreakdownItem) }}</span>
                      <span aria-hidden="true">·</span>
                      <span class="font-semibold">Clear</span>
                    </button>
                  </div>

                  <div
                    v-if="filteredTransactions.length > 0"
                    class="rounded-2xl bg-[var(--bg-canvas)] border border-hairline divide-y divide-[var(--border-hairline)] overflow-hidden"
                  >
                    <button
                      v-for="tx in filteredTransactions"
                      :key="tx.id"
                      type="button"
                      class="w-full flex items-center justify-between gap-3 px-3.5 py-3 hover:bg-[var(--bg-elevated)] text-left transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-mint-500/60"
                      @click="drawerStore.openEdit(tx)"
                    >
                      <div class="flex items-center gap-2.5 min-w-0">
                        <UiCategoryIcon
                          :icon="tx.category?.icon"
                          :color="tx.category?.color"
                          size="sm"
                        />
                        <div class="min-w-0">
                          <div class="flex items-center gap-1.5">
                            <p class="text-sm font-medium text-[var(--text-primary)] truncate">
                              {{ tx.name }}
                            </p>
                            <ArrowPathIcon
                              v-if="tx.recurringRuleId"
                              class="w-3 h-3 text-[var(--text-muted)] flex-shrink-0"
                              title="Recurring transaction"
                            />
                          </div>
                          <p class="text-xs text-[var(--text-muted)] truncate mt-0.5">
                            <span>{{ formatCategoryLabel(tx.category) }}</span>
                            <span class="mx-1.5">·</span>
                            <span class="tabular-nums">{{ formatShortDate(tx.date) }}</span>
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
                    class="py-6 px-4 rounded-xl bg-[var(--bg-canvas)] border border-hairline text-center space-y-2"
                  >
                    <p class="text-xs text-[var(--text-secondary)]">
                      {{
                        selectedBreakdownItem
                          ? `No transactions for ${getBreakdownLabel(selectedBreakdownItem)} in ${monthDisplayLabel}.`
                          : `No transactions in ${monthDisplayLabel}.`
                      }}
                    </p>
                    <button
                      v-if="selectedBreakdownItem"
                      type="button"
                      class="text-xs font-medium text-mint-600 dark:text-mint-400 hover:underline"
                      @click="selectedBreakdownId = null"
                    >
                      Show all transactions
                    </button>
                  </div>
                </section>
              </div>
            </div>

            <!-- Sticky Footer -->
            <div class="px-5 py-3.5 border-t border-hairline bg-[var(--bg-surface)]">
              <NuxtLink
                :to="activityLink"
                class="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)] border border-hairline hover:border-hairline-hover text-[var(--text-primary)] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
                @click="handleClose"
              >
                <span>View in Activity</span>
                <ArrowRightIcon class="w-3.5 h-3.5" />
              </NuxtLink>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>
