<script setup lang="ts">
import { ExclamationTriangleIcon, XMarkIcon } from '@heroicons/vue/24/outline';

const props = withDefaults(
  defineProps<{
    show: boolean;
    title?: string;
    message?: string;
    confirmText?: string;
    cancelText?: string;
    variant?: 'danger' | 'warning' | 'primary';
    loading?: boolean;
  }>(),
  {
    title: 'Confirm Action',
    message: 'Are you sure you want to proceed?',
    confirmText: 'Confirm',
    cancelText: 'Cancel',
    variant: 'danger',
    loading: false,
  },
);

const emit = defineEmits<{
  (e: 'confirm'): void;
  (e: 'cancel'): void;
}>();

const variantClasses = {
  danger: {
    icon: 'bg-coral-500/15 border border-coral-500/20 text-coral-600 dark:text-coral-400',
    button:
      'bg-coral-600 hover:bg-coral-500 text-white focus-visible:ring-coral-500/60',
  },
  warning: {
    icon: 'bg-amber-500/15 border border-amber-500/20 text-amber-600 dark:text-amber-400',
    button:
      'bg-amber-500 hover:bg-amber-400 text-obsidian-950 focus-visible:ring-amber-500/60',
  },
  primary: {
    icon: 'bg-mint-500/15 border border-mint-500/20 text-mint-600 dark:text-mint-400',
    button:
      'bg-mint-500 hover:bg-mint-400 text-obsidian-950 focus-visible:ring-mint-500/60',
  },
};

function handleConfirm() {
  if (!props.loading) {
    emit('confirm');
  }
}

function handleCancel() {
  if (!props.loading) {
    emit('cancel');
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (props.show && event.key === 'Escape') {
    event.stopPropagation();
    handleCancel();
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeydown);
});

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeydown);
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
        class="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/65 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        @click.self="handleCancel"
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
            v-if="show"
            class="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-hairline shadow-elevated overflow-hidden"
          >
            <div class="flex items-start gap-3.5 p-5">
              <div
                class="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
                :class="variantClasses[variant].icon"
              >
                <ExclamationTriangleIcon class="w-5 h-5" />
              </div>

              <div class="flex-1 min-w-0 pt-0.5">
                <h3 class="text-[15px] font-semibold text-[var(--text-primary)] tracking-tight">
                  {{ title }}
                </h3>
                <p class="mt-1.5 text-sm text-[var(--text-secondary)] leading-relaxed">
                  {{ message }}
                </p>
              </div>

              <button
                type="button"
                aria-label="Close modal"
                class="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] transition-colors duration-150 disabled:opacity-50"
                :disabled="loading"
                @click="handleCancel"
              >
                <XMarkIcon class="w-4 h-4" />
              </button>
            </div>

            <div class="flex items-center justify-end gap-2.5 px-5 py-3.5 border-t border-hairline bg-[var(--bg-elevated)]/40">
              <button
                type="button"
                class="px-4 py-2 text-sm font-medium rounded-xl bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-hairline hover:border-hairline-hover transition-colors duration-150 disabled:opacity-50"
                :disabled="loading"
                @click="handleCancel"
              >
                {{ cancelText }}
              </button>
              <button
                type="button"
                class="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold rounded-xl transition-colors duration-150 focus:outline-none focus-visible:ring-2 disabled:opacity-50"
                :class="variantClasses[variant].button"
                :disabled="loading"
                @click="handleConfirm"
              >
                <span
                  v-if="loading"
                  class="w-3.5 h-3.5 border-2 border-current/30 border-t-current rounded-full animate-spin"
                />
                <span>{{ loading ? 'Processing...' : confirmText }}</span>
              </button>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>
