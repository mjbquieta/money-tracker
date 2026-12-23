<script setup lang="ts">
import {
  CheckIcon,
  CurrencyDollarIcon,
  EyeIcon,
  EyeSlashIcon,
  LockClosedIcon,
  MoonIcon,
  PencilSquareIcon,
  PlusIcon,
  ShieldCheckIcon,
  SunIcon,
  SwatchIcon,
  TagIcon,
  TrashIcon,
  UserIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline';
import type {
  Category,
  CreateCategoryPayload,
  TransactionType,
  UpdateCategoryPayload,
  UpdateProfilePayload,
} from '~/types';
import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  SUPPORTED_CURRENCIES,
  formatCurrency,
} from '~/utils/format';

definePageMeta({
  middleware: 'auth',
});

useHead({
  title: 'Settings',
});

type SettingsTab = 'general' | 'categories' | 'security';

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const categoryStore = useCategoryStore();
const { isDark, setTheme } = useTheme();

function resolveInitialTab(): SettingsTab {
  const q = route.query.tab;
  if (q === 'categories' || q === 'security' || q === 'general') {
    return q;
  }
  return 'general';
}

const activeTab = ref<SettingsTab>(resolveInitialTab());

function selectTab(tab: SettingsTab) {
  activeTab.value = tab;
  if (route.query.tab !== tab) {
    router.replace({ query: { ...route.query, tab } });
  }
}

watch(
  () => route.query.tab,
  (tab) => {
    if (tab === 'general' || tab === 'categories' || tab === 'security') {
      activeTab.value = tab;
    }
  },
);

// --- General: Currency & Appearance ---
const selectedCurrency = ref(authStore.currency || 'USD');
const currencySaving = ref(false);
const generalError = ref<string | string[] | null>(null);
const generalSuccess = ref<string | null>(null);

watch(
  () => authStore.currency,
  (next) => {
    if (next) {
      selectedCurrency.value = next;
    }
  },
  { immediate: true },
);

const currencySymbol = computed(() => {
  const code = authStore.currency || 'USD';
  return SUPPORTED_CURRENCIES.find((c) => c.code === code)?.symbol ?? '$';
});

const hasCurrencyChanges = computed(
  () => selectedCurrency.value !== (authStore.currency || 'USD'),
);

async function handleSaveCurrency() {
  if (!hasCurrencyChanges.value || currencySaving.value) return;

  generalError.value = null;
  generalSuccess.value = null;
  currencySaving.value = true;

  const result = await authStore.updateSettings({
    currency: selectedCurrency.value,
  });

  currencySaving.value = false;

  if (!result.success && result.error) {
    generalError.value = result.error.message;
    return;
  }

  generalSuccess.value = `Display currency updated to ${selectedCurrency.value}.`;
  setTimeout(() => {
    generalSuccess.value = null;
  }, 3000);
}

// --- Categories ---
const categoryError = ref<string | string[] | null>(null);
const categorySuccess = ref<string | null>(null);

const categoryModalOpen = ref(false);
const editingCategory = ref<Category | null>(null);
const creatingSubcategoryParent = ref<Category | null>(null);
const categorySaving = ref(false);
const categoryModalError = ref<string | string[] | null>(null);
const categoryNameInputRef = ref<HTMLInputElement | null>(null);

const categoryForm = reactive({
  type: 'EXPENSE' as TransactionType,
  parentId: '',
  name: '',
  color: CATEGORY_COLORS[0]!.hex,
  icon: CATEGORY_ICONS[0].key as string,
  monthlyLimit: '',
});

const showDeleteCategoryConfirm = ref(false);
const categoryToDelete = ref<Category | null>(null);
const categoryDeleting = ref(false);

const sortedParentExpenseCategories = computed(() =>
  [...categoryStore.parentExpenseCategories].sort((a, b) =>
    a.name.localeCompare(b.name),
  ),
);

const sortedParentIncomeCategories = computed(() =>
  [...categoryStore.parentIncomeCategories].sort((a, b) =>
    a.name.localeCompare(b.name),
  ),
);

function getSortedSubcategories(parentId: string): Category[] {
  return [...categoryStore.getSubcategories(parentId)].sort((a, b) =>
    a.name.localeCompare(b.name),
  );
}

const availableParentCategories = computed(() => {
  const list =
    categoryForm.type === 'EXPENSE'
      ? categoryStore.parentExpenseCategories
      : categoryStore.parentIncomeCategories;
  return [...list]
    .filter((c) => c.id !== editingCategory.value?.id)
    .sort((a, b) => a.name.localeCompare(b.name));
});

const editingHasSubcategories = computed(() =>
  editingCategory.value
    ? categoryStore.getSubcategories(editingCategory.value.id).length > 0
    : false,
);

const isParentSelectLocked = computed(() => {
  if (!editingCategory.value) return false;
  return editingCategory.value.isDefault || editingHasSubcategories.value;
});

const parentLockNote = computed(() => {
  if (!editingCategory.value) return null;
  if (editingCategory.value.isDefault) {
    return 'Default categories must stay top-level.';
  }
  if (editingHasSubcategories.value) {
    return 'Categories with active subcategories must stay top-level.';
  }
  return null;
});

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

function handleMonthlyLimitInput(event: Event) {
  const input = event.target as HTMLInputElement;
  const cleaned = sanitizeDecimalInput(input.value);
  categoryForm.monthlyLimit = cleaned;
  input.value = cleaned;
}

function openCreateCategoryModal(type: TransactionType = 'EXPENSE') {
  categoryError.value = null;
  categoryModalError.value = null;
  editingCategory.value = null;
  creatingSubcategoryParent.value = null;
  categoryForm.type = type;
  categoryForm.parentId = '';
  categoryForm.name = '';
  categoryForm.color =
    type === 'INCOME' ? CATEGORY_COLORS[0]!.hex : CATEGORY_COLORS[7]!.hex;
  categoryForm.icon = type === 'INCOME' ? 'banknotes' : 'tag';
  categoryForm.monthlyLimit = '';
  categoryModalOpen.value = true;

  nextTick(() => {
    categoryNameInputRef.value?.focus();
  });
}

