<script setup lang="ts">
import {
  CalendarDaysIcon,
  CheckIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline';
import type { TransactionType } from '~/types';
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  SUPPORTED_CURRENCIES,
  getLocalTodayString,
} from '~/utils/format';

const drawerStore = useTransactionDrawerStore();
const transactionStore = useTransactionStore();
const categoryStore = useCategoryStore();
const monthStore = useMonthStore();
const authStore = useAuthStore();

const amountInputRef = ref<HTMLInputElement | null>(null);
const inlineCategoryInputRef = ref<HTMLInputElement | null>(null);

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

// Inline "+ New" category creation state
const showInlineCategory = ref(false);
const creatingCategory = ref(false);
const inlineCategoryError = ref<string | string[] | null>(null);
const newCategory = reactive({
  name: '',
  color: CATEGORY_COLORS[0]!.hex,
  icon: CATEGORY_ICONS[0].key as string,
});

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

const filteredCategories = computed(() =>
  form.type === 'INCOME'
    ? categoryStore.incomeCategories
    : categoryStore.expenseCategories,
);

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

function parseHex(hex: string): [number, number, number] {
  const cleaned = hex.replace(/^#/, '');
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return [
      parseInt(cleaned.slice(0, 2), 16),
      parseInt(cleaned.slice(2, 4), 16),
      parseInt(cleaned.slice(4, 6), 16),
    ];
  }
  return [148, 163, 184];
}

function getCategoryChipStyle(hex: string, selected: boolean) {
  if (!selected) return {};
  const [r, g, b] = parseHex(hex);
  return {
    backgroundColor: `rgba(${r}, ${g}, ${b}, 0.14)`,
    borderColor: `rgba(${r}, ${g}, ${b}, 0.45)`,
    color: hex,
  };
}

function pickDefaultCategoryForType(type: TransactionType) {
  const list =
    type === 'INCOME'
      ? categoryStore.incomeCategories
      : categoryStore.expenseCategories;
  if (!list.some((c) => c.id === form.categoryId)) {
    form.categoryId = list[0]?.id ?? '';
  }
}

