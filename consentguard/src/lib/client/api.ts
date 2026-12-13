'use client';

/**
 * Browser client for /api/v1. Sends cookies, retries once after a silent token
 * refresh on 401, and turns the standard error body into a ClientError.
 */

export class ClientError extends Error {
  constructor(
    message: string,
    public status: number,
    public code: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

let refreshing: Promise<boolean> | null = null;

async function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = fetch('/api/v1/auth/refresh', { method: 'POST', credentials: 'same-origin' })
      .then((r) => r.ok)
      .catch(() => false)
      .finally(() => {
        setTimeout(() => (refreshing = null), 0);
      });
  }
  return refreshing;
}

type Opts = { method?: string; body?: unknown; query?: Record<string, string | number | boolean | undefined | null> };

async function raw(path: string, opts: Opts, retry: boolean): Promise<Response> {
  const qs = opts.query
    ? '?' +
      Object.entries(opts.query)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
        .join('&')
    : '';
  const res = await fetch(`/api/v1${path}${qs}`, {
    method: opts.method ?? 'GET',
    credentials: 'same-origin',
    headers: opts.body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refreshSession()) return raw(path, opts, false);
  }
  return res;
}

async function toError(res: Response): Promise<ClientError> {
  const body = (await res.json().catch(() => null)) as { error?: { code?: string; message?: string; details?: unknown } } | null;
  return new ClientError(body?.error?.message ?? `Request failed (${res.status})`, res.status, body?.error?.code ?? 'ERROR', body?.error?.details);
}

/** Returns the `data` payload of a JSON response. */
export async function call<T>(path: string, opts: Opts = {}): Promise<T> {
  const res = await raw(path, opts, true);
  if (!res.ok) throw await toError(res);
  const body = (await res.json()) as { data: T };
  return body.data;
}

/** Returns items and pagination metadata for list endpoints. */
export async function callPaged<T>(path: string, opts: Opts = {}): Promise<{ items: T[]; meta: PageMeta }> {
  const res = await raw(path, opts, true);
  if (!res.ok) throw await toError(res);
  const body = (await res.json()) as { data: T[]; meta: PageMeta };
  return { items: body.data, meta: body.meta };
}

/** Downloads a file response (PDF, CSV, JSON) and triggers a browser save. */
export async function download(path: string, fallbackName: string) {
  const res = await raw(path, {}, true);
  if (!res.ok) throw await toError(res);
  const blob = await res.blob();
  const cd = res.headers.get('content-disposition') ?? '';
  const name = /filename="([^"]+)"/.exec(cd)?.[1] ?? fallbackName;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function errorText(err: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (err instanceof ClientError) return err.message;
  if (err instanceof Error) return err.message;
  return fallback;
}

export async function refreshNow(): Promise<boolean> {
  return refreshSession();
}
