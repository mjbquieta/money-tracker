<script setup lang="ts">
import {
  ArrowPathIcon,
  CheckIcon,
  ChevronRightIcon,
  PencilSquareIcon,
  PlusIcon,
  ScaleIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline';
import type { CategoryBudgetSummary } from '~/types';
import { formatCurrency, SUPPORTED_CURRENCIES } from '~/utils/format';

definePageMeta({
  middleware: 'auth',
});

useHead({
  title: 'Budgets',
});

const monthStore = useMonthStore();
const categoryStore = useCategoryStore();
const transactionStore = useTransactionStore();
const insightsStore = useCategoryInsightsStore();
const authStore = useAuthStore();

const initialFetchPending = ref(true);
const actionError = ref<string | string[] | null>(null);

// Inline edit state for budgeted category cards
const editingCategoryId = ref<string | null>(null);
const editLimitValue = ref('');
const editInputRef = ref<HTMLInputElement | null>(null);

// Inline "+ Set limit" state for unbudgeted category rows
const settingCategoryId = ref<string | null>(null);
const setLimitValue = ref('');
const setInputRef = ref<HTMLInputElement | null>(null);

const savingCategoryId = ref<string | null>(null);

const currency = computed(() => authStore.currency || 'USD');

const currencySymbol = computed(() => {
  const code = currency.value;
  const found = SUPPORTED_CURRENCIES.find((c) => c.code === code);
  if (found) return found.symbol;
  try {
    const parts = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: code,
    }).formatToParts(0);
    return parts.find((p) => p.type === 'currency')?.value ?? '$';
  } catch {
    return '$';
  }
});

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

const loadError = computed(() => {
  const err = transactionStore.error;
  if (!err) return null;
  return Array.isArray(err.message)
    ? err.message[0] ?? 'Unable to load monthly budgets.'
    : err.message;
});

const budgetedCategories = computed<CategoryBudgetSummary[]>(() => {
  const list = summary.value?.categories ?? [];
  return list.filter((cat) => cat.monthlyLimit !== null && cat.monthlyLimit > 0);
});

const unbudgetedCategories = computed<CategoryBudgetSummary[]>(() => {
  const list = summary.value?.categories ?? [];
  return list.filter((cat) => cat.monthlyLimit === null);
});

const totalBudgeted = computed(() => {
  return budgetedCategories.value.reduce(
    (sum, cat) => sum + (cat.monthlyLimit ?? 0),
    0,
  );
});

const totalSpentInBudgeted = computed(() => {
  return budgetedCategories.value.reduce((sum, cat) => sum + cat.spent, 0);
});

const totalRemaining = computed(() => totalBudgeted.value - totalSpentInBudgeted.value);

const totalPercentUsed = computed(() => {
  if (totalBudgeted.value <= 0) return 0;
  return (totalSpentInBudgeted.value / totalBudgeted.value) * 100;
});

const daysElapsed = computed(() => summary.value?.daysElapsed ?? 0);
const daysInMonth = computed(() => summary.value?.daysInMonth ?? 30);

const monthElapsedPercent = computed(() => {
  if (daysInMonth.value <= 0) return 0;
  return Math.min(Math.max((daysElapsed.value / daysInMonth.value) * 100, 0), 100);
});

