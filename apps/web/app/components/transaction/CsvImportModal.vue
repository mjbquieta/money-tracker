<script setup lang="ts">
import {
  ArrowUpTrayIcon,
  CheckCircleIcon,
  DocumentTextIcon,
  ExclamationTriangleIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline';
import type { CsvImportResult } from '~/types';

const props = defineProps<{
  show: boolean;
}>();

const emit = defineEmits<{
  (e: 'close'): void;
}>();

const transactionStore = useTransactionStore();

const MAX_CSV_BYTES = 5 * 1024 * 1024;
const EXPECTED_HEADER = 'date,type,name,amount,category,note';
const SAMPLE_PLACEHOLDER = `${EXPECTED_HEADER}
2026-12-18,EXPENSE,Whole Foods,84.20,Food & Dining,Weekly groceries
2026-12-15,INCOME,Acme Corp,3200.00,Salary,Payroll`;

const fileInputRef = ref<HTMLInputElement | null>(null);
const csvText = ref('');
const selectedFileName = ref<string | null>(null);
const isDragging = ref(false);
const importing = ref(false);
const error = ref<string | string[] | null>(null);
const result = ref<CsvImportResult | null>(null);

const canSubmit = computed(() => csvText.value.trim().length > 0 && !importing.value);

function resetState() {
  csvText.value = '';
  selectedFileName.value = null;
  isDragging.value = false;
  importing.value = false;
  error.value = null;
  result.value = null;
  if (fileInputRef.value) {
    fileInputRef.value.value = '';
  }
}

function handleClose() {
  if (importing.value) return;
  emit('close');
}

function triggerFilePicker() {
  if (importing.value) return;
  fileInputRef.value?.click();
}

async function loadCsvFile(file: File) {
  error.value = null;
  result.value = null;

  const isCsv =
    file.name.toLowerCase().endsWith('.csv') ||
    file.type === 'text/csv' ||
    file.type === 'application/vnd.ms-excel' ||
    file.type === 'text/plain';

  if (!isCsv) {
    error.value = 'Please select a .csv file.';
    return;
  }

  if (file.size > MAX_CSV_BYTES) {
    error.value = 'CSV file exceeds the 5 MB size limit.';
    return;
  }

  try {
    const content = await file.text();
    if (!content.trim()) {
      error.value = 'The selected CSV file is empty.';
      return;
    }
    csvText.value = content;
    selectedFileName.value = file.name;
  } catch {
    error.value = 'Unable to read the selected file.';
  }
}

async function handleFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  if (file) {
    await loadCsvFile(file);
  }
}

async function handleDrop(event: DragEvent) {
  isDragging.value = false;
  if (importing.value) return;
  const file = event.dataTransfer?.files?.[0];
  if (file) {
    await loadCsvFile(file);
  }
}

function handleClearInput() {
  csvText.value = '';
  selectedFileName.value = null;
  error.value = null;
  if (fileInputRef.value) {
    fileInputRef.value.value = '';
  }
}

function handleImportAnother() {
  resetState();
}

