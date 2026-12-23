<script setup lang="ts">
import {
  ArrowPathIcon,
  ArrowRightStartOnRectangleIcon,
  ArrowsRightLeftIcon,
  ChartPieIcon,
  Cog6ToothIcon,
  MapIcon,
  PlusIcon,
  Squares2X2Icon,
} from '@heroicons/vue/24/outline';

const authStore = useAuthStore();
const drawerStore = useTransactionDrawerStore();
const insightsStore = useCategoryInsightsStore();
const route = useRoute();

const accountMenuOpen = ref(false);

const navItems = [
  { label: 'Overview', to: '/overview', icon: Squares2X2Icon },
  { label: 'Activity', to: '/activity', icon: ArrowsRightLeftIcon },
  { label: 'Budgets', to: '/budgets', icon: ChartPieIcon },
  { label: 'Recurring', to: '/recurring', icon: ArrowPathIcon },
] as const;

const mobileLeftNav = navItems.slice(0, 2);
const mobileRightNav = navItems.slice(2, 4);

function isNavActive(path: string): boolean {
  return route.path === path || route.path.startsWith(`${path}/`);
}

const userInitials = computed(() => {
  const name = authStore.user?.name?.trim();
  if (name) {
    const parts = name.split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase();
    }
    return name.slice(0, 2).toUpperCase();
  }
  const fallback = authStore.user?.username || authStore.user?.email || 'P';
  return fallback.slice(0, 2).toUpperCase();
});

const displayName = computed(
  () => authStore.user?.name || authStore.user?.username || 'Account',
);

function handleOpenNew() {
  drawerStore.openNew('EXPENSE');
}

function handleClickOutside(event: MouseEvent) {
  const target = event.target as HTMLElement | null;
  if (!target?.closest('.account-menu-container')) {
    accountMenuOpen.value = false;
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && accountMenuOpen.value) {
    accountMenuOpen.value = false;
    return;
  }

  if (
    event.key !== 'n' ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey ||
    event.shiftKey ||
    event.isComposing
  ) {
    return;
  }

  const target = event.target as HTMLElement | null;
  if (
    target &&
    (target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable)
  ) {
    return;
  }

  if (
    drawerStore.isOpen ||
    insightsStore.isOpen ||
    accountMenuOpen.value ||
    document.querySelector('[role="dialog"]')
  ) {
    return;
  }

  event.preventDefault();
  drawerStore.openNew('EXPENSE');
}

watch(
  () => route.path,
  () => {
    accountMenuOpen.value = false;
  },
);

onMounted(() => {
  authStore.hydrateFromStorage();
  document.addEventListener('click', handleClickOutside);
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  document.removeEventListener('click', handleClickOutside);
  window.removeEventListener('keydown', handleKeydown);
});
</script>

