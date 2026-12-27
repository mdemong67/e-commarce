// Centralized API configuration and fetch utility for Render + Supabase architecture
export const API_BASE_URL = ((import.meta as any).env?.VITE_API_BASE_URL as string)?.replace(/\/$/, '') || '';

export const getApiUrl = (path: string): string => {
  const cleanPath = path.startsWith('/') ? path : `/${path}`;
  return `${API_BASE_URL}${cleanPath}`;
};

export const getAdminToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    return sessionStorage.getItem('uniqdrop_admin_token') || null;
  } catch {
    return null;
  }
};

export const isTrustedApiRequestUrl = (
  urlStr: string,
  baseUrl: string = API_BASE_URL,
  pageOrigin?: string
): boolean => {
  const raw = String(urlStr || '').trim();
  if (!raw) return false;
  // Relative same-origin /api paths (explicitly exclude protocol-relative //evil.com/api/...)
  if (raw === '/api' || raw.startsWith('/api/') || raw.startsWith('/api?')) {
    return true;
  }
  if (raw.startsWith('//')) {
    return false;
  }
  try {
    const fallbackOrigin = pageOrigin || (typeof window !== 'undefined' ? window.location.origin : '');
    if (!fallbackOrigin && !baseUrl) return false;
    const parsed = new URL(raw, fallbackOrigin || baseUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const isApiPath = parsed.pathname === '/api' || parsed.pathname.startsWith('/api/');
    if (!isApiPath) return false;

    const allowedOrigins = new Set<string>();
    if (fallbackOrigin) {
      try {
        allowedOrigins.add(new URL(fallbackOrigin).origin);
      } catch {
        // ignore invalid origin
      }
    }
    if (baseUrl) {
      try {
        allowedOrigins.add(new URL(baseUrl).origin);
      } catch {
        // ignore invalid base url
      }
    }
    return allowedOrigins.has(parsed.origin);
  } catch {
    return false;
  }
};

export const getCustomerToken = (): string | null => {
  if (typeof window === 'undefined') return null;
  try {
    return (
      sessionStorage.getItem('uniqdrop_customer_token') ||
      localStorage.getItem('uniqdrop_customer_token') ||
      null
    );
  } catch {
    return null;
  }
};

export const setCustomerToken = (token: string | null): void => {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      sessionStorage.setItem('uniqdrop_customer_token', token);
      localStorage.setItem('uniqdrop_customer_token', token);
    } else {
      sessionStorage.removeItem('uniqdrop_customer_token');
      localStorage.removeItem('uniqdrop_customer_token');
    }
  } catch {
    // ignore storage errors
  }
};

export const getAdminAuthHeaders = (extraHeaders?: Record<string, string>): Record<string, string> => {
  const token = getAdminToken();
  return {
    ...(token ? { Authorization: `Bearer ${token}`, 'x-admin-token': token } : {}),
    ...(extraHeaders || {}),
  };
};

// Automatically attach admin/customer auth tokens on all browser fetch() calls to /api/*
if (typeof window !== 'undefined' && typeof window.fetch === 'function' && !(window as any).__uniqdropFetchPatched) {
  (window as any).__uniqdropFetchPatched = true;
  const originalFetch = window.fetch.bind(window);

  window.fetch = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    try {
      const urlStr =
        typeof input === 'string'
          ? input
          : input instanceof URL
          ? input.toString()
          : input instanceof Request
          ? input.url
          : '';

      const isApiCall = isTrustedApiRequestUrl(urlStr, API_BASE_URL);

      if (isApiCall) {
        const token = getAdminToken();
        const customerToken = getCustomerToken();
        const headers = new Headers(init?.headers || (input instanceof Request ? input.headers : undefined));
        if (token) {
          if (!headers.has('Authorization')) {
            headers.set('Authorization', `Bearer ${token}`);
          }
          if (!headers.has('x-admin-token')) {
            headers.set('x-admin-token', token);
          }
        }
        if (customerToken && !headers.has('x-customer-token')) {
          headers.set('x-customer-token', customerToken);
        }
        return originalFetch(input, { ...(init || {}), headers }).then(async (response) => {
          if (response.status === 401 || response.status === 403) {
            try {
              const cloned = response.clone();
              const data = await cloned.json().catch(() => null);
              if (
                token &&
                response.status === 401 &&
                !urlStr.includes('/auth/admin-login') &&
                data &&
                (data.forceLogout ||
                  data.code === 'SESSION_REVOKED' ||
                  data.code === 'ACCOUNT_DISABLED' ||
                  data.code === 'TOKEN_EXPIRED')
              ) {
                window.dispatchEvent(
                  new CustomEvent('uniqdrop-admin-force-logout', {
                    detail: {
                      code: data.code,
                      message:
                        data.error ||
                        'Your session was terminated because your role or account status changed. Please sign in again.',
                    },
                  })
                );
              }
              if (data?.forceCustomerLogout && !urlStr.includes('/auth/customer-login')) {
                window.dispatchEvent(
                  new CustomEvent('uniqdrop-customer-force-logout', {
                    detail: {
                      code: data.code,
                      message: data.error || 'Please sign in again to continue.',
                    },
                  })
                );
              }
            } catch {
              // ignore JSON parse issues
            }
          }
          return response;
        });
      }
    } catch {
      // Fallback to original fetch if header injection fails
    }
    return originalFetch(input, init);
  };
}
