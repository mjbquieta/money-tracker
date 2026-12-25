<script setup lang="ts">
import {
  ArrowPathIcon,
  PlusIcon,
} from '@heroicons/vue/24/outline';
import type {
  RecurrenceFrequency,
  RecurringRule,
  TransactionType,
} from '~/types';
import {
  formatCategoryLabel,
  formatCurrency,
  formatShortDate,
} from '~/utils/format';

definePageMeta({
  middleware: 'auth',
});

useHead({
  title: 'Recurring',
});

type TypeFilter = 'ALL' | TransactionType;

const FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  DAILY: 'Daily',
  WEEKLY: 'Weekly',
  BIWEEKLY: 'Biweekly',
  MONTHLY: 'Monthly',
  YEARLY: 'Yearly',
};

const recurringStore = useRecurringStore();
const categoryStore = useCategoryStore();
const authStore = useAuthStore();

const initialFetchPending = ref(true);
const typeFilter = ref<TypeFilter>('ALL');
const togglingRuleId = ref<string | null>(null);
const actionError = ref<string | string[] | null>(null);

const drawerOpen = ref(false);
const editingRule = ref<RecurringRule | null>(null);

const currency = computed(() => authStore.currency || 'USD');
const rules = computed(() => recurringStore.rules);

const showSkeleton = computed(
  () => (initialFetchPending.value || recurringStore.loading) && rules.value.length === 0,
);

const loadError = computed(() => {
  const err = recurringStore.error;
  if (!err) return null;
  return Array.isArray(err.message)
    ? err.message[0] ?? 'Unable to load recurring rules.'
    : err.message;
});

const incomeRulesCount = computed(
  () => rules.value.filter((r) => r.type === 'INCOME').length,
);

const expenseRulesCount = computed(
  () => rules.value.filter((r) => r.type === 'EXPENSE').length,
);

const activeRulesCount = computed(
  () => rules.value.filter((r) => r.isActive).length,
);

const netBaseline = computed(
  () => recurringStore.monthlyIncomeTotal - recurringStore.monthlyExpenseTotal,
);

const filteredRules = computed(() => {
  if (typeFilter.value === 'ALL') return rules.value;
  return rules.value.filter((rule) => rule.type === typeFilter.value);
});

function getRuleCategory(rule: RecurringRule) {
  return rule.category ?? categoryStore.getCategoryById(rule.categoryId);
}

function getRuleCategoryLabel(rule: RecurringRule): string {
  if (rule.category) {
    return formatCategoryLabel(rule.category);
  }
  const cat = categoryStore.getCategoryById(rule.categoryId);
  if (!cat) return formatCategoryLabel(null);
  const parent = cat.parentId
    ? categoryStore.getCategoryById(cat.parentId)
    : null;
  return formatCategoryLabel({
    name: cat.name,
    parent: parent ? { id: parent.id, name: parent.name } : null,
  });
}

function formatRuleSchedule(rule: RecurringRule): string {
  const freq = FREQUENCY_LABELS[rule.frequency] ?? rule.frequency;
  if (!rule.isActive) {
    return `${freq} · Paused`;
  }
  return `${freq} · Next: ${formatShortDate(rule.nextRunDate)}`;
}

function formatSignedAmount(rule: RecurringRule): string {
  return rule.type === 'INCOME'
    ? formatCurrency(rule.amount, currency.value, { showSign: true })
    : formatCurrency(-rule.amount, currency.value);
}

function openCreateDrawer() {
  actionError.value = null;
  editingRule.value = null;
  drawerOpen.value = true;
}

function openEditDrawer(rule: RecurringRule) {
  actionError.value = null;
  editingRule.value = rule;
  drawerOpen.value = true;
}

function closeDrawer() {
  drawerOpen.value = false;
}

function handleDrawerAfterLeave() {
  if (!drawerOpen.value) {
    editingRule.value = null;
  }
}

async function toggleRuleActive(rule: RecurringRule) {
  if (togglingRuleId.value) return;

  actionError.value = null;
  togglingRuleId.value = rule.id;

  const { error: apiError } = await recurringStore.updateRule(rule.id, {
    isActive: !rule.isActive,
  });

  togglingRuleId.value = null;

  if (apiError) {
    actionError.value = apiError.message;
  }
}

