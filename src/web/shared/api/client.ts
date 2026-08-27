import type { AppErrorCode } from '@shared/domain/errors';

/**
 * Thin fetch wrapper over the API.
 *
 * Every call goes to the same origin that served the page, so the session cookie is
 * sent automatically and there is no token for the SPA to store — which is the whole
 * point of httpOnly cookies: JavaScript cannot read the credential, so an XSS bug
 * cannot steal it.
 */

export class ApiError extends Error {
  readonly code: AppErrorCode | string;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(
    status: number,
    code: string,
    message: string,
    details?: Record<string, unknown>,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    if (details) this.details = details;
  }

  /** True when the user's session has ended and they need to sign in again. */
  get isUnauthenticated(): boolean {
    return this.status === 401;
  }
}

interface ApiErrorBody {
  error?: { code?: string; message?: string; details?: Record<string, unknown> };
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let response: Response;

  try {
    response = await fetch(path, {
      ...init,
      credentials: 'same-origin',
      headers: {
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        ...init.headers,
      },
    });
  } catch {
    // A network-level failure, not an API response. On a restaurant LAN this
    // usually means the server box is down or the Wi-Fi dropped, so say that
    // rather than showing a generic error.
    throw new ApiError(0, 'NETWORK', 'No se pudo conectar con el servidor. Revisa la red.');
  }

  if (response.status === 204) return undefined as T;

  const isJson = response.headers.get('content-type')?.includes('application/json');
  const body: unknown = isJson ? await response.json() : null;

  if (!response.ok) {
    const parsed = (body ?? {}) as ApiErrorBody;
    throw new ApiError(
      response.status,
      parsed.error?.code ?? 'INTERNAL',
      parsed.error?.message ?? 'Ocurrió un error inesperado.',
      parsed.error?.details,
    );
  }

  return body as T;
}

export const api = {
  get: <T>(path: string) => request<T>(path),
  post: <T>(path: string, body?: unknown) =>
    request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) }),
  put: <T>(path: string, body: unknown) =>
    request<T>(path, { method: 'PUT', body: JSON.stringify(body) }),
  delete: <T>(path: string) => request<T>(path, { method: 'DELETE' }),
};
