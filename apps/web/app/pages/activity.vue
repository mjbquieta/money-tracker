<script setup lang="ts">
import {
  AdjustmentsHorizontalIcon,
  ArrowDownTrayIcon,
  ArrowPathIcon,
  ArrowUpTrayIcon,
  BanknotesIcon,
  MagnifyingGlassIcon,
  PlusIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline';
import type {
  Category,
  ExportTransactionsQuery,
  Transaction,
  TransactionType,
} from '~/types';
import {
  formatCategoryLabel,
  formatCurrency,
  formatDateGroupHeader,
  formatShortDate,
  getLocalTodayString,
} from '~/utils/format';

definePageMeta({
  middleware: 'auth',
});

useHead({
  title: 'Activity',
});

type TypeFilter = 'ALL' | TransactionType;
type DateScope = 'month' | 'all' | 'custom';

interface TransactionDateGroup {
  date: string;
  header: string;
  items: Transaction[];
}

interface CategorySelectOption {
  id: string;
  label: string;
}

const PAGE_LIMIT = 50;

const route = useRoute();
const router = useRouter();
const monthStore = useMonthStore();
const categoryStore = useCategoryStore();
const transactionStore = useTransactionStore();
const drawerStore = useTransactionDrawerStore();
const authStore = useAuthStore();

function readCategoryIdFromQuery(queryValue: unknown): string {
  if (typeof queryValue === 'string') return queryValue.trim();
  if (Array.isArray(queryValue) && typeof queryValue[0] === 'string') {
    return queryValue[0].trim();
  }
  return '';
}

const typeFilter = ref<TypeFilter>('ALL');
const selectedCategoryId = ref(readCategoryIdFromQuery(route.query.categoryId));
const dateScope = ref<DateScope>('month');
const customStartDate = ref('');
const customEndDate = ref('');
const searchInput = ref('');
const debouncedSearch = ref('');

const initialFetchPending = ref(true);
const loadingMore = ref(false);
const exporting = ref(false);
const exportError = ref<string | null>(null);
const showImportModal = ref(false);

let searchTimer: ReturnType<typeof setTimeout> | null = null;
let fetchSequence = 0;

const currency = computed(() => authStore.currency || 'USD');
const items = computed(() => transactionStore.items);
const totals = computed(() => transactionStore.totals);
const pagination = computed(() => transactionStore.pagination);

const showSkeleton = computed(
  () =>
    (initialFetchPending.value || transactionStore.loading) &&
    items.value.length === 0 &&
    !loadingMore.value,
);

const isRefreshing = computed(
  () => transactionStore.loading && items.value.length > 0 && !loadingMore.value,
);

const customRangeInvalid = computed(() => {
  if (dateScope.value !== 'custom') return false;
  if (!customStartDate.value || !customEndDate.value) return false;
  return customStartDate.value > customEndDate.value;
});

const hasActiveFilters = computed(() => {
  return (
    typeFilter.value !== 'ALL' ||
    selectedCategoryId.value !== '' ||
    debouncedSearch.value !== '' ||
    dateScope.value !== 'month'
  );
});

const scopeLabel = computed(() => {
  if (dateScope.value === 'month') {
    return monthStore.label;
  }
  if (dateScope.value === 'all') {
    return 'All time';
  }
  if (customStartDate.value && customEndDate.value) {
    return `${formatShortDate(customStartDate.value)} – ${formatShortDate(customEndDate.value)}`;
  }
  if (customStartDate.value) {
    return `From ${formatShortDate(customStartDate.value)}`;
  }
  if (customEndDate.value) {
    return `Through ${formatShortDate(customEndDate.value)}`;
  }
  return 'Custom range';
});

function buildHierarchicalCategoryOptions(
  parents: Category[],
): CategorySelectOption[] {
  const options: CategorySelectOption[] = [];
  for (const parent of parents) {
    options.push({
      id: parent.id,
      label: parent.name,
    });
    const children = categoryStore.getSubcategories(parent.id);
    for (const child of children) {
      options.push({
        id: child.id,
        label: `\u00A0\u00A0↳ ${child.name}`,
      });
    }
  }
  return options;
}

const expenseCategoryOptions = computed<CategorySelectOption[]>(() =>
  buildHierarchicalCategoryOptions(categoryStore.parentExpenseCategories),
);

const incomeCategoryOptions = computed<CategorySelectOption[]>(() =>
  buildHierarchicalCategoryOptions(categoryStore.parentIncomeCategories),
);

const filteredCategoryOptions = computed<CategorySelectOption[]>(() => {
  if (typeFilter.value === 'EXPENSE') {
    return expenseCategoryOptions.value;
  }
  if (typeFilter.value === 'INCOME') {
    return incomeCategoryOptions.value;
  }
  return [...expenseCategoryOptions.value, ...incomeCategoryOptions.value];
});

const apiErrorMessage = computed(() => {
  const err = transactionStore.error;
  if (!err) return null;
  return Array.isArray(err.message)
    ? (err.message[0] ?? 'Unable to load transactions.')
    : err.message;
});

const baseQuery = computed<ExportTransactionsQuery>(() => {
  const query: ExportTransactionsQuery = {};

  if (dateScope.value === 'month') {
    query.month = monthStore.currentMonth;
  } else if (dateScope.value === 'custom') {
    if (customStartDate.value) {
      query.startDate = customStartDate.value;
    }
    if (customEndDate.value) {
      query.endDate = customEndDate.value;
    }
  }

  if (typeFilter.value !== 'ALL') {
    query.type = typeFilter.value;
  }

  if (selectedCategoryId.value) {
    query.categoryId = selectedCategoryId.value;
  }

  if (debouncedSearch.value) {
    query.search = debouncedSearch.value;
  }

  return query;
});

const groupedTransactions = computed<TransactionDateGroup[]>(() => {
  const todayStr = getLocalTodayString();
  const groups: TransactionDateGroup[] = [];
  const groupMap = new Map<string, TransactionDateGroup>();

  for (const tx of items.value) {
    let group = groupMap.get(tx.date);
    if (!group) {
      group = {
        date: tx.date,
        header: formatDateGroupHeader(tx.date, todayStr),
        items: [],
      };
      groupMap.set(tx.date, group);
      groups.push(group);
    }
    group.items.push(tx);
  }

  return groups;
});

function getMonthBounds(monthStr: string): { start: string; end: string } {
  const [yearStr, monthPart] = monthStr.split('-');
  const year = Number(yearStr);
  const monthIndex = Number(monthPart) - 1;
  if (!Number.isFinite(year) || !Number.isFinite(monthIndex) || monthIndex < 0 || monthIndex > 11) {
    const today = getLocalTodayString();
    return { start: `${today.slice(0, 7)}-01`, end: today };
  }
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  const mm = String(monthIndex + 1).padStart(2, '0');
  return {
    start: `${year}-${mm}-01`,
    end: `${year}-${mm}-${String(lastDay).padStart(2, '0')}`,
  };
}

function setTypeFilter(nextType: TypeFilter) {
  typeFilter.value = nextType;
  if (selectedCategoryId.value && nextType !== 'ALL') {
    const currentCat = categoryStore.getCategoryById(selectedCategoryId.value);
    if (currentCat && currentCat.type !== nextType) {
      selectedCategoryId.value = '';
    }
  }
}

function setDateScope(nextScope: DateScope) {
  if (nextScope === 'custom' && (!customStartDate.value || !customEndDate.value)) {
    const bounds = getMonthBounds(monthStore.currentMonth);
    if (!customStartDate.value) customStartDate.value = bounds.start;
    if (!customEndDate.value) customEndDate.value = bounds.end;
  }
  dateScope.value = nextScope;
}

function clearSearch() {
  if (searchTimer) {
    clearTimeout(searchTimer);
    searchTimer = null;
  }
  searchInput.value = '';
  debouncedSearch.value = '';
}

function resetFilters() {
  if (searchTimer) {
    clearTimeout(searchTimer);
    searchTimer = null;
  }
  typeFilter.value = 'ALL';
  selectedCategoryId.value = '';
  dateScope.value = 'month';
  searchInput.value = '';
  debouncedSearch.value = '';
  exportError.value = null;

  if (route.query.categoryId !== undefined) {
    const nextQuery = { ...route.query };
    delete nextQuery.categoryId;
    void router.replace({ query: nextQuery });
  }
}

function formatSignedAmount(tx: Transaction): string {
  return tx.type === 'INCOME'
    ? formatCurrency(tx.amount, currency.value, { showSign: true })
    : formatCurrency(-tx.amount, currency.value);
}

async function loadTransactions() {
  if (customRangeInvalid.value) return;

  const seq = ++fetchSequence;
  loadingMore.value = false;
  await transactionStore.fetchTransactions(
    {
      ...baseQuery.value,
      page: 1,
      limit: PAGE_LIMIT,
    },
    false,
  );

  if (seq === fetchSequence) {
    initialFetchPending.value = false;
  }
}

async function handleLoadMore() {
  if (
    loadingMore.value ||
    transactionStore.loading ||
    !pagination.value.hasMore ||
    customRangeInvalid.value
  ) {
    return;
  }

  const seq = ++fetchSequence;
  loadingMore.value = true;
  await transactionStore.fetchTransactions(
    {
      ...baseQuery.value,
      page: pagination.value.page + 1,
      limit: pagination.value.limit || PAGE_LIMIT,
    },
    true,
  );
  if (seq === fetchSequence) {
    loadingMore.value = false;
  }
}

async function handleExportCsv() {
  if (exporting.value || customRangeInvalid.value) return;

  exportError.value = null;
  exporting.value = true;
  try {
    await transactionStore.exportCsv(baseQuery.value);
  } catch (err) {
    exportError.value =
      err instanceof Error ? err.message : 'Unable to export transactions as CSV.';
  } finally {
    exporting.value = false;
  }
}

watch(searchInput, (value) => {
  if (searchTimer) {
    clearTimeout(searchTimer);
  }
  const trimmed = value.trim();
  if (trimmed === debouncedSearch.value) {
    return;
  }
  searchTimer = setTimeout(() => {
    debouncedSearch.value = trimmed;
    searchTimer = null;
  }, 300);
});

watch(
  () => route.query.categoryId,
  (nextQueryValue) => {
    const nextId = readCategoryIdFromQuery(nextQueryValue);
    if (nextId !== selectedCategoryId.value) {
      selectedCategoryId.value = nextId;
    }
    if (nextId && typeFilter.value !== 'ALL') {
      const cat = categoryStore.getCategoryById(nextId);
      if (cat && cat.type !== typeFilter.value) {
        typeFilter.value = 'ALL';
      }
    }
  },
);

watch(selectedCategoryId, (nextId) => {
  if (route.query.categoryId === undefined) return;
  const currentQueryId = readCategoryIdFromQuery(route.query.categoryId);
  if (currentQueryId === nextId) return;

  const nextQuery = { ...route.query };
  if (nextId) {
    nextQuery.categoryId = nextId;
  } else {
    delete nextQuery.categoryId;
  }
  void router.replace({ query: nextQuery });
});

watch(baseQuery, () => {
  loadTransactions();
});

onMounted(() => {
  if (categoryStore.categories.length === 0) {
    categoryStore.fetchCategories();
  }
  loadTransactions();
});

onUnmounted(() => {
  if (searchTimer) {
    clearTimeout(searchTimer);
  }
});
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-5">
    <!-- Page Header + CSV Actions -->
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="eyebrow">CONTINUOUS LEDGER</p>
        <h1 class="mt-1 text-2xl sm:text-[28px] font-semibold tracking-tight text-[var(--text-primary)]">
          Activity
        </h1>
      </div>

      <div class="flex items-center gap-2">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-hairline hover:border-hairline-hover text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
          @click="showImportModal = true"
        >
          <ArrowUpTrayIcon class="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          <span>Import CSV</span>
        </button>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-hairline hover:border-hairline-hover text-xs font-medium text-[var(--text-primary)] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 disabled:opacity-50 disabled:pointer-events-none"
          :disabled="exporting || customRangeInvalid"
          @click="handleExportCsv"
        >
          <span
            v-if="exporting"
            class="w-3.5 h-3.5 border-2 border-current/30 border-t-current rounded-full animate-spin"
          />
          <ArrowDownTrayIcon v-else class="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          <span>{{ exporting ? 'Exporting...' : 'Export CSV' }}</span>
        </button>
      </div>
    </div>

    <!-- Filter Toolbar Bento -->
    <section class="bento-card p-4 space-y-3.5">
      <div class="flex flex-col lg:flex-row lg:items-center gap-3">
        <!-- Search Input (300ms debounced) -->
        <div class="relative flex-1 min-w-0">
          <MagnifyingGlassIcon
            class="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
          />
          <input
            v-model="searchInput"
            type="search"
            placeholder="Search merchant, note, or category..."
            aria-label="Search transactions"
            class="w-full h-10 pl-9 pr-9 rounded-xl bg-[var(--bg-canvas)] border border-hairline focus:border-hairline-hover text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 transition-colors duration-150"
          />
          <button
            v-if="searchInput"
            type="button"
            aria-label="Clear search"
            class="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150"
            @click="clearSearch"
          >
            <XMarkIcon class="w-3.5 h-3.5" />
          </button>
        </div>

        <!-- Type Segmented Pills -->
        <div
          class="inline-flex items-center p-1 rounded-xl bg-[var(--bg-canvas)] border border-hairline self-start lg:self-auto"
          role="group"
          aria-label="Filter by transaction type"
        >
          <button
            type="button"
            :aria-pressed="typeFilter === 'ALL'"
            :class="[
              'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
              typeFilter === 'ALL'
                ? 'bg-[var(--bg-pill)] text-[var(--text-primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            ]"
            @click="setTypeFilter('ALL')"
          >
            All
          </button>
          <button
            type="button"
            :aria-pressed="typeFilter === 'EXPENSE'"
            :class="[
              'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-coral-500/60',
              typeFilter === 'EXPENSE'
                ? 'bg-coral-500/15 text-coral-600 dark:text-coral-400 font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            ]"
            @click="setTypeFilter('EXPENSE')"
          >
            Expenses
          </button>
          <button
            type="button"
            :aria-pressed="typeFilter === 'INCOME'"
            :class="[
              'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
              typeFilter === 'INCOME'
                ? 'bg-mint-500/15 text-mint-600 dark:text-mint-400 font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            ]"
            @click="setTypeFilter('INCOME')"
          >
            Income
          </button>
        </div>

        <!-- Category Select -->
        <div class="sm:w-52 flex-shrink-0">
          <select
            v-model="selectedCategoryId"
            aria-label="Filter by category"
            class="w-full h-10 px-3 rounded-xl bg-[var(--bg-canvas)] border border-hairline hover:border-hairline-hover focus:border-hairline-hover text-xs font-medium text-[var(--text-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 transition-colors duration-150"
          >
            <option value="">All categories</option>

            <template v-if="typeFilter === 'ALL'">
              <optgroup
                v-if="expenseCategoryOptions.length > 0"
                label="Expenses"
              >
                <option
                  v-for="opt in expenseCategoryOptions"
                  :key="opt.id"
                  :value="opt.id"
                >
                  {{ opt.label }}
                </option>
              </optgroup>
              <optgroup
                v-if="incomeCategoryOptions.length > 0"
                label="Income"
              >
                <option
                  v-for="opt in incomeCategoryOptions"
                  :key="opt.id"
                  :value="opt.id"
                >
                  {{ opt.label }}
                </option>
              </optgroup>
            </template>

            <template v-else>
              <option
                v-for="opt in filteredCategoryOptions"
                :key="opt.id"
                :value="opt.id"
              >
                {{ opt.label }}
              </option>
            </template>
          </select>
        </div>
      </div>

      <!-- Date Scope Row -->
      <div class="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-hairline">
        <div class="flex flex-wrap items-center gap-2.5">
          <div
            class="inline-flex items-center p-1 rounded-xl bg-[var(--bg-canvas)] border border-hairline"
            role="group"
            aria-label="Date scope"
          >
            <button
              type="button"
              :aria-pressed="dateScope === 'month'"
              :class="[
                'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                dateScope === 'month'
                  ? 'bg-[var(--bg-pill)] text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              ]"
              @click="setDateScope('month')"
            >
              Selected Month
            </button>
            <button
              type="button"
              :aria-pressed="dateScope === 'all'"
              :class="[
                'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                dateScope === 'all'
                  ? 'bg-[var(--bg-pill)] text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              ]"
              @click="setDateScope('all')"
            >
              All Time
            </button>
            <button
              type="button"
              :aria-pressed="dateScope === 'custom'"
              :class="[
                'px-3 py-1.5 rounded-lg text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                dateScope === 'custom'
                  ? 'bg-[var(--bg-pill)] text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              ]"
              @click="setDateScope('custom')"
            >
              Custom Range
            </button>
          </div>

          <!-- Custom Range Date Inputs -->
          <div
            v-if="dateScope === 'custom'"
            class="flex flex-wrap items-center gap-2"
          >
            <input
              v-model="customStartDate"
              type="date"
              aria-label="Start date"
              class="h-9 px-3 rounded-xl bg-[var(--bg-canvas)] border border-hairline focus:border-hairline-hover text-xs tabular-nums text-[var(--text-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 dark:[color-scheme:dark]"
            />
            <span class="text-xs text-[var(--text-muted)]">to</span>
            <input
              v-model="customEndDate"
              type="date"
              aria-label="End date"
              class="h-9 px-3 rounded-xl bg-[var(--bg-canvas)] border border-hairline focus:border-hairline-hover text-xs tabular-nums text-[var(--text-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 dark:[color-scheme:dark]"
            />
          </div>
        </div>

        <div class="flex items-center gap-3">
          <span class="text-xs text-[var(--text-muted)] tabular-nums">
            {{ scopeLabel }}
          </span>
          <button
            v-if="hasActiveFilters"
            type="button"
            class="text-xs font-medium text-mint-600 dark:text-mint-400 hover:underline focus:outline-none"
            @click="resetFilters"
          >
            Reset filters
          </button>
        </div>
      </div>

      <UiBaseAlert
        v-if="customRangeInvalid"
        type="warning"
        message="Start date must be on or before end date."
      />
    </section>

    <!-- Export / API Error Alerts -->
    <UiBaseAlert v-if="exportError" type="error" :message="exportError" />

    <div v-if="apiErrorMessage && !transactionStore.loading" class="space-y-3">
      <UiBaseAlert type="error" :message="apiErrorMessage" />
      <div v-if="items.length === 0" class="flex justify-end">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--bg-surface)] border border-hairline hover:border-hairline-hover text-[var(--text-primary)] transition-colors duration-150"
          @click="loadTransactions"
        >
          <ArrowPathIcon class="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    </div>

    <!-- Filtered Summary Strip -->
    <section
      class="bento-card px-4 py-3.5 sm:px-5 transition-opacity duration-150"
      :class="isRefreshing ? 'opacity-70' : 'opacity-100'"
    >
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div class="min-w-0">
          <p class="eyebrow">INCOME</p>
          <p class="mt-1 text-base sm:text-lg font-semibold tabular-nums text-mint-600 dark:text-mint-400 truncate">
            {{ formatCurrency(totals.income, currency) }}
          </p>
        </div>

        <div class="min-w-0 sm:pl-4 sm:border-l sm:border-hairline">
          <p class="eyebrow">EXPENSES</p>
          <p class="mt-1 text-base sm:text-lg font-semibold tabular-nums text-coral-600 dark:text-coral-400 truncate">
            {{ formatCurrency(totals.expenses, currency) }}
          </p>
        </div>

        <div class="min-w-0 pt-2 sm:pt-0 border-t sm:border-t-0 sm:pl-4 border-hairline sm:border-l">
          <p class="eyebrow">NET</p>
          <p
            :class="[
              'mt-1 text-base sm:text-lg font-semibold tabular-nums truncate',
              totals.net < 0
                ? 'text-coral-600 dark:text-coral-400'
                : totals.net > 0
                  ? 'text-mint-600 dark:text-mint-400'
                  : 'text-[var(--text-primary)]',
            ]"
          >
            {{ formatCurrency(totals.net, currency, { showSign: true }) }}
          </p>
        </div>

        <div class="min-w-0 pt-2 sm:pt-0 border-t sm:border-t-0 sm:pl-4 border-hairline sm:border-l">
          <p class="eyebrow">TRANSACTIONS</p>
          <p class="mt-1 text-base sm:text-lg font-semibold tabular-nums text-[var(--text-primary)]">
            {{ pagination.total }}
          </p>
        </div>
      </div>
    </section>

    <!-- Skeleton Loading State -->
    <div v-if="showSkeleton" class="space-y-4 animate-pulse">
      <div v-for="group in 2" :key="group" class="space-y-2">
        <div class="h-3 w-32 rounded bg-[var(--bg-elevated)]" />
        <div class="bento-card divide-y divide-[var(--border-hairline)]">
          <div
            v-for="row in 4"
            :key="row"
            class="flex items-center justify-between px-4 py-3.5"
          >
            <div class="flex items-center gap-3">
              <div class="w-9 h-9 rounded-xl bg-[var(--bg-elevated)]" />
              <div class="space-y-1.5">
                <div class="h-4 w-36 rounded bg-[var(--bg-elevated)]" />
                <div class="h-3 w-24 rounded bg-[var(--bg-elevated)]" />
              </div>
            </div>
            <div class="h-4 w-20 rounded bg-[var(--bg-elevated)]" />
          </div>
        </div>
      </div>
    </div>

    <!-- Date-Grouped Transaction Feed -->
    <div
      v-else-if="groupedTransactions.length > 0"
      class="space-y-5 transition-opacity duration-150"
      :class="isRefreshing ? 'opacity-70' : 'opacity-100'"
    >
      <section
        v-for="group in groupedTransactions"
        :key="group.date"
        class="space-y-2"
      >
        <!-- Sticky Date Eyebrow Header -->
        <div
          class="sticky top-14 md:top-[60px] z-20 -mx-1 px-1 py-1.5 bg-[var(--bg-canvas)]/95 backdrop-blur-sm flex items-center justify-between"
        >
          <span class="eyebrow">{{ group.header }}</span>
          <span class="text-[11px] tabular-nums text-[var(--text-muted)]">
            {{ group.items.length }} {{ group.items.length === 1 ? 'entry' : 'entries' }}
          </span>
        </div>

        <!-- Group Rows -->
        <div class="bento-card divide-y divide-[var(--border-hairline)] overflow-hidden">
          <button
            v-for="tx in group.items"
            :key="tx.id"
            type="button"
            class="w-full flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[var(--bg-elevated)]/70 text-left transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-mint-500/60"
            @click="drawerStore.openEdit(tx)"
          >
            <div class="flex items-center gap-3 min-w-0 flex-1">
              <UiCategoryIcon
                :icon="tx.category?.icon"
                :color="tx.category?.color"
                size="md"
              />

              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2 min-w-0">
                  <p class="text-sm font-medium text-[var(--text-primary)] truncate">
                    {{ tx.name }}
                  </p>
                  <span
                    v-if="tx.recurringRuleId"
                    class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-medium bg-[var(--bg-elevated)] border border-hairline text-[var(--text-secondary)] flex-shrink-0"
                  >
                    <ArrowPathIcon class="w-3 h-3 text-[var(--text-muted)]" />
                    <span>Recurring</span>
                  </span>
                </div>

                <div class="flex items-center gap-1.5 text-xs text-[var(--text-muted)] mt-0.5 min-w-0">
                  <span class="flex-shrink-0 text-[var(--text-secondary)]">
                    {{ formatCategoryLabel(tx.category) }}
                  </span>
                  <template v-if="tx.note">
                    <span class="flex-shrink-0">·</span>
                    <span class="truncate">{{ tx.note }}</span>
                  </template>
                </div>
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
      </section>

      <!-- Pagination / Load More -->
      <div
        v-if="pagination.hasMore"
        class="pt-2 flex flex-col items-center gap-2"
      >
        <p class="text-xs tabular-nums text-[var(--text-muted)]">
          Showing {{ items.length }} of {{ pagination.total }} transactions
        </p>
        <button
          type="button"
          class="inline-flex items-center justify-center gap-2 h-10 px-6 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-hairline hover:border-hairline-hover text-xs font-semibold text-[var(--text-primary)] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 disabled:opacity-50"
          :disabled="loadingMore"
          @click="handleLoadMore"
        >
          <span
            v-if="loadingMore"
            class="w-3.5 h-3.5 border-2 border-current/30 border-t-current rounded-full animate-spin"
          />
          <span>{{ loadingMore ? 'Loading...' : 'Load more' }}</span>
        </button>
      </div>
    </div>

    <!-- Empty State -->
    <section
      v-else-if="!transactionStore.loading && !apiErrorMessage"
      class="bento-card px-6 py-12 sm:px-10 sm:py-16 text-center"
    >
      <div class="max-w-md mx-auto flex flex-col items-center">
        <div
          class="w-12 h-12 rounded-2xl bg-[var(--bg-elevated)] border border-hairline text-[var(--text-secondary)] flex items-center justify-center mb-4"
        >
          <AdjustmentsHorizontalIcon v-if="hasActiveFilters" class="w-6 h-6" />
          <BanknotesIcon v-else class="w-6 h-6 text-mint-600 dark:text-mint-400" />
        </div>

        <h2 class="text-lg font-semibold tracking-tight text-[var(--text-primary)]">
          {{
            hasActiveFilters
              ? 'No matching transactions'
              : `No transactions in ${monthStore.label}`
          }}
        </h2>
        <p class="mt-1.5 text-sm text-[var(--text-secondary)] leading-relaxed">
          {{
            hasActiveFilters
              ? 'Try adjusting your search, category, type, or date range filters.'
              : 'Record a new entry or import a CSV statement to start building your ledger.'
          }}
        </p>

        <div class="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            v-if="hasActiveFilters"
            type="button"
            class="inline-flex items-center gap-1.5 h-10 px-4 rounded-full bg-[var(--bg-elevated)] hover:bg-[var(--bg-pill)] border border-hairline text-xs font-semibold text-[var(--text-primary)] transition-colors duration-150"
            @click="resetFilters"
          >
            <span>Reset filters</span>
          </button>

          <button
            type="button"
            class="inline-flex items-center gap-1.5 h-10 px-5 rounded-full bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-xs tracking-tight transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
            @click="drawerStore.openNew('EXPENSE')"
          >
            <PlusIcon class="w-4 h-4 stroke-[2.25]" />
            <span>New transaction</span>
          </button>
        </div>
      </div>
    </section>

    <!-- CSV Import Modal -->
    <TransactionCsvImportModal
      :show="showImportModal"
      @close="showImportModal = false"
    />
  </div>
</template>
