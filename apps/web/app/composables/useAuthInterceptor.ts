// Module-scoped state — shared across all composable instances
let accessToken: string | null = null;
let refreshPromise: Promise<string | null> | null = null;
let refreshAllowModal = false;
let refreshTimer: ReturnType<typeof setTimeout> | null = null;
let tokenExpiresAt: number | null = null;

// Tracks whether we ever had a valid token in this page session.
// Used to distinguish "page refresh with expired session" (redirect to login)
// from "active user whose session expired mid-use" (show modal).
let everHadToken = false;

// Session expiry state — reactive so components can watch it
const sessionExpired = ref(false);

function decodeJwtExpiry(token: string): number | null {
  try {
    const parts = token.split('.');
    const payloadPart = parts[1];
    if (!payloadPart) return null;
    const payload = JSON.parse(atob(payloadPart));
    return payload.exp ? payload.exp * 1000 : null; // Convert to ms
  } catch {
    return null;
  }
}

export function useAuthInterceptor() {
  const config = useRuntimeConfig();
  const baseUrl = config.public.apiBaseUrl;

  function getAccessToken(): string | null {
    return accessToken;
  }

  function setAccessToken(token: string | null) {
    accessToken = token;

    // Clear any existing refresh timer
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }

    if (token) {
      everHadToken = true;
      sessionExpired.value = false;
      tokenExpiresAt = decodeJwtExpiry(token);

      // Schedule proactive refresh 1 minute before expiry
      if (tokenExpiresAt) {
        const msUntilRefresh = tokenExpiresAt - Date.now() - 60_000; // 1 min before
        if (msUntilRefresh > 0) {
          refreshTimer = setTimeout(() => {
            refreshAccessToken();
          }, msUntilRefresh);
        }
      }
    } else {
      tokenExpiresAt = null;
    }
  }

  function clearAccessToken() {
    accessToken = null;
    tokenExpiresAt = null;
    everHadToken = false;
    if (refreshTimer) {
      clearTimeout(refreshTimer);
      refreshTimer = null;
    }
  }

  function isTokenExpired(): boolean {
    if (!accessToken || !tokenExpiresAt) return true;
    return Date.now() >= tokenExpiresAt;
  }

  function clearStaleClientSession() {
    clearAccessToken();
    if (!import.meta.client) return;
    try {
      useAuthStore().clearAuth();
    } catch {
      // Pinia may not be active yet; still clear persisted user hint
      localStorage.removeItem('user');
    }
  }

  async function refreshAccessToken(options?: {
    silent?: boolean;
  }): Promise<string | null> {
    if (!options?.silent) {
      refreshAllowModal = true;
    }

    // If a refresh is already in progress, wait for it
    if (refreshPromise) {
      return refreshPromise;
    }

    refreshPromise = (async () => {
      try {
        const response = await fetch(`${baseUrl}/api/v1/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
        });

        if (!response.ok) {
          const isExplicitAuthRejection =
            response.status === 401 || response.status === 403;

          if (!refreshAllowModal) {
            if (isExplicitAuthRejection) {
              clearStaleClientSession();
            } else {
              clearAccessToken();
            }
            return null;
          }

          const shouldShowModal = everHadToken;
          clearAccessToken();
          // Only show modal if user had an active session (not a fresh page load or silent check)
          if (shouldShowModal) {
            sessionExpired.value = true;
          }
          return null;
        }

        const json = await response.json();
        // Handle envelope: { data: { accessToken }, meta }
        const data = json.data || json;
        const newToken = data.accessToken;

        if (newToken) {
          setAccessToken(newToken);
          return newToken;
        }

        const shouldShowModal = refreshAllowModal && everHadToken;
        clearAccessToken();
        if (shouldShowModal) {
          sessionExpired.value = true;
        }
        return null;
      } catch {
        const shouldShowModal = refreshAllowModal && everHadToken;
        clearAccessToken();
        if (shouldShowModal) {
          sessionExpired.value = true;
        }
        return null;
      } finally {
        refreshPromise = null;
        refreshAllowModal = false;
      }
    })();

    return refreshPromise;
  }

  function clearSessionExpired() {
    sessionExpired.value = false;
  }

  return {
    getAccessToken,
    setAccessToken,
    clearAccessToken,
    refreshAccessToken,
    isTokenExpired,
    sessionExpired: readonly(sessionExpired),
    clearSessionExpired,
  };
}
