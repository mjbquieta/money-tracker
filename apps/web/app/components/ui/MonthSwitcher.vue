<script setup lang="ts">
import { ChevronLeftIcon, ChevronRightIcon } from '@heroicons/vue/24/outline';

interface Props {
  compact?: boolean;
}

withDefaults(defineProps<Props>(), {
  compact: false,
});

const monthStore = useMonthStore();
</script>

<template>
  <div class="inline-flex items-center gap-1.5">
    <div
      class="inline-flex items-center rounded-full bg-[var(--bg-surface)] border border-hairline p-0.5 transition-colors duration-150 hover:border-hairline-hover"
    >
      <button
        type="button"
        aria-label="Previous month"
        :class="[
          'inline-flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
          compact ? 'w-6 h-6' : 'w-7 h-7',
        ]"
        @click="monthStore.prevMonth"
      >
        <ChevronLeftIcon class="w-3.5 h-3.5" />
      </button>

      <span
        :class="[
          'tabular-nums font-medium text-[var(--text-primary)] text-center select-none tracking-tight',
          compact ? 'text-xs min-w-[70px] px-1' : 'text-[13px] min-w-[84px] px-2',
        ]"
      >
        {{ monthStore.label }}
      </span>

      <button
        type="button"
        aria-label="Next month"
        :class="[
          'inline-flex items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
          compact ? 'w-6 h-6' : 'w-7 h-7',
        ]"
        @click="monthStore.nextMonth"
      >
        <ChevronRightIcon class="w-3.5 h-3.5" />
      </button>
    </div>

    <Transition
      enter-active-class="transition duration-150 ease-out"
      enter-from-class="opacity-0 scale-95"
      enter-to-class="opacity-100 scale-100"
      leave-active-class="transition duration-100 ease-in"
      leave-from-class="opacity-100 scale-100"
      leave-to-class="opacity-0 scale-95"
    >
      <button
        v-if="!monthStore.isCurrentMonth"
        type="button"
        :class="[
          'rounded-full font-medium bg-mint-500/10 text-mint-600 dark:text-mint-400 border border-mint-500/20 hover:bg-mint-500/20 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60',
          compact ? 'px-2 py-0.5 text-[10.5px]' : 'px-2.5 py-1 text-[11px]',
        ]"
        @click="monthStore.resetToCurrentMonth"
      >
        Today
      </button>
    </Transition>
  </div>
</template>
