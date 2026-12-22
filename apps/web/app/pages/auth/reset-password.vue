<script setup lang="ts">
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  LockClosedIcon,
} from '@heroicons/vue/24/outline';

definePageMeta({
  layout: 'auth',
});

useHead({
  title: 'Reset password',
});

const { post } = useApi();
const route = useRoute();
const router = useRouter();

const token = computed(() => route.query.token as string);

const form = reactive({
  newPassword: '',
  confirmPassword: '',
});

const loading = ref(false);
const error = ref<string | string[] | null>(null);
const success = ref(false);

async function handleSubmit() {
  if (form.newPassword !== form.confirmPassword) {
    error.value = 'Passwords do not match.';
    return;
  }

  if (form.newPassword.length < 8) {
    error.value = 'Password must be at least 8 characters.';
    return;
  }

  loading.value = true;
  error.value = null;

  const { error: apiError } = await post('/api/v1/auth/reset-password', {
    token: token.value,
    newPassword: form.newPassword,
  });

  loading.value = false;

  if (apiError) {
    error.value = apiError.message;
    return;
  }

  success.value = true;
}

onMounted(() => {
  if (!token.value) {
    router.replace('/auth/forgot-password');
  }
});
</script>

<template>
  <div>
    <!-- Success state -->
    <div v-if="success" class="text-center py-2">
      <div
        class="w-12 h-12 mx-auto mb-4 rounded-2xl bg-mint-500/15 border border-mint-500/25 flex items-center justify-center"
      >
        <CheckCircleIcon class="w-6 h-6 text-mint-600 dark:text-mint-400" />
      </div>
      <h1 class="text-xl font-semibold text-[var(--text-primary)] tracking-tight">
        Password updated
      </h1>
      <p class="text-sm text-[var(--text-secondary)] mt-2 mb-6 leading-relaxed">
        Your password has been reset. You can now sign in with your new credentials.
      </p>
      <NuxtLink
        to="/auth/login"
        class="w-full inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-sm transition-colors duration-150"
      >
        Sign in
      </NuxtLink>
    </div>

    <!-- Form state -->
    <template v-else>
      <div class="mb-6">
        <p class="eyebrow mb-1.5">Account recovery</p>
        <h1 class="text-xl font-semibold text-[var(--text-primary)] tracking-tight">
          Set a new password
        </h1>
        <p class="text-sm text-[var(--text-secondary)] mt-1">
          Choose a strong password of at least 8 characters.
        </p>
      </div>

      <UiBaseAlert v-if="error" type="error" :message="error" class="mb-5" />

      <form class="space-y-4" @submit.prevent="handleSubmit">
        <div>
          <label
            for="reset-password"
            class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            New password
          </label>
          <div class="relative">
            <div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <LockClosedIcon class="w-4 h-4 text-[var(--text-muted)]" />
            </div>
            <input
              id="reset-password"
              v-model="form.newPassword"
              type="password"
              autocomplete="new-password"
              placeholder="At least 8 characters"
              required
              minlength="8"
              class="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
            />
          </div>
        </div>

        <div>
          <label
            for="reset-confirm-password"
            class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Confirm new password
          </label>
          <div class="relative">
            <div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <LockClosedIcon class="w-4 h-4 text-[var(--text-muted)]" />
            </div>
            <input
              id="reset-confirm-password"
              v-model="form.confirmPassword"
              type="password"
              autocomplete="new-password"
              placeholder="Confirm your password"
              required
              minlength="8"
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
          <span v-else>Reset password</span>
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
