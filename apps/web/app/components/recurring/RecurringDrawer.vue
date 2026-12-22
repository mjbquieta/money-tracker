<script setup lang="ts">
import {
  CalendarDaysIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline';
import type {
  RecurrenceFrequency,
  RecurringRule,
  TransactionType,
} from '~/types';
import {
  SUPPORTED_CURRENCIES,
  getLocalTodayString,
} from '~/utils/format';

interface Props {
  open: boolean;
  rule?: RecurringRule | null;
}

const props = withDefaults(defineProps<Props>(), {
  rule: null,
});

const emit = defineEmits<{
  (e: 'close'): void;
  (e: 'after-leave'): void;
  (e: 'saved', rule: RecurringRule): void;
  (e: 'deleted', id: string): void;
}>();

const recurringStore = useRecurringStore();
const categoryStore = useCategoryStore();
const authStore = useAuthStore();

const amountInputRef = ref<HTMLInputElement | null>(null);

const FREQUENCY_OPTIONS: readonly {
  value: RecurrenceFrequency;
  label: string;
}[] = [
  { value: 'DAILY', label: 'Daily' },
  { value: 'WEEKLY', label: 'Weekly' },
  { value: 'BIWEEKLY', label: 'Biweekly' },
  { value: 'MONTHLY', label: 'Monthly' },
  { value: 'YEARLY', label: 'Yearly' },
] as const;

const isEditing = computed(() => Boolean(props.rule));

const form = reactive({
  type: 'EXPENSE' as TransactionType,
  amount: '',
  name: '',
  categoryId: '',
  frequency: 'MONTHLY' as RecurrenceFrequency,
  startDate: getLocalTodayString(),
  endDate: '',
  note: '',
});

const submitting = ref(false);
const deleting = ref(false);
const error = ref<string | string[] | null>(null);
const showDeleteConfirm = ref(false);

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
  const hasValidEndDate =
    !form.endDate ||
    (/^\d{4}-\d{2}-\d{2}$/.test(form.endDate) &&
      form.endDate >= form.startDate);

  return (
    !submitting.value &&
    !deleting.value &&
    Number.isFinite(parsedAmount.value) &&
    parsedAmount.value > 0 &&
    Boolean(form.categoryId) &&
    form.name.trim().length > 0 &&
    /^\d{4}-\d{2}-\d{2}$/.test(form.startDate) &&
    hasValidEndDate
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

async function handleSubmit() {
  error.value = null;

  if (!Number.isFinite(parsedAmount.value) || parsedAmount.value <= 0) {
    error.value = 'Enter an amount greater than 0.';
    amountInputRef.value?.focus();
    return;
  }

  if (!form.name.trim()) {
    error.value = 'Enter a title for this recurring rule.';
    return;
  }

  if (!form.categoryId) {
    error.value = 'Select a category for this recurring rule.';
    return;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(form.startDate)) {
    error.value = 'Choose a valid start date.';
    return;
  }

  if (form.endDate) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(form.endDate)) {
      error.value = 'Choose a valid end date.';
      return;
    }
    if (form.endDate < form.startDate) {
      error.value = 'End date cannot be earlier than start date.';
      return;
    }
  }

  submitting.value = true;

  const roundedAmount = Math.round(parsedAmount.value * 100) / 100;
  const trimmedName = form.name.trim();
  const normalizedNote = form.note.trim() ? form.note.trim() : null;
  const normalizedEndDate = form.endDate ? form.endDate : null;

  const result = props.rule
    ? await recurringStore.updateRule(props.rule.id, {
        type: form.type,
        name: trimmedName,
        amount: roundedAmount,
        categoryId: form.categoryId,
        frequency: form.frequency,
        startDate: form.startDate,
        endDate: normalizedEndDate,
        note: normalizedNote,
      })
    : await recurringStore.createRule({
        type: form.type,
        name: trimmedName,
        amount: roundedAmount,
        categoryId: form.categoryId,
        frequency: form.frequency,
        startDate: form.startDate,
        endDate: normalizedEndDate,
        note: normalizedNote,
      });

  submitting.value = false;

  if (result.error) {
    error.value = result.error.message;
    return;
  }

  if (result.data) {
    emit('saved', result.data);
  }
  emit('close');
}

