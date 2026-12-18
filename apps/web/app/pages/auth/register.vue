<script setup lang="ts">
import {
  ArrowRightIcon,
  AtSymbolIcon,
  EnvelopeIcon,
  LockClosedIcon,
  UserIcon,
} from '@heroicons/vue/24/outline';
import type { CurrencyCode, RegisterPayload } from '~/types';
import { SUPPORTED_CURRENCIES } from '~/utils/format';

definePageMeta({
  layout: 'auth',
});

useHead({
  title: 'Create account',
});

const authStore = useAuthStore();
const router = useRouter();

const form = reactive({
  name: '',
  username: '',
  email: '',
  password: '',
  confirmPassword: '',
  currency: 'USD' as CurrencyCode,
});

const loading = ref(false);
const error = ref<string | string[] | null>(null);

function validate(): boolean {
  if (
    !form.name.trim() ||
    !form.username.trim() ||
    !form.email.trim() ||
    !form.password
  ) {
    error.value = 'Please fill in all required fields.';
    return false;
  }
  if (form.password !== form.confirmPassword) {
    error.value = 'Passwords do not match.';
    return false;
  }
  if (form.password.length < 4) {
    error.value = 'Password must be at least 4 characters.';
    return false;
  }
  return true;
}

async function handleSubmit() {
  error.value = null;
  if (!validate()) return;

  loading.value = true;

  const payload: RegisterPayload = {
    name: form.name.trim(),
    username: form.username.trim(),
    email: form.email.trim(),
    password: form.password,
    settings: {
      currency: form.currency,
    },
  };

  const result = await authStore.register(payload);

  loading.value = false;

  if (!result.success && result.error) {
    error.value = result.error.message;
    return;
  }

  router.push('/overview');
}
</script>

<template>
  <div>
    <div class="mb-6">
      <p class="eyebrow mb-1.5">Get started</p>
      <h1 class="text-xl font-semibold text-[var(--text-primary)] tracking-tight">
        Create your account
      </h1>
      <p class="text-sm text-[var(--text-secondary)] mt-1">
        Set up your workspace in seconds — default categories are seeded automatically.
      </p>
    </div>

    <UiBaseAlert v-if="error" type="error" :message="error" class="mb-5" />

    <form class="space-y-4" @submit.prevent="handleSubmit">
      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label
            for="register-name"
            class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Full name
          </label>
          <div class="relative">
            <div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <UserIcon class="w-4 h-4 text-[var(--text-muted)]" />
            </div>
            <input
              id="register-name"
              v-model="form.name"
              type="text"
              maxlength="40"
              autocomplete="name"
              placeholder="Alex Rivera"
              required
              class="w-full pl-10 pr-3 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
            />
          </div>
        </div>

        <div>
          <label
            for="register-username"
            class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Username
          </label>
          <div class="relative">
            <div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <AtSymbolIcon class="w-4 h-4 text-[var(--text-muted)]" />
            </div>
            <input
              id="register-username"
              v-model="form.username"
              type="text"
              autocomplete="username"
              placeholder="alexr"
              required
              class="w-full pl-10 pr-3 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
            />
          </div>
        </div>
      </div>

      <div>
        <label
          for="register-email"
          class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Email address
        </label>
        <div class="relative">
          <div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
            <EnvelopeIcon class="w-4 h-4 text-[var(--text-muted)]" />
          </div>
          <input
            id="register-email"
            v-model="form.email"
            type="email"
            autocomplete="email"
            placeholder="you@example.com"
            required
            class="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
          />
        </div>
      </div>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        <div>
          <label
            for="register-password"
            class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Password
          </label>
          <div class="relative">
            <div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <LockClosedIcon class="w-4 h-4 text-[var(--text-muted)]" />
            </div>
            <input
              id="register-password"
              v-model="form.password"
              type="password"
              autocomplete="new-password"
              placeholder="Strong password"
              required
              class="w-full pl-10 pr-3 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
            />
          </div>
        </div>

        <div>
          <label
            for="register-confirm-password"
            class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Confirm password
          </label>
          <div class="relative">
            <div class="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none">
              <LockClosedIcon class="w-4 h-4 text-[var(--text-muted)]" />
            </div>
            <input
              id="register-confirm-password"
              v-model="form.confirmPassword"
              type="password"
              autocomplete="new-password"
              placeholder="Repeat password"
              required
              class="w-full pl-10 pr-3 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
            />
          </div>
        </div>
      </div>

      <p class="text-[11px] text-[var(--text-muted)] -mt-1">
        Include uppercase, lowercase, a number, and a symbol.
      </p>

      <div>
        <label
          for="register-currency"
          class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
        >
          Display currency
        </label>
        <select
          id="register-currency"
          v-model="form.currency"
          class="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--bg-canvas)] border border-hairline text-[var(--text-primary)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150 dark:[color-scheme:dark]"
        >
          <option
            v-for="curr in SUPPORTED_CURRENCIES"
            :key="curr.code"
            :value="curr.code"
          >
            {{ curr.code }} ({{ curr.symbol }}) — {{ curr.name }}
          </option>
        </select>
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
          <span>Create account</span>
          <ArrowRightIcon class="w-4 h-4 transition-transform duration-150 group-hover:translate-x-0.5" />
        </template>
      </button>
    </form>

    <div class="mt-6 pt-5 border-t border-hairline text-center">
      <p class="text-xs text-[var(--text-secondary)]">
        Already have an account?
        <NuxtLink
          to="/auth/login"
          class="font-semibold text-mint-600 dark:text-mint-400 hover:underline ml-1"
        >
          Sign in
        </NuxtLink>
      </p>
    </div>
  </div>
</template>