const pacingStatus = computed(() => {
  if (budgetedCategories.value.length === 0 || totalBudgeted.value <= 0) {
    return {
      label: 'No caps active',
      badgeClass:
        'bg-[var(--bg-elevated)] text-[var(--text-muted)] border-hairline',
      hint: 'Add a monthly cap below to compare spending against the month timeline.',
    };
  }

  if (totalPercentUsed.value > 100) {
    return {
      label: 'Over budget',
      badgeClass:
        'bg-coral-500/10 text-coral-600 dark:text-coral-400 border-coral-500/20',
      hint: `${totalPercentUsed.value.toFixed(0)}% spent vs ${monthElapsedPercent.value.toFixed(0)}% of month elapsed`,
    };
  }

  if (daysElapsed.value === 0) {
    return {
      label: 'Month ahead',
      badgeClass:
        'bg-[var(--bg-elevated)] text-[var(--text-secondary)] border-hairline',
      hint: `${totalPercentUsed.value.toFixed(0)}% spent · month has not started yet`,
    };
  }

  if (totalPercentUsed.value > monthElapsedPercent.value + 5) {
    return {
      label: 'Ahead of pace',
      badgeClass:
        'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20',
      hint: `${totalPercentUsed.value.toFixed(0)}% spent vs ${monthElapsedPercent.value.toFixed(0)}% of month elapsed`,
    };
  }

  return {
    label: 'On pace',
    badgeClass:
      'bg-mint-500/10 text-mint-600 dark:text-mint-400 border-mint-500/20',
    hint: `${totalPercentUsed.value.toFixed(0)}% spent vs ${monthElapsedPercent.value.toFixed(0)}% of month elapsed`,
  };
});

function getProgressBarColor(percentUsed: number | null): string {
  const pct = percentUsed ?? 0;
  if (pct > 100) return 'bg-coral-600 dark:bg-coral-400';
  if (pct >= 80) return 'bg-amber-500 dark:bg-amber-400';
  return 'bg-mint-600 dark:bg-mint-400';
}

function getPercentTextColor(percentUsed: number | null): string {
  const pct = percentUsed ?? 0;
  if (pct > 100) return 'text-coral-600 dark:text-coral-400';
  if (pct >= 80) return 'text-amber-600 dark:text-amber-400';
  return 'text-mint-600 dark:text-mint-400';
}

function sanitizeDecimalInput(raw: string): string {
  let value = raw.replace(/[^0-9.]/g, '');
  const dotIdx = value.indexOf('.');
  if (dotIdx !== -1) {
    const intPart = value.slice(0, dotIdx);
    const decPart = value
      .slice(dotIdx + 1)
      .replace(/\./g, '')
      .slice(0, 2);
    value = `${intPart}.${decPart}`;
  }
  return value;
}

function handleEditInput(event: Event) {
  const input = event.target as HTMLInputElement;
  const cleaned = sanitizeDecimalInput(input.value);
  editLimitValue.value = cleaned;
  input.value = cleaned;
}

function handleSetInput(event: Event) {
  const input = event.target as HTMLInputElement;
  const cleaned = sanitizeDecimalInput(input.value);
  setLimitValue.value = cleaned;
  input.value = cleaned;
}

function parsePositiveLimit(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100) / 100;
}

function openCategoryInsights(categoryId: string) {
  if (editingCategoryId.value === categoryId) return;
  insightsStore.open(categoryId);
}

function startEditing(cat: CategoryBudgetSummary) {
  actionError.value = null;
  settingCategoryId.value = null;
  editingCategoryId.value = cat.categoryId;
  editLimitValue.value =
    cat.monthlyLimit !== null ? String(cat.monthlyLimit) : '';
  nextTick(() => {
    const target = Array.isArray(editInputRef.value)
      ? editInputRef.value[0]
      : editInputRef.value;
    target?.focus();
    target?.select();
  });
}

function cancelEditing() {
  editingCategoryId.value = null;
  editLimitValue.value = '';
}

function startSettingLimit(cat: CategoryBudgetSummary) {
  actionError.value = null;
  editingCategoryId.value = null;
  settingCategoryId.value = cat.categoryId;
  setLimitValue.value = cat.spent > 0 ? String(Math.ceil(cat.spent)) : '';
  nextTick(() => {
    const target = Array.isArray(setInputRef.value)
      ? setInputRef.value[0]
      : setInputRef.value;
    target?.focus();
    target?.select();
  });
}

function cancelSettingLimit() {
  settingCategoryId.value = null;
  setLimitValue.value = '';
}