async function confirmDelete() {
  if (!props.rule || deleting.value) return;

  deleting.value = true;
  error.value = null;
  const deletedId = props.rule.id;

  const { success, error: apiError } = await recurringStore.deleteRule(deletedId);

  deleting.value = false;
  showDeleteConfirm.value = false;

  if (!success && apiError) {
    error.value = apiError.message;
    return;
  }

  emit('deleted', deletedId);
  emit('close');
}

function handleClose() {
  if (submitting.value || deleting.value) return;
  emit('close');
}

function handleKeydown(event: KeyboardEvent) {
  if (!props.open) return;
  if (event.key === 'Escape') {
    if (showDeleteConfirm.value) return;
    handleClose();
  }
}

watch(
  () => props.open,
  async (open) => {
    if (!import.meta.client) return;

    if (!open) {
      document.body.style.overflow = '';
      showDeleteConfirm.value = false;
      return;
    }

    document.body.style.overflow = 'hidden';
    error.value = null;
    showDeleteConfirm.value = false;

    if (props.rule) {
      form.type = props.rule.type;
      form.amount = String(props.rule.amount);
      form.name = props.rule.name;
      form.categoryId = props.rule.categoryId;
      form.frequency = props.rule.frequency;
      form.startDate = props.rule.startDate;
      form.endDate = props.rule.endDate ?? '';
      form.note = props.rule.note ?? '';
    } else {
      form.type = 'EXPENSE';
      form.amount = '';
      form.name = '';
      form.categoryId = '';
      form.frequency = 'MONTHLY';
      form.startDate = getLocalTodayString();
      form.endDate = '';
      form.note = '';
      pickDefaultCategoryForType(form.type);
    }

    if (categoryStore.categories.length === 0) {
      await categoryStore.fetchCategories();
      if (!props.rule) {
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
      @after-leave="emit('after-leave')"
    >
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-end sm:items-stretch sm:justify-end bg-black/60 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        :aria-label="isEditing ? 'Edit recurring rule' : 'New recurring rule'"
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
            v-if="open"
            class="w-full sm:max-w-[440px] max-h-[92dvh] sm:max-h-full sm:h-full bg-[var(--bg-surface)] border-t sm:border-t-0 sm:border-l border-hairline rounded-t-2xl sm:rounded-none flex flex-col shadow-elevated overflow-hidden"
          >
            <!-- Mobile sheet handle -->
            <div class="sm:hidden flex justify-center pt-2.5 pb-1">
              <div class="w-10 h-1 rounded-full bg-[var(--border-hairline-hover)]" />
            </div>

            <!-- Drawer header -->
            <div class="flex items-center justify-between px-5 py-3.5 sm:py-4 border-b border-hairline">
              <div>
                <p class="eyebrow">{{ isEditing ? 'Edit automation' : 'New automation' }}</p>
                <h2 class="text-[15px] font-semibold text-[var(--text-primary)] tracking-tight mt-0.5">
                  {{ isEditing ? 'Update recurring rule' : 'New recurring rule' }}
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
              id="recurring-drawer-form"
              class="flex-1 overflow-y-auto px-5 py-5 space-y-5"
              @submit.prevent="handleSubmit"
            >
              <UiBaseAlert v-if="error" type="error" :message="error" />

              <!-- 1. Expense / Income Segmented Toggle -->
              <div
                class="grid grid-cols-2 p-1 rounded-xl bg-[var(--bg-canvas)] border border-hairline"
                role="tablist"
                aria-label="Recurring rule type"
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
                  for="recurring-drawer-amount"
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
                    id="recurring-drawer-amount"
                    ref="amountInputRef"
                    :value="form.amount"
                    type="text"
                    inputmode="decimal"
                    autocomplete="off"
                    placeholder="0.00"
                    aria-label="Recurring amount"
                    class="w-full max-w-[230px] bg-transparent text-center text-4xl sm:text-[42px] font-semibold tracking-tight tabular-nums text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/45 focus:outline-none"
                    @input="handleAmountInput"
                  />
                </div>
              </div>

              <!-- 3. Title -->
              <div>
                <label
                  for="recurring-drawer-name"
                  class="block eyebrow mb-1.5"
                >
                  Title
                </label>
                <input
                  id="recurring-drawer-name"
                  v-model="form.name"
                  type="text"
                  maxlength="100"
                  required
                  :placeholder="
                    form.type === 'INCOME'
                      ? 'Payroll, Retainer, Dividend...'
                      : 'Monthly Rent, Internet, Gym...'
                  "
                  class="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
                />
              </div>

              <!-- 4. Category Chips -->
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
                </div>
              </div>

              <!-- 5. Frequency Pills -->
              <div>
                <span class="block eyebrow mb-2">Frequency</span>
                <div class="flex flex-wrap gap-1.5">
                  <button
                    v-for="option in FREQUENCY_OPTIONS"
                    :key="option.value"
                    type="button"
                    :class="[
                      'px-3 py-1.5 rounded-full text-xs font-medium border transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                      form.frequency === option.value
                        ? 'bg-[var(--bg-pill)] border-[var(--border-hairline-hover)] text-[var(--text-primary)] font-semibold'
                        : 'bg-[var(--bg-canvas)] border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-hairline-hover',
                    ]"
                    @click="form.frequency = option.value"
                  >
                    {{ option.label }}
                  </button>
                </div>
              </div>

              <!-- 6. Start Date & Optional End Date -->
              <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    for="recurring-drawer-start"
                    class="block eyebrow mb-1.5"
                  >
                    Start Date
                  </label>
                  <input
                    id="recurring-drawer-start"
                    v-model="form.startDate"
                    type="date"
                    required
                    class="w-full px-3 py-2.5 text-sm tabular-nums rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150 dark:[color-scheme:dark]"
                  />
                </div>

                <div>
                  <div class="flex items-center justify-between mb-1.5">
                    <label
                      for="recurring-drawer-end"
                      class="block eyebrow"
                    >
                      End Date
                      <span class="normal-case tracking-normal font-normal text-[var(--text-muted)]">(optional)</span>
                    </label>
                    <button
                      v-if="form.endDate"
                      type="button"
                      class="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      @click="form.endDate = ''"
                    >
                      Clear
                    </button>
                  </div>
                  <input
                    id="recurring-drawer-end"
                    v-model="form.endDate"
                    type="date"
                    :min="form.startDate"
                    class="w-full px-3 py-2.5 text-sm tabular-nums rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150 dark:[color-scheme:dark]"
                  />
                </div>
              </div>

              <p
                v-if="form.endDate && form.endDate < form.startDate"
                class="text-xs text-coral-600 dark:text-coral-400"
              >
                End date cannot be earlier than start date.
              </p>

              <!-- 7. Optional Note -->
              <div>
                <label
                  for="recurring-drawer-note"
                  class="block eyebrow mb-1.5"
                >
                  Note <span class="normal-case tracking-normal font-normal text-[var(--text-muted)]">(optional)</span>
                </label>
                <textarea
                  id="recurring-drawer-note"
                  v-model="form.note"
                  rows="2"
                  maxlength="500"
                  placeholder="Copied onto each auto-posted transaction..."
                  class="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150 resize-none"
                />
              </div>

              <!-- Auto-posting hint -->
              <div
                class="flex items-center gap-2 px-3 py-2 rounded-xl bg-[var(--bg-canvas)] border border-hairline text-xs text-[var(--text-muted)]"
              >
                <CalendarDaysIcon class="w-4 h-4 text-[var(--text-secondary)] flex-shrink-0" />
                <span>
                  {{
                    isEditing
                      ? 'Changes apply to future scheduled occurrences.'
                      : 'Transactions post automatically on each scheduled due date.'
                  }}
                </span>
              </div>
            </form>

            <!-- Sticky Footer Actions -->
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
                form="recurring-drawer-form"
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
                        : 'Save Rule'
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
      title="Delete recurring rule?"
      :message="`Stop future postings for '${rule?.name || 'this rule'}'? Previously posted transactions will stay in your ledger.`"
      confirm-text="Delete"
      cancel-text="Keep"
      variant="danger"
      :loading="deleting"
      @confirm="confirmDelete"
      @cancel="showDeleteConfirm = false"
    />
  </Teleport>
</template>
