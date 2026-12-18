<script setup lang="ts">
import {
  ArrowRightIcon,
  EnvelopeIcon,
  LockClosedIcon,
} from '@heroicons/vue/24/outline';
import type { LoginPayload } from '~/types';

definePageMeta({
  layout: 'auth',
});

useHead({
  title: 'Sign in',
});

const authStore = useAuthStore();
const router = useRouter();
const route = useRoute();

const redirectPath = computed(() => {
  const r = route.query.redirect as string | undefined;
  return r && r.startsWith('/') && !r.startsWith('//') ? r : '/overview';
});

const form = reactive({
  identifier: '',
  password: '',
});

const loading = ref(false);
const error = ref<string | string[] | null>(null);

async function handleSubmit() {
  const identifier = form.identifier.trim();
  if (!identifier || !form.password) return;

  loading.value = true;
  error.value = null;

  const payload: LoginPayload = identifier.includes('@')
    ? { email: identifier, password: form.password }
    : { username: identifier, password: form.password };

  const result = await authStore.login(payload);

  loading.value = false;

  if (!result.success && result.error) {
    error.value = result.error.message;
    return;
  }

  if (result.requiresTwoFactor) {
    const query =
      redirectPath.value !== '/overview'
        ? { redirect: redirectPath.value }
        : undefined;
    router.push({ path: '/auth/two-factor', query });
    return;
  }

  router.push(redirectPath.value);
}
</script>

<template>
  <div>
    <div class="mb-6">
      <p class="eyebrow mb-1.5">Welcome back</p>
      <h1 class="text-xl font-semibold text-[var(--text-primary)] tracking-tight">
        Sign in to your account
      </h1>
      <p class="text-sm text-[var(--text-secondary)] mt-1">
        Enter your credentials to continue tracking your cashflow.
      </p>
    </div>

    <UiBaseAlert v-if="error" type="error" :message="error" class="mb-5" />

    <form class="space-y-4" @submit.prevent="handleSubmit">
      <div>
        <label
          for="login-identifier"
          class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Email or username
        </label>
        <div class="relative">
          <div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
            <EnvelopeIcon class="w-4 h-4 text-[var(--text-muted)]" />
          </div>
          <input
            id="login-identifier"
            v-model="form.identifier"
            type="text"
            autocomplete="username"
            placeholder="you@example.com"
            required
            class="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
          />
        </div>
      </div>

      <div>
        <div class="flex items-center justify-between mb-1.5">
          <label
            for="login-password"
            class="block text-xs font-medium text-[var(--text-secondary)]"
          >
            Password
          </label>
          <NuxtLink
            to="/auth/forgot-password"
            class="text-xs font-medium text-mint-600 dark:text-mint-400 hover:underline"
          >
            Forgot password?
          </NuxtLink>
        </div>
        <div class="relative">
          <div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
            <LockClosedIcon class="w-4 h-4 text-[var(--text-muted)]" />
          </div>
          <input
            id="login-password"
            v-model="form.password"
            type="password"
            autocomplete="current-password"
            placeholder="Enter your password"
            required
            class="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
          />
        </div>
      </div>

      <button
        type="submit"
        class="w-full mt-2 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-mint-500 hover:bg-mint-400 text-obsidian-950 font-semibold text-sm transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 disabled:opacity-50 group"
        :disabled="loading"
      >
        <span
          v-if="loading"
          class="w-4 h-4 border-2 border-obsidian-950/30 border-t-obsidian-950 rounded-full animate-spin"
        />
        <template v-else>
          <span>Sign in</span>
          <ArrowRightIcon class="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
        </template>
      </button>
    </form>

    <div class="mt-6 pt-5 border-t border-hairline text-center">
      <p class="text-xs text-[var(--text-secondary)]">
        Don't have an account?
        <NuxtLink
          to="/auth/register"
          class="font-semibold text-mint-600 dark:text-mint-400 hover:underline ml-1"
        >
          Create one
        </NuxtLink>
      </p>
    </div>
  </div>
</template>
