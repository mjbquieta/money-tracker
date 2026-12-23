<script setup lang="ts">
import { CheckIcon, PlusIcon } from '@heroicons/vue/24/outline';
import type { TransactionType } from '~/types';
import { CATEGORY_COLORS, CATEGORY_ICONS } from '~/utils/format';

interface Props {
  modelValue: string;
  type: TransactionType;
  allowCreate?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  allowCreate: true,
});

const emit = defineEmits<{
  (e: 'update:modelValue', value: string): void;
}>();

const categoryStore = useCategoryStore();

const inlineCategoryInputRef = ref<HTMLInputElement | null>(null);
const inlineSubcategoryInputRef = ref<HTMLInputElement | null>(null);

// Inline "+ New" top-level category state
const showInlineCategory = ref(false);
const creatingCategory = ref(false);
const inlineCategoryError = ref<string | string[] | null>(null);
const newCategory = reactive({
  name: '',
  color: CATEGORY_COLORS[0]!.hex,
  icon: CATEGORY_ICONS[0].key as string,
});

// Inline "+ Subcategory" state
const showInlineSubcategory = ref(false);
const creatingSubcategory = ref(false);
const inlineSubcategoryError = ref<string | string[] | null>(null);
const newSubcategoryName = ref('');

const parentCategories = computed(() =>
  props.type === 'INCOME'
    ? categoryStore.parentIncomeCategories
    : categoryStore.parentExpenseCategories,
);

const selectedParentId = computed<string | null>(() => {
  if (!props.modelValue) return null;
  const rootId = categoryStore.getRootCategoryId(props.modelValue);
  if (!rootId) return null;
  return parentCategories.value.some((c) => c.id === rootId) ? rootId : null;
});

const selectedParent = computed(() =>
  selectedParentId.value
    ? parentCategories.value.find((c) => c.id === selectedParentId.value) ?? null
    : null,
);

const subcategories = computed(() =>
  selectedParentId.value
    ? categoryStore.getSubcategories(selectedParentId.value)
    : [],
);

const showSubcategoryRow = computed(
  () =>
    Boolean(selectedParent.value) &&
    (subcategories.value.length > 0 || props.allowCreate),
);

const hasOpenInlineForm = computed(
  () => showInlineCategory.value || showInlineSubcategory.value,
);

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

function selectParent(parentId: string) {
  if (selectedParentId.value !== parentId) {
    cancelInlineSubcategory();
  }
  emit('update:modelValue', parentId);
}

function selectSubcategory(categoryId: string) {
  emit('update:modelValue', categoryId);
}

function openInlineCategory() {
  cancelInlineSubcategory();
  inlineCategoryError.value = null;
  newCategory.name = '';
  newCategory.color =
    props.type === 'INCOME' ? '#10B981' : CATEGORY_COLORS[7]!.hex;
  newCategory.icon = props.type === 'INCOME' ? 'banknotes' : 'tag';
  showInlineCategory.value = true;
  nextTick(() => {
    inlineCategoryInputRef.value?.focus();
  });
}

function cancelInlineCategory() {
  showInlineCategory.value = false;
  inlineCategoryError.value = null;
}

function openInlineSubcategory() {
  cancelInlineCategory();
  inlineSubcategoryError.value = null;
  newSubcategoryName.value = '';
  showInlineSubcategory.value = true;
  nextTick(() => {
    inlineSubcategoryInputRef.value?.focus();
  });
}

function cancelInlineSubcategory() {
  showInlineSubcategory.value = false;
  inlineSubcategoryError.value = null;
  newSubcategoryName.value = '';
}

function closeInlineForms() {
  cancelInlineCategory();
  cancelInlineSubcategory();
}