function openCreateSubcategoryModal(parent: Category) {
  categoryError.value = null;
  categoryModalError.value = null;
  editingCategory.value = null;
  creatingSubcategoryParent.value = parent;
  categoryForm.type = parent.type;
  categoryForm.parentId = parent.id;
  categoryForm.name = '';
  categoryForm.color = parent.color || CATEGORY_COLORS[0]!.hex;
  categoryForm.icon =
    parent.icon || (parent.type === 'INCOME' ? 'banknotes' : 'tag');
  categoryForm.monthlyLimit = '';
  categoryModalOpen.value = true;

  nextTick(() => {
    categoryNameInputRef.value?.focus();
  });
}

function openEditCategoryModal(category: Category) {
  categoryError.value = null;
  categoryModalError.value = null;
  creatingSubcategoryParent.value = null;
  editingCategory.value = category;
  categoryForm.type = category.type;
  categoryForm.parentId = category.parentId ?? '';
  categoryForm.name = category.name;
  categoryForm.color = category.color || CATEGORY_COLORS[0]!.hex;
  categoryForm.icon = category.icon || 'tag';
  categoryForm.monthlyLimit =
    category.type === 'EXPENSE' && category.monthlyLimit !== null
      ? String(category.monthlyLimit)
      : '';
  categoryModalOpen.value = true;

  nextTick(() => {
    categoryNameInputRef.value?.focus();
  });
}

function closeCategoryModal() {
  if (categorySaving.value) return;
  categoryModalOpen.value = false;
  editingCategory.value = null;
  creatingSubcategoryParent.value = null;
  categoryModalError.value = null;
}

function handleModalTypeChange(nextType: TransactionType) {
  if (creatingSubcategoryParent.value || editingCategory.value) return;
  categoryForm.type = nextType;
  categoryForm.parentId = '';
  if (nextType === 'INCOME') {
    categoryForm.monthlyLimit = '';
  }
  categoryModalError.value = null;
}

async function handleSaveCategory() {
  if (categorySaving.value) return;

  const trimmedName = categoryForm.name.trim();
  if (!trimmedName) {
    categoryModalError.value = 'Category name is required.';
    categoryNameInputRef.value?.focus();
    return;
  }

  const nextParentId = isParentSelectLocked.value
    ? null
    : categoryForm.parentId || null;

  let parsedLimit: number | null = null;
  if (
    categoryForm.type === 'EXPENSE' &&
    nextParentId === null &&
    categoryForm.monthlyLimit.trim()
  ) {
    const num = Number(categoryForm.monthlyLimit.trim());
    if (!Number.isFinite(num) || num <= 0) {
      categoryModalError.value = 'Monthly limit must be greater than 0.';
      return;
    }
    parsedLimit = Math.round(num * 100) / 100;
  }

  categoryModalError.value = null;
  categorySuccess.value = null;
  categorySaving.value = true;

  if (editingCategory.value) {
    const payload: UpdateCategoryPayload = {
      name: trimmedName,
      color: categoryForm.color,
      icon: categoryForm.icon,
      ...(!isParentSelectLocked.value ? { parentId: nextParentId } : {}),
      ...(editingCategory.value.type === 'EXPENSE'
        ? nextParentId !== null
          ? editingCategory.value.monthlyLimit !== null
            ? { monthlyLimit: null }
            : {}
          : { monthlyLimit: parsedLimit }
        : {}),
    };

    const { error: apiError } = await categoryStore.updateCategory(
      editingCategory.value.id,
      payload,
    );

    categorySaving.value = false;

    if (apiError) {
      categoryModalError.value = apiError.message;
      return;
    }

    categoryModalOpen.value = false;
    editingCategory.value = null;
    categorySuccess.value = `Updated "${trimmedName}".`;
  } else {
    const payload: CreateCategoryPayload = {
      name: trimmedName,
      type: categoryForm.type,
      color: categoryForm.color,
      icon: categoryForm.icon,
      ...(nextParentId !== null ? { parentId: nextParentId } : {}),
      ...(categoryForm.type === 'EXPENSE' &&
      nextParentId === null &&
      parsedLimit !== null
        ? { monthlyLimit: parsedLimit }
        : {}),
    };

    const { error: apiError } = await categoryStore.createCategory(payload);

    categorySaving.value = false;

    if (apiError) {
      categoryModalError.value = apiError.message;
      return;
    }

    categoryModalOpen.value = false;
    creatingSubcategoryParent.value = null;
    categorySuccess.value = `Created "${trimmedName}".`;
  }

  setTimeout(() => {
    categorySuccess.value = null;
  }, 3000);
}

function promptDeleteCategory(category: Category) {
  if (category.isDefault) return;
  categoryError.value = null;
  categorySuccess.value = null;
  categoryToDelete.value = category;
  showDeleteCategoryConfirm.value = true;
}

async function handleDeleteCategory() {
  if (!categoryToDelete.value || categoryDeleting.value) return;

  const target = categoryToDelete.value;
  categoryDeleting.value = true;
  categoryError.value = null;

  const result = await categoryStore.deleteCategory(target.id);

  categoryDeleting.value = false;
  showDeleteCategoryConfirm.value = false;
  categoryToDelete.value = null;

  if (!result.success && result.error) {
    categoryError.value = result.error.message;
    return;
  }

  categorySuccess.value = `Deleted "${target.name}".`;
  setTimeout(() => {
    categorySuccess.value = null;
  }, 3000);
}

// --- Account & Security: Profile & Password ---
const securityError = ref<string | string[] | null>(null);
const securitySuccess = ref<string | null>(null);

const isEditingProfile = ref(false);
const profileLoading = ref(false);
const profileForm = reactive({
  name: authStore.user?.name || '',
  username: authStore.user?.username || '',
});

watch(
  () => authStore.user,
  (newUser) => {
    if (newUser && !isEditingProfile.value) {
      profileForm.name = newUser.name || '';
      profileForm.username = newUser.username || '';
    }
  },
  { immediate: true },
);

const hasProfileChanges = computed(() => {
  return (
    profileForm.name.trim() !== (authStore.user?.name || '') ||
    profileForm.username.trim() !== (authStore.user?.username || '')
  );
});

