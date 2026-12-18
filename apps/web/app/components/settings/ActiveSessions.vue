<script setup lang="ts">
import {
  ComputerDesktopIcon,
  DevicePhoneMobileIcon,
  XMarkIcon,
} from '@heroicons/vue/24/outline';
import type { Session } from '~/types';

const api = useApi();
const authStore = useAuthStore();

const sessions = ref<Session[]>([]);
const loading = ref(false);
const revoking = ref<string | null>(null);
const error = ref<string | string[] | null>(null);
const showRevokeAllConfirm = ref(false);
const revokingAll = ref(false);

async function fetchSessions() {
  loading.value = true;
  error.value = null;

  const { data, error: apiError } = await api.get<Session[]>('/api/v1/auth/sessions');

  loading.value = false;

  if (apiError) {
    error.value = apiError.message;
    return;
  }

  if (data) {
    sessions.value = data;
  }
}

async function revokeSession(sessionId: string) {
  revoking.value = sessionId;
  error.value = null;

  const { error: apiError } = await api.del(`/api/v1/auth/sessions/${sessionId}`);

  revoking.value = null;

  if (apiError) {
    error.value = apiError.message;
    return;
  }

  sessions.value = sessions.value.filter((s) => s.id !== sessionId);
}

async function confirmRevokeAll() {
  revokingAll.value = true;
  await authStore.logoutAll();
  revokingAll.value = false;
  showRevokeAllConfirm.value = false;
}

function parseUserAgent(ua: string | null): { device: string; isDesktop: boolean } {
  if (!ua) return { device: 'Unknown device', isDesktop: true };

  const isMobile = /mobile|android|iphone|ipad/i.test(ua);

  let browser = 'Unknown browser';
  if (ua.includes('Firefox')) browser = 'Firefox';
  else if (ua.includes('Edg')) browser = 'Edge';
  else if (ua.includes('Chrome')) browser = 'Chrome';
  else if (ua.includes('Safari')) browser = 'Safari';

  let os = '';
  if (ua.includes('Windows')) os = 'Windows';
  else if (ua.includes('Mac OS')) os = 'macOS';
  else if (ua.includes('Linux')) os = 'Linux';
  else if (ua.includes('Android')) os = 'Android';
  else if (ua.includes('iPhone') || ua.includes('iPad')) os = 'iOS';

  return {
    device: `${browser}${os ? ` on ${os}` : ''}`,
    isDesktop: !isMobile,
  };
}

function formatRelativeTime(dateStr: string | null): string {
  if (!dateStr) return 'Never';
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  if (diffMins < 1) return 'Just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  if (diffHours < 24) return `${diffHours}h ago`;
  return `${diffDays}d ago`;
}

onMounted(fetchSessions);
</script>

<template>
  <div class="space-y-4">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <div>
        <h3 class="text-sm font-semibold text-[var(--text-primary)]">
          Active Sessions
        </h3>
        <p class="text-xs text-[var(--text-secondary)] mt-0.5">
          Devices currently signed in to your account
        </p>
      </div>

      <button
        v-if="sessions.length > 1"
        type="button"
        class="text-xs font-medium text-coral-600 dark:text-coral-400 hover:underline"
        @click="showRevokeAllConfirm = true"
      >
        Revoke all sessions
      </button>
    </div>

    <UiBaseAlert v-if="error" type="error" :message="error" />

    <div
      v-if="loading && sessions.length === 0"
      class="space-y-2.5 animate-pulse"
    >
      <div
        v-for="i in 2"
        :key="i"
        class="h-14 rounded-xl bg-[var(--bg-canvas)] border border-hairline"
      />
    </div>

    <div v-else-if="sessions.length > 0" class="space-y-2">
      <div
        v-for="session in sessions"
        :key="session.id"
        class="flex items-center justify-between gap-3 px-3.5 py-3 rounded-xl bg-[var(--bg-canvas)] border border-hairline"
      >
        <div class="flex items-center gap-3 min-w-0">
          <div
            class="w-9 h-9 rounded-xl bg-[var(--bg-surface)] border border-hairline flex items-center justify-center flex-shrink-0 text-[var(--text-secondary)]"
          >
            <ComputerDesktopIcon
              v-if="parseUserAgent(session.userAgent).isDesktop"
              class="w-4 h-4"
            />
            <DevicePhoneMobileIcon v-else class="w-4 h-4" />
          </div>
          <div class="min-w-0">
            <div class="flex items-center gap-2 flex-wrap">
              <span class="text-sm font-medium text-[var(--text-primary)] truncate">
                {{ parseUserAgent(session.userAgent).device }}
              </span>
              <span
                v-if="session.isCurrent"
                class="px-2 py-0.5 text-[11px] font-medium rounded-full bg-mint-500/10 border border-mint-500/25 text-mint-600 dark:text-mint-400"
              >
                Current
              </span>
            </div>
            <div class="flex items-center gap-2 text-xs text-[var(--text-muted)] tabular-nums mt-0.5">
              <span v-if="session.ipAddress">{{ session.ipAddress }}</span>
              <span v-if="session.ipAddress">·</span>
              <span>Last active {{ formatRelativeTime(session.lastUsedAt || session.createdAt) }}</span>
            </div>
          </div>
        </div>

        <button
          v-if="!session.isCurrent"
          type="button"
          aria-label="Revoke session"
          title="Revoke session"
          class="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-coral-600 dark:hover:text-coral-400 hover:bg-coral-500/10 transition-colors duration-150 disabled:opacity-50"
          :disabled="revoking === session.id"
          @click="revokeSession(session.id)"
        >
          <span
            v-if="revoking === session.id"
            class="w-4 h-4 border-2 border-current/30 border-t-current rounded-full animate-spin block"
          />
          <XMarkIcon v-else class="w-4 h-4" />
        </button>
      </div>
    </div>

    <p v-else class="text-center text-xs text-[var(--text-muted)] py-4">
      No active sessions found.
    </p>

    <UiConfirmModal
      :show="showRevokeAllConfirm"
      title="Revoke All Sessions"
      message="This will sign out every device, including your current browser session. You will need to sign back in."
      confirm-text="Revoke All"
      variant="danger"
      :loading="revokingAll"
      @confirm="confirmRevokeAll"
      @cancel="showRevokeAllConfirm = false"
    />
  </div>
</template>
