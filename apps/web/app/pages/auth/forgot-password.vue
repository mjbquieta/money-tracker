<script setup lang="ts">
import {
  ArrowLeftIcon,
  EnvelopeIcon,
  PaperAirplaneIcon,
} from '@heroicons/vue/24/outline';

definePageMeta({
  layout: 'auth',
});

useHead({
  title: 'Forgot password',
});

const { post } = useApi();

const email = ref('');
const loading = ref(false);
const error = ref<string | string[] | null>(null);
const sent = ref(false);

async function handleSubmit() {
  loading.value = true;
  error.value = null;

  const { error: apiError } = await post('/api/v1/auth/forgot-password', {
    email: email.value.trim(),
  });

  loading.value = false;

  if (apiError) {
    error.value = apiError.message;
    return;
  }

  sent.value = true;
}
</script>

<template>
  <div>
    <!-- Success state -->
    <div v-if="sent" class="text-center py-2">
      <div
        class="w-12 h-12 mx-auto mb-4 rounded-2xl bg-mint-500/15 border border-mint-500/25 flex items-center justify-center"
      >
        <PaperAirplaneIcon class="w-5 h-5 text-mint-600 dark:text-mint-400" />
      </div>
      <h1 class="text-xl font-semibold text-[var(--text-primary)] tracking-tight">
        Check your email
      </h1>
      <p class="text-sm text-[var(--text-secondary)] mt-2 leading-relaxed">
        If an account with <span class="font-medium text-[var(--text-primary)]">{{ email }}</span> exists, we've sent a password reset link. Check your inbox and spam folder.
      </p>

      <div class="mt-6 pt-5 border-t border-hairline">
        <NuxtLink
          to="/auth/login"
          class="inline-flex items-center gap-1.5 text-xs font-semibold text-mint-600 dark:text-mint-400 hover:underline"
        >
          <ArrowLeftIcon class="w-3.5 h-3.5" />
          <span>Back to sign in</span>
        </NuxtLink>
      </div>
    </div>

    <!-- Form state -->
    <template v-else>
      <div class="mb-6">
        <p class="eyebrow mb-1.5">Account recovery</p>
        <h1 class="text-xl font-semibold text-[var(--text-primary)] tracking-tight">
          Forgot your password?
        </h1>
        <p class="text-sm text-[var(--text-secondary)] mt-1">
          Enter your email address and we'll send you a reset link.
        </p>
      </div>

      <UiBaseAlert v-if="error" type="error" :message="error" class="mb-5" />

      <form class="space-y-4" @submit.prevent="handleSubmit">
        <div>
          <label
            for="forgot-email"
            class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Email address
          </label>
          <div class="relative">
            <div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <EnvelopeIcon class="w-4 h-4 text-[var(--text-muted)]" />
            </div>
            <input
              id="forgot-email"
              v-model="email"
              type="email"
              autocomplete="email"
              placeholder="you@example.com"
              required
              class="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
            />
          </div>
        </div>

        <button
          type="submit"
          class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-sm transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 disabled:opacity-50"
          :disabled="loading"
        >
          <span
            v-if="loading"
            class="w-4 h-4 border-2 border-obsidian-950/30 border-t-obsidian-950 rounded-full animate-spin"
          />
          <span v-else>Send reset link</span>
        </button>
      </form>

      <div class="mt-6 pt-5 border-t border-hairline text-center">
        <NuxtLink
          to="/auth/login"
          class="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
        >
          <ArrowLeftIcon class="w-3.5 h-3.5" />
          <span>Back to sign in</span>
        </NuxtLink>
      </div>
    </template>
  </div>
</template>
