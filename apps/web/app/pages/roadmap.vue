<script setup lang="ts">
import {
  ArrowRightIcon,
  CheckCircleIcon,
  ChevronUpIcon,
  InboxStackIcon,
  MoonIcon,
  PencilSquareIcon,
  PlusIcon,
  ShieldCheckIcon,
  SunIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline';
import type {
  FeatureRequestArea,
  FeatureRequestStatus,
  RoadmapItem,
  RoadmapSortOption,
} from '~/types';

definePageMeta({
  layout: false,
});

useHead({
  title: 'Roadmap — Prospera',
  titleTemplate: '%s',
  meta: [
    {
      name: 'description',
      content:
        'See what Prospera has shipped, what is in progress, and what is planned next. Upvote ideas or submit a feature request.',
    },
  ],
});

const authStore = useAuthStore();
const roadmapStore = useRoadmapStore();
const { isDark, toggleTheme, hydrateTheme } = useTheme();

// Gate client-only state (auth session, theme icon, admin controls) behind mounted for zero SSR hydration mismatch
const mounted = ref(false);
const isSignedIn = computed(() => mounted.value && authStore.isAuthenticated);
const isAdmin = computed(
  () => mounted.value && isSignedIn.value && roadmapStore.isAdmin,
);

type ViewTab = 'roadmap' | 'requests';
type AreaFilter = 'ALL' | FeatureRequestArea;

const activeTab = ref<ViewTab>('roadmap');
const selectedArea = ref<AreaFilter>('ALL');
const sortBy = ref<RoadmapSortOption>('votes');

const hasLoadedOnce = ref(false);
const loadError = ref<string | string[] | null>(null);
const actionError = ref<string | string[] | null>(null);
const updatingIds = ref<Set<string>>(new Set());

// Modal state (shared for Create and Admin Edit)
const formModalOpen = ref(false);
const titleInputRef = ref<HTMLInputElement | null>(null);
const editingItem = ref<RoadmapItem | null>(null);
const formSubmitting = ref(false);
const formError = ref<string | string[] | null>(null);
const form = reactive<{
  title: string;
  description: string;
  area: FeatureRequestArea;
  status: FeatureRequestStatus;
}>({
  title: '',
  description: '',
  area: 'CORE',
  status: 'REQUESTED',
});

// Delete confirm modal state
const deleteTarget = ref<RoadmapItem | null>(null);
const deleting = ref(false);

const AREAS: ReadonlyArray<{
  value: FeatureRequestArea;
  label: string;
  dotClass: string;
}> = [
  { value: 'CORE', label: 'Core', dotClass: 'bg-mint-500 dark:bg-mint-400' },
  { value: 'BUDGETS', label: 'Budgets', dotClass: 'bg-amber-500 dark:bg-amber-400' },
  { value: 'ANALYTICS', label: 'Analytics', dotClass: 'bg-sky-500 dark:bg-sky-400' },
  { value: 'RECURRING', label: 'Recurring', dotClass: 'bg-violet-500 dark:bg-violet-400' },
  { value: 'MOBILE', label: 'Mobile', dotClass: 'bg-coral-500 dark:bg-coral-400' },
  { value: 'OTHER', label: 'Other', dotClass: 'bg-slate-400 dark:bg-slate-500' },
];

const AREA_META: Record<
  FeatureRequestArea,
  { label: string; dotClass: string }
> = {
  CORE: { label: 'Core', dotClass: 'bg-mint-500 dark:bg-mint-400' },
  BUDGETS: { label: 'Budgets', dotClass: 'bg-amber-500 dark:bg-amber-400' },
  ANALYTICS: { label: 'Analytics', dotClass: 'bg-sky-500 dark:bg-sky-400' },
  RECURRING: { label: 'Recurring', dotClass: 'bg-violet-500 dark:bg-violet-400' },
  MOBILE: { label: 'Mobile', dotClass: 'bg-coral-500 dark:bg-coral-400' },
  OTHER: { label: 'Other', dotClass: 'bg-slate-400 dark:bg-slate-500' },
};

const STATUS_OPTIONS: ReadonlyArray<{
  value: FeatureRequestStatus;
  label: string;
}> = [
  { value: 'REQUESTED', label: 'Requested' },
  { value: 'PLANNED', label: 'Planned' },
  { value: 'IN_PROGRESS', label: 'In Progress' },
  { value: 'SHIPPED', label: 'Shipped' },
];

const ROADMAP_COLUMNS: ReadonlyArray<{
  status: Exclude<FeatureRequestStatus, 'REQUESTED'>;
  title: string;
  emptyText: string;
}> = [
  {
    status: 'IN_PROGRESS',
    title: 'In Progress',
    emptyText: 'Nothing actively in progress right now.',
  },
  {
    status: 'PLANNED',
    title: 'Planned',
    emptyText: 'No planned items queued yet.',
  },
  {
    status: 'SHIPPED',
    title: 'Shipped',
    emptyText: 'No shipped milestones listed yet.',
  },
];

function sortByVotesDesc(a: RoadmapItem, b: RoadmapItem): number {
  if (b.voteCount !== a.voteCount) return b.voteCount - a.voteCount;
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}

function sortByNewestDesc(a: RoadmapItem, b: RoadmapItem): number {
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}

const roadmapColumnsData = computed(() =>
  ROADMAP_COLUMNS.map((col) => ({
    ...col,
    items: roadmapStore.items
      .filter((item) => item.status === col.status)
      .sort(sortByVotesDesc),
  })),
);

const roadmapTotalCount = computed(
  () =>
    roadmapStore.items.filter((item) => item.status !== 'REQUESTED').length,
);

const allRequestedItems = computed(() =>
  roadmapStore.items.filter((item) => item.status === 'REQUESTED'),
);

const filteredRequests = computed(() => {
  const list =
    selectedArea.value === 'ALL'
      ? [...allRequestedItems.value]
      : allRequestedItems.value.filter(
          (item) => item.area === selectedArea.value,
        );

  return list.sort(
    sortBy.value === 'votes' ? sortByVotesDesc : sortByNewestDesc,
  );
});

const showInitialSkeleton = computed(
  () => !hasLoadedOnce.value && !loadError.value,
);

const titleTrimLength = computed(() => form.title.trim().length);
const descriptionTrimLength = computed(() => form.description.trim().length);
const isFormValid = computed(
  () =>
    titleTrimLength.value >= 3 &&
    titleTrimLength.value <= 120 &&
    descriptionTrimLength.value >= 10 &&
    descriptionTrimLength.value <= 1000,
);

async function loadRoadmap() {
  loadError.value = null;
  const result = await roadmapStore.fetchRoadmap();
  if (result.stale) return;
  hasLoadedOnce.value = true;
  if (result.error) {
    loadError.value = result.error.message;
  }
}

function redirectToLogin() {
  return navigateTo('/auth/login?redirect=/roadmap');
}

function handleOpenRequestModal() {
  if (!isSignedIn.value) {
    redirectToLogin();
    return;
  }
  editingItem.value = null;
  form.title = '';
  form.description = '';
  form.area =
    activeTab.value === 'requests' && selectedArea.value !== 'ALL'
      ? selectedArea.value
      : 'CORE';
  form.status = 'REQUESTED';
  formError.value = null;
  formModalOpen.value = true;
  nextTick(() => {
    titleInputRef.value?.focus();
  });
}

function handleOpenEditModal(item: RoadmapItem) {
  editingItem.value = item;
  form.title = item.title;
  form.description = item.description;
  form.area = item.area;
  form.status = item.status;
  formError.value = null;
  formModalOpen.value = true;
  nextTick(() => {
    titleInputRef.value?.focus();
  });
}

function closeFormModal() {
  if (formSubmitting.value) return;
  formModalOpen.value = false;
  editingItem.value = null;
  formError.value = null;
}

async function handleSubmitForm() {
  if (formSubmitting.value) return;

  const trimmedTitle = form.title.trim();
  const trimmedDescription = form.description.trim();

  if (trimmedTitle.length < 3 || trimmedTitle.length > 120) {
    formError.value = 'Title must be between 3 and 120 characters.';
    return;
  }
  if (trimmedDescription.length < 10 || trimmedDescription.length > 1000) {
    formError.value = 'Description must be between 10 and 1000 characters.';
    return;
  }

  formSubmitting.value = true;
  formError.value = null;

  if (editingItem.value) {
    const result = await roadmapStore.updateItem(editingItem.value.id, {
      title: trimmedTitle,
      description: trimmedDescription,
      area: form.area,
      status: form.status,
    });
    formSubmitting.value = false;

    if (result.error) {
      formError.value = result.error.message;
      return;
    }

    formModalOpen.value = false;
    editingItem.value = null;
    return;
  }

  const payload = {
    title: trimmedTitle,
    description: trimmedDescription,
    area: form.area,
    ...(isAdmin.value ? { status: form.status } : {}),
  };

  const result = await roadmapStore.createItem(payload);
  formSubmitting.value = false;

  if (result.error) {
    formError.value = result.error.message;
    return;
  }

  formModalOpen.value = false;
  if (result.data) {
    if (result.data.status === 'REQUESTED') {
      activeTab.value = 'requests';
      if (
        selectedArea.value !== 'ALL' &&
        selectedArea.value !== result.data.area
      ) {
        selectedArea.value = 'ALL';
      }
    } else {
      activeTab.value = 'roadmap';
    }
  }
}

async function handleToggleVote(item: RoadmapItem) {
  if (item.status === 'SHIPPED') return;

  if (!isSignedIn.value) {
    redirectToLogin();
    return;
  }

  actionError.value = null;
  const result = await roadmapStore.toggleVote(item.id);
  if (result.error) {
    actionError.value = result.error.message;
  }
}

async function handleStatusChange(
  item: RoadmapItem,
  event: Event,
) {
  const select = event.target as HTMLSelectElement;
  const nextStatus = select.value as FeatureRequestStatus;
  if (nextStatus === item.status) return;

  actionError.value = null;
  const nextUpdating = new Set(updatingIds.value);
  nextUpdating.add(item.id);
  updatingIds.value = nextUpdating;

  try {
    const result = await roadmapStore.updateItem(item.id, {
      status: nextStatus,
    });
    if (result.error) {
      select.value = item.status;
      actionError.value = result.error.message;
    }
  } finally {
    const afterUpdating = new Set(updatingIds.value);
    afterUpdating.delete(item.id);
    updatingIds.value = afterUpdating;
  }
}

function canDeleteItem(item: RoadmapItem): boolean {
  if (!isSignedIn.value) return false;
  return (
    roadmapStore.isAdmin ||
    (item.isAuthor && item.status === 'REQUESTED')
  );
}

function promptDelete(item: RoadmapItem) {
  actionError.value = null;
  deleteTarget.value = item;
}

function cancelDelete() {
  if (deleting.value) return;
  deleteTarget.value = null;
}

async function confirmDelete() {
  if (!deleteTarget.value || deleting.value) return;

  deleting.value = true;
  actionError.value = null;
  const result = await roadmapStore.deleteItem(deleteTarget.value.id);
  deleting.value = false;

  if (!result.success && result.error) {
    actionError.value = result.error.message;
  }
  deleteTarget.value = null;
}

function formatShortDate(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
  }).format(date);
}

