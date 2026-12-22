<script setup lang="ts">
import {
  CheckIcon,
  ClipboardDocumentIcon,
  ShieldCheckIcon,
  ShieldExclamationIcon,
} from '@heroicons/vue/24/outline';
import type {
  BackupCodesResponse,
  TwoFactorSetupResponse,
  TwoFactorVerifyResponse,
} from '~/types';

const api = useApi();
const authStore = useAuthStore();

const is2FAEnabled = ref(Boolean(authStore.user?.isTwoFactorEnabled));
const step = ref<'idle' | 'qr' | 'verify' | 'backup' | 'disable'>('idle');
const loading = ref(false);
const error = ref<string | string[] | null>(null);

const setupData = ref<TwoFactorSetupResponse | null>(null);
const verifyCode = ref('');
const backupCodes = ref<string[]>([]);
const copiedCodes = ref(false);

const disablePassword = ref('');
const disableCode = ref('');

watch(
  () => authStore.user?.isTwoFactorEnabled,
  (val) => {
    if (typeof val === 'boolean' && step.value === 'idle') {
      is2FAEnabled.value = val;
    }
  },
);

function syncTwoFactorFlag(enabled: boolean) {
  is2FAEnabled.value = enabled;
  if (authStore.user) {
    authStore.user = {
      ...authStore.user,
      isTwoFactorEnabled: enabled,
    };
    if (import.meta.client) {
      localStorage.setItem('user', JSON.stringify(authStore.user));
    }
  }
}

async function startSetup() {
  loading.value = true;
  error.value = null;

  const { data, error: apiError } = await api.post<TwoFactorSetupResponse>(
    '/api/v1/auth/2fa/setup',
    {},
  );

  loading.value = false;

  if (apiError) {
    const msg = Array.isArray(apiError.message)
      ? apiError.message[0]
      : apiError.message;
    if (typeof msg === 'string' && msg.includes('already enabled')) {
      syncTwoFactorFlag(true);
      return;
    }
    error.value = apiError.message;
    return;
  }

  if (data) {
    setupData.value = data;
    step.value = 'qr';
  }
}

async function verifySetup() {
  const code = verifyCode.value.trim();
  if (code.length !== 6) return;

  loading.value = true;
  error.value = null;

  const { data, error: apiError } = await api.post<TwoFactorVerifyResponse>(
    '/api/v1/auth/2fa/verify',
    { code },
  );

  loading.value = false;

  if (apiError) {
    error.value = apiError.message;
    return;
  }

  if (data) {
    syncTwoFactorFlag(true);
    backupCodes.value = data.backupCodes;
    step.value = 'backup';
  }
}

async function handleDisable() {
  if (!disablePassword.value || disableCode.value.trim().length !== 6) return;

  loading.value = true;
  error.value = null;

  const { error: apiError } = await api.post('/api/v1/auth/2fa/disable', {
    password: disablePassword.value,
    code: disableCode.value.trim(),
  });

  loading.value = false;

  if (apiError) {
    error.value = apiError.message;
    return;
  }

  syncTwoFactorFlag(false);
  step.value = 'idle';
  disablePassword.value = '';
  disableCode.value = '';
}

async function regenerateBackupCodes() {
  loading.value = true;
  error.value = null;

  const { data, error: apiError } = await api.get<BackupCodesResponse>(
    '/api/v1/auth/2fa/backup-codes',
  );

  loading.value = false;

  if (apiError) {
    error.value = apiError.message;
    return;
  }

  if (data) {
    backupCodes.value = data.backupCodes;
    step.value = 'backup';
  }
}

async function copyBackupCodes() {
  const text = backupCodes.value.join('\n');
  if (!import.meta.client || !navigator.clipboard) {
    error.value = 'Clipboard access is unavailable. Please select and copy the codes manually.';
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
    error.value = null;
    copiedCodes.value = true;
    setTimeout(() => {
      copiedCodes.value = false;
    }, 2000);
  } catch {
    error.value = 'Unable to copy to clipboard. Please select and copy the codes manually.';
  }
}

function finishSetup() {
  step.value = 'idle';
  backupCodes.value = [];
  setupData.value = null;
  verifyCode.value = '';
  error.value = null;
}