function startEditingProfile() {
  securityError.value = null;
  profileForm.name = authStore.user?.name || '';
  profileForm.username = authStore.user?.username || '';
  isEditingProfile.value = true;
}

function cancelEditingProfile() {
  profileForm.name = authStore.user?.name || '';
  profileForm.username = authStore.user?.username || '';
  isEditingProfile.value = false;
}

async function handleUpdateProfile() {
  const trimmedName = profileForm.name.trim();
  const trimmedUsername = profileForm.username.trim();
  if (!trimmedName || !trimmedUsername) {
    securityError.value = 'Name and username are required.';
    return;
  }

  const payload: UpdateProfilePayload = {};
  if (trimmedName !== (authStore.user?.name ?? '')) {
    payload.name = trimmedName;
  }
  if (trimmedUsername !== (authStore.user?.username ?? '')) {
    payload.username = trimmedUsername;
  }

  if (Object.keys(payload).length === 0) {
    isEditingProfile.value = false;
    return;
  }

  securityError.value = null;
  securitySuccess.value = null;
  profileLoading.value = true;

  const result = await authStore.updateProfile(payload);

  profileLoading.value = false;

  if (!result.success && result.error) {
    securityError.value = result.error.message;
    return;
  }

  isEditingProfile.value = false;
  securitySuccess.value = 'Profile updated.';
  setTimeout(() => {
    securitySuccess.value = null;
  }, 3000);
}

const showPasswordForm = ref(false);
const passwordLoading = ref(false);
const showCurrentPassword = ref(false);
const showNewPassword = ref(false);
const showConfirmPassword = ref(false);

const passwordForm = reactive({
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
});

function resetPasswordForm() {
  passwordForm.currentPassword = '';
  passwordForm.newPassword = '';
  passwordForm.confirmPassword = '';
  showCurrentPassword.value = false;
  showNewPassword.value = false;
  showConfirmPassword.value = false;
  showPasswordForm.value = false;
}

async function handleChangePassword() {
  securityError.value = null;
  securitySuccess.value = null;

  if (
    !passwordForm.currentPassword ||
    !passwordForm.newPassword ||
    !passwordForm.confirmPassword
  ) {
    securityError.value = 'All password fields are required.';
    return;
  }

  if (passwordForm.newPassword !== passwordForm.confirmPassword) {
    securityError.value = 'New passwords do not match.';
    return;
  }

  if (passwordForm.newPassword.length < 4) {
    securityError.value = 'New password must be at least 4 characters.';
    return;
  }

  passwordLoading.value = true;

  const result = await authStore.changePassword({
    currentPassword: passwordForm.currentPassword,
    newPassword: passwordForm.newPassword,
  });

  passwordLoading.value = false;

  if (!result.success && result.error) {
    securityError.value = result.error.message;
    return;
  }

  resetPasswordForm();
  securitySuccess.value = 'Password updated successfully.';
  setTimeout(() => {
    securitySuccess.value = null;
  }, 3000);
}