async function handleCreateCategory() {
  const trimmedName = newCategory.name.trim();
  if (!trimmedName || creatingCategory.value) return;

  creatingCategory.value = true;
  inlineCategoryError.value = null;

  const { data, error: apiError } = await categoryStore.createCategory({
    name: trimmedName,
    type: props.type,
    color: newCategory.color,
    icon: newCategory.icon,
  });

  creatingCategory.value = false;

  if (apiError) {
    inlineCategoryError.value = apiError.message;
    return;
  }

  if (data) {
    emit('update:modelValue', data.id);
    showInlineCategory.value = false;
    newCategory.name = '';
  }
}

async function handleCreateSubcategory() {
  const trimmedName = newSubcategoryName.value.trim();
  if (!trimmedName || !selectedParent.value || creatingSubcategory.value) {
    return;
  }

  creatingSubcategory.value = true;
  inlineSubcategoryError.value = null;

  const { data, error: apiError } = await categoryStore.createCategory({
    name: trimmedName,
    type: props.type,
    parentId: selectedParent.value.id,
  });

  creatingSubcategory.value = false;

  if (apiError) {
    inlineSubcategoryError.value = apiError.message;
    return;
  }

  if (data) {
    emit('update:modelValue', data.id);
    showInlineSubcategory.value = false;
    newSubcategoryName.value = '';
  }
}

watch(
  () => props.type,
  () => {
    closeInlineForms();
  },
);

watch(selectedParentId, () => cancelInlineSubcategory());

defineExpose({
  hasOpenInlineForm,
  closeInlineForms,
});
</script>

