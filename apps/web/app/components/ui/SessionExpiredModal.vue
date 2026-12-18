<script setup lang="ts">
import { ClockIcon } from '@heroicons/vue/24/outline';

const authStore = useAuthStore();
const { sessionExpired, clearSessionExpired } = useAuthInterceptor();
const countdown = ref(60);
let countdownTimer: ReturnType<typeof setInterval> | null = null;

function startCountdown() {
  stopCountdown();
  countdown.value = 60;
  countdownTimer = setInterval(() => {
    countdown.value--;
    if (countdown.value <= 0) {
      handleLogout();
    }
  }, 1000);
}

function stopCountdown() {
  if (countdownTimer) {
    clearInterval(countdownTimer);
    countdownTimer = null;
  }
}

function handleLogout() {
  stopCountdown();
  clearSessionExpired();
  authStore.clearAuth();
  navigateTo('/auth/login', { replace: true });
}

function handleLogin() {
  stopCountdown();
  clearSessionExpired();
  const currentPath = useRoute().fullPath;
  authStore.clearAuth();
  navigateTo(`/auth/login?redirect=${encodeURIComponent(currentPath)}`, {
    replace: true,
  });
}

watch(sessionExpired, (expired) => {
  if (expired) {
    startCountdown();
  } else {
    stopCountdown();
  }
});

onUnmounted(() => {
  stopCountdown();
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
        v-if="sessionExpired"
        class="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
        role="dialog"
        aria-modal="true"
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
            v-if="sessionExpired"
            class="w-full max-w-md rounded-2xl bg-[var(--bg-surface)] border border-hairline shadow-elevated p-6"
          >
            <div class="flex justify-center mb-4">
              <div
                class="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/20 flex items-center justify-center"
              >
                <ClockIcon class="w-6 h-6 text-amber-600 dark:text-amber-400" />
              </div>
            </div>

            <h2 class="text-lg font-semibold text-[var(--text-primary)] text-center tracking-tight">
              Session expired
            </h2>
            <p class="mt-2 text-sm text-[var(--text-secondary)] text-center leading-relaxed">
              Your session has expired due to inactivity. Sign in again to pick up right where you left off.
            </p>

            <div class="mt-5 mb-6">
              <p class="text-xs text-[var(--text-muted)] text-center tabular-nums">
                Redirecting to sign in in
                <span class="font-semibold text-amber-600 dark:text-amber-400">{{ countdown }}s</span>
              </p>
              <div class="mt-2 w-full bg-[var(--bg-elevated)] rounded-full h-1 overflow-hidden">
                <div
                  class="bg-amber-400 h-full rounded-full transition-all duration-1000"
                  :style="{ width: `${(countdown / 60) * 100}%` }"
                />
              </div>
            </div>

            <div class="flex gap-2.5">
              <button
                type="button"
                class="flex-1 px-4 py-2.5 text-sm font-medium rounded-xl bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] border border-hairline hover:border-hairline-hover transition-colors duration-150"
                @click="handleLogout"
              >
                Sign out
              </button>
              <button
                type="button"
                class="flex-1 px-4 py-2.5 text-sm font-semibold rounded-xl bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150"
                @click="handleLogin"
              >
                Sign in again
              </button>
            </div>
          </div>
        </Transition>
      </div>
    </Transition>
  </Teleport>
</template>