async function handleSubmit() {
  if (!canSubmit.value) return;

  error.value = null;
  importing.value = true;

  const { data, error: apiError } = await transactionStore.importCsv(csvText.value);

  importing.value = false;

  if (apiError) {
    error.value = apiError.message;
    return;
  }

  if (data) {
    result.value = data;
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (props.show && event.key === 'Escape') {
    event.stopPropagation();
    handleClose();
  }
}

watch(
  () => props.show,
  (open) => {
    if (!import.meta.client) return;
    if (open) {
      resetState();
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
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
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0"
      enter-to-class="opacity-100"
      leave-active-class="transition duration-150 ease-in"
      leave-from-class="opacity-100"
      leave-to-class="opacity-0"
    >
      <div
        v-if="show"
        class="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-labelledby="csv-import-modal-title"
        @click.self="handleClose"
      >
        <Transition
          appear
          enter-active-class="transition duration-150 ease-out"
          enter-from-class="opacity-0 scale-95"
          enter-to-class="opacity-100 scale-100"
          leave-active-class="transition duration-100 ease-in"
          leave-from-class="opacity-100 scale-100"
          leave-to-class="opacity-0 scale-95"
        >
          <div
            v-if="show"
            class="w-full max-w-xl max-h-[90dvh] flex flex-col rounded-2xl bg-[var(--bg-surface)] border border-hairline shadow-elevated overflow-hidden"
          >
            <!-- Header -->
            <div class="flex items-center justify-between px-5 py-4 border-b border-hairline">
              <div>
                <p class="eyebrow">CSV IMPORT</p>
                <h2
                  id="csv-import-modal-title"
                  class="text-[15px] font-semibold text-[var(--text-primary)] tracking-tight mt-0.5"
                >
                  Import transactions
                </h2>
              </div>

              <button
                type="button"
                aria-label="Close modal"
                class="w-8 h-8 rounded-lg inline-flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150 disabled:opacity-50"
                :disabled="importing"
                @click="handleClose"
              >
                <XMarkIcon class="w-[18px] h-[18px]" />
              </button>
            </div>

            <!-- Body -->
            <div class="flex-1 overflow-y-auto px-5 py-5 space-y-4">
              <UiBaseAlert v-if="error" type="error" :message="error" />

              <!-- Result Summary View -->
              <div v-if="result" class="space-y-4">
                <div
                  class="flex items-start gap-3 p-4 rounded-xl border"
                  :class="
                    result.importedCount > 0
                      ? 'bg-mint-500/10 border-mint-500/25'
                      : 'bg-amber-500/10 border-amber-500/25'
                  "
                >
                  <CheckCircleIcon
                    v-if="result.importedCount > 0"
                    class="w-5 h-5 text-mint-600 dark:text-mint-400 flex-shrink-0 mt-0.5"
                  />
                  <ExclamationTriangleIcon
                    v-else
                    class="w-5 h-5 text-amber-600 dark:text-amber-400 flex-shrink-0 mt-0.5"
                  />
                  <div class="min-w-0">
                    <p class="text-sm font-semibold text-[var(--text-primary)]">
                      {{
                        result.importedCount > 0
                          ? 'Import complete'
                          : 'No transactions were imported'
                      }}
                    </p>
                    <p class="text-xs text-[var(--text-secondary)] mt-0.5">
                      {{
                        result.skippedRows.length > 0
                          ? 'Review any skipped rows below and re-import corrected entries if needed.'
                          : 'All rows passed validation and were added to your ledger.'
                      }}
                    </p>
                  </div>
                </div>

                <!-- Summary Counts -->
                <div class="grid grid-cols-3 gap-3">
                  <div class="p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-hairline">
                    <p class="text-[11px] text-[var(--text-muted)]">Imported</p>
                    <p class="mt-1 text-xl font-semibold tabular-nums text-mint-600 dark:text-mint-400">
                      {{ result.importedCount }}
                    </p>
                  </div>

                  <div class="p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-hairline">
                    <p class="text-[11px] text-[var(--text-muted)]">Categories created</p>
                    <p class="mt-1 text-xl font-semibold tabular-nums text-[var(--text-primary)]">
                      {{ result.categoriesCreated }}
                    </p>
                  </div>

                  <div class="p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-hairline">
                    <p class="text-[11px] text-[var(--text-muted)]">Skipped rows</p>
                    <p
                      class="mt-1 text-xl font-semibold tabular-nums"
                      :class="
                        result.skippedRows.length > 0
                          ? 'text-amber-600 dark:text-amber-400'
                          : 'text-[var(--text-muted)]'
                      "
                    >
                      {{ result.skippedRows.length }}
                    </p>
                  </div>
                </div>

                <!-- Skipped Rows List -->
                <div
                  v-if="result.skippedRows.length > 0"
                  class="rounded-xl border border-hairline bg-[var(--bg-canvas)] overflow-hidden"
                >
                  <div class="px-3.5 py-2.5 border-b border-hairline flex items-center justify-between">
                    <span class="eyebrow">Skipped rows</span>
                    <span class="text-[11px] tabular-nums text-[var(--text-muted)]">
                      {{ result.skippedRows.length }} total
                    </span>
                  </div>
                  <div class="max-h-52 overflow-y-auto divide-y divide-[var(--border-hairline)]">
                    <div
                      v-for="(skipped, idx) in result.skippedRows"
                      :key="`${skipped.row}-${idx}`"
                      class="px-3.5 py-2.5 flex items-start gap-3 text-xs"
                    >
                      <span
                        class="inline-flex items-center px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 font-medium tabular-nums flex-shrink-0"
                      >
                        Row {{ skipped.row }}
                      </span>
                      <span class="text-[var(--text-secondary)] leading-relaxed">
                        {{ skipped.reason }}
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              <!-- Input View -->
              <template v-else>
                <!-- Expected Format Hint -->
                <div class="p-3.5 rounded-xl bg-[var(--bg-canvas)] border border-hairline space-y-1.5">
                  <p class="eyebrow">Expected columns</p>
                  <p class="font-mono text-xs text-mint-600 dark:text-mint-400 break-all">
                    {{ EXPECTED_HEADER }}
                  </p>
                  <p class="text-xs text-[var(--text-muted)] leading-relaxed">
                    Use <span class="font-mono text-[var(--text-secondary)]">YYYY-MM-DD</span> dates and <span class="font-mono text-[var(--text-secondary)]">EXPENSE</span> or <span class="font-mono text-[var(--text-secondary)]">INCOME</span> types. Missing categories are created automatically.
                  </p>
                </div>

                <!-- File Upload Dropzone -->
                <div>
                  <input
                    ref="fileInputRef"
                    type="file"
                    accept=".csv,text/csv"
                    class="sr-only"
                    @change="handleFileChange"
                  />

                  <div
                    role="button"
                    tabindex="0"
                    :class="[
                      'rounded-xl border border-dashed px-4 py-4 flex items-center justify-between gap-3 cursor-pointer transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                      isDragging
                        ? 'border-mint-500 bg-mint-500/10'
                        : 'border-hairline hover:border-hairline-hover bg-[var(--bg-canvas)]/70',
                    ]"
                    @click="triggerFilePicker"
                    @keydown.enter.prevent="triggerFilePicker"
                    @keydown.space.prevent="triggerFilePicker"
                    @dragover.prevent="isDragging = true"
                    @dragleave.prevent="isDragging = false"
                    @drop.prevent="handleDrop"
                  >
                    <div class="flex items-center gap-3 min-w-0">
                      <div
                        class="w-9 h-9 rounded-xl bg-[var(--bg-elevated)] border border-hairline flex items-center justify-center text-[var(--text-secondary)] flex-shrink-0"
                      >
                        <DocumentTextIcon v-if="selectedFileName" class="w-4 h-4 text-mint-600 dark:text-mint-400" />
                        <ArrowUpTrayIcon v-else class="w-4 h-4" />
                      </div>
                      <div class="min-w-0">
                        <p class="text-sm font-medium text-[var(--text-primary)] truncate">
                          {{ selectedFileName || 'Upload a .csv file' }}
                        </p>
                        <p class="text-xs text-[var(--text-muted)]">
                          {{ selectedFileName ? 'Click to replace file' : 'Drop here or click to browse (max 5 MB)' }}
                        </p>
                      </div>
                    </div>

                    <button
                      v-if="csvText"
                      type="button"
                      class="px-2.5 py-1 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150 flex-shrink-0"
                      @click.stop="handleClearInput"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <!-- Raw CSV Textarea -->
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between">
                    <label for="csv-raw-input" class="eyebrow">
                      Or paste CSV content
                    </label>
                    <span
                      v-if="csvText.trim()"
                      class="text-[11px] tabular-nums text-[var(--text-muted)]"
                    >
                      {{ csvText.trim().split(/\r?\n/).length }} lines
                    </span>
                  </div>
                  <textarea
                    id="csv-raw-input"
                    v-model="csvText"
                    rows="7"
                    spellcheck="false"
                    :disabled="importing"
                    :placeholder="SAMPLE_PLACEHOLDER"
                    class="w-full px-3.5 py-2.5 rounded-xl bg-[var(--bg-canvas)] border border-hairline focus:border-hairline-hover font-mono text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)]/55 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 resize-y disabled:opacity-60"
                  />
                </div>
              </template>
            </div>

            <!-- Footer -->
            <div class="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-hairline bg-[var(--bg-elevated)]/40">
              <template v-if="result">
                <button
                  type="button"
                  class="px-4 py-2 text-sm font-medium rounded-xl bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-hairline hover:border-hairline-hover transition-colors duration-150"
                  @click="handleImportAnother"
                >
                  Import another
                </button>
                <button
                  type="button"
                  class="px-4 py-2 text-sm font-semibold rounded-xl bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
                  @click="handleClose"
                >
                  Done
                </button>
              </template>

              <template v-else>
                <button
                  type="button"
                  class="px-4 py-2 text-sm font-medium rounded-xl bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-hairline hover:border-hairline-hover transition-colors duration-150 disabled:opacity-50"
                  :disabled="importing"
                  @click="handleClose"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  class="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 disabled:opacity-50 disabled:pointer-events-none"
                  :disabled="!canSubmit"
                  @click="handleSubmit"
                >
                  <span
                    v-if="importing"
                    class="w-3.5 h-3.5 border-2 border-obsidian-950/30 border-t-obsidian-950 rounded-full animate-spin"
                  />
                  <span>{{ importing ? 'Importing...' : 'Import CSV' }}</span>
                </button>
              </template>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>
