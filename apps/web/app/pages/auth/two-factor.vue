<script setup lang="ts">
import { ArrowLeftIcon, ShieldCheckIcon } from '@heroicons/vue/24/outline';
import type { User } from '~/types';

definePageMeta({
  layout: 'auth',
});

useHead({
  title: 'Two-Factor Verification',
});

const api = useApi();
const authStore = useAuthStore();
const router = useRouter();
const route = useRoute();

const redirectPath = computed(() => {
  const r = route.query.redirect as string | undefined;
  return r && r.startsWith('/') && !r.startsWith('//') ? r : '/overview';
});

const code = ref('');
const useBackupCode = ref(false);
const loading = ref(false);
const error = ref<string | string[] | null>(null);

async function handleSubmit() {
  if (!code.value.trim()) return;

  loading.value = true;
  error.value = null;

  const { data, error: apiError } = await api.post<{
    user: User;
    accessToken: string;
  }>('/api/v1/auth/2fa/authenticate', {
    code: code.value.trim(),
    isBackupCode: useBackupCode.value,
  });

  loading.value = false;

  if (apiError) {
    error.value = apiError.message;
    return;
  }

  if (data) {
    authStore.setAuth(data.user, data.accessToken);
    router.push(redirectPath.value);
  }
}

function toggleBackupCode() {
  useBackupCode.value = !useBackupCode.value;
  code.value = '';
  error.value = null;
}
</script>

<template>
  <div>
    <div class="text-center mb-6">
      <div
        class="w-12 h-12 mx-auto mb-4 rounded-2xl bg-mint-500/15 border border-mint-500/25 flex items-center justify-center"
      >
        <ShieldCheckIcon class="w-6 h-6 text-mint-600 dark:text-mint-400" />
      </div>
      <p class="eyebrow mb-1">Security check</p>
      <h1 class="text-xl font-semibold text-[var(--text-primary)] tracking-tight">
        Two-factor authentication
      </h1>
      <p class="text-sm text-[var(--text-secondary)] mt-1">
        {{
          useBackupCode
            ? 'Enter one of your 8-character recovery codes.'
            : 'Enter the 6-digit code from your authenticator app.'
        }}
      </p>
    </div>

    <UiBaseAlert v-if="error" type="error" :message="error" class="mb-5" />

    <form class="space-y-4" @submit.prevent="handleSubmit">
      <div>
        <label
          for="two-factor-code"
          class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
        >
          {{ useBackupCode ? 'Backup code' : 'Verification code' }}
        </label>
        <input
          id="two-factor-code"
          v-model="code"
          type="text"
          :inputmode="useBackupCode ? 'text' : 'numeric'"
          :placeholder="useBackupCode ? 'XXXXXXXX' : '000000'"
          :maxlength="useBackupCode ? 8 : 6"
          required
          autofocus
          autocomplete="one-time-code"
          class="w-full px-4 py-3 rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] text-center text-2xl font-mono tracking-[0.35em] tabular-nums placeholder:text-[var(--text-muted)]/40 focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
        />
      </div>

      <button
        type="submit"
        class="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-sm transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 disabled:opacity-50"
        :disabled="loading || !code.trim()"
      >
        <span
          v-if="loading"
          class="w-4 h-4 border-2 border-obsidian-950/30 border-t-obsidian-950 rounded-full animate-spin"
        />
        <span v-else>Verify and continue</span>
      </button>
    </form>

    <div class="mt-5 text-center">
      <button
        type="button"
        class="text-xs font-medium text-mint-600 dark:text-mint-400 hover:underline"
        @click="toggleBackupCode"
      >
        {{
          useBackupCode
            ? 'Use authenticator app instead'
            : 'Use a backup code instead'
        }}
      </button>
    </div>

    <div class="mt-5 pt-5 border-t border-hairline text-center">
      <NuxtLink
        to="/auth/login"
        class="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
      >
        <ArrowLeftIcon class="w-3.5 h-3.5" />
        <span>Back to sign in</span>
      </NuxtLink>
    </div>
  </div>
</template>
