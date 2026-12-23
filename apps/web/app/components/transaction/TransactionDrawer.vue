<script setup lang="ts">
import {
  BoltIcon,
  CalendarDaysIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline';
import type { TransactionSuggestion, TransactionType } from '~/types';
import {
  SUPPORTED_CURRENCIES,
  formatCategoryLabel,
  formatCurrency,
  getLocalTodayString,
} from '~/utils/format';

const drawerStore = useTransactionDrawerStore();
const insightsStore = useCategoryInsightsStore();
const transactionStore = useTransactionStore();
const categoryStore = useCategoryStore();
const monthStore = useMonthStore();
const authStore = useAuthStore();

const amountInputRef = ref<HTMLInputElement | null>(null);
const categoryPickerRef = ref<{
  hasOpenInlineForm: boolean;
  closeInlineForms: () => void;
} | null>(null);

const isEditing = computed(() => !!drawerStore.editingTransaction);

const form = reactive({
  type: 'EXPENSE' as TransactionType,
  amount: '',
  categoryId: '',
  name: '',
  date: getLocalTodayString(),
  note: '',
});

const submitting = ref(false);
const deleting = ref(false);
const error = ref<string | string[] | null>(null);
const showDeleteConfirm = ref(false);

const suggestions = ref<TransactionSuggestion[]>([]);

const currencySymbol = computed(() => {
  const code = authStore.currency || 'USD';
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

const parsedAmount = computed(() => {
  const cleaned = form.amount.replace(/,/g, '').trim();
  if (!cleaned) return NaN;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : NaN;
});

const canSubmit = computed(() => {
  return (
    !submitting.value &&
    !deleting.value &&
    Number.isFinite(parsedAmount.value) &&
    parsedAmount.value > 0 &&
    Boolean(form.categoryId) &&
    form.name.trim().length > 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(form.date)
  );
});

function pickDefaultCategoryForType(type: TransactionType) {
  const allForType =
    type === 'INCOME'
      ? categoryStore.incomeCategories
      : categoryStore.expenseCategories;
  if (allForType.some((c) => c.id === form.categoryId)) {
    return;
  }
  const parents =
    type === 'INCOME'
      ? categoryStore.parentIncomeCategories
      : categoryStore.parentExpenseCategories;
  form.categoryId = parents[0]?.id ?? allForType[0]?.id ?? '';
}

async function loadSuggestions(type: TransactionType) {
  if (isEditing.value || !drawerStore.isOpen) {
    suggestions.value = [];
    return;
  }
  const { data, stale } = await transactionStore.fetchSuggestions(type);
  if (stale || isEditing.value || !drawerStore.isOpen) return;
  suggestions.value = (data ?? []).slice(0, 6);
}

function formatSuggestionAmount(amount: number): string {
  return formatCurrency(amount, authStore.currency || 'USD', {
    minimumFractionDigits: Number.isInteger(amount) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

function formatAmountForInput(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '';
  return Number.isInteger(amount) ? String(amount) : amount.toFixed(2);
}

function applySuggestion(suggestion: TransactionSuggestion) {
  form.name = suggestion.name;
  form.amount = formatAmountForInput(suggestion.amount);
  form.categoryId = suggestion.categoryId;
  error.value = null;
}

function isSuggestionActive(suggestion: TransactionSuggestion): boolean {
  return (
    form.categoryId === suggestion.categoryId &&
    form.name.trim().toLowerCase() === suggestion.name.trim().toLowerCase() &&
    Number.isFinite(parsedAmount.value) &&
    Math.abs(parsedAmount.value - suggestion.amount) < 0.005
  );
}

function setType(nextType: TransactionType) {
  if (form.type === nextType) return;
  form.type = nextType;
  categoryPickerRef.value?.closeInlineForms();
  pickDefaultCategoryForType(nextType);
  if (!isEditing.value) {
    suggestions.value = [];
    void loadSuggestions(nextType);
  }
}

function handleAmountInput(event: Event) {
  const input = event.target as HTMLInputElement;
  let value = input.value.replace(/[^0-9.]/g, '');
  const dotIdx = value.indexOf('.');
  if (dotIdx !== -1) {
    const intPart = value.slice(0, dotIdx);
    const decPart = value
      .slice(dotIdx + 1)
      .replace(/\./g, '')
      .slice(0, 2);
    value = `${intPart}.${decPart}`;
  }
  form.amount = value;
  input.value = value;
}

async function syncSummaryIfNeeded() {
  if (transactionStore.summary?.month !== monthStore.currentMonth) {
    await transactionStore.fetchSummary(monthStore.currentMonth);
  }
}

async function handleSubmit() {
  error.value = null;

  if (!Number.isFinite(parsedAmount.value) || parsedAmount.value <= 0) {
    error.value = 'Enter an amount greater than 0.';
    amountInputRef.value?.focus();
    return;
  }

  if (!form.categoryId) {
    error.value = 'Select a category for this transaction.';
    return;
  }

  if (!form.name.trim()) {
    error.value = 'Enter a title or merchant name.';
    return;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) {
    error.value = 'Choose a valid date.';
    return;
  }

  submitting.value = true;

  const payload = {
    type: form.type,
    name: form.name.trim(),
    amount: Math.round(parsedAmount.value * 100) / 100,
    date: form.date,
    categoryId: form.categoryId,
    note: form.note.trim() ? form.note.trim() : null,
  };

  const result = drawerStore.editingTransaction
    ? await transactionStore.updateTransaction(
        drawerStore.editingTransaction.id,
        payload,
      )
    : await transactionStore.createTransaction(payload);

  if (result.error) {
    submitting.value = false;
    error.value = result.error.message;
    return;
  }

  await syncSummaryIfNeeded();
  submitting.value = false;
  drawerStore.close();
}

async function confirmDelete() {
  if (!drawerStore.editingTransaction || deleting.value) return;

  deleting.value = true;
  error.value = null;

  const { success, error: apiError } = await transactionStore.deleteTransaction(
    drawerStore.editingTransaction.id,
  );

  if (!success && apiError) {
    deleting.value = false;
    showDeleteConfirm.value = false;
    error.value = apiError.message;
    return;
  }

  await syncSummaryIfNeeded();
  deleting.value = false;
  showDeleteConfirm.value = false;
  drawerStore.close();
}

function handleClose() {
  if (submitting.value || deleting.value) return;
  drawerStore.close();
}

function handleKeydown(event: KeyboardEvent) {
  if (!drawerStore.isOpen) return;
  if (event.key === 'Escape') {
    if (showDeleteConfirm.value) return;
    if (categoryPickerRef.value?.hasOpenInlineForm) {
      categoryPickerRef.value.closeInlineForms();
      return;
    }
    handleClose();
  }
}

watch(
  () => drawerStore.isOpen,
  async (open) => {
    if (!import.meta.client) return;

    if (!open) {
      if (!insightsStore.isOpen) {
        document.body.style.overflow = '';
      }
      showDeleteConfirm.value = false;
      suggestions.value = [];
      categoryPickerRef.value?.closeInlineForms();
      return;
    }

    document.body.style.overflow = 'hidden';
    error.value = null;
    showDeleteConfirm.value = false;
    suggestions.value = [];
    categoryPickerRef.value?.closeInlineForms();

    const editing = drawerStore.editingTransaction;
    if (editing) {
      form.type = editing.type;
      form.amount = String(editing.amount);
      form.categoryId = editing.categoryId;
      form.name = editing.name;
      form.date = editing.date;
      form.note = editing.note ?? '';
    } else {
      form.type = drawerStore.defaultType;
      form.amount = '';
      form.name = '';
      form.date = getLocalTodayString();
      form.note = '';
      form.categoryId = '';
      pickDefaultCategoryForType(form.type);
      void loadSuggestions(form.type);
    }

    if (categoryStore.categories.length === 0) {
      await categoryStore.fetchCategories();
      if (!editing) {
        pickDefaultCategoryForType(form.type);
      }
    }

    nextTick(() => {
      setTimeout(() => {
        amountInputRef.value?.focus();
      }, 40);
    });
  },
);

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
  if (import.meta.client && !insightsStore.isOpen) {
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
        v-if="drawerStore.isOpen"
        class="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/60 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        :aria-label="isEditing ? 'Edit transaction' : 'New transaction'"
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
            v-if="drawerStore.isOpen"
            class="w-full sm:max-w-[440px] max-h-[92dvh] sm:max-h-full sm:h-full bg-[var(--bg-surface)] border-t sm:border-t-0 sm:border-l border-hairline rounded-t-2xl sm:rounded-none flex flex-col shadow-elevated overflow-hidden"
          >
            <!-- Mobile sheet handle -->
            <div class="sm:hidden flex justify-center pt-2.5 pb-1">
              <div class="w-10 h-1 rounded-full bg-[var(--border-hairline-hover)]" />
            </div>

            <!-- Drawer header -->
            <div class="flex items-center justify-between px-5 py-3.5 sm:py-4 border-b border-hairline">
              <div>
                <p class="eyebrow">{{ isEditing ? 'Edit entry' : 'Quick entry' }}</p>
                <h2 class="text-[15px] font-semibold text-[var(--text-primary)] tracking-tight mt-0.5">
                  {{ isEditing ? 'Update transaction' : 'New transaction' }}
                </h2>
              </div>

              <button
                type="button"
                aria-label="Close drawer"
                class="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150 disabled:opacity-50"
                :disabled="submitting || deleting"
                @click="handleClose"
              >
                <XMarkIcon class="w-[18px] h-[18px]" />
              </button>
            </div>

            <!-- Scrollable form body -->
            <form
              id="transaction-drawer-form"
              class="flex-1 overflow-y-auto px-5 py-5 space-y-5"
              @submit.prevent="handleSubmit"
            >
              <UiBaseAlert v-if="error" type="error" :message="error" />

              <!-- 1. Expense / Income Segmented Toggle -->
              <div
                class="grid grid-cols-2 p-1 rounded-xl bg-[var(--bg-canvas)] border border-hairline"
                role="tablist"
                aria-label="Transaction type"
              >
                <button
                  type="button"
                  role="tab"
                  :aria-selected="form.type === 'EXPENSE'"
                  :class="[
                    'py-2 text-xs font-semibold rounded-lg transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-coral-500/60',
                    form.type === 'EXPENSE'
                      ? 'bg-coral-500/15 text-coral-600 dark:text-coral-400 border border-coral-500/30'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent',
                  ]"
                  @click="setType('EXPENSE')"
                >
                  Expense
                </button>
                <button
                  type="button"
                  role="tab"
                  :aria-selected="form.type === 'INCOME'"
                  :class="[
                    'py-2 text-xs font-semibold rounded-lg transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                    form.type === 'INCOME'
                      ? 'bg-mint-500/15 text-mint-600 dark:text-mint-400 border border-mint-500/30'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent',
                  ]"
                  @click="setType('INCOME')"
                >
                  Income
                </button>
              </div>

              <!-- 1b. Quick-Fill Suggestions Strip (Create Mode Only) -->
              <div
                v-if="!isEditing && suggestions.length > 0"
                class="space-y-2"
              >
                <div class="flex items-center gap-1.5">
                  <BoltIcon class="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                  <span class="eyebrow">Quick-Fill</span>
                </div>
                <div class="flex items-center gap-1.5 overflow-x-auto pb-1">
                  <button
                    v-for="item in suggestions"
                    :key="`${item.categoryId}:${item.name}`"
                    type="button"
                    :title="formatCategoryLabel(item.category)"
                    :class="[
                      'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs border flex-shrink-0 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                      isSuggestionActive(item)
                        ? 'bg-mint-500/15 border-mint-500/40 text-mint-600 dark:text-mint-400 font-semibold'
                        : 'bg-[var(--bg-canvas)] border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-hairline-hover font-medium',
                    ]"
                    @click="applySuggestion(item)"
                  >
                    <span
                      class="w-1.5 h-1.5 rounded-full flex-shrink-0"
                      :style="{ backgroundColor: item.category.color }"
                    />
                    <span class="max-w-[130px] truncate">{{ item.name }}</span>
                    <span class="text-[var(--text-muted)]">·</span>
                    <span class="tabular-nums text-[var(--text-primary)]">
                      {{ formatSuggestionAmount(item.amount) }}
                    </span>
                  </button>
                </div>
              </div>

              <!-- 2. Oversized Centered Tabular Amount Input -->
              <div
                class="rounded-2xl bg-[var(--bg-canvas)] border border-hairline focus-within:border-hairline-hover px-4 py-5 transition-colors duration-150"
              >
                <label
                  for="tx-drawer-amount"
                  class="block text-center eyebrow mb-2"
                >
                  Amount
                </label>
                <div class="flex items-baseline justify-center gap-1.5">
                  <span
                    class="text-2xl sm:text-[28px] font-medium tabular-nums select-none"
                    :class="
                      form.type === 'INCOME'
                        ? 'text-mint-600 dark:text-mint-400'
                        : 'text-coral-600 dark:text-coral-400'
                    "
                  >
                    {{ currencySymbol }}
                  </span>
                  <input
                    id="tx-drawer-amount"
                    ref="amountInputRef"
                    :value="form.amount"
                    type="text"
                    inputmode="decimal"
                    autocomplete="off"
                    placeholder="0.00"
                    aria-label="Transaction amount"
                    class="w-full max-w-[230px] bg-transparent text-center text-4xl sm:text-[42px] font-semibold tracking-tight tabular-nums text-[var(--text-primary)] placeholder:text-slate-400/60 dark:placeholder:text-slate-500/60 focus:outline-none"
                    @input="handleAmountInput"
                  />
                </div>
              </div>

              <!-- 3. 2-Tier Category Picker -->
              <UiCategoryPicker
                ref="categoryPickerRef"
                v-model="form.categoryId"
                :type="form.type"
                allow-create
              />

              <!-- 4. Title / Merchant + Date -->
              <div class="grid grid-cols-1 sm:grid-cols-[1fr,156px] gap-3">
                <div>
                  <label
                    for="tx-drawer-name"
                    class="block eyebrow mb-1.5"
                  >
                    Title / Merchant
                  </label>
                  <input
                    id="tx-drawer-name"
                    v-model="form.name"
                    type="text"
                    maxlength="100"
                    required
                    :placeholder="
                      form.type === 'INCOME'
                        ? 'Payroll, Freelance invoice...'
                        : 'Whole Foods, Coffee, Rent...'
                    "
                    class="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
                  />
                </div>

                <div>
                  <label
                    for="tx-drawer-date"
                    class="block eyebrow mb-1.5"
                  >
                    Date
                  </label>
                  <div class="relative">
                    <input
                      id="tx-drawer-date"
                      v-model="form.date"
                      type="date"
                      required
                      class="w-full px-3 py-2.5 text-sm tabular-nums rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150 dark:[color-scheme:dark]"
                    />
                  </div>
                </div>
              </div>

              <!-- 5. Optional Note -->
              <div>
                <label
                  for="tx-drawer-note"
                  class="block eyebrow mb-1.5"
                >
                  Note <span class="normal-case tracking-normal font-normal text-[var(--text-muted)]">(optional)</span>
                </label>
                <textarea
                  id="tx-drawer-note"
                  v-model="form.note"
                  rows="2"
                  maxlength="500"
                  placeholder="Add context, receipt details, or memo..."
                  class="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150 resize-none"
                />
              </div>

              <!-- Recurring metadata hint when editing an auto-posted entry -->
              <div
                v-if="drawerStore.editingTransaction?.recurringRuleId"
                class="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-hairline text-xs text-[var(--text-muted)]"
              >
                <CalendarDaysIcon class="w-4 h-4 text-[var(--text-secondary)] flex-shrink-0" />
                <span>Auto-posted from a recurring rule. Changes apply only to this entry.</span>
              </div>
            </form>

            <!-- 6. Sticky Footer Actions -->
            <div class="px-5 py-4 border-t border-hairline bg-[var(--bg-surface)] flex items-center gap-2.5">
              <button
                v-if="isEditing"
                type="button"
                class="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-coral-600 dark:text-coral-400 hover:bg-coral-500/10 border border-hairline hover:border-coral-500/30 transition-colors duration-150 disabled:opacity-50"
                :disabled="submitting || deleting"
                @click="showDeleteConfirm = true"
              >
                <TrashIcon class="w-4 h-4" />
                <span>Delete</span>
              </button>

              <button
                type="submit"
                form="transaction-drawer-form"
                :disabled="!canSubmit"
                :class="[
                  'flex-1 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold transition-colors duration-150 focus:outline-none focus-visible:ring-2 disabled:opacity-45 disabled:cursor-not-allowed',
                  form.type === 'INCOME'
                    ? 'bg-mint-500 hover:bg-mint-400 text-obsidian-950 focus-visible:ring-mint-500/60'
                    : 'bg-coral-500 hover:bg-coral-400 text-white focus-visible:ring-coral-500/60',
                ]"
              >
                <span
                  v-if="submitting"
                  class="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin"
                />
                <span>
                  {{
                    submitting
                      ? 'Saving...'
                      : isEditing
                        ? 'Save Changes'
                        : form.type === 'INCOME'
                          ? 'Save Income'
                          : 'Save Expense'
                  }}
                </span>
              </button>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>

    <!-- Delete confirmation modal -->
    <UiConfirmModal
      :show="showDeleteConfirm"
      title="Delete transaction?"
      :message="`Remove '${drawerStore.editingTransaction?.name || 'this transaction'}' from your ledger? This cannot be undone.`"
      confirm-text="Delete"
      cancel-text="Keep"
      variant="danger"
      :loading="deleting"
      @confirm="confirmDelete"
      @cancel="showDeleteConfirm = false"
    />
  </Teleport>
</template>