<template>
  <div>
    <div class="flex items-center justify-between mb-2.5">
      <span class="eyebrow">Category</span>
      <span
        v-if="parentCategories.length > 0"
        class="text-[11px] text-[var(--text-muted)] tabular-nums"
      >
        {{ parentCategories.length }} available
      </span>
    </div>

    <!-- Loading skeleton -->
    <div
      v-if="categoryStore.loading && parentCategories.length === 0"
      class="flex flex-wrap gap-2"
    >
      <div
        v-for="n in 5"
        :key="n"
        class="h-8 w-24 rounded-full bg-[var(--bg-elevated)] animate-pulse"
      />
    </div>

    <!-- Row 1: Top-level category chips + optional "+ New" -->
    <div v-else class="flex flex-wrap gap-1.5">
      <button
        v-for="cat in parentCategories"
        :key="cat.id"
        type="button"
        :aria-pressed="selectedParentId === cat.id"
        :class="[
          'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full text-xs font-medium border transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
          selectedParentId === cat.id
            ? 'font-semibold'
            : 'bg-[var(--bg-canvas)] border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-hairline-hover',
        ]"
        :style="getCategoryChipStyle(cat.color, selectedParentId === cat.id)"
        @click="selectParent(cat.id)"
      >
        <span
          class="w-2 h-2 rounded-full flex-shrink-0"
          :style="{ backgroundColor: cat.color }"
        />
        <span>{{ cat.name }}</span>
      </button>

      <!-- Inline "+ New" top-level category chip -->
      <button
        v-if="allowCreate"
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

    <!-- Row 2: Secondary Subcategory Strip -->
    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0 -translate-y-1"
      enter-to-class="opacity-100 translate-y-0"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="opacity-100 translate-y-0"
      leave-to-class="opacity-0 -translate-y-1"
    >
      <div
        v-if="showSubcategoryRow && selectedParent"
        class="mt-2.5 bg-[var(--bg-canvas)] border border-hairline rounded-xl p-2.5 space-y-2.5"
      >
        <div class="flex items-center justify-between gap-2">
          <span class="text-[10.5px] uppercase tracking-wider font-medium text-[var(--text-muted)]">
            Subcategory
          </span>
          <span
            v-if="subcategories.length > 0"
            class="text-[11px] text-[var(--text-muted)] tabular-nums"
          >
            {{ subcategories.length }}
            {{ subcategories.length === 1 ? 'subcategory' : 'subcategories' }}
          </span>
        </div>

        <div class="flex flex-wrap gap-1.5">
          <!-- General (Parent) chip -->
          <button
            type="button"
            :aria-pressed="modelValue === selectedParent.id"
            :class="[
              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
              modelValue === selectedParent.id
                ? 'font-semibold'
                : 'bg-[var(--bg-surface)] border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-hairline-hover',
            ]"
            :style="
              getCategoryChipStyle(
                selectedParent.color,
                modelValue === selectedParent.id,
              )
            "
            @click="selectSubcategory(selectedParent.id)"
          >
            <span>General ({{ selectedParent.name }})</span>
          </button>

          <!-- Child subcategory chips -->
          <button
            v-for="sub in subcategories"
            :key="sub.id"
            type="button"
            :aria-pressed="modelValue === sub.id"
            :class="[
              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium border transition-all duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
              modelValue === sub.id
                ? 'font-semibold'
                : 'bg-[var(--bg-surface)] border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-hairline-hover',
            ]"
            :style="getCategoryChipStyle(sub.color, modelValue === sub.id)"
            @click="selectSubcategory(sub.id)"
          >
            <span
              class="w-1.5 h-1.5 rounded-full flex-shrink-0"
              :style="{ backgroundColor: sub.color }"
            />
            <span>{{ sub.name }}</span>
          </button>

          <!-- Inline "+ Subcategory" chip -->
          <button
            v-if="allowCreate"
            type="button"
            :class="[
              'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium border border-dashed transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
              showInlineSubcategory
                ? 'border-mint-500/50 bg-mint-500/10 text-mint-600 dark:text-mint-400'
                : 'border-hairline hover:border-hairline-hover text-[var(--text-muted)] hover:text-[var(--text-primary)]',
            ]"
            @click="
              showInlineSubcategory
                ? cancelInlineSubcategory()
                : openInlineSubcategory()
            "
          >
            <PlusIcon class="w-3 h-3" />
            <span>Subcategory</span>
          </button>
        </div>

        <!-- Inline "+ Subcategory" name-only form -->
        <Transition
          enter-active-class="transition duration-150 ease-out"
          enter-from-class="opacity-0 -translate-y-1"
          enter-to-class="opacity-100 translate-y-0"
          leave-active-class="transition duration-100 ease-in"
          leave-from-class="opacity-100 translate-y-0"
          leave-to-class="opacity-0 -translate-y-1"
        >
          <div
            v-if="showInlineSubcategory"
            class="pt-2 border-t border-hairline space-y-2"
          >
            <UiBaseAlert
              v-if="inlineSubcategoryError"
              type="error"
              :message="inlineSubcategoryError"
            />

            <div class="flex items-center gap-1.5">
              <input
                ref="inlineSubcategoryInputRef"
                v-model="newSubcategoryName"
                type="text"
                maxlength="40"
                :placeholder="`New under ${selectedParent.name} (e.g. Gasoline)`"
                class="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg bg-[var(--bg-surface)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60"
                @keydown.enter.prevent="handleCreateSubcategory"
              />
              <button
                type="button"
                class="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)] flex-shrink-0"
                :disabled="creatingSubcategory"
                @click="cancelInlineSubcategory"
              >
                Cancel
              </button>
              <button
                type="button"
                class="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150 disabled:opacity-50 flex-shrink-0"
                :disabled="creatingSubcategory || !newSubcategoryName.trim()"
                @click="handleCreateSubcategory"
              >
                <span
                  v-if="creatingSubcategory"
                  class="w-3 h-3 border-2 border-obsidian-950/30 border-t-obsidian-950 rounded-full animate-spin"
                />
                <span>Add</span>
              </button>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>

    <!-- Inline New Top-Level Category Panel -->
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
            New {{ type === 'INCOME' ? 'Income' : 'Expense' }} Category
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
                  : 'border-transparent hover:bg-[var(--bg-elevated)]',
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
</template>