function handleGlobalKeydown(event: KeyboardEvent) {
  if (
    event.key === 'Escape' &&
    formModalOpen.value &&
    !deleteTarget.value &&
    !formSubmitting.value
  ) {
    event.stopPropagation();
    closeFormModal();
  }
}

watch(formModalOpen, (open) => {
  if (!import.meta.client) return;
  document.body.style.overflow = open ? 'hidden' : '';
});

onMounted(() => {
  hydrateTheme();
  authStore.hydrateFromStorage();
  mounted.value = true;
  if (!isSignedIn.value) {
    roadmapStore.clearUserState();
  }
  window.addEventListener('keydown', handleGlobalKeydown);
  loadRoadmap();
});

onUnmounted(() => {
  if (import.meta.client) {
    document.body.style.overflow = '';
    window.removeEventListener('keydown', handleGlobalKeydown);
  }
});
</script>

<template>
  <div
    class="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] overflow-x-clip flex flex-col"
  >
    <!-- 1. Sticky Top Bar -->
    <header
      class="sticky top-0 z-40 h-14 sm:h-[60px] bg-slate-50/85 dark:bg-obsidian-950/85 backdrop-blur-md border-b border-hairline"
    >
      <div
        class="max-w-6xl mx-auto h-full px-3.5 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-4"
      >
        <!-- Brand + Active Roadmap Indicator -->
        <div class="flex items-center gap-2 sm:gap-3 min-w-0">
          <NuxtLink
            to="/"
            class="inline-flex items-center gap-2 sm:gap-2.5 group flex-shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 rounded-lg"
          >
            <img
              src="/prospera-icon.png"
              alt="Prospera"
              class="w-7 h-7 rounded-lg transition-transform duration-150 group-hover:scale-105"
            />
            <span
              class="text-sm sm:text-[15px] font-semibold tracking-tight text-[var(--text-primary)]"
            >
              Prospera
            </span>
          </NuxtLink>

          <span
            class="hidden sm:block w-px h-4 bg-[var(--border-hairline)] flex-shrink-0"
            aria-hidden="true"
          />

          <span
            aria-current="page"
            class="hidden sm:inline-flex text-xs sm:text-[13px] font-medium text-[var(--text-primary)] px-2 py-0.5 rounded-full bg-[var(--bg-pill)] truncate"
          >
            Roadmap
          </span>
        </div>

        <!-- Actions: Theme Toggle + Auth-Aware CTA -->
        <div class="flex items-center gap-1.5 sm:gap-2.5 flex-shrink-0">
          <button
            type="button"
            :aria-label="
              mounted
                ? isDark
                  ? 'Switch to light mode'
                  : 'Switch to dark mode'
                : 'Toggle color theme'
            "
            class="w-8 h-8 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-hairline hover:border-hairline-hover text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
            @click="toggleTheme"
          >
            <SunIcon v-if="mounted && isDark" class="w-4 h-4" />
            <MoonIcon v-else-if="mounted && !isDark" class="w-4 h-4" />
            <span v-else class="w-4 h-4 block" aria-hidden="true" />
          </button>

          <NuxtLink
            v-if="isSignedIn"
            to="/overview"
            class="inline-flex items-center gap-1.5 h-8 px-3 sm:px-3.5 rounded-full bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-xs tracking-tight whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
          >
            <span>Open Overview</span>
            <ArrowRightIcon class="w-3.5 h-3.5 stroke-[2.25]" />
          </NuxtLink>

          <template v-else>
            <NuxtLink
              to="/auth/login?redirect=/roadmap"
              class="px-2 sm:px-3 py-1.5 rounded-full text-xs sm:text-[13px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
            >
              Log in
            </NuxtLink>
            <NuxtLink
              to="/auth/register"
              class="inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3.5 rounded-full bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-xs tracking-tight whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
            >
              <span>Get started</span>
            </NuxtLink>
          </template>
        </div>
      </div>
    </header>

    <main class="flex-1">
      <div
        class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-14 sm:pt-12 sm:pb-20 space-y-6 sm:space-y-8"
      >
        <!-- 2. Page Header -->
        <section
          class="flex flex-col sm:flex-row sm:items-end justify-between gap-5"
        >
          <div class="space-y-2 max-w-2xl">
            <div class="flex flex-wrap items-center gap-2">
              <p class="eyebrow text-mint-600 dark:text-mint-400">
                PRODUCT ROADMAP
              </p>
              <span
                v-if="isAdmin"
                class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10.5px] font-semibold bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/25"
              >
                <ShieldCheckIcon class="w-3 h-3" />
                <span>Admin</span>
              </span>
            </div>

            <h1
              class="text-[26px] sm:text-[34px] font-semibold tracking-[-0.03em] leading-[1.12] text-[var(--text-primary)]"
            >
              What we're building next
            </h1>

            <p
              class="text-sm sm:text-[15px] text-[var(--text-secondary)] leading-relaxed max-w-[54ch]"
            >
              Vote on upcoming improvements or suggest a feature to shape
              Prospera.
            </p>
          </div>

          <div class="flex items-center gap-2.5 flex-shrink-0">
            <button
              type="button"
              class="inline-flex items-center justify-center gap-1.5 h-10 px-4 sm:px-5 rounded-full bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-sm tracking-tight whitespace-nowrap transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
              @click="handleOpenRequestModal"
            >
              <PlusIcon class="w-4 h-4 stroke-[2.5]" />
              <span>Request a feature</span>
            </button>
          </div>
        </section>

        <!-- 3. View Switcher Bar -->
        <div
          class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-hairline pb-4"
        >
          <div
            role="tablist"
            aria-label="Roadmap views"
            class="inline-flex items-center gap-1 p-1 rounded-full bg-[var(--bg-surface)] border border-hairline self-start"
          >
            <button
              type="button"
              role="tab"
              :aria-selected="activeTab === 'roadmap'"
              :class="[
                'inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[13px] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                activeTab === 'roadmap'
                  ? 'bg-[var(--bg-pill)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              ]"
              @click="activeTab = 'roadmap'"
            >
              <span>Roadmap</span>
              <span
                class="px-1.5 py-0.5 rounded-full text-[11px] leading-none tabular-nums bg-[var(--bg-canvas)] text-[var(--text-muted)] border border-hairline"
              >
                {{ roadmapTotalCount }}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              :aria-selected="activeTab === 'requests'"
              :class="[
                'inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-[13px] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                activeTab === 'requests'
                  ? 'bg-[var(--bg-pill)] text-[var(--text-primary)] font-medium'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
              ]"
              @click="activeTab = 'requests'"
            >
              <span>Feature Requests</span>
              <span
                class="px-1.5 py-0.5 rounded-full text-[11px] leading-none tabular-nums bg-[var(--bg-canvas)] text-[var(--text-muted)] border border-hairline"
              >
                {{ allRequestedItems.length }}
              </span>
            </button>
          </div>

          <p
            v-if="mounted && !isSignedIn"
            class="text-xs text-[var(--text-muted)]"
          >
            <NuxtLink
              to="/auth/login?redirect=/roadmap"
              class="font-medium text-mint-600 dark:text-mint-400 hover:underline"
            >
              Sign in
            </NuxtLink>
            to upvote items or submit requests.
          </p>
        </div>

        <!-- Dismissible Action Error Alert (never hides the board) -->
        <div
          v-if="actionError"
          class="relative"
        >
          <UiBaseAlert
            type="error"
            :message="actionError"
            class="pr-10"
          />
          <button
            type="button"
            aria-label="Dismiss error"
            class="absolute top-2.5 right-2.5 p-1 rounded-lg text-coral-600 dark:text-coral-400 hover:bg-coral-500/15 transition-colors duration-150"
            @click="actionError = null"
          >
            <XMarkIcon class="w-4 h-4" />
          </button>
        </div>

        <!-- Initial Load Error State (only when board has no items loaded) -->
        <div
          v-if="loadError && roadmapStore.items.length === 0 && !showInitialSkeleton"
          class="bento-card p-6 sm:p-8 space-y-4 max-w-xl"
        >
          <UiBaseAlert type="error" :message="loadError" />
          <button
            type="button"
            class="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[var(--bg-elevated)] hover:bg-[var(--bg-pill)] border border-hairline text-sm font-medium text-[var(--text-primary)] transition-colors duration-150"
            @click="loadRoadmap"
          >
            Try again
          </button>
        </div>

        <!-- Skeleton Loading State -->
        <template v-else-if="showInitialSkeleton">
          <div
            v-if="activeTab === 'roadmap'"
            class="grid grid-cols-1 lg:grid-cols-3 gap-5"
            aria-busy="true"
            aria-label="Loading roadmap"
          >
            <div
              v-for="col in 3"
              :key="col"
              class="space-y-3"
            >
              <div class="flex items-center justify-between px-1">
                <div class="h-4 w-24 rounded-md bg-[var(--bg-elevated)] animate-pulse" />
                <div class="h-5 w-7 rounded-full bg-[var(--bg-elevated)] animate-pulse" />
              </div>
              <div
                v-for="card in 2"
                :key="card"
                class="bento-card p-4 space-y-3"
              >
                <div class="flex items-center justify-between gap-2">
                  <div class="h-5 w-16 rounded-full bg-[var(--bg-elevated)] animate-pulse" />
                  <div class="h-7 w-12 rounded-full bg-[var(--bg-elevated)] animate-pulse" />
                </div>
                <div class="space-y-2">
                  <div class="h-4 w-3/4 rounded bg-[var(--bg-elevated)] animate-pulse" />
                  <div class="h-3 w-full rounded bg-[var(--bg-elevated)] animate-pulse" />
                  <div class="h-3 w-2/3 rounded bg-[var(--bg-elevated)] animate-pulse" />
                </div>
              </div>
            </div>
          </div>

          <div
            v-else
            class="space-y-3"
            aria-busy="true"
            aria-label="Loading feature requests"
          >
            <div
              v-for="row in 3"
              :key="row"
              class="bento-card p-4 sm:p-5 flex items-start gap-4"
            >
              <div class="w-12 h-14 rounded-xl bg-[var(--bg-elevated)] animate-pulse flex-shrink-0" />
              <div class="flex-1 space-y-2.5">
                <div class="h-4 w-1/2 rounded bg-[var(--bg-elevated)] animate-pulse" />
                <div class="h-3 w-5/6 rounded bg-[var(--bg-elevated)] animate-pulse" />
                <div class="h-3 w-1/3 rounded bg-[var(--bg-elevated)] animate-pulse" />
              </div>
            </div>
          </div>
        </template>

        <!-- TAB 1: ROADMAP (3 Obsidian Bento Columns) -->
        <section
          v-else-if="activeTab === 'roadmap'"
          aria-label="Roadmap board"
          class="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start"
        >
          <div
            v-for="column in roadmapColumnsData"
            :key="column.status"
            class="space-y-3 min-w-0"
          >
            <!-- Column Header -->
            <div class="flex items-center justify-between gap-2 px-1">
              <div class="inline-flex items-center gap-2 min-w-0">
                <span
                  v-if="column.status === 'IN_PROGRESS'"
                  class="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0"
                  aria-hidden="true"
                />
                <span
                  v-else-if="column.status === 'PLANNED'"
                  class="w-2 h-2 rounded-full bg-mint-400 flex-shrink-0"
                  aria-hidden="true"
                />
                <CheckCircleIcon
                  v-else
                  class="w-4 h-4 text-mint-600 dark:text-mint-400 flex-shrink-0"
                  aria-hidden="true"
                />

                <h2
                  class="text-sm font-semibold tracking-tight text-[var(--text-primary)] truncate"
                >
                  {{ column.title }}
                </h2>
              </div>

              <span
                class="px-2 py-0.5 rounded-full text-[11px] font-medium tabular-nums bg-[var(--bg-surface)] border border-hairline text-[var(--text-muted)]"
              >
                {{ column.items.length }}
              </span>
            </div>

            <!-- Empty Column State -->
            <div
              v-if="column.items.length === 0"
              class="rounded-2xl border border-dashed border-hairline bg-[var(--bg-surface)] p-6 text-center"
            >
              <p class="text-xs text-[var(--text-muted)] leading-relaxed">
                {{ column.emptyText }}
              </p>
            </div>

            <!-- Column Cards -->
            <div v-else class="space-y-3">
              <article
                v-for="item in column.items"
                :key="item.id"
                class="bento-card p-4 space-y-3"
              >
                <!-- Card Top Row: Area Badge + Upvote Pill -->
                <div class="flex items-center justify-between gap-2">
                  <span
                    class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bg-canvas)] border border-hairline text-[var(--text-secondary)]"
                  >
                    <span
                      :class="[
                        'w-1.5 h-1.5 rounded-full flex-shrink-0',
                        AREA_META[item.area].dotClass,
                      ]"
                    />
                    <span>{{ AREA_META[item.area].label }}</span>
                  </span>

                  <!-- Shipped: Read-only vote badge -->
                  <span
                    v-if="item.status === 'SHIPPED'"
                    :aria-label="`${item.voteCount} votes`"
                    class="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium tabular-nums bg-[var(--bg-canvas)] border border-hairline text-[var(--text-muted)]"
                  >
                    <ChevronUpIcon class="w-3.5 h-3.5" />
                    <span>{{ item.voteCount }}</span>
                  </span>

                  <!-- Active (In Progress / Planned): Interactive upvote pill -->
                  <button
                    v-else
                    type="button"
                    :disabled="roadmapStore.votingIds.has(item.id)"
                    :aria-pressed="item.hasVoted"
                    :aria-label="
                      item.hasVoted
                        ? `Remove upvote from ${item.title} (${item.voteCount} votes)`
                        : `Upvote ${item.title} (${item.voteCount} votes)`
                    "
                    :class="[
                      'inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold tabular-nums border transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 disabled:opacity-60',
                      item.hasVoted
                        ? 'bg-mint-500/15 border-mint-500/35 text-mint-600 dark:text-mint-400'
                        : 'bg-[var(--bg-canvas)] border-hairline hover:border-hairline-hover text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                    ]"
                    @click="handleToggleVote(item)"
                  >
                    <ChevronUpIcon class="w-3.5 h-3.5 stroke-[2.25]" />
                    <span>{{ item.voteCount }}</span>
                  </button>
                </div>

                <!-- Card Title & Description -->
                <div class="space-y-1.5">
                  <h3
                    class="text-[15px] font-semibold tracking-tight text-[var(--text-primary)] leading-snug break-words"
                  >
                    {{ item.title }}
                  </h3>
                  <p
                    class="text-[13px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-line break-words"
                  >
                    {{ item.description }}
                  </p>
                </div>

                <!-- Subtle Author & Date Meta -->
                <div
                  class="flex items-center justify-between gap-2 text-[11.5px] text-[var(--text-muted)]"
                >
                  <span class="truncate">{{ item.authorName }}</span>
                  <span class="tabular-nums flex-shrink-0">
                    {{ formatShortDate(item.createdAt) }}
                  </span>
                </div>

                <!-- Inline Admin Controls -->
                <div
                  v-if="isAdmin"
                  class="pt-3 border-t border-hairline flex items-center justify-between gap-2"
                >
                  <select
                    :value="item.status"
                    :disabled="updatingIds.has(item.id)"
                    :aria-label="`Status for ${item.title}`"
                    class="h-8 px-2.5 pr-7 text-xs font-medium rounded-lg bg-[var(--bg-canvas)] border border-hairline hover:border-hairline-hover text-[var(--text-primary)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150 disabled:opacity-50 dark:[color-scheme:dark]"
                    @change="handleStatusChange(item, $event)"
                  >
                    <option
                      v-for="opt in STATUS_OPTIONS"
                      :key="opt.value"
                      :value="opt.value"
                    >
                      {{ opt.label }}
                    </option>
                  </select>

                  <div class="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      :aria-label="`Edit ${item.title}`"
                      title="Edit item"
                      class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
                      @click="handleOpenEditModal(item)"
                    >
                      <PencilSquareIcon class="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      :aria-label="`Delete ${item.title}`"
                      title="Delete item"
                      class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-coral-600 dark:hover:text-coral-400 hover:bg-coral-500/10 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-coral-500/60"
                      @click="promptDelete(item)"
                    >
                      <TrashIcon class="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </section>

        <!-- TAB 2: FEATURE REQUESTS -->
        <section
          v-else
          aria-label="Community feature requests"
          class="space-y-4"
        >
          <!-- Area Filter Pills + Sort Toggle -->
          <div
            class="flex flex-col md:flex-row md:items-center justify-between gap-3"
          >
            <div
              class="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter by area"
            >
              <button
                type="button"
                :class="[
                  'px-3 py-1.5 rounded-full text-xs font-medium border transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                  selectedArea === 'ALL'
                    ? 'bg-[var(--bg-pill)] border-hairline-hover text-[var(--text-primary)] font-semibold'
                    : 'bg-[var(--bg-surface)] border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                ]"
                @click="selectedArea = 'ALL'"
              >
                All
              </button>

              <button
                v-for="area in AREAS"
                :key="area.value"
                type="button"
                :class="[
                  'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                  selectedArea === area.value
                    ? 'bg-[var(--bg-pill)] border-hairline-hover text-[var(--text-primary)] font-semibold'
                    : 'bg-[var(--bg-surface)] border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                ]"
                @click="selectedArea = area.value"
              >
                <span :class="['w-1.5 h-1.5 rounded-full', area.dotClass]" />
                <span>{{ area.label }}</span>
              </button>
            </div>

            <!-- Sort Segmented Toggle -->
            <div
              role="group"
              aria-label="Sort requests"
              class="inline-flex items-center gap-0.5 p-0.5 rounded-full bg-[var(--bg-surface)] border border-hairline self-start md:self-auto flex-shrink-0"
            >
              <button
                type="button"
                :aria-pressed="sortBy === 'votes'"
                :class="[
                  'px-3 py-1 rounded-full text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                  sortBy === 'votes'
                    ? 'bg-[var(--bg-pill)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                ]"
                @click="sortBy = 'votes'"
              >
                Top Voted
              </button>
              <button
                type="button"
                :aria-pressed="sortBy === 'newest'"
                :class="[
                  'px-3 py-1 rounded-full text-xs font-medium transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                  sortBy === 'newest'
                    ? 'bg-[var(--bg-pill)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                ]"
                @click="sortBy = 'newest'"
              >
                Newest
              </button>
            </div>
          </div>

          <!-- Empty State for Feature Requests -->
          <div
            v-if="filteredRequests.length === 0"
            class="bento-card p-8 sm:p-10 text-center space-y-3"
          >
            <div
              class="w-10 h-10 rounded-xl bg-[var(--bg-elevated)] border border-hairline text-[var(--text-muted)] mx-auto flex items-center justify-center"
            >
              <InboxStackIcon class="w-5 h-5" />
            </div>

            <template v-if="selectedArea !== 'ALL' && allRequestedItems.length > 0">
              <div class="space-y-1">
                <p class="text-sm font-medium text-[var(--text-primary)]">
                  No {{ AREA_META[selectedArea].label.toLowerCase() }} requests yet
                </p>
                <p class="text-xs text-[var(--text-secondary)]">
                  Try another category filter or submit the first request for
                  this area.
                </p>
              </div>
              <div class="pt-1 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  class="px-3.5 py-2 rounded-full text-xs font-medium bg-[var(--bg-elevated)] hover:bg-[var(--bg-pill)] border border-hairline text-[var(--text-primary)] transition-colors duration-150"
                  @click="selectedArea = 'ALL'"
                >
                  Show all areas
                </button>
                <button
                  type="button"
                  class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-xs font-semibold bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150"
                  @click="handleOpenRequestModal"
                >
                  <PlusIcon class="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Request a feature</span>
                </button>
              </div>
            </template>

            <template v-else>
              <div class="space-y-1">
                <p class="text-sm font-medium text-[var(--text-primary)]">
                  No open feature requests yet
                </p>
                <p class="text-xs text-[var(--text-secondary)]">
                  Have an idea that would make Prospera more useful? Share it
                  with the community.
                </p>
              </div>
              <div class="pt-1">
                <button
                  type="button"
                  class="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150"
                  @click="handleOpenRequestModal"
                >
                  <PlusIcon class="w-3.5 h-3.5 stroke-[2.5]" />
                  <span>Request a feature</span>
                </button>
              </div>
            </template>
          </div>

          <!-- Feature Request Cards -->
          <div v-else class="space-y-3">
            <article
              v-for="item in filteredRequests"
              :key="item.id"
              class="bento-card p-4 sm:p-5 flex items-start gap-3.5 sm:gap-4"
            >
              <!-- Left Upvote Button -->
              <button
                type="button"
                :disabled="roadmapStore.votingIds.has(item.id)"
                :aria-pressed="item.hasVoted"
                :aria-label="
                  item.hasVoted
                    ? `Remove upvote from ${item.title} (${item.voteCount} votes)`
                    : `Upvote ${item.title} (${item.voteCount} votes)`
                "
                :class="[
                  'w-12 sm:w-14 py-2 rounded-xl border flex flex-col items-center justify-center gap-0.5 flex-shrink-0 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 disabled:opacity-60',
                  item.hasVoted
                    ? 'bg-mint-500/15 border-mint-500/35 text-mint-600 dark:text-mint-400'
                    : 'bg-[var(--bg-canvas)] border-hairline hover:border-hairline-hover text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                ]"
                @click="handleToggleVote(item)"
              >
                <ChevronUpIcon class="w-4 h-4 stroke-[2.25]" />
                <span class="text-xs font-semibold tabular-nums leading-none">
                  {{ item.voteCount }}
                </span>
              </button>

              <!-- Right Content -->
              <div class="flex-1 min-w-0 space-y-2">
                <div class="flex items-start justify-between gap-2.5">
                  <div class="flex flex-wrap items-center gap-2 min-w-0">
                    <h3
                      class="text-[15px] font-semibold tracking-tight text-[var(--text-primary)] leading-snug break-words"
                    >
                      {{ item.title }}
                    </h3>
                    <span
                      class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-[var(--bg-canvas)] border border-hairline text-[var(--text-secondary)] flex-shrink-0"
                    >
                      <span
                        :class="[
                          'w-1.5 h-1.5 rounded-full flex-shrink-0',
                          AREA_META[item.area].dotClass,
                        ]"
                      />
                      <span>{{ AREA_META[item.area].label }}</span>
                    </span>
                  </div>

                  <!-- Author-only Delete button (when non-admin & item is still REQUESTED) -->
                  <button
                    v-if="!isAdmin && canDeleteItem(item)"
                    type="button"
                    :aria-label="`Delete ${item.title}`"
                    title="Delete your request"
                    class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-coral-600 dark:hover:text-coral-400 hover:bg-coral-500/10 flex-shrink-0 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-coral-500/60"
                    @click="promptDelete(item)"
                  >
                    <TrashIcon class="w-4 h-4" />
                  </button>
                </div>

                <p
                  class="text-[13.5px] text-[var(--text-secondary)] leading-relaxed whitespace-pre-line break-words"
                >
                  {{ item.description }}
                </p>

                <div
                  class="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-muted)]"
                >
                  <span>Requested by {{ item.authorName }}</span>
                  <span aria-hidden="true">·</span>
                  <span class="tabular-nums">
                    {{ formatShortDate(item.createdAt) }}
                  </span>
                </div>

                <!-- Inline Admin Controls -->
                <div
                  v-if="isAdmin"
                  class="pt-3 border-t border-hairline flex flex-wrap items-center justify-between gap-2"
                >
                  <select
                    :value="item.status"
                    :disabled="updatingIds.has(item.id)"
                    :aria-label="`Status for ${item.title}`"
                    class="h-8 px-2.5 pr-7 text-xs font-medium rounded-lg bg-[var(--bg-canvas)] border border-hairline hover:border-hairline-hover text-[var(--text-primary)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150 disabled:opacity-50 dark:[color-scheme:dark]"
                    @change="handleStatusChange(item, $event)"
                  >
                    <option
                      v-for="opt in STATUS_OPTIONS"
                      :key="opt.value"
                      :value="opt.value"
                    >
                      {{ opt.label }}
                    </option>
                  </select>

                  <div class="flex items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      :aria-label="`Edit ${item.title}`"
                      title="Edit item"
                      class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
                      @click="handleOpenEditModal(item)"
                    >
                      <PencilSquareIcon class="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      :aria-label="`Delete ${item.title}`"
                      title="Delete item"
                      class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-coral-600 dark:hover:text-coral-400 hover:bg-coral-500/10 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-coral-500/60"
                      @click="promptDelete(item)"
                    >
                      <TrashIcon class="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          </div>
        </section>
      </div>
    </main>

    <!-- Minimal Footer (matches index.vue) -->
    <footer class="border-t border-hairline">
      <div
        class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2.5"
      >
        <div class="inline-flex items-center gap-4">
          <NuxtLink
            to="/"
            class="inline-flex items-center gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 rounded-md"
          >
            <img
              src="/prospera-icon.png"
              alt="Prospera"
              class="w-5 h-5 rounded-md"
            />
            <span
              class="text-xs font-semibold tracking-tight text-[var(--text-primary)]"
            >
              Prospera
            </span>
          </NuxtLink>

          <NuxtLink
            to="/"
            class="text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
          >
            Home
          </NuxtLink>
        </div>

        <p class="text-xs text-[var(--text-muted)]">
          Built for calm, continuous money tracking.
        </p>
      </div>
    </footer>

    <!-- Submit / Edit Modal -->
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
          v-if="formModalOpen"
          class="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="roadmap-modal-title"
          @click.self="closeFormModal"
        >
          <Transition
            enter-active-class="transition duration-150 ease-out"
            enter-from-class="opacity-0 scale-95"
            enter-to-class="opacity-100 scale-100"
            leave-active-class="transition duration-100 ease-in"
            leave-from-class="opacity-100 scale-100"
            leave-to-class="opacity-0 scale-95"
          >
            <div
              v-if="formModalOpen"
              class="w-full max-w-lg rounded-2xl bg-[var(--bg-surface)] border border-hairline shadow-elevated overflow-hidden max-h-[90vh] flex flex-col"
            >
              <!-- Modal Header -->
              <div
                class="flex items-start justify-between gap-3 px-5 py-4 border-b border-hairline"
              >
                <div>
                  <p class="eyebrow text-mint-600 dark:text-mint-400">
                    {{ editingItem ? 'EDIT ITEM' : 'FEATURE REQUEST' }}
                  </p>
                  <h2
                    id="roadmap-modal-title"
                    class="mt-1 text-base font-semibold tracking-tight text-[var(--text-primary)]"
                  >
                    {{
                      editingItem
                        ? 'Update roadmap item'
                        : 'Suggest a feature for Prospera'
                    }}
                  </h2>
                </div>

                <button
                  type="button"
                  aria-label="Close modal"
                  :disabled="formSubmitting"
                  class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150 disabled:opacity-50"
                  @click="closeFormModal"
                >
                  <XMarkIcon class="w-4 h-4" />
                </button>
              </div>

              <!-- Modal Form Body -->
              <form
                id="roadmap-item-form"
                class="p-5 space-y-4 overflow-y-auto"
                @submit.prevent="handleSubmitForm"
              >
                <UiBaseAlert
                  v-if="formError"
                  type="error"
                  :message="formError"
                />

                <!-- Title -->
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between gap-2">
                    <label
                      for="roadmap-title"
                      class="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Title
                    </label>
                    <span
                      :class="[
                        'text-[11px] tabular-nums',
                        titleTrimLength > 120
                          ? 'text-coral-600 dark:text-coral-400'
                          : 'text-[var(--text-muted)]',
                      ]"
                    >
                      {{ titleTrimLength }} / 120
                    </span>
                  </div>
                  <input
                    id="roadmap-title"
                    ref="titleInputRef"
                    v-model="form.title"
                    type="text"
                    minlength="3"
                    maxlength="120"
                    required
                    placeholder="e.g., Split transactions across multiple categories"
                    class="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
                  />
                </div>

                <!-- Area Selector Pills -->
                <div class="space-y-1.5">
                  <span class="block text-xs font-medium text-[var(--text-secondary)]">
                    Area
                  </span>
                  <div class="flex flex-wrap gap-1.5">
                    <button
                      v-for="area in AREAS"
                      :key="area.value"
                      type="button"
                      :aria-pressed="form.area === area.value"
                      :class="[
                        'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
                        form.area === area.value
                          ? 'bg-[var(--bg-pill)] border-hairline-hover text-[var(--text-primary)] font-semibold'
                          : 'bg-[var(--bg-canvas)] border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
                      ]"
                      @click="form.area = area.value"
                    >
                      <span
                        :class="['w-1.5 h-1.5 rounded-full', area.dotClass]"
                      />
                      <span>{{ area.label }}</span>
                    </button>
                  </div>
                </div>

                <!-- Description -->
                <div class="space-y-1.5">
                  <div class="flex items-center justify-between gap-2">
                    <label
                      for="roadmap-description"
                      class="text-xs font-medium text-[var(--text-secondary)]"
                    >
                      Description
                    </label>
                    <span
                      :class="[
                        'text-[11px] tabular-nums',
                        descriptionTrimLength > 1000
                          ? 'text-coral-600 dark:text-coral-400'
                          : 'text-[var(--text-muted)]',
                      ]"
                    >
                      {{ descriptionTrimLength }} / 1000
                    </span>
                  </div>
                  <textarea
                    id="roadmap-description"
                    v-model="form.description"
                    rows="4"
                    minlength="10"
                    maxlength="1000"
                    required
                    placeholder="Explain what problem this solves and how you would use it..."
                    class="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150 resize-y"
                  />
                </div>

                <!-- Status Selector (Admin Only) -->
                <div v-if="isAdmin" class="space-y-1.5">
                  <label
                    for="roadmap-status"
                    class="block text-xs font-medium text-[var(--text-secondary)]"
                  >
                    Status
                  </label>
                  <select
                    id="roadmap-status"
                    v-model="form.status"
                    class="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150 dark:[color-scheme:dark]"
                  >
                    <option
                      v-for="opt in STATUS_OPTIONS"
                      :key="opt.value"
                      :value="opt.value"
                    >
                      {{ opt.label }}
                    </option>
                  </select>
                </div>
              </form>

              <!-- Modal Footer -->
              <div
                class="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-hairline bg-slate-50/70 dark:bg-obsidian-950/60"
              >
                <button
                  type="button"
                  :disabled="formSubmitting"
                  class="px-4 py-2 text-sm font-medium rounded-xl bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-hairline hover:border-hairline-hover transition-colors duration-150 disabled:opacity-50"
                  @click="closeFormModal"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  form="roadmap-item-form"
                  :disabled="formSubmitting || !isFormValid"
                  class="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <span
                    v-if="formSubmitting"
                    class="w-3.5 h-3.5 border-2 border-obsidian-950/30 border-t-obsidian-950 rounded-full animate-spin"
                  />
                  <span>
                    {{
                      formSubmitting
                        ? 'Saving...'
                        : editingItem
                          ? 'Save changes'
                          : 'Submit request'
                    }}
                  </span>
                </button>
              </div>
            </div>
          </Transition>
        </div>
      </Transition>
    </Teleport>

    <!-- Delete Confirmation Modal -->
    <UiConfirmModal
      :show="!!deleteTarget"
      title="Delete roadmap item"
      :message="
        deleteTarget
          ? `Are you sure you want to delete '${deleteTarget.title}'? This action cannot be undone.`
          : ''
      "
      confirm-text="Delete"
      variant="danger"
      :loading="deleting"
      @confirm="confirmDelete"
      @cancel="cancelDelete"
    />
  </div>
</template>
