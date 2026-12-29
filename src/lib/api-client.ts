import { cache } from 'react';

export function getBackendBaseUrl(): string {
  const raw =
    process.env.BACKEND_URL ||
    (process.env.VERCEL || process.env.NODE_ENV === 'production'
      ? 'https://sd-dashboard-be.onrender.com'
      : 'http://localhost:4000');
  return raw.trim().replace(/^["']|["']$/g, '').replace(/\/+$/, '');
}

export class BackendApiError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
  ) {
    super(message);
    this.name = 'BackendApiError';
  }
}

async function fetchWithLocalhostFallback(
  url: string,
  init: RequestInit,
): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch (err) {
    if (url.includes('://localhost:')) {
      const ipv4Url = url.replace('://localhost:', '://127.0.0.1:');
      return await fetch(ipv4Url, init);
    }
    throw err;
  }
}

async function request<T>(
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
  path: string,
  options: {
    token?: string | null;
    body?: unknown;
    headers?: Record<string, string>;
    timeoutMs?: number;
  } = {},
): Promise<T> {
  const baseUrl = getBackendBaseUrl();
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const url = `${baseUrl}/api${normalizedPath}`;

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...options.headers,
  };
  if (options.token) {
    headers.Authorization = `Bearer ${options.token}`;
  }

  let response: Response;
  try {
    response = await fetchWithLocalhostFallback(url, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      cache: 'no-store',
      signal: AbortSignal.timeout(options.timeoutMs ?? 30000),
    });
  } catch {
    throw new BackendApiError(
      'Unable to connect to the workspace service right now. Please try again in a moment.',
      503,
    );
  }

  if (!response.ok) {
    let message = `Backend error (${response.status})`;
    try {
      const errBody = (await response.json()) as { message?: string | string[] };
      if (Array.isArray(errBody.message)) {
        message = errBody.message[0] ?? message;
      } else if (typeof errBody.message === 'string') {
        message = errBody.message;
      }
    } catch {
      // keep fallback message
    }
    throw new BackendApiError(message, response.status);
  }

  if (response.status === 204) {
    return undefined as T;
  }

  return (await response.json()) as T;
}

const cachedGetRequest = cache(
  async (
    path: string,
    token: string | null,
    timeoutMs: number,
  ): Promise<unknown> =>
    request('GET', path, { token, timeoutMs }),
);

export function apiGet<T>(
  path: string,
  token?: string | null,
  timeoutMs?: number,
): Promise<T> {
  return cachedGetRequest(
    path,
    token ?? null,
    timeoutMs ?? 30000,
  ) as Promise<T>;
}

export function apiPost<T>(
  path: string,
  body: unknown,
  token?: string | null,
  headers?: Record<string, string>,
  timeoutMs?: number,
): Promise<T> {
  return request<T>('POST', path, { token, body, headers, timeoutMs });
}

export function apiPut<T>(
  path: string,
  body: unknown,
  token?: string | null,
): Promise<T> {
  return request<T>('PUT', path, { token, body });
}

export function apiPatch<T>(
  path: string,
  body: unknown,
  token?: string | null,
): Promise<T> {
  return request<T>('PATCH', path, { token, body });
}

export function apiDelete<T = { deleted: boolean }>(
  path: string,
  token?: string | null,
): Promise<T> {
  return request<T>('DELETE', path, { token });
}
