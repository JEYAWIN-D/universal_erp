import type { ApiSuccessResponse, ProblemDetails } from '@custom-erp/shared-types';

export class ApiClientError extends Error {
  constructor(public readonly problem: ProblemDetails) {
    super(problem.detail);
  }
}

let refreshInFlight: Promise<string | null> | null = null;

async function tryRefreshAccessToken(): Promise<string | null> {
  if (refreshInFlight) return refreshInFlight;

  refreshInFlight = (async () => {
    try {
      const raw = localStorage.getItem('erp_session');
      if (!raw) return null;
      const parsed = JSON.parse(raw) as {
        accessToken?: string;
        refreshToken?: string;
        mode?: string;
      };
      if (parsed.mode !== 'tenant' || !parsed.refreshToken) {
        return null;
      }

      const res = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: parsed.refreshToken }),
      });
      if (!res.ok) return null;

      const body = (await res.json()) as ApiSuccessResponse<{
        accessToken: string;
        refreshToken: string;
      }>;
      const updated = {
        ...parsed,
        accessToken: body.data.accessToken,
        refreshToken: body.data.refreshToken,
      };
      localStorage.setItem('erp_session', JSON.stringify(updated));
      localStorage.setItem('erp_access_token', body.data.accessToken);
      window.dispatchEvent(new CustomEvent('erp-session-updated', { detail: updated }));
      return body.data.accessToken;
    } catch {
      return null;
    } finally {
      refreshInFlight = null;
    }
  })();

  return refreshInFlight;
}

function clearExpiredSession() {
  localStorage.removeItem('erp_session');
  localStorage.removeItem('erp_access_token');
  window.dispatchEvent(new CustomEvent('erp-session-expired'));
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { token?: string } = {},
): Promise<ApiSuccessResponse<T>> {
  const isAuthEndpoint =
    path.includes('/auth/login') ||
    path.includes('/auth/refresh') ||
    path.includes('/platform/login');

  const storedToken = !isAuthEndpoint ? localStorage.getItem('erp_access_token') : null;
  const activeToken = storedToken ?? options.token;

  const makeRequest = (token?: string) => {
    const headers = new Headers(options.headers);
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (token) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return fetch(path, { ...options, headers });
  };

  let res = await makeRequest(activeToken);

  if (res.status === 401 && !isAuthEndpoint) {
    const newToken = await tryRefreshAccessToken();
    if (newToken) {
      res = await makeRequest(newToken);
    } else {
      clearExpiredSession();
    }
  }

  if (!res.ok) {
    const problem = (await res.json().catch(() => ({
      type: 'about:blank',
      title: res.statusText || 'Request failed',
      status: res.status,
      detail: `Request failed with status ${res.status}`,
    }))) as ProblemDetails;
    throw new ApiClientError(problem);
  }
  return (await res.json()) as ApiSuccessResponse<T>;
}