async function loadData() {
  actionError.value = null;
  await Promise.all([
    recurringStore.fetchRules(),
    categoryStore.categories.length === 0
      ? categoryStore.fetchCategories()
      : Promise.resolve(),
  ]);
  initialFetchPending.value = false;
}

onMounted(() => {
  loadData();
});
</script>

<template>
  <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
    <!-- Page Header -->
    <div class="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p class="eyebrow">AUTOMATED CASHFLOW</p>
        <h1 class="mt-1 text-2xl sm:text-[28px] font-semibold tracking-tight text-[var(--text-primary)]">
          Recurring
        </h1>
      </div>
      <p class="text-xs sm:text-sm text-[var(--text-secondary)] tabular-nums">
        {{ activeRulesCount }} active
        {{ activeRulesCount === 1 ? 'rule' : 'rules' }} · auto-posted on due dates
      </p>
    </div>

    <!-- Error Alerts -->
    <div v-if="loadError && !recurringStore.loading" class="space-y-3">
      <UiBaseAlert type="error" :message="loadError" />
      <div v-if="rules.length === 0" class="flex justify-end">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--bg-surface)] border border-hairline hover:border-hairline-hover text-[var(--text-primary)] transition-colors duration-150"
          @click="loadData"
        >
          <ArrowPathIcon class="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      </div>
    </div>

    <UiBaseAlert v-if="actionError" type="error" :message="actionError" />

    <!-- Skeleton Loading State -->
    <template v-if="showSkeleton">
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4 animate-pulse">
        <div v-for="i in 3" :key="i" class="bento-card p-5 space-y-2">
          <div class="h-3 w-36 rounded bg-[var(--bg-elevated)]" />
          <div class="h-7 w-28 rounded bg-[var(--bg-elevated)]" />
        </div>
      </div>

      <div class="bento-card divide-y divide-[var(--border-hairline)] animate-pulse">
        <div
          v-for="i in 4"
          :key="i"
          class="px-5 py-4 flex items-center justify-between gap-4"
        >
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-xl bg-[var(--bg-elevated)]" />
            <div class="space-y-1.5">
              <div class="h-4 w-36 rounded bg-[var(--bg-elevated)]" />
              <div class="h-3 w-48 rounded bg-[var(--bg-elevated)]" />
            </div>
          </div>
          <div class="flex items-center gap-4">
            <div class="h-4 w-20 rounded bg-[var(--bg-elevated)]" />
            <div class="h-6 w-10 rounded-full bg-[var(--bg-elevated)]" />
          </div>
        </div>
      </div>
    </template>

    <!-- Main Content -->
    <template v-else>
      <!-- Top Baseline Strip -->
      <section class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="bento-card p-5">
          <p class="eyebrow">EST. MONTHLY RECURRING INCOME</p>
          <p class="mt-2 text-2xl sm:text-[26px] font-semibold hero-figure text-mint-600 dark:text-mint-400">
            {{ formatCurrency(recurringStore.monthlyIncomeTotal, currency) }}
          </p>
          <p class="mt-1 text-xs text-[var(--text-muted)]">
            Normalized monthly equivalent
          </p>
        </div>

        <div class="bento-card p-5">
          <p class="eyebrow">EST. MONTHLY RECURRING BILLS</p>
          <p class="mt-2 text-2xl sm:text-[26px] font-semibold hero-figure text-coral-600 dark:text-coral-400">
            {{ formatCurrency(recurringStore.monthlyExpenseTotal, currency) }}
          </p>
          <p class="mt-1 text-xs text-[var(--text-muted)]">
            Normalized monthly equivalent
          </p>
        </div>

        <div class="bento-card p-5">
          <p class="eyebrow">NET RECURRING BASELINE</p>
          <p
            class="mt-2 text-2xl sm:text-[26px] font-semibold hero-figure"
            :class="
              netBaseline > 0
                ? 'text-mint-600 dark:text-mint-400'
                : netBaseline < 0
                  ? 'text-coral-600 dark:text-coral-400'
                  : 'text-[var(--text-primary)]'
            "
          >
            {{ formatCurrency(netBaseline, currency, { showSign: true }) }}
          </p>
          <p class="mt-1 text-xs text-[var(--text-muted)]">
            Active recurring income minus bills
          </p>
        </div>
      </section>

      <!-- Filter Pills + "+ Add Rule" Button -->
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div
          class="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--bg-surface)] border border-hairline"
          role="tablist"
          aria-label="Filter recurring rules"
        >
          <button
            type="button"
            role="tab"
            :aria-selected="typeFilter === 'ALL'"
            :class="[
              'px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors duration-150 tabular-nums',
              typeFilter === 'ALL'
                ? 'bg-[var(--bg-pill)] text-[var(--text-primary)] font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            ]"
            @click="typeFilter = 'ALL'"
          >
            All ({{ rules.length }})
          </button>

          <button
            type="button"
            role="tab"
            :aria-selected="typeFilter === 'INCOME'"
            :class="[
              'px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors duration-150 tabular-nums',
              typeFilter === 'INCOME'
                ? 'bg-mint-500/15 text-mint-600 dark:text-mint-400 font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            ]"
            @click="typeFilter = 'INCOME'"
          >
            Income ({{ incomeRulesCount }})
          </button>

          <button
            type="button"
            role="tab"
            :aria-selected="typeFilter === 'EXPENSE'"
            :class="[
              'px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors duration-150 tabular-nums',
              typeFilter === 'EXPENSE'
                ? 'bg-coral-500/15 text-coral-600 dark:text-coral-400 font-semibold'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            ]"
            @click="typeFilter = 'EXPENSE'"
          >
            Expenses ({{ expenseRulesCount }})
          </button>
        </div>

        <button
          type="button"
          class="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-xs tracking-tight transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
          @click="openCreateDrawer"
        >
          <PlusIcon class="w-4 h-4 stroke-[2.25]" />
          <span>Add Rule</span>
        </button>
      </div>

      <!-- Empty State (no rules at all) -->
      <section
        v-if="rules.length === 0"
        class="bento-card px-6 py-12 sm:px-10 sm:py-16 text-center"
      >
        <div class="max-w-md mx-auto flex flex-col items-center">
          <div
            class="w-12 h-12 rounded-2xl bg-mint-500/10 border border-mint-500/20 text-mint-600 dark:text-mint-400 flex items-center justify-center mb-5"
          >
            <ArrowPathIcon class="w-6 h-6" />
          </div>

          <p class="eyebrow mb-2">RECURRING AUTOMATION</p>
          <h2 class="text-xl font-semibold tracking-tight text-[var(--text-primary)]">
            No recurring rules yet
          </h2>
          <p class="mt-2 text-sm text-[var(--text-secondary)] leading-relaxed">
            Automate paychecks, rent, and subscriptions. Due entries post to your ledger automatically with zero duplicate clicks.
          </p>

          <button
            type="button"
            class="mt-6 inline-flex items-center gap-2 h-10 px-5 rounded-full bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-sm tracking-tight transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
            @click="openCreateDrawer"
          >
            <PlusIcon class="w-4 h-4 stroke-[2.25]" />
            <span>Add your first rule</span>
          </button>
        </div>
      </section>

      <!-- Filtered Empty State -->
      <section
        v-else-if="filteredRules.length === 0"
        class="bento-card px-6 py-10 text-center"
      >
        <p class="text-sm font-medium text-[var(--text-primary)]">
          No {{ typeFilter === 'INCOME' ? 'income' : 'expense' }} recurring rules
        </p>
        <p class="mt-1 text-xs text-[var(--text-secondary)]">
          Switch back to All or add a new {{ typeFilter === 'INCOME' ? 'income' : 'expense' }} schedule.
        </p>
        <div class="mt-4 flex items-center justify-center gap-2.5">
          <button
            type="button"
            class="px-3.5 py-1.5 rounded-full text-xs font-medium bg-[var(--bg-canvas)] border border-hairline hover:border-hairline-hover text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
            @click="typeFilter = 'ALL'"
          >
            Show all
          </button>
          <button
            type="button"
            class="inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150"
            @click="openCreateDrawer"
          >
            <PlusIcon class="w-3.5 h-3.5 stroke-[2.25]" />
            <span>Add Rule</span>
          </button>
        </div>
      </section>

      <!-- Rules List -->
      <section
        v-else
        class="bento-card divide-y divide-[var(--border-hairline)] overflow-hidden"
      >
        <div
          v-for="rule in filteredRules"
          :key="rule.id"
          :class="[
            'flex items-center justify-between gap-3 px-4 sm:px-5 py-3.5 transition-colors duration-150',
            rule.isActive
              ? 'hover:bg-[var(--bg-elevated)]/45'
              : 'opacity-70 hover:opacity-90 hover:bg-[var(--bg-elevated)]/30',
          ]"
        >
          <!-- Clickable rule row body to open RecurringDrawer -->
          <button
            type="button"
            class="flex-1 min-w-0 flex items-center justify-between gap-3 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 rounded-xl py-0.5"
            @click="openEditDrawer(rule)"
          >
            <div class="flex items-center gap-3 min-w-0">
              <UiCategoryIcon
                :icon="getRuleCategory(rule)?.icon"
                :color="getRuleCategory(rule)?.color"
                size="md"
              />

              <div class="min-w-0">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="text-sm font-medium text-[var(--text-primary)] truncate">
                    {{ rule.name }}
                  </span>
                  <span
                    v-if="!rule.isActive"
                    class="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold uppercase tracking-wider bg-[var(--bg-elevated)] border border-hairline text-[var(--text-muted)] flex-shrink-0"
                  >
                    Paused
                  </span>
                </div>

                <div class="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--text-muted)]">
                  <span class="truncate text-[var(--text-secondary)]">
                    {{ getRuleCategoryLabel(rule) }}
                  </span>
                  <span>·</span>
                  <span class="tabular-nums">{{ formatRuleSchedule(rule) }}</span>
                  <template v-if="rule.endDate">
                    <span>·</span>
                    <span class="tabular-nums">Ends {{ formatShortDate(rule.endDate) }}</span>
                  </template>
                </div>
              </div>
            </div>

            <div class="text-right flex-shrink-0 pl-2">
              <span
                :class="[
                  'text-sm font-semibold tabular-nums',
                  !rule.isActive
                    ? 'text-[var(--text-muted)]'
                    : rule.type === 'INCOME'
                      ? 'text-mint-600 dark:text-mint-400'
                      : 'text-[var(--text-primary)]',
                ]"
              >
                {{ formatSignedAmount(rule) }}
              </span>
            </div>
          </button>

          <!-- Active / Paused Toggle Switch -->
          <div class="flex items-center pl-2 sm:pl-3 border-l border-hairline flex-shrink-0">
            <button
              type="button"
              role="switch"
              :aria-checked="rule.isActive"
              :aria-label="
                rule.isActive
                  ? `Pause ${rule.name}`
                  : `Resume ${rule.name}`
              "
              :disabled="togglingRuleId === rule.id"
              :class="[
                'relative inline-flex h-6 w-11 flex-shrink-0 cursor-pointer rounded-full border transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 disabled:opacity-50',
                rule.isActive
                  ? 'bg-mint-500 border-mint-500'
                  : 'bg-[var(--bg-canvas)] border-hairline-hover',
              ]"
              @click.stop="toggleRuleActive(rule)"
            >
              <span
                aria-hidden="true"
                :class="[
                  'pointer-events-none inline-block h-4 w-4 rounded-full shadow-sm transform transition-transform duration-150 mt-[3px]',
                  rule.isActive
                    ? 'translate-x-[22px] bg-obsidian-950'
                    : 'translate-x-[3px] bg-[var(--text-muted)]',
                ]"
              />
            </button>
          </div>
        </div>
      </section>
    </template>

    <!-- Create / Edit Recurring Rule Drawer -->
    <RecurringDrawer
      :open="drawerOpen"
      :rule="editingRule"
      @close="closeDrawer"
      @after-leave="handleDrawerAfterLeave"
    />
  </div>
</template>
