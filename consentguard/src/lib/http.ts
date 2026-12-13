import { NextResponse } from 'next/server';
import { ZodError, type ZodTypeAny, type z } from 'zod';

/**
 * Shared HTTP helpers: one error shape for every route, Zod validation,
 * pagination parsing, and a small in-memory rate limiter.
 *
 * Error shape: { error: { code, message, details? , requestId } }
 */

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
  }
}

export function errorBody(code: string, message: string, details?: unknown) {
  return { error: { code, message, ...(details !== undefined ? { details } : {}), requestId: newRequestId() } };
}

export function newRequestId(): string {
  return `req_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;
}

/** Wraps a route handler: maps ApiError and ZodError to the standard error body. */
export function handle<A extends unknown[]>(
  fn: (req: Request, ...args: A) => Promise<Response>,
): (req: Request, ...args: A) => Promise<Response> {
  return async (req: Request, ...args: A) => {
    try {
      await ensureReady();
      return await fn(req, ...args);
    } catch (err) {
      if (err instanceof ApiError) {
        return NextResponse.json(errorBody(err.code, err.message, err.details), { status: err.status });
      }
      if (err instanceof ZodError) {
        const details = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
        return NextResponse.json(errorBody('VALIDATION_FAILED', 'Some fields need attention.', details), {
          status: 422,
        });
      }
      console.error('[api] unhandled error', err);
      return NextResponse.json(errorBody('INTERNAL', 'Something went wrong on our side. Please try again.'), {
        status: 500,
      });
    }
  };
}

/** Parses and validates a JSON body with a Zod schema. */
export async function parseBody<S extends ZodTypeAny>(req: Request, schema: S): Promise<z.infer<S>> {
  let json: unknown;
  try {
    json = await req.json();
  } catch {
    throw new ApiError(400, 'BAD_JSON', 'Request body must be valid JSON.');
  }
  return schema.parse(json);
}

/** Parses query params against a schema. */
export function parseQuery<S extends ZodTypeAny>(req: Request, schema: S): z.infer<S> {
  const obj: Record<string, string> = {};
  new URL(req.url).searchParams.forEach((v, k) => {
    obj[k] = v;
  });
  return schema.parse(obj);
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export function pageMeta(total: number, page: number, pageSize: number): PageMeta {
  return { page, pageSize, total, totalPages: Math.max(1, Math.ceil(total / pageSize)) };
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json({ data }, init);
}

export function paged<T>(items: T[], meta: PageMeta) {
  return NextResponse.json({ data: items, meta });
}

/* ------------------------------------------------------------------ */
/* Rate limiting (fixed window, in-memory). Per process: fine for a  */
/* single instance; use Redis or the platform limiter when scaling.   */
/* ------------------------------------------------------------------ */

const buckets = new Map<string, { count: number; resetAt: number }>();

export function clientIp(req: Request): string {
  const fwd = req.headers.get('x-forwarded-for');
  return (fwd?.split(',')[0] ?? req.headers.get('x-real-ip') ?? 'local').trim();
}

export function rateLimit(req: Request, bucket: string, limit: number, windowMs = 60_000): void {
  const key = `${bucket}:${clientIp(req)}`;
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || entry.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return;
  }
  entry.count += 1;
  if (entry.count > limit) {
    throw new ApiError(429, 'RATE_LIMITED', 'Too many requests. Please wait a minute and try again.', {
      retryAfterSeconds: Math.ceil((entry.resetAt - now) / 1000),
    });
  }
  if (buckets.size > 10_000) {
    for (const [k, v] of buckets) if (v.resetAt <= now) buckets.delete(k);
  }
}

/* ------------------------------------------------------------------ */
/* Lazy bootstrap: applies demo seed data on the first request when the */
/* database is empty and SEED_DEMO_DATA is not "false".                  */
/* ------------------------------------------------------------------ */

let readyPromise: Promise<void> | null = null;

export function ensureReady(): Promise<void> {
  if (!readyPromise) {
    readyPromise = (async () => {
      const { ensureSeeded } = await import('./seed');
      await ensureSeeded();
    })().catch((err) => {
      readyPromise = null; // allow a retry on the next request
      throw err;
    });
  }
  return readyPromise;
}