function formatDate(dateString: string | undefined): string {
  if (!dateString) return '—';
  return new Date(dateString).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function handleKeydown(event: KeyboardEvent) {
  if (
    event.key === 'Escape' &&
    categoryModalOpen.value &&
    !showDeleteCategoryConfirm.value
  ) {
    closeCategoryModal();
  }
}

onMounted(() => {
  categoryStore.fetchCategories();
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
    <!-- Page Header -->
    <div class="flex flex-wrap items-end justify-between gap-4">
      <div>
        <p class="eyebrow">PREFERENCES</p>
        <h1 class="mt-1 text-2xl sm:text-[28px] font-semibold tracking-tight text-[var(--text-primary)]">
          Settings
        </h1>
      </div>

      <!-- Segmented Section Tabs -->
      <div
        role="tablist"
        aria-label="Settings sections"
        class="inline-flex items-center gap-0.5 p-1 rounded-full bg-[var(--bg-surface)] border border-hairline"
      >
        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'general'"
          :class="[
            'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
            activeTab === 'general'
              ? 'bg-[var(--bg-pill)] text-[var(--text-primary)] font-semibold'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          ]"
          @click="selectTab('general')"
        >
          <SwatchIcon class="w-3.5 h-3.5" />
          <span>General</span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'categories'"
          :class="[
            'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
            activeTab === 'categories'
              ? 'bg-[var(--bg-pill)] text-[var(--text-primary)] font-semibold'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          ]"
          @click="selectTab('categories')"
        >
          <TagIcon class="w-3.5 h-3.5" />
          <span>Categories</span>
        </button>

        <button
          type="button"
          role="tab"
          :aria-selected="activeTab === 'security'"
          :class="[
            'inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
            activeTab === 'security'
              ? 'bg-[var(--bg-pill)] text-[var(--text-primary)] font-semibold'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
          ]"
          @click="selectTab('security')"
        >
          <ShieldCheckIcon class="w-3.5 h-3.5" />
          <span>Account &amp; Security</span>
        </button>
      </div>
    </div>

    <!-- ==================== GENERAL TAB ==================== -->
    <div v-if="activeTab === 'general'" class="space-y-4">
      <UiBaseAlert v-if="generalError" type="error" :message="generalError" />
      <UiBaseAlert v-if="generalSuccess" type="success" :message="generalSuccess" />

      <!-- Display Currency -->
      <section class="bento-card p-5 sm:p-6 space-y-5">
        <div class="flex items-start gap-3.5">
          <div
            class="w-9 h-9 rounded-xl bg-mint-500/10 border border-mint-500/20 text-mint-600 dark:text-mint-400 flex items-center justify-center flex-shrink-0"
          >
            <CurrencyDollarIcon class="w-4 h-4" />
          </div>
          <div>
            <p class="eyebrow">CURRENCY</p>
            <h2 class="mt-0.5 text-base font-semibold text-[var(--text-primary)]">
              Display Currency
            </h2>
            <p class="text-xs text-[var(--text-secondary)] mt-0.5">
              Choose the currency symbol and formatting used across Overview, Activity, Budgets, and Recurring.
            </p>
          </div>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-end gap-3 pt-1">
          <div class="flex-1 sm:max-w-xs">
            <label
              for="settings-currency"
              class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Preferred currency
            </label>
            <select
              id="settings-currency"
              v-model="selectedCurrency"
              class="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
            >
              <option
                v-for="curr in SUPPORTED_CURRENCIES"
                :key="curr.code"
                :value="curr.code"
              >
                {{ curr.symbol }} {{ curr.code }} — {{ curr.name }}
              </option>
            </select>
          </div>

          <button
            type="button"
            class="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 disabled:opacity-45 disabled:cursor-not-allowed"
            :disabled="currencySaving || !hasCurrencyChanges"
            @click="handleSaveCurrency"
          >
            <span
              v-if="currencySaving"
              class="w-3.5 h-3.5 border-2 border-obsidian-950/30 border-t-obsidian-950 rounded-full animate-spin"
            />
            <CheckIcon v-else class="w-4 h-4 stroke-[2.25]" />
            <span>{{ hasCurrencyChanges ? 'Save Currency' : 'Saved' }}</span>
          </button>
        </div>
      </section>

      <!-- Appearance -->
      <section class="bento-card p-5 sm:p-6">
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="flex items-start gap-3.5">
            <div
              class="w-9 h-9 rounded-xl bg-[var(--bg-elevated)] border border-hairline text-[var(--text-primary)] flex items-center justify-center flex-shrink-0"
            >
              <MoonIcon v-if="isDark" class="w-4 h-4" />
              <SunIcon v-else class="w-4 h-4" />
            </div>
            <div>
              <p class="eyebrow">APPEARANCE</p>
              <h2 class="mt-0.5 text-base font-semibold text-[var(--text-primary)]">
                Theme
              </h2>
              <p class="text-xs text-[var(--text-secondary)] mt-0.5">
                Dark Obsidian is the default; switch to Light anytime.
              </p>
            </div>
          </div>

          <!-- Dark / Light Segmented Toggle -->
          <div
            role="group"
            aria-label="Appearance theme"
            class="inline-flex items-center p-1 rounded-xl bg-[var(--bg-canvas)] border border-hairline self-start sm:self-auto"
          >
            <button
              type="button"
              :aria-pressed="isDark"
              :class="[
                'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                isDark
                  ? 'bg-[var(--bg-pill)] text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              ]"
              @click="setTheme('dark')"
            >
              <MoonIcon class="w-3.5 h-3.5" />
              <span>Dark</span>
            </button>

            <button
              type="button"
              :aria-pressed="!isDark"
              :class="[
                'inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                !isDark
                  ? 'bg-[var(--bg-pill)] text-[var(--text-primary)] font-semibold'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              ]"
              @click="setTheme('light')"
            >
              <SunIcon class="w-3.5 h-3.5" />
              <span>Light</span>
            </button>
          </div>
        </div>
      </section>
    </div>

    <!-- ==================== CATEGORIES TAB ==================== -->
    <div v-else-if="activeTab === 'categories'" class="space-y-5">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <p class="text-xs sm:text-sm text-[var(--text-secondary)]">
          Customize icons, colors, and monthly expense limits. Default categories can be renamed or budgeted, while custom categories can also be deleted.
        </p>
        <button
          type="button"
          class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
          @click="openCreateCategoryModal('EXPENSE')"
        >
          <PlusIcon class="w-3.5 h-3.5 stroke-[2.5]" />
          <span>New Category</span>
        </button>
      </div>

      <UiBaseAlert v-if="categoryError" type="error" :message="categoryError" />
      <UiBaseAlert v-if="categorySuccess" type="success" :message="categorySuccess" />

      <!-- Skeleton -->
      <div
        v-if="categoryStore.loading && categoryStore.categories.length === 0"
        class="space-y-4 animate-pulse"
      >
        <div
          v-for="i in 2"
          :key="i"
          class="bento-card p-5 space-y-3"
        >
          <div class="h-3.5 w-36 rounded bg-[var(--bg-elevated)]" />
          <div v-for="j in 3" :key="j" class="h-12 rounded-xl bg-[var(--bg-elevated)]" />
        </div>
      </div>

      <template v-else>
        <!-- Expense Categories -->
        <section class="bento-card overflow-hidden">
          <div class="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <span class="w-2 h-2 rounded-full bg-coral-500" />
              <h2 class="eyebrow">EXPENSE CATEGORIES</h2>
              <span class="text-xs text-[var(--text-muted)] tabular-nums">
                {{ categoryStore.expenseCategories.length }}
              </span>
            </div>
            <button
              type="button"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)] border border-hairline hover:border-hairline-hover text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
              @click="openCreateCategoryModal('EXPENSE')"
            >
              <PlusIcon class="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>

          <div
            v-if="sortedParentExpenseCategories.length === 0"
            class="px-5 py-8 text-center text-xs text-[var(--text-muted)]"
          >
            No expense categories yet.
          </div>

          <div v-else class="divide-y divide-[var(--border-hairline)]">
            <div
              v-for="category in sortedParentExpenseCategories"
              :key="category.id"
            >
              <div
                class="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-[var(--bg-elevated)] transition-colors duration-150"
              >
                <div class="flex items-center gap-3 min-w-0">
                  <UiCategoryIcon
                    :icon="category.icon"
                    :color="category.color"
                    size="md"
                  />
                  <div class="min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                      <span class="text-sm font-medium text-[var(--text-primary)] truncate">
                        {{ category.name }}
                      </span>
                      <span
                        v-if="category.isDefault"
                        class="px-2 py-0.5 text-[10.5px] font-medium rounded-full bg-[var(--bg-elevated)] border border-hairline text-[var(--text-muted)]"
                      >
                        Default
                      </span>
                    </div>
                    <p
                      v-if="category.monthlyLimit !== null"
                      class="text-xs text-[var(--text-secondary)] tabular-nums mt-0.5"
                    >
                      Monthly cap:
                      <span class="font-medium text-[var(--text-primary)]">
                        {{ formatCurrency(category.monthlyLimit, authStore.currency) }}
                      </span>
                    </p>
                    <p v-else class="text-xs text-[var(--text-muted)] mt-0.5">
                      No monthly cap
                    </p>
                  </div>
                </div>

                <div class="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    :aria-label="`Add subcategory under ${category.name}`"
                    title="Add subcategory"
                    class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] border border-transparent hover:border-hairline transition-colors duration-150"
                    @click="openCreateSubcategoryModal(category)"
                  >
                    <PlusIcon class="w-3.5 h-3.5" />
                    <span class="sm:hidden">Sub</span>
                    <span class="hidden sm:inline">Subcategory</span>
                  </button>
                  <button
                    type="button"
                    :aria-label="`Edit ${category.name}`"
                    title="Edit category"
                    class="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] transition-colors duration-150"
                    @click="openEditCategoryModal(category)"
                  >
                    <PencilSquareIcon class="w-4 h-4" />
                  </button>
                  <button
                    v-if="!category.isDefault"
                    type="button"
                    :aria-label="`Delete ${category.name}`"
                    title="Delete category"
                    class="p-2 rounded-lg text-[var(--text-muted)] hover:text-coral-600 dark:hover:text-coral-400 hover:bg-coral-500/10 transition-colors duration-150"
                    @click="promptDeleteCategory(category)"
                  >
                    <TrashIcon class="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div
                v-if="getSortedSubcategories(category.id).length > 0"
                class="ml-8 sm:ml-9 mr-4 sm:mr-5 mb-3 pl-3.5 border-l border-hairline space-y-1"
              >
                <div
                  v-for="sub in getSortedSubcategories(category.id)"
                  :key="sub.id"
                  class="px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-3 hover:bg-[var(--bg-elevated)] transition-colors duration-150"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <UiCategoryIcon
                      :icon="sub.icon"
                      :color="sub.color"
                      size="sm"
                    />
                    <span class="text-xs sm:text-sm font-medium text-[var(--text-primary)] truncate">
                      {{ sub.name }}
                    </span>
                  </div>

                  <div class="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      :aria-label="`Edit ${sub.name}`"
                      title="Edit subcategory"
                      class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] transition-colors duration-150"
                      @click="openEditCategoryModal(sub)"
                    >
                      <PencilSquareIcon class="w-3.5 h-3.5" />
                    </button>
                    <button
                      v-if="!sub.isDefault"
                      type="button"
                      :aria-label="`Delete ${sub.name}`"
                      title="Delete subcategory"
                      class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-coral-600 dark:hover:text-coral-400 hover:bg-coral-500/10 transition-colors duration-150"
                      @click="promptDeleteCategory(sub)"
                    >
                      <TrashIcon class="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <!-- Income Categories -->
        <section class="bento-card overflow-hidden">
          <div class="px-5 py-4 border-b border-hairline flex items-center justify-between gap-3">
            <div class="flex items-center gap-2.5">
              <span class="w-2 h-2 rounded-full bg-mint-500" />
              <h2 class="eyebrow">INCOME CATEGORIES</h2>
              <span class="text-xs text-[var(--text-muted)] tabular-nums">
                {{ categoryStore.incomeCategories.length }}
              </span>
            </div>
            <button
              type="button"
              class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)] border border-hairline hover:border-hairline-hover text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
              @click="openCreateCategoryModal('INCOME')"
            >
              <PlusIcon class="w-3.5 h-3.5" />
              <span>Add</span>
            </button>
          </div>

          <div
            v-if="sortedParentIncomeCategories.length === 0"
            class="px-5 py-8 text-center text-xs text-[var(--text-muted)]"
          >
            No income categories yet.
          </div>

          <div v-else class="divide-y divide-[var(--border-hairline)]">
            <div
              v-for="category in sortedParentIncomeCategories"
              :key="category.id"
            >
              <div
                class="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 hover:bg-[var(--bg-elevated)] transition-colors duration-150"
              >
                <div class="flex items-center gap-3 min-w-0">
                  <UiCategoryIcon
                    :icon="category.icon"
                    :color="category.color"
                    size="md"
                  />
                  <div class="flex items-center gap-2 min-w-0 flex-wrap">
                    <span class="text-sm font-medium text-[var(--text-primary)] truncate">
                      {{ category.name }}
                    </span>
                    <span
                      v-if="category.isDefault"
                      class="px-2 py-0.5 text-[10.5px] font-medium rounded-full bg-[var(--bg-elevated)] border border-hairline text-[var(--text-muted)]"
                    >
                      Default
                    </span>
                  </div>
                </div>

                <div class="flex items-center gap-1 flex-shrink-0">
                  <button
                    type="button"
                    :aria-label="`Add subcategory under ${category.name}`"
                    title="Add subcategory"
                    class="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] border border-transparent hover:border-hairline transition-colors duration-150"
                    @click="openCreateSubcategoryModal(category)"
                  >
                    <PlusIcon class="w-3.5 h-3.5" />
                    <span class="sm:hidden">Sub</span>
                    <span class="hidden sm:inline">Subcategory</span>
                  </button>
                  <button
                    type="button"
                    :aria-label="`Edit ${category.name}`"
                    title="Edit category"
                    class="p-2 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] transition-colors duration-150"
                    @click="openEditCategoryModal(category)"
                  >
                    <PencilSquareIcon class="w-4 h-4" />
                  </button>
                  <button
                    v-if="!category.isDefault"
                    type="button"
                    :aria-label="`Delete ${category.name}`"
                    title="Delete category"
                    class="p-2 rounded-lg text-[var(--text-muted)] hover:text-coral-600 dark:hover:text-coral-400 hover:bg-coral-500/10 transition-colors duration-150"
                    @click="promptDeleteCategory(category)"
                  >
                    <TrashIcon class="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div
                v-if="getSortedSubcategories(category.id).length > 0"
                class="ml-8 sm:ml-9 mr-4 sm:mr-5 mb-3 pl-3.5 border-l border-hairline space-y-1"
              >
                <div
                  v-for="sub in getSortedSubcategories(category.id)"
                  :key="sub.id"
                  class="px-2.5 py-1.5 rounded-xl flex items-center justify-between gap-3 hover:bg-[var(--bg-elevated)] transition-colors duration-150"
                >
                  <div class="flex items-center gap-2.5 min-w-0">
                    <UiCategoryIcon
                      :icon="sub.icon"
                      :color="sub.color"
                      size="sm"
                    />
                    <span class="text-xs sm:text-sm font-medium text-[var(--text-primary)] truncate">
                      {{ sub.name }}
                    </span>
                  </div>

                  <div class="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      :aria-label="`Edit ${sub.name}`"
                      title="Edit subcategory"
                      class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-canvas)] transition-colors duration-150"
                      @click="openEditCategoryModal(sub)"
                    >
                      <PencilSquareIcon class="w-3.5 h-3.5" />
                    </button>
                    <button
                      v-if="!sub.isDefault"
                      type="button"
                      :aria-label="`Delete ${sub.name}`"
                      title="Delete subcategory"
                      class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-coral-600 dark:hover:text-coral-400 hover:bg-coral-500/10 transition-colors duration-150"
                      @click="promptDeleteCategory(sub)"
                    >
                      <TrashIcon class="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      </template>
    </div>

    <!-- ==================== ACCOUNT & SECURITY TAB ==================== -->
    <div v-else class="space-y-4">
      <UiBaseAlert v-if="securityError" type="error" :message="securityError" />
      <UiBaseAlert v-if="securitySuccess" type="success" :message="securitySuccess" />

      <!-- Profile -->
      <section class="bento-card p-5 sm:p-6 space-y-5">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-3">
            <div
              class="w-9 h-9 rounded-xl bg-[var(--bg-elevated)] border border-hairline text-[var(--text-primary)] flex items-center justify-center flex-shrink-0"
            >
              <UserIcon class="w-4 h-4" />
            </div>
            <div>
              <p class="eyebrow">ACCOUNT</p>
              <h2 class="mt-0.5 text-base font-semibold text-[var(--text-primary)]">
                Profile
              </h2>
            </div>
          </div>

          <button
            v-if="!isEditingProfile"
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)] border border-hairline hover:border-hairline-hover text-[var(--text-primary)] transition-colors duration-150"
            @click="startEditingProfile"
          >
            <PencilSquareIcon class="w-3.5 h-3.5" />
            <span>Edit</span>
          </button>
        </div>

        <!-- Read-only Profile View -->
        <div
          v-if="!isEditingProfile"
          class="divide-y divide-[var(--border-hairline)] text-sm"
        >
          <div class="py-3 flex items-center justify-between gap-4">
            <span class="text-xs text-[var(--text-muted)]">Name</span>
            <span class="font-medium text-[var(--text-primary)]">
              {{ authStore.user?.name || '—' }}
            </span>
          </div>
          <div class="py-3 flex items-center justify-between gap-4">
            <span class="text-xs text-[var(--text-muted)]">Username</span>
            <span class="font-medium text-[var(--text-primary)]">
              {{ authStore.user?.username || '—' }}
            </span>
          </div>
          <div class="py-3 flex items-center justify-between gap-4">
            <span class="text-xs text-[var(--text-muted)]">Email</span>
            <div class="flex items-center gap-2 min-w-0">
              <span class="font-medium text-[var(--text-primary)] truncate">
                {{ authStore.user?.email || '—' }}
              </span>
              <span
                class="hidden sm:inline-flex px-2 py-0.5 text-[10.5px] font-medium rounded-full bg-[var(--bg-elevated)] border border-hairline text-[var(--text-muted)]"
              >
                Locked
              </span>
            </div>
          </div>
          <div class="py-3 flex items-center justify-between gap-4">
            <span class="text-xs text-[var(--text-muted)]">Member since</span>
            <span class="font-medium tabular-nums text-[var(--text-primary)]">
              {{ formatDate(authStore.user?.createdAt) }}
            </span>
          </div>
        </div>

        <!-- Edit Profile Form -->
        <form v-else class="space-y-4" @submit.prevent="handleUpdateProfile">
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                for="profile-name"
                class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Name
              </label>
              <input
                id="profile-name"
                v-model="profileForm.name"
                type="text"
                maxlength="40"
                required
                placeholder="Your name"
                class="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
              />
            </div>

            <div>
              <label
                for="profile-username"
                class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Username
              </label>
              <input
                id="profile-username"
                v-model="profileForm.username"
                type="text"
                required
                placeholder="Your username"
                class="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
              />
            </div>
          </div>

          <div>
            <label
              for="profile-email"
              class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Email
            </label>
            <input
              id="profile-email"
              :value="authStore.user?.email"
              type="email"
              disabled
              class="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-elevated)]/60 border border-hairline text-[var(--text-muted)] cursor-not-allowed"
            />
          </div>

          <div class="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              class="px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)] border border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
              @click="cancelEditingProfile"
            >
              Cancel
            </button>
            <button
              type="submit"
              class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150 disabled:opacity-45"
              :disabled="profileLoading || !hasProfileChanges"
            >
              <span
                v-if="profileLoading"
                class="w-3.5 h-3.5 border-2 border-obsidian-950/30 border-t-obsidian-950 rounded-full animate-spin"
              />
              <CheckIcon v-else class="w-4 h-4 stroke-[2.25]" />
              <span>Save Profile</span>
            </button>
          </div>
        </form>
      </section>

      <!-- Change Password -->
      <section class="bento-card p-5 sm:p-6 space-y-4">
        <div class="flex items-start justify-between gap-3">
          <div class="flex items-center gap-3">
            <div
              class="w-9 h-9 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center flex-shrink-0"
            >
              <LockClosedIcon class="w-4 h-4" />
            </div>
            <div>
              <p class="eyebrow">CREDENTIALS</p>
              <h2 class="mt-0.5 text-base font-semibold text-[var(--text-primary)]">
                Password
              </h2>
              <p class="text-xs text-[var(--text-secondary)] mt-0.5">
                Last updated {{ formatDate(authStore.user?.updatedAt) }}
              </p>
            </div>
          </div>

          <button
            v-if="!showPasswordForm"
            type="button"
            class="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)] border border-hairline hover:border-hairline-hover text-[var(--text-primary)] transition-colors duration-150"
            @click="showPasswordForm = true; securityError = null"
          >
            Change Password
          </button>
        </div>

        <form
          v-if="showPasswordForm"
          class="pt-2 space-y-3.5"
          @submit.prevent="handleChangePassword"
        >
          <div>
            <label
              for="current-password"
              class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
            >
              Current password
            </label>
            <div class="relative">
              <input
                id="current-password"
                v-model="passwordForm.currentPassword"
                :type="showCurrentPassword ? 'text' : 'password'"
                autocomplete="current-password"
                placeholder="Enter current password"
                class="w-full px-3.5 py-2.5 pr-10 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
              />
              <button
                type="button"
                :aria-label="showCurrentPassword ? 'Hide current password' : 'Show current password'"
                class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                @click="showCurrentPassword = !showCurrentPassword"
              >
                <EyeSlashIcon v-if="showCurrentPassword" class="w-4 h-4" />
                <EyeIcon v-else class="w-4 h-4" />
              </button>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                for="new-password"
                class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                New password
              </label>
              <div class="relative">
                <input
                  id="new-password"
                  v-model="passwordForm.newPassword"
                  :type="showNewPassword ? 'text' : 'password'"
                  autocomplete="new-password"
                  placeholder="Enter new password"
                  class="w-full px-3.5 py-2.5 pr-10 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
                />
                <button
                  type="button"
                  :aria-label="showNewPassword ? 'Hide new password' : 'Show new password'"
                  class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  @click="showNewPassword = !showNewPassword"
                >
                  <EyeSlashIcon v-if="showNewPassword" class="w-4 h-4" />
                  <EyeIcon v-else class="w-4 h-4" />
                </button>
              </div>
            </div>

            <div>
              <label
                for="confirm-password"
                class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
              >
                Confirm new password
              </label>
              <div class="relative">
                <input
                  id="confirm-password"
                  v-model="passwordForm.confirmPassword"
                  :type="showConfirmPassword ? 'text' : 'password'"
                  autocomplete="new-password"
                  placeholder="Confirm new password"
                  class="w-full px-3.5 py-2.5 pr-10 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
                />
                <button
                  type="button"
                  :aria-label="showConfirmPassword ? 'Hide confirm password' : 'Show confirm password'"
                  class="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  @click="showConfirmPassword = !showConfirmPassword"
                >
                  <EyeSlashIcon v-if="showConfirmPassword" class="w-4 h-4" />
                  <EyeIcon v-else class="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <p class="text-[11px] text-[var(--text-muted)]">
            Must be at least 4 characters with 1 uppercase, 1 lowercase, 1 number, and 1 symbol.
          </p>

          <div class="flex items-center justify-end gap-2.5 pt-1">
            <button
              type="button"
              class="px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)] border border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
              @click="resetPasswordForm"
            >
              Cancel
            </button>
            <button
              type="submit"
              class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150 disabled:opacity-50"
              :disabled="passwordLoading"
            >
              <span
                v-if="passwordLoading"
                class="w-3.5 h-3.5 border-2 border-obsidian-950/30 border-t-obsidian-950 rounded-full animate-spin"
              />
              <CheckIcon v-else class="w-4 h-4 stroke-[2.25]" />
              <span>Update Password</span>
            </button>
          </div>
        </form>
      </section>

      <!-- Two-Factor Authentication -->
      <section class="bento-card p-5 sm:p-6">
        <SettingsTwoFactorSetup />
      </section>

      <!-- Active Sessions -->
      <section class="bento-card p-5 sm:p-6">
        <SettingsActiveSessions />
      </section>
    </div>

    <!-- ==================== CREATE / EDIT CATEGORY MODAL ==================== -->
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
          v-if="categoryModalOpen"
          class="fixed inset-0 z-[65] flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          :aria-label="editingCategory ? 'Edit Category' : 'New Category'"
          @click.self="closeCategoryModal"
        >
          <div
            class="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-hairline shadow-elevated overflow-hidden"
          >
            <div class="flex items-center justify-between px-5 py-4 border-b border-hairline">
              <div class="flex items-center gap-3">
                <UiCategoryIcon
                  :icon="categoryForm.icon"
                  :color="categoryForm.color"
                  size="md"
                />
                <div>
                  <h2 class="text-sm font-semibold text-[var(--text-primary)]">
                    {{
                      editingCategory
                        ? 'Edit Category'
                        : creatingSubcategoryParent
                          ? 'New Subcategory'
                          : 'New Category'
                    }}
                  </h2>
                  <p class="text-xs text-[var(--text-muted)]">
                    {{
                      editingCategory
                        ? `${editingCategory.type === 'INCOME' ? 'Income' : 'Expense'} category`
                        : creatingSubcategoryParent
                          ? `${creatingSubcategoryParent.type === 'INCOME' ? 'Income' : 'Expense'} subcategory under ${creatingSubcategoryParent.name}`
                          : 'Choose an icon, color, and optional cap'
                    }}
                  </p>
                </div>
              </div>

              <button
                type="button"
                aria-label="Close modal"
                class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150"
                @click="closeCategoryModal"
              >
                <XMarkIcon class="w-4 h-4" />
              </button>
            </div>

            <form class="p-5 space-y-4 max-h-[82vh] overflow-y-auto" @submit.prevent="handleSaveCategory">
              <UiBaseAlert
                v-if="categoryModalError"
                type="error"
                :message="categoryModalError"
              />

              <!-- Type Toggle (Create mode only; locked when opened via + Subcategory) -->
              <div
                v-if="!editingCategory"
                class="grid grid-cols-2 p-1 rounded-xl bg-[var(--bg-canvas)] border border-hairline"
                role="tablist"
                aria-label="Category type"
              >
                <button
                  type="button"
                  role="tab"
                  :aria-selected="categoryForm.type === 'EXPENSE'"
                  :disabled="Boolean(creatingSubcategoryParent)"
                  :class="[
                    'py-2 text-xs font-semibold rounded-lg transition-colors duration-150',
                    categoryForm.type === 'EXPENSE'
                      ? 'bg-coral-500/15 text-coral-600 dark:text-coral-400 border border-coral-500/30'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent',
                    creatingSubcategoryParent && categoryForm.type !== 'EXPENSE'
                      ? 'opacity-40 cursor-not-allowed'
                      : '',
                  ]"
                  @click="handleModalTypeChange('EXPENSE')"
                >
                  Expense
                </button>
                <button
                  type="button"
                  role="tab"
                  :aria-selected="categoryForm.type === 'INCOME'"
                  :disabled="Boolean(creatingSubcategoryParent)"
                  :class="[
                    'py-2 text-xs font-semibold rounded-lg transition-colors duration-150',
                    categoryForm.type === 'INCOME'
                      ? 'bg-mint-500/15 text-mint-600 dark:text-mint-400 border border-mint-500/30'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-transparent',
                    creatingSubcategoryParent && categoryForm.type !== 'INCOME'
                      ? 'opacity-40 cursor-not-allowed'
                      : '',
                  ]"
                  @click="handleModalTypeChange('INCOME')"
                >
                  Income
                </button>
              </div>

              <!-- Parent Category -->
              <div>
                <label
                  for="category-modal-parent"
                  class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Parent Category
                </label>
                <select
                  id="category-modal-parent"
                  v-model="categoryForm.parentId"
                  :disabled="isParentSelectLocked"
                  class="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150 disabled:opacity-55 disabled:cursor-not-allowed"
                >
                  <option value="">None — Top-level</option>
                  <option
                    v-for="parent in availableParentCategories"
                    :key="parent.id"
                    :value="parent.id"
                  >
                    {{ parent.name }}
                  </option>
                </select>
                <p
                  v-if="parentLockNote"
                  class="mt-1.5 text-[11px] text-[var(--text-muted)]"
                >
                  {{ parentLockNote }}
                </p>
              </div>

              <!-- Name -->
              <div>
                <label
                  for="category-modal-name"
                  class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                >
                  Name
                </label>
                <input
                  id="category-modal-name"
                  ref="categoryNameInputRef"
                  v-model="categoryForm.name"
                  type="text"
                  maxlength="50"
                  required
                  placeholder="e.g. Groceries, Consulting"
                  class="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
                />
              </div>

              <!-- Color Swatches -->
              <div>
                <span class="block text-xs font-medium text-[var(--text-secondary)] mb-2">
                  Color
                </span>
                <div class="flex flex-wrap gap-2">
                  <button
                    v-for="swatch in CATEGORY_COLORS"
                    :key="swatch.hex"
                    type="button"
                    :title="swatch.label"
                    :aria-label="swatch.label"
                    class="w-7 h-7 rounded-full flex items-center justify-center transition-transform duration-150 hover:scale-110 focus:outline-none"
                    :class="
                      categoryForm.color === swatch.hex
                        ? 'ring-2 ring-offset-2 ring-offset-[var(--bg-surface)] ring-[var(--text-primary)]'
                        : ''
                    "
                    :style="{ backgroundColor: swatch.hex }"
                    @click="categoryForm.color = swatch.hex"
                  >
                    <CheckIcon
                      v-if="categoryForm.color === swatch.hex"
                      class="w-3.5 h-3.5 text-obsidian-950 stroke-[2.5]"
                    />
                  </button>
                </div>
              </div>

              <!-- Icon Picker -->
              <div>
                <span class="block text-xs font-medium text-[var(--text-secondary)] mb-2">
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
                      'p-1.5 rounded-xl flex items-center justify-center border transition-colors duration-150',
                      categoryForm.icon === item.key
                        ? 'border-[var(--border-hairline-hover)] bg-[var(--bg-elevated)]'
                        : 'border-transparent hover:bg-[var(--bg-elevated)]/60',
                    ]"
                    @click="categoryForm.icon = item.key"
                  >
                    <UiCategoryIcon
                      :icon="item.key"
                      :color="categoryForm.icon === item.key ? categoryForm.color : '#94A3B8'"
                      size="sm"
                    />
                  </button>
                </div>
              </div>

              <!-- Optional Monthly Limit (Expense top-level only) -->
              <div v-if="categoryForm.type === 'EXPENSE'">
                <template v-if="categoryForm.parentId === ''">
                  <label
                    for="category-modal-limit"
                    class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
                  >
                    Monthly Limit
                    <span class="text-[var(--text-muted)] font-normal">(optional)</span>
                  </label>
                  <div class="relative">
                    <span
                      class="absolute left-3.5 top-1/2 -translate-y-1/2 text-xs font-medium text-[var(--text-muted)] select-none"
                    >
                      {{ currencySymbol }}
                    </span>
                    <input
                      id="category-modal-limit"
                      :value="categoryForm.monthlyLimit"
                      type="text"
                      inputmode="decimal"
                      autocomplete="off"
                      placeholder="No monthly cap"
                      class="w-full pl-8 pr-3.5 py-2.5 text-sm tabular-nums rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
                      @input="handleMonthlyLimitInput"
                    />
                  </div>
                </template>
                <p
                  v-else
                  class="text-xs text-[var(--text-muted)] bg-[var(--bg-canvas)] border border-hairline rounded-xl px-3.5 py-2.5"
                >
                  Subcategories roll up into their parent's monthly limit.
                </p>
              </div>

              <div class="flex items-center justify-end gap-2.5 pt-2 border-t border-hairline">
                <button
                  type="button"
                  class="px-4 py-2 rounded-xl text-xs font-medium bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)] border border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
                  :disabled="categorySaving"
                  @click="closeCategoryModal"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  class="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150 disabled:opacity-50"
                  :disabled="categorySaving || !categoryForm.name.trim()"
                >
                  <span
                    v-if="categorySaving"
                    class="w-3.5 h-3.5 border-2 border-obsidian-950/30 border-t-obsidian-950 rounded-full animate-spin"
                  />
                  <span>{{ editingCategory ? 'Save Changes' : 'Create Category' }}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      </Transition>
    </Teleport>

    <!-- Delete Category Confirmation Modal -->
    <UiConfirmModal
      :show="showDeleteCategoryConfirm"
      title="Delete Category"
      :message="`Are you sure you want to delete '${categoryToDelete?.name}'? Categories with active subcategories, transactions, or recurring rules cannot be deleted.`"
      confirm-text="Delete"
      variant="danger"
      :loading="categoryDeleting"
      @confirm="handleDeleteCategory"
      @cancel="showDeleteCategoryConfirm = false; categoryToDelete = null"
    />
  </div>
</template>