async function saveEditedLimit(categoryId: string) {
  if (savingCategoryId.value) return;
  const parsed = parsePositiveLimit(editLimitValue.value);
  if (parsed === null) {
    actionError.value = 'Monthly limit must be greater than 0.';
    return;
  }

  actionError.value = null;
  savingCategoryId.value = categoryId;
  const { error: apiError } = await categoryStore.updateCategory(categoryId, {
    monthlyLimit: parsed,
  });
  savingCategoryId.value = null;

  if (apiError) {
    actionError.value = apiError.message;
    return;
  }

  cancelEditing();
}

async function clearCategoryLimit(categoryId: string) {
  if (savingCategoryId.value) return;
  actionError.value = null;
  savingCategoryId.value = categoryId;
  const { error: apiError } = await categoryStore.updateCategory(categoryId, {
    monthlyLimit: null,
  });
  savingCategoryId.value = null;

  if (apiError) {
    actionError.value = apiError.message;
    return;
  }

  cancelEditing();
}

async function saveNewLimit(categoryId: string) {
  if (savingCategoryId.value) return;
  const parsed = parsePositiveLimit(setLimitValue.value);
  if (parsed === null) {
    actionError.value = 'Monthly limit must be greater than 0.';
    return;
  }

  actionError.value = null;
  savingCategoryId.value = categoryId;
  const { error: apiError } = await categoryStore.updateCategory(categoryId, {
    monthlyLimit: parsed,
  });
  savingCategoryId.value = null;

  if (apiError) {
    actionError.value = apiError.message;
    return;
  }

  cancelSettingLimit();
}

async function loadSummary(month: string) {
  actionError.value = null;
  const result = await transactionStore.fetchSummary(month);
  if (!result.stale) {
    initialFetchPending.value = false;
  }
}

onMounted(() => {
  loadSummary(monthStore.currentMonth);
});