<template>
  <div class="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-primary)] flex flex-col">
    <!-- Sticky Top Header -->
    <header
      class="sticky top-0 z-40 h-14 md:h-[60px] bg-slate-50/85 dark:bg-obsidian-950/85 backdrop-blur-md border-b border-hairline"
    >
      <!-- Desktop Top Bar (>= md) -->
      <div
        class="hidden md:grid grid-cols-[1fr_auto_1fr] items-center h-full max-w-7xl mx-auto px-6 lg:px-8 gap-4"
      >
        <!-- Left: Brand -->
        <div class="flex items-center">
          <NuxtLink
            to="/overview"
            class="inline-flex items-center gap-2.5 group focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 rounded-lg"
          >
            <img
              src="/prospera-icon.png"
              alt="Prospera"
              class="w-7 h-7 rounded-lg transition-transform duration-150 group-hover:scale-105"
            />
            <span class="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
              Prospera
            </span>
          </NuxtLink>
        </div>

        <!-- Center: Segmented Pill Navigation -->
        <nav
          aria-label="Primary"
          class="inline-flex items-center gap-0.5 p-1 rounded-full bg-[var(--bg-surface)] border border-hairline"
        >
          <NuxtLink
            v-for="item in navItems"
            :key="item.to"
            :to="item.to"
            :class="[
              'px-3.5 py-1.5 rounded-full text-[13px] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
              isNavActive(item.to)
                ? 'bg-[var(--bg-pill)] text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]',
            ]"
          >
            {{ item.label }}
          </NuxtLink>
        </nav>

        <!-- Right: Month Switcher, + New, Avatar Menu -->
        <div class="flex items-center justify-end gap-2.5">
          <UiMonthSwitcher />

          <button
            type="button"
            class="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-xs tracking-tight transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
            @click="handleOpenNew"
          >
            <PlusIcon class="w-3.5 h-3.5 stroke-[2.5]" />
            <span>New</span>
          </button>

          <!-- User Avatar Dropdown -->
          <div class="relative account-menu-container">
            <button
              type="button"
              aria-label="Account menu"
              :aria-expanded="accountMenuOpen"
              class="w-8 h-8 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-hairline hover:border-hairline-hover text-xs font-semibold text-[var(--text-primary)] inline-flex items-center justify-center transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60"
              @click.stop="accountMenuOpen = !accountMenuOpen"
            >
              {{ userInitials }}
            </button>

            <Transition
              enter-active-class="transition duration-150 ease-out"
              enter-from-class="opacity-0 scale-95 -translate-y-1"
              enter-to-class="opacity-100 scale-100 translate-y-0"
              leave-active-class="transition duration-100 ease-in"
              leave-from-class="opacity-100 scale-100 translate-y-0"
              leave-to-class="opacity-0 scale-95 -translate-y-1"
            >
              <div
                v-if="accountMenuOpen"
                class="absolute right-0 mt-2 w-56 rounded-2xl bg-[var(--bg-surface)] border border-hairline shadow-elevated py-1.5 z-50"
              >
                <div class="px-3.5 py-2.5 border-b border-hairline">
                  <p class="text-sm font-medium text-[var(--text-primary)] truncate">
                    {{ displayName }}
                  </p>
                  <p
                    v-if="authStore.user?.email"
                    class="text-xs text-[var(--text-muted)] truncate mt-0.5"
                  >
                    {{ authStore.user.email }}
                  </p>
                </div>

                <div class="p-1 space-y-0.5">
                  <NuxtLink
                    to="/roadmap"
                    class="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150"
                    :class="
                      isNavActive('/roadmap')
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                        : ''
                    "
                    @click="accountMenuOpen = false"
                  >
                    <MapIcon class="w-4 h-4" />
                    <span>Roadmap</span>
                  </NuxtLink>

                  <NuxtLink
                    to="/settings"
                    class="flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-sm text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150"
                    :class="
                      isNavActive('/settings')
                        ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] font-medium'
                        : ''
                    "
                    @click="accountMenuOpen = false"
                  >
                    <Cog6ToothIcon class="w-4 h-4" />
                    <span>Settings</span>
                  </NuxtLink>
                </div>

                <div class="p-1 border-t border-hairline">
                  <button
                    type="button"
                    class="flex items-center gap-2.5 w-full px-2.5 py-2 rounded-xl text-sm text-coral-600 dark:text-coral-400 hover:bg-coral-500/10 transition-colors duration-150"
                    @click="authStore.logout"
                  >
                    <ArrowRightStartOnRectangleIcon class="w-4 h-4" />
                    <span>Log out</span>
                  </button>
                </div>
              </div>
            </Transition>
          </div>
        </div>
      </div>

      <!-- Mobile Slim Top Bar (< md) -->
      <div class="flex md:hidden items-center justify-between h-full px-4 gap-2">
        <NuxtLink
          to="/overview"
          aria-label="Prospera Overview"
          class="inline-flex items-center gap-2 flex-shrink-0"
        >
          <img src="/prospera-icon.png" alt="Prospera" class="w-7 h-7 rounded-lg" />
        </NuxtLink>

        <UiMonthSwitcher compact />

        <div class="flex items-center gap-1.5 flex-shrink-0">
          <NuxtLink
            to="/roadmap"
            aria-label="Roadmap"
            title="Roadmap"
            class="w-8 h-8 rounded-full bg-[var(--bg-surface)] border border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)] inline-flex items-center justify-center transition-colors duration-150"
            :class="
              isNavActive('/roadmap')
                ? 'border-mint-500/50 text-mint-600 dark:text-mint-400'
                : ''
            "
          >
            <MapIcon class="w-4 h-4" />
          </NuxtLink>

          <NuxtLink
            to="/settings"
            aria-label="Settings"
            class="w-8 h-8 rounded-full bg-[var(--bg-surface)] border border-hairline text-xs font-semibold text-[var(--text-primary)] inline-flex items-center justify-center transition-colors duration-150"
            :class="
              isNavActive('/settings')
                ? 'border-mint-500/50 text-mint-600 dark:text-mint-400'
                : ''
            "
          >
            {{ userInitials }}
          </NuxtLink>
        </div>
      </div>
    </header>

    <!-- Page Content -->
    <main class="flex-1 pb-24 md:pb-10">
      <slot />
    </main>

    <!-- Mobile Fixed Bottom Tab Bar (< md) -->
    <nav
      aria-label="Mobile navigation"
      class="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 dark:bg-obsidian-900/95 backdrop-blur-md border-t border-hairline pb-[env(safe-area-inset-bottom)]"
    >
      <div class="grid grid-cols-5 items-center h-16 px-2">
        <NuxtLink
          v-for="item in mobileLeftNav"
          :key="item.to"
          :to="item.to"
          :class="[
            'flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors duration-150',
            isNavActive(item.to)
              ? 'text-mint-600 dark:text-mint-400'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
          ]"
        >
          <component :is="item.icon" class="w-5 h-5" />
          <span class="text-[10.5px] font-medium leading-none">{{ item.label }}</span>
        </NuxtLink>

        <!-- Centered Elevated Mint "+" Trigger -->
        <div class="flex items-center justify-center">
          <button
            type="button"
            aria-label="Add new transaction"
            class="-mt-5 w-12 h-12 rounded-full bg-mint-500 hover:bg-mint-400 active:scale-95 text-obsidian-950 shadow-elevated ring-4 ring-[var(--bg-canvas)] flex items-center justify-center transition-all duration-150 focus:outline-none focus-visible:ring-mint-500"
            @click="handleOpenNew"
          >
            <PlusIcon class="w-6 h-6 stroke-[2.25]" />
          </button>
        </div>

        <NuxtLink
          v-for="item in mobileRightNav"
          :key="item.to"
          :to="item.to"
          :class="[
            'flex flex-col items-center justify-center gap-1 py-1.5 rounded-xl transition-colors duration-150',
            isNavActive(item.to)
              ? 'text-mint-600 dark:text-mint-400'
              : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]',
          ]"
        >
          <component :is="item.icon" class="w-5 h-5" />
          <span class="text-[10.5px] font-medium leading-none">{{ item.label }}</span>
        </NuxtLink>
      </div>
    </nav>

    <!-- Global Overlays -->
    <TransactionCategoryInsightsDrawer />
    <TransactionDrawer />
    <UiSessionExpiredModal />
  </div>
</template>