function setType(nextType: TransactionType) {
  if (form.type === nextType) return;
  form.type = nextType;
  showInlineCategory.value = false;
  inlineCategoryError.value = null;
  pickDefaultCategoryForType(nextType);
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

function openInlineCategory() {
  inlineCategoryError.value = null;
  newCategory.name = '';
  newCategory.color =
    form.type === 'INCOME' ? '#10B981' : CATEGORY_COLORS[7]!.hex;
  newCategory.icon = form.type === 'INCOME' ? 'banknotes' : 'tag';
  showInlineCategory.value = true;
  nextTick(() => {
    inlineCategoryInputRef.value?.focus();
  });
}

function cancelInlineCategory() {
  showInlineCategory.value = false;
  inlineCategoryError.value = null;
}

async function handleCreateCategory() {
  const trimmedName = newCategory.name.trim();
  if (!trimmedName || creatingCategory.value) return;

  creatingCategory.value = true;
  inlineCategoryError.value = null;

  const { data, error: apiError } = await categoryStore.createCategory({
    name: trimmedName,
    type: form.type,
    color: newCategory.color,
    icon: newCategory.icon,
  });

  creatingCategory.value = false;

  if (apiError) {
    inlineCategoryError.value = apiError.message;
    return;
  }

  if (data) {
    form.categoryId = data.id;
    showInlineCategory.value = false;
    newCategory.name = '';
  }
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
    if (showInlineCategory.value) {
      cancelInlineCategory();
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
      document.body.style.overflow = '';
      showDeleteConfirm.value = false;
      showInlineCategory.value = false;
      return;
    }

    document.body.style.overflow = 'hidden';
    error.value = null;
    inlineCategoryError.value = null;
    showInlineCategory.value = false;
    showDeleteConfirm.value = false;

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
  if (import.meta.client) {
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
                    class="w-full max-w-[230px] bg-transparent text-center text-4xl sm:text-[42px] font-semibold tracking-tight tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/45 focus:outline-none"
                    @input="handleAmountInput"
                  />
                </div>
              </div>

              <!-- 3. Category Quick-Pick Chips + Inline "+ New" -->
              <div>
                <div class="flex items-center justify-between mb-2.5">
                  <span class="eyebrow">Category</span>
                  <span
                    v-if="filteredCategories.length > 0"
                    class="text-[11px] text-[var(--text-muted)] tabular-nums"
                  >
                    {{ filteredCategories.length }} available
                  </span>
                </div>

                <!-- Loading skeleton -->
                <div
                  v-if="categoryStore.loading && filteredCategories.length === 0"
                  class="flex flex-wrap gap-2"
                >
                  <div
                    v-for="n in 5"
                    :key="n"
                    class="h-8 w-24 rounded-full bg-[var(--bg-elevated)] animate-pulse"
                  />
                </div>

                <!-- Category chips -->
                <div v-else class="flex flex-wrap gap-1.5">
                  <button
                    v-for="cat in filteredCategories"
                    :key="cat.id"
                    type="button"
                    :class="[
                      'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                      form.categoryId === cat.id
                        ? 'font-semibold'
                        : 'bg-[var(--bg-canvas)] border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-hairline-hover',
                    ]"
                    :style="getCategoryChipStyle(cat.color, form.categoryId === cat.id)"
                    @click="form.categoryId = cat.id"
                  >
                    <span
                      class="w-2 h-2 rounded-full flex-shrink-0"
                      :style="{ backgroundColor: cat.color }"
                    />
                    <span>{{ cat.name }}</span>
                  </button>

                  <!-- Inline "+ New" category chip -->
                  <button
                    type="button"
                    :class="[
                      'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-full text-xs font-medium border border-dashed transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                      showInlineCategory
                        ? 'border-mint-500/50 bg-mint-500/10 text-mint-600 dark:text-mint-400'
                        : 'border-hairline hover:border-hairline-hover text-[var(--text-muted)] hover:text-[var(--text-primary)]',
                    ]"
                    @click="showInlineCategory ? cancelInlineCategory() : openInlineCategory()"
                  >
                    <PlusIcon class="w-3.5 h-3.5" />
                    <span>New</span>
                  </button>
                </div>

                <!-- Inline New Category Panel -->
                <Transition
                  enter-active-class="transition duration-150 ease-out"
                  enter-from-class="opacity-0 -translate-y-1"
                  enter-to-class="opacity-100 translate-y-0"
                  leave-active-class="transition duration-100 ease-in"
                  leave-from-class="opacity-100 translate-y-0"
                  leave-to-class="opacity-0 -translate-y-1"
                >
                  <div
                    v-if="showInlineCategory"
                    class="mt-3 p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-hairline space-y-3"
                  >
                    <div class="flex items-center justify-between">
                      <span class="text-xs font-semibold text-[var(--text-primary)]">
                        New {{ form.type === 'INCOME' ? 'Income' : 'Expense' }} Category
                      </span>
                      <button
                        type="button"
                        class="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        @click="cancelInlineCategory"
                      >
                        Cancel
                      </button>
                    </div>

                    <UiBaseAlert
                      v-if="inlineCategoryError"
                      type="error"
                      :message="inlineCategoryError"
                    />

                    <input
                      ref="inlineCategoryInputRef"
                      v-model="newCategory.name"
                      type="text"
                      maxlength="40"
                      placeholder="Category name (e.g. Coffee, Bonus)"
                      class="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-surface)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60"
                      @keydown.enter.prevent="handleCreateCategory"
                    />

                    <!-- Color palette -->
                    <div>
                      <span class="block text-[10.5px] uppercase tracking-wider font-medium text-[var(--text-muted)] mb-1.5">
                        Color
                      </span>
                      <div class="flex flex-wrap gap-1.5">
                        <button
                          v-for="c in CATEGORY_COLORS"
                          :key="c.hex"
                          type="button"
                          :title="c.label"
                          :aria-label="c.label"
                          class="w-6 h-6 rounded-full flex items-center justify-center transition-transform duration-150 hover:scale-110 focus:outline-none"
                          :class="
                            newCategory.color === c.hex
                              ? 'ring-2 ring-offset-2 ring-offset-[var(--bg-canvas)] ring-[var(--text-primary)]'
                              : ''
                          "
                          :style="{ backgroundColor: c.hex }"
                          @click="newCategory.color = c.hex"
                        >
                          <CheckIcon
                            v-if="newCategory.color === c.hex"
                            class="w-3 h-3 text-obsidian-950 stroke-[2.5]"
                          />
                        </button>
                      </div>
                    </div>

                    <!-- Icon picker -->
                    <div>
                      <span class="block text-[10.5px] uppercase tracking-wider font-medium text-[var(--text-muted)] mb-1.5">
                        Icon
                      </span>
                      <div class="grid grid-cols-6 gap-1.5">
                        <button
                          v-for="item in CATEGORY_ICONS"
                          :key="item.key"
                          type="button"
                          :title="item.label"
                          :aria-label="item.label"
                          :class="[
                            'p-1 rounded-lg flex items-center justify-center border transition-colors duration-150',
                            newCategory.icon === item.key
                              ? 'border-[var(--border-hairline-hover)] bg-[var(--bg-elevated)]'
                              : 'border-transparent hover:bg-[var(--bg-elevated)]/60',
                          ]"
                          @click="newCategory.icon = item.key"
                        >
                          <UiCategoryIcon
                            :icon="item.key"
                            :color="newCategory.icon === item.key ? newCategory.color : '#94A3B8'"
                            size="sm"
                          />
                        </button>
                      </div>
                    </div>

                    <div class="flex justify-end gap-2 pt-1">
                      <button
                        type="button"
                        class="px-3 py-1.5 text-xs font-medium rounded-lg border border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        :disabled="creatingCategory"
                        @click="cancelInlineCategory"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        class="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150 disabled:opacity-50"
                        :disabled="creatingCategory || !newCategory.name.trim()"
                        @click="handleCreateCategory"
                      >
                        <span
                          v-if="creatingCategory"
                          class="w-3 h-3 border-2 border-obsidian-950/30 border-t-obsidian-950 rounded-full animate-spin"
                        />
                        <span>Add category</span>
                      </button>
                    </div>
                  </div>
                </Transition>
              </div>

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
