import type { ApiError, ApiEnvelope, ApiErrorEnvelope, ApiResponseMeta } from '~/types';

export interface ApiRequestOptions extends RequestInit {
  optionalAuth?: boolean;
}

function resolveClientTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function useApi() {
  const config = useRuntimeConfig();
  const baseUrl = config.public.apiBaseUrl;
  const { getAccessToken, refreshAccessToken, isTokenExpired, sessionExpired } =
    useAuthInterceptor();

  function parseResponse<T>(
    json: unknown,
    ok: boolean,
  ): { data: T | null; error: ApiError | null; meta: ApiResponseMeta | null } {
    const body = json as Record<string, unknown> | null;

    if (!ok) {
      if (body && body.error && body.meta) {
        const envelope = body as unknown as ApiErrorEnvelope;
        return { data: null, error: envelope.error, meta: envelope.meta };
      }
      return {
        data: null,
        error: (body as unknown as ApiError) || {
          statusCode: 500,
          message: 'Request failed.',
        },
        meta: null,
      };
    }

    if (body && body.data !== undefined && body.meta) {
      const envelope = body as unknown as ApiEnvelope<T>;
      return { data: envelope.data, error: null, meta: envelope.meta };
    }

    return { data: json as T, error: null, meta: null };
  }

  // Endpoints that don't require authentication — skip token refresh for these
  const publicEndpoints = [
    '/api/v1/auth/login',
    '/api/v1/auth/refresh',
    '/api/v1/auth/2fa/authenticate',
    '/api/v1/auth/forgot-password',
    '/api/v1/auth/reset-password',
    '/api/v1/users/register',
  ];

  function isPublicEndpoint(endpoint: string): boolean {
    return publicEndpoints.some((p) => endpoint.startsWith(p));
  }

  async function ensureAuthToken(
    endpoint: string,
    optionalAuth = false,
  ): Promise<{
    token: string | null;
    unauthorized: boolean;
  }> {
    let token = getAccessToken();
    const isPublic = isPublicEndpoint(endpoint);

    if (optionalAuth) {
      const hasSessionHint =
        Boolean(token) || (import.meta.client && Boolean(localStorage.getItem('user')));

      if (hasSessionHint && (!token || isTokenExpired())) {
        token = await refreshAccessToken({ silent: true });
      }

      return {
        token: token && !isTokenExpired() ? token : null,
        unauthorized: false,
      };
    }

    if (!isPublic && (!token || isTokenExpired())) {
      const refreshed = await refreshAccessToken();
      if (refreshed) {
        token = refreshed;
      } else if (!sessionExpired.value) {
        if (import.meta.client && localStorage.getItem('user')) {
          localStorage.removeItem('user');
          navigateTo('/auth/login', { replace: true });
        }
        return { token: null, unauthorized: true };
      }
    }

    return { token, unauthorized: false };
  }

  async function request<T>(
    endpoint: string,
    options: ApiRequestOptions = {},
  ): Promise<{ data: T | null; error: ApiError | null; meta: ApiResponseMeta | null }> {
    try {
      const { optionalAuth = false, ...fetchOptions } = options;
      const { token, unauthorized } = await ensureAuthToken(endpoint, optionalAuth);
      if (unauthorized) {
        return {
          data: null,
          error: { statusCode: 401, message: 'Please log in.' },
          meta: null,
        };
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Timezone': resolveClientTimezone(),
        ...(fetchOptions.headers as Record<string, string>),
      };

      if (token) {
        headers['Authorization'] = `Bearer ${token}`;
      }

      const response = await fetch(`${baseUrl}${endpoint}`, {
        ...fetchOptions,
        headers,
        credentials: 'include',
      });

      const isPublic = isPublicEndpoint(endpoint);

      // For optionalAuth calls that sent a token and got 401, try one silent refresh,
      // and fall back to an anonymous request so public endpoints still succeed.
      if (response.status === 401 && optionalAuth && headers['Authorization']) {
        const newToken = await refreshAccessToken({ silent: true });

        if (newToken) {
          headers['Authorization'] = `Bearer ${newToken}`;
          const retryResponse = await fetch(`${baseUrl}${endpoint}`, {
            ...fetchOptions,
            headers,
            credentials: 'include',
          });

          if (retryResponse.status !== 401) {
            if (retryResponse.status === 204) {
              return { data: null, error: null, meta: null };
            }
            const retryJson = await retryResponse.json();
            return parseResponse<T>(retryJson, retryResponse.ok);
          }
        }

        const { Authorization: _removed, ...anonymousHeaders } = headers;
        const anonResponse = await fetch(`${baseUrl}${endpoint}`, {
          ...fetchOptions,
          headers: anonymousHeaders,
          credentials: 'include',
        });

        if (anonResponse.status === 204) {
          return { data: null, error: null, meta: null };
        }
        const anonJson = await anonResponse.json();
        return parseResponse<T>(anonJson, anonResponse.ok);
      }

      // On 401 for protected endpoints, attempt token refresh and retry once
      if (response.status === 401 && !isPublic && !optionalAuth) {
        const newToken = await refreshAccessToken();

        if (newToken) {
          headers['Authorization'] = `Bearer ${newToken}`;

          const retryResponse = await fetch(`${baseUrl}${endpoint}`, {
            ...fetchOptions,
            headers,
            credentials: 'include',
          });

          if (retryResponse.status === 204) {
            return { data: null, error: null, meta: null };
          }
          const retryJson = await retryResponse.json();
          return parseResponse<T>(retryJson, retryResponse.ok);
        }

        if (!sessionExpired.value && import.meta.client) {
          localStorage.removeItem('user');
          navigateTo('/auth/login', { replace: true });
        }
        return {
          data: null,
          error: { statusCode: 401, message: 'Session expired. Please log in again.' },
          meta: null,
        };
      }

      if (response.status === 204) {
        return { data: null, error: null, meta: null };
      }

      const json = await response.json();
      return parseResponse<T>(json, response.ok);
    } catch {
      return {
        data: null,
        error: {
          statusCode: 500,
          message: 'Network error. Please try again.',
        },
        meta: null,
      };
    }
  }

  async function downloadCsv(endpoint: string, filename: string): Promise<void> {
    if (!import.meta.client) return;

    const { token, unauthorized } = await ensureAuthToken(endpoint);
    if (unauthorized) {
      throw new Error('Please log in.');
    }

    const headers: Record<string, string> = {
      Accept: 'text/csv',
      'X-Timezone': resolveClientTimezone(),
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    let response = await fetch(`${baseUrl}${endpoint}`, {
      method: 'GET',
      headers,
      credentials: 'include',
    });

    if (response.status === 401) {
      const newToken = await refreshAccessToken();
      if (newToken) {
        headers['Authorization'] = `Bearer ${newToken}`;
        response = await fetch(`${baseUrl}${endpoint}`, {
          method: 'GET',
          headers,
          credentials: 'include',
        });
      } else {
        if (!sessionExpired.value) {
          localStorage.removeItem('user');
          navigateTo('/auth/login', { replace: true });
        }
        throw new Error('Session expired. Please log in again.');
      }
    }

    if (!response.ok) {
      throw new Error(`Failed to export CSV (${response.status})`);
    }

    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  function get<T>(endpoint: string, options?: { optionalAuth?: boolean }) {
    return request<T>(endpoint, {
      method: 'GET',
      optionalAuth: options?.optionalAuth,
    });
  }

  function post<T>(endpoint: string, body?: unknown) {
    return request<T>(endpoint, {
      method: 'POST',
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  }

  function put<T>(endpoint: string, body: unknown) {
    return request<T>(endpoint, {
      method: 'PUT',
      body: JSON.stringify(body),
    });
  }

  function patch<T>(endpoint: string, body: unknown) {
    return request<T>(endpoint, {
      method: 'PATCH',
      body: JSON.stringify(body),
    });
  }

  function del<T>(endpoint: string) {
    return request<T>(endpoint, { method: 'DELETE' });
  }

  return { get, post, put, patch, del, downloadCsv };
}