function cancelDisable() {
  step.value = 'idle';
  disablePassword.value = '';
  disableCode.value = '';
  error.value = null;
}
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-start justify-between gap-3">
      <div class="flex items-center gap-3">
        <div
          class="w-9 h-9 rounded-xl border flex items-center justify-center flex-shrink-0"
          :class="
            is2FAEnabled
              ? 'bg-mint-500/10 border-mint-500/25 text-mint-600 dark:text-mint-400'
              : 'bg-[var(--bg-elevated)] border-hairline text-[var(--text-secondary)]'
          "
        >
          <ShieldCheckIcon v-if="is2FAEnabled" class="w-4 h-4" />
          <ShieldExclamationIcon v-else class="w-4 h-4" />
        </div>
        <div>
          <h3 class="text-sm font-semibold text-[var(--text-primary)]">
            Two-Factor Authentication
          </h3>
          <p class="text-xs text-[var(--text-secondary)] mt-0.5">
            {{
              is2FAEnabled
                ? 'Your account is protected with an authenticator app'
                : 'Require a 6-digit verification code when signing in'
            }}
          </p>
        </div>
      </div>

      <span
        :class="[
          'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-medium border',
          is2FAEnabled
            ? 'bg-mint-500/10 border-mint-500/25 text-mint-600 dark:text-mint-400'
            : 'bg-[var(--bg-elevated)] border-hairline text-[var(--text-muted)]',
        ]"
      >
        {{ is2FAEnabled ? 'Enabled' : 'Not enabled' }}
      </span>
    </div>

    <UiBaseAlert v-if="error" type="error" :message="error" />

    <!-- Idle State: Not Enabled -->
    <div v-if="step === 'idle' && !is2FAEnabled">
      <button
        type="button"
        class="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150 focus:outline-none focus-visible:ring-2 focus-visible:ring-mint-500/60 disabled:opacity-50"
        :disabled="loading"
        @click="startSetup"
      >
        <span
          v-if="loading"
          class="w-3.5 h-3.5 border-2 border-obsidian-950/30 border-t-obsidian-950 rounded-full animate-spin"
        />
        <span>Enable Two-Factor Authentication</span>
      </button>
    </div>

    <!-- Idle State: Enabled -->
    <div v-if="step === 'idle' && is2FAEnabled" class="flex flex-wrap gap-2.5">
      <button
        type="button"
        class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--bg-canvas)] hover:bg-[var(--bg-elevated)] border border-hairline hover:border-hairline-hover text-[var(--text-primary)] transition-colors duration-150 disabled:opacity-50"
        :disabled="loading"
        @click="regenerateBackupCodes"
      >
        Regenerate Backup Codes
      </button>
      <button
        type="button"
        class="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-medium bg-coral-500/10 hover:bg-coral-500/15 border border-coral-500/25 text-coral-600 dark:text-coral-400 transition-colors duration-150"
        @click="step = 'disable'; error = null"
      >
        Disable 2FA
      </button>
    </div>

    <!-- Step 1: QR Code -->
    <div
      v-if="step === 'qr' && setupData"
      class="p-4 rounded-xl bg-[var(--bg-canvas)] border border-hairline space-y-4"
    >
      <p class="text-xs text-[var(--text-secondary)]">
        Scan this QR code with your authenticator app (1Password, Google Authenticator, Authy):
      </p>
      <div class="flex justify-center">
        <div class="p-3 bg-white rounded-xl border border-hairline inline-block">
          <img
            :src="setupData.qrCodeDataUrl"
            alt="2FA QR Code"
            class="w-44 h-44"
          />
        </div>
      </div>
      <div class="text-center space-y-1">
        <p class="text-[11px] text-[var(--text-muted)]">
          Or enter this setup key manually:
        </p>
        <code
          class="inline-block text-xs font-mono bg-[var(--bg-surface)] border border-hairline px-3 py-1.5 rounded-lg text-[var(--text-primary)] select-all"
        >
          {{ setupData.secret }}
        </code>
      </div>
      <div class="flex items-center justify-end gap-2.5 pt-1">
        <button
          type="button"
          class="px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
          @click="finishSetup"
        >
          Cancel
        </button>
        <button
          type="button"
          class="px-4 py-2 rounded-xl text-xs font-semibold bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150"
          @click="step = 'verify'; error = null"
        >
          I've scanned the code
        </button>
      </div>
    </div>

    <!-- Step 2: Verify -->
    <form
      v-if="step === 'verify'"
      class="p-4 rounded-xl bg-[var(--bg-canvas)] border border-hairline space-y-4"
      @submit.prevent="verifySetup"
    >
      <div>
        <label
          for="twofa-verify-code"
          class="block text-xs font-medium text-[var(--text-secondary)] mb-2"
        >
          Enter the 6-digit code from your authenticator app
        </label>
        <input
          id="twofa-verify-code"
          v-model="verifyCode"
          type="text"
          inputmode="numeric"
          placeholder="000000"
          maxlength="6"
          autocomplete="one-time-code"
          class="w-full px-4 py-2.5 rounded-xl bg-[var(--bg-surface)] border border-hairline text-[var(--text-primary)] text-center text-xl tracking-[0.25em] font-mono tabular-nums focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
        />
      </div>
      <div class="flex items-center justify-end gap-2.5">
        <button
          type="button"
          class="px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
          @click="step = 'qr'; error = null"
        >
          Back
        </button>
        <button
          type="submit"
          class="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150 disabled:opacity-50"
          :disabled="loading || verifyCode.trim().length !== 6"
        >
          <span
            v-if="loading"
            class="w-3.5 h-3.5 border-2 border-obsidian-950/30 border-t-obsidian-950 rounded-full animate-spin"
          />
          <span>Verify &amp; Enable</span>
        </button>
      </div>
    </form>

    <!-- Step 3: Backup Codes -->
    <div
      v-if="step === 'backup'"
      class="p-4 rounded-xl bg-[var(--bg-canvas)] border border-hairline space-y-4"
    >
      <div
        class="px-3.5 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/25 text-xs font-medium text-amber-600 dark:text-amber-400"
      >
        Save these recovery codes in a safe place. Each code can only be used once.
      </div>

      <div class="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono text-xs tabular-nums">
        <div
          v-for="(bcode, index) in backupCodes"
          :key="index"
          class="px-2.5 py-2 rounded-lg bg-[var(--bg-surface)] border border-hairline text-center text-[var(--text-primary)] select-all"
        >
          {{ bcode }}
        </div>
      </div>

      <div class="flex flex-wrap items-center justify-between gap-2.5">
        <button
          type="button"
          class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-hairline text-[var(--text-primary)] transition-colors duration-150"
          @click="copyBackupCodes"
        >
          <CheckIcon v-if="copiedCodes" class="w-3.5 h-3.5 text-mint-500" />
          <ClipboardDocumentIcon v-else class="w-3.5 h-3.5 text-[var(--text-secondary)]" />
          <span>{{ copiedCodes ? 'Copied' : 'Copy all' }}</span>
        </button>
        <button
          type="button"
          class="px-4 py-2 rounded-xl text-xs font-semibold bg-mint-500 hover:bg-mint-400 text-obsidian-950 transition-colors duration-150"
          @click="finishSetup"
        >
          I've saved my codes
        </button>
      </div>
    </div>

    <!-- Disable 2FA Form -->
    <form
      v-if="step === 'disable'"
      class="p-4 rounded-xl bg-[var(--bg-canvas)] border border-hairline space-y-3.5"
      @submit.prevent="handleDisable"
    >
      <p class="text-xs text-[var(--text-secondary)]">
        Enter your account password and a current 6-digit authenticator code to disable 2FA.
      </p>

      <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label
            for="twofa-disable-password"
            class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            Password
          </label>
          <input
            id="twofa-disable-password"
            v-model="disablePassword"
            type="password"
            autocomplete="current-password"
            placeholder="Your password"
            class="w-full px-3.5 py-2 text-sm rounded-xl bg-[var(--bg-surface)] border border-hairline text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
          />
        </div>
        <div>
          <label
            for="twofa-disable-code"
            class="block text-xs font-medium text-[var(--text-secondary)] mb-1.5"
          >
            6-digit Code
          </label>
          <input
            id="twofa-disable-code"
            v-model="disableCode"
            type="text"
            inputmode="numeric"
            placeholder="000000"
            maxlength="6"
            autocomplete="one-time-code"
            class="w-full px-3.5 py-2 text-sm rounded-xl bg-[var(--bg-surface)] border border-hairline text-[var(--text-primary)] font-mono tabular-nums placeholder:text-[var(--text-muted)] focus:outline-none focus:border-mint-500/60 transition-colors duration-150"
          />
        </div>
      </div>

      <div class="flex items-center justify-end gap-2.5 pt-1">
        <button
          type="button"
          class="px-3.5 py-2 rounded-xl text-xs font-medium bg-[var(--bg-surface)] hover:bg-[var(--bg-elevated)] border border-hairline text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors duration-150"
          @click="cancelDisable"
        >
          Cancel
        </button>
        <button
          type="submit"
          class="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-coral-600 hover:bg-coral-500 text-white transition-colors duration-150 disabled:opacity-50"
          :disabled="loading || !disablePassword || disableCode.trim().length !== 6"
        >
          <span
            v-if="loading"
            class="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"
          />
          <span>Disable 2FA</span>
        </button>
      </div>
    </form>
  </div>
</template>