watch(
  () => monthStore.currentMonth,
  (month) => {
    cancelEditing();
    cancelSettingLimit();
    loadSummary(month);
  },
);
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
    <!-- Page Header -->
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="eyebrow">MONTHLY CAPS</p>
        <h1 class="mt-1 text-2xl sm:text-[28px] font-semibold tracking-tight text-[var(--text-primary)]">
          Budgets
        </h1>
      </div>
      <p class="text-xs sm:text-sm text-[var(--text-secondary)]">
        Category limits apply automatically each month · Viewing
        <span class="font-medium text-[var(--text-primary)]">{{ monthStore.label }}</span>
      </p>
    </div>

    <!-- Error Alerts -->
    <div v-if="loadError && !transactionStore.summaryLoading" class="space-y-3">
      <UiBaseAlert type="error" :message="loadError" />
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

    <UiBaseAlert v-if="actionError" type="error" :message="actionError" />

    <!-- Skeleton Loading State -->
    <template v-if="showSkeleton">
      <div class="bento-card p-6 space-y-5 animate-pulse">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div v-for="i in 3" :key="i" class="space-y-2">
            <div class="h-3 w-24 rounded bg-[var(--bg-elevated)]" />
            <div class="h-7 w-32 rounded bg-[var(--bg-elevated)]" />
          </div>
        </div>
        <div class="pt-4 border-t border-hairline space-y-2.5">
          <div class="h-3 w-48 rounded bg-[var(--bg-elevated)]" />
          <div class="h-2 w-full rounded-full bg-[var(--bg-elevated)]" />
        </div>
      </div>

      <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 animate-pulse">
        <div v-for="i in 3" :key="i" class="bento-card p-5 space-y-4">
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-[var(--bg-elevated)]" />
            <div class="h-4 w-28 rounded bg-[var(--bg-elevated)]" />
          </div>
          <div class="h-5 w-36 rounded bg-[var(--bg-elevated)]" />
          <div class="h-2 w-full rounded-full bg-[var(--bg-elevated)]" />
        </div>
      </div>
    </template>

    <!-- Populated View -->
    <div
      v-else-if="summary"
      class="space-y-6 transition-opacity duration-150"
      :class="isRefreshing ? 'opacity-75' : 'opacity-100'"
    >
      <!-- Top Summary Bento -->
      <section class="bento-card p-5 sm:p-6 space-y-5">
        <div class="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div>
            <p class="eyebrow">TOTAL BUDGETED</p>
            <p class="mt-1.5 text-2xl sm:text-[28px] font-semibold hero-figure text-[var(--text-primary)]">
              {{ formatCurrency(totalBudgeted, currency) }}
            </p>
            <p class="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
              Across {{ budgetedCategories.length }}
              {{ budgetedCategories.length === 1 ? 'category' : 'categories' }}
            </p>
          </div>

          <div class="sm:pl-5 sm:border-l border-hairline">
            <p class="eyebrow">SPENT IN BUDGETS</p>
            <p
              class="mt-1.5 text-2xl sm:text-[28px] font-semibold hero-figure"
              :class="
                totalPercentUsed > 100
                  ? 'text-coral-600 dark:text-coral-400'
                  : 'text-[var(--text-primary)]'
              "
            >
              {{ formatCurrency(totalSpentInBudgeted, currency) }}
            </p>
            <p class="mt-1 text-xs text-[var(--text-muted)] tabular-nums">
              {{
                totalBudgeted > 0
                  ? `${totalPercentUsed.toFixed(1)}% of total cap`
                  : 'No active caps'
              }}
            </p>
          </div>

          <div class="sm:pl-5 sm:border-l border-hairline">
            <p class="eyebrow">
              {{ totalRemaining < 0 ? 'OVER BUDGET' : 'REMAINING' }}
            </p>
            <p
              class="mt-1.5 text-2xl sm:text-[28px] font-semibold hero-figure"
              :class="
                totalBudgeted === 0
                  ? 'text-[var(--text-muted)]'
                  : totalRemaining < 0
                    ? 'text-coral-600 dark:text-coral-400'
                    : 'text-mint-600 dark:text-mint-400'
              "
            >
              {{
                totalRemaining < 0
                  ? formatCurrency(Math.abs(totalRemaining), currency)
                  : formatCurrency(totalRemaining, currency)
              }}
            </p>
            <p class="mt-1 text-xs text-[var(--text-muted)]">
              {{
                totalBudgeted === 0
                  ? 'Set a limit below to track'
                  : totalRemaining < 0
                    ? 'Above combined monthly caps'
                    : 'Available across capped categories'
              }}
            </p>
          </div>
        </div>

        <!-- Month Pacing Indicator -->
        <div class="pt-4 border-t border-hairline space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex items-center gap-2.5">
              <span class="eyebrow">MONTH PACING</span>
              <span
                :class="[
                  'inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border',
                  pacingStatus.badgeClass,
                ]"
              >
                {{ pacingStatus.label }}
              </span>
            </div>

            <div class="flex flex-wrap items-center gap-3 text-xs tabular-nums text-[var(--text-secondary)]">
              <span>
                Day {{ daysElapsed }} of {{ daysInMonth }}
                <span class="text-[var(--text-muted)]">({{ Math.round(monthElapsedPercent) }}% elapsed)</span>
              </span>
              <span v-if="totalBudgeted > 0" class="text-[var(--text-muted)]">·</span>
              <span v-if="totalBudgeted > 0" :class="getPercentTextColor(totalPercentUsed)" class="font-medium">
                {{ Math.round(totalPercentUsed) }}% budget used
              </span>
            </div>
          </div>

          <!-- Dual Pacing Track with Month Elapsed Tick -->
          <div class="relative">
            <div class="h-2.5 w-full rounded-full bg-[var(--bg-elevated)] overflow-hidden">
              <div
                v-if="totalBudgeted > 0"
                :class="[
                  'h-full rounded-full transition-all duration-300',
                  getProgressBarColor(totalPercentUsed),
                ]"
                :style="{ width: `${Math.min(Math.max(totalPercentUsed, 0), 100)}%` }"
              />
            </div>

            <!-- Month elapsed marker line -->
            <div
              v-if="daysElapsed > 0 && daysElapsed < daysInMonth"
              class="absolute top-[-3px] bottom-[-3px] w-0.5 bg-[var(--text-primary)]/75 rounded-full pointer-events-none"
              :style="{ left: `${monthElapsedPercent}%` }"
              :title="`${Math.round(monthElapsedPercent)}% of month elapsed`"
            />
          </div>

          <p class="text-xs text-[var(--text-muted)]">
            {{ pacingStatus.hint }}
          </p>
        </div>
      </section>

      <!-- Budgeted Categories Grid -->
      <section class="space-y-3">
        <div class="flex items-center justify-between">
          <p class="eyebrow">CAPPED CATEGORIES</p>
          <span class="text-xs text-[var(--text-muted)] tabular-nums">
            {{ budgetedCategories.length }} active
          </span>
        </div>

        <div
          v-if="budgetedCategories.length > 0"
          class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
        >
          <article
            v-for="cat in budgetedCategories"
            :key="cat.categoryId"
            class="bento-card p-5 flex flex-col justify-between gap-4"
          >
            <!-- Card Header -->
            <div class="flex items-start justify-between gap-2">
              <button
                type="button"
                :disabled="editingCategoryId === cat.categoryId"
                :class="[
                  'group flex items-center gap-3 min-w-0 flex-1 text-left rounded-xl -m-1.5 p-1.5 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                  editingCategoryId === cat.categoryId
                    ? 'cursor-default'
                    : 'hover:bg-[var(--bg-elevated)]',
                ]"
                @click="openCategoryInsights(cat.categoryId)"
              >
                <UiCategoryIcon :icon="cat.icon" :color="cat.color" size="md" />
                <div class="min-w-0 flex-1">
                  <div class="flex items-center gap-2 min-w-0">
                    <h2 class="text-sm font-semibold text-[var(--text-primary)] truncate">
                      {{ cat.name }}
                    </h2>
                    <span
                      v-if="cat.subcategoryCount > 0"
                      class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10.5px] font-medium bg-[var(--bg-canvas)] border border-hairline text-[var(--text-muted)] flex-shrink-0 tabular-nums"
                    >
                      {{ cat.subcategoryCount }}
                      {{ cat.subcategoryCount === 1 ? 'subcategory' : 'subcategories' }}
                    </span>
                  </div>
                  <p class="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 text-xs tabular-nums text-[var(--text-muted)] mt-0.5">
                    <span
                      :class="
                        (cat.percentUsed ?? 0) > 100
                          ? 'text-coral-600 dark:text-coral-400 font-medium'
                          : 'text-[var(--text-secondary)] font-medium'
                      "
                    >
                      {{ formatCurrency(cat.spent, currency) }} spent
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Limit {{ formatCurrency(cat.monthlyLimit ?? 0, currency) }}</span>
                  </p>
                </div>
              </button>

              <button
                v-if="editingCategoryId !== cat.categoryId"
                type="button"
                :aria-label="`Edit ${cat.name} budget limit`"
                class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150 flex-shrink-0"
                @click.stop="startEditing(cat)"
              >
                <PencilSquareIcon class="w-4 h-4" />
              </button>
            </div>

            <!-- Inline Edit Form -->
            <form
              v-if="editingCategoryId === cat.categoryId"
              class="p-3 rounded-xl bg-[var(--bg-canvas)] border border-hairline space-y-2.5"
              @submit.prevent="saveEditedLimit(cat.categoryId)"
            >
              <label
                :for="`edit-limit-${cat.categoryId}`"
                class="block text-[10.5px] uppercase tracking-wider font-semibold text-[var(--text-muted)]"
              >
                Monthly Limit
              </label>

              <div class="flex items-center gap-2">
                <div class="relative flex-1">
                  <span
                    class="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-medium text-[var(--text-muted)] select-none"
                  >
                    {{ currencySymbol }}
                  </span>
                  <input
                    :id="`edit-limit-${cat.categoryId}`"
                    ref="editInputRef"
                    :value="editLimitValue"
                    type="text"
                    inputmode="decimal"
                    autocomplete="off"
                    placeholder="500"
                    class="w-full pl-9 pr-3 py-1.5 text-sm tabular-nums rounded-lg bg-[var(--bg-surface)] border border-hairline text-[var(--text-primary)] focus:outline-none focus:border-mint-500/60"
                    @input="handleEditInput"
                    @keydown.escape.prevent="cancelEditing"
                  />
                </div>

                <button
                  type="submit"
                  :disabled="savingCategoryId === cat.categoryId || parsePositiveLimit(editLimitValue) === null"
                  class="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150 disabled:opacity-45"
                >
                  <CheckIcon class="w-3.5 h-3.5 stroke-[2.25]" />
                  <span>Save</span>
                </button>
              </div>

              <div class="flex items-center justify-between pt-0.5">
                <button
                  type="button"
                  :disabled="savingCategoryId === cat.categoryId"
                  class="text-xs font-medium text-coral-600 dark:text-coral-400 hover:underline disabled:opacity-50"
                  @click="clearCategoryLimit(cat.categoryId)"
                >
                  Clear limit
                </button>
                <button
                  type="button"
                  :disabled="savingCategoryId === cat.categoryId"
                  class="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  @click="cancelEditing"
                >
                  Cancel
                </button>
              </div>
            </form>

            <!-- Progress & Remaining Footer -->
            <button
              v-else
              type="button"
              class="group w-full text-left space-y-2.5 rounded-xl -m-1.5 p-1.5 hover:bg-[var(--bg-elevated)] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
              @click="openCategoryInsights(cat.categoryId)"
            >
              <div class="flex items-center gap-2.5">
                <div class="flex-1 h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                  <div
                    :class="[
                      'h-full rounded-full transition-all duration-300',
                      getProgressBarColor(cat.percentUsed),
                    ]"
                    :style="{
                      width: `${Math.min(Math.max(cat.percentUsed ?? 0, 0), 100)}%`,
                    }"
                  />
                </div>
                <span
                  :class="[
                    'text-xs font-semibold tabular-nums w-10 text-right',
                    getPercentTextColor(cat.percentUsed),
                  ]"
                >
                  {{ Math.round(cat.percentUsed ?? 0) }}%
                </span>
              </div>

              <div class="flex items-center justify-between text-xs tabular-nums">
                <span
                  v-if="(cat.remaining ?? 0) >= 0"
                  class="text-[var(--text-secondary)]"
                >
                  <span class="font-medium text-[var(--text-primary)]">
                    {{ formatCurrency(cat.remaining ?? 0, currency) }}
                  </span>
                  left
                </span>
                <span
                  v-else
                  class="font-medium text-coral-600 dark:text-coral-400"
                >
                  {{ formatCurrency(Math.abs(cat.remaining ?? 0), currency) }} over
                </span>

                <div class="flex items-center gap-1.5">
                  <span
                    v-if="(cat.percentUsed ?? 0) >= 80 && (cat.percentUsed ?? 0) <= 100"
                    class="text-[11px] font-medium text-amber-600 dark:text-amber-400"
                  >
                    Near limit
                  </span>
                  <span
                    v-else-if="(cat.percentUsed ?? 0) > 100"
                    class="text-[11px] font-medium text-coral-600 dark:text-coral-400"
                  >
                    Exceeded
                  </span>
                  <ChevronRightIcon
                    class="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] group-hover:translate-x-0.5 transition-all duration-150"
                  />
                </div>
              </div>
            </button>
          </article>
        </div>

        <!-- Empty Budgeted State -->
        <div
          v-else
          class="bento-card px-6 py-10 text-center flex flex-col items-center"
        >
          <div
            class="w-11 h-11 rounded-2xl bg-mint-500/10 border border-mint-500/20 text-mint-600 dark:text-mint-400 flex items-center justify-center mb-3.5"
          >
            <ScaleIcon class="w-5 h-5" />
          </div>
          <h2 class="text-base font-semibold text-[var(--text-primary)]">
            No monthly budget caps yet
          </h2>
          <p class="mt-1.5 text-sm text-[var(--text-secondary)] max-w-md">
            Click <span class="font-medium text-[var(--text-primary)]">+ Set limit</span> on any expense category below to start tracking monthly caps.
          </p>
        </div>
      </section>

      <!-- Unbudgeted Categories Section -->
      <section v-if="unbudgetedCategories.length > 0" class="space-y-3">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <p class="eyebrow">UNBUDGETED CATEGORIES</p>
            <span class="text-xs text-[var(--text-muted)] tabular-nums">
              {{ unbudgetedCategories.length }}
            </span>
          </div>
          <p class="text-xs text-[var(--text-muted)]">
            Tracked in spending breakdowns without a monthly cap
          </p>
        </div>

        <div class="bento-card divide-y divide-[var(--border-hairline)] overflow-hidden">
          <div
            v-for="cat in unbudgetedCategories"
            :key="cat.categoryId"
            class="px-4 sm:px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 hover:bg-[var(--bg-elevated)] transition-colors duration-150"
          >
            <button
              type="button"
              class="group flex items-center gap-3 min-w-0 flex-1 text-left rounded-xl -m-1.5 p-1.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
              @click="insightsStore.open(cat.categoryId)"
            >
              <UiCategoryIcon :icon="cat.icon" :color="cat.color" size="sm" />
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2 min-w-0">
                  <p class="text-sm font-medium text-[var(--text-primary)] truncate">
                    {{ cat.name }}
                  </p>
                  <span
                    v-if="cat.subcategoryCount > 0"
                    class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[10.5px] font-medium bg-[var(--bg-canvas)] border border-hairline text-[var(--text-muted)] flex-shrink-0 tabular-nums"
                  >
                    {{ cat.subcategoryCount }}
                    {{ cat.subcategoryCount === 1 ? 'subcategory' : 'subcategories' }}
                  </span>
                </div>
                <p class="text-xs tabular-nums text-[var(--text-muted)]">
                  {{ formatCurrency(cat.spent, currency) }} spent in {{ monthStore.label }}
                </p>
              </div>
              <ChevronRightIcon
                class="w-3.5 h-3.5 text-[var(--text-muted)] group-hover:text-[var(--text-primary)] group-hover:translate-x-0.5 transition-all duration-150 flex-shrink-0"
              />
            </button>

            <!-- Inline "+ Set limit" form or trigger -->
            <form
              v-if="settingCategoryId === cat.categoryId"
              class="flex items-center gap-2 ml-auto"
              @submit.prevent="saveNewLimit(cat.categoryId)"
            >
              <div class="relative w-36 sm:w-40">
                <span
                  class="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[var(--text-muted)] select-none"
                >
                  {{ currencySymbol }}
                </span>
                <input
                  ref="setInputRef"
                  :value="setLimitValue"
                  type="text"
                  inputmode="decimal"
                  autocomplete="off"
                  placeholder="Limit"
                  aria-label="Monthly budget limit"
                  class="w-full pl-9 pr-2.5 py-1.5 text-sm tabular-nums rounded-lg bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] focus:outline-none focus:border-mint-500/60"
                  @input="handleSetInput"
                  @keydown.escape.prevent="cancelSettingLimit"
                />
              </div>

              <button
                type="submit"
                :disabled="savingCategoryId === cat.categoryId || parsePositiveLimit(setLimitValue) === null"
                class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150 disabled:opacity-45"
              >
                <CheckIcon class="w-3.5 h-3.5 stroke-[2.25]" />
                <span>Save</span>
              </button>

              <button
                type="button"
                aria-label="Cancel setting limit"
                class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150"
                @click="cancelSettingLimit"
              >
                <XMarkIcon class="w-4 h-4" />
              </button>
            </form>

            <button
              v-else
              type="button"
              class="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)] border border-hairline hover:border-hairline-hover text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
              @click.stop="startSettingLimit(cat)"
            >
              <PlusIcon class="w-3.5 h-3.5" />
              <span>Set limit</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  </div>
</template>
