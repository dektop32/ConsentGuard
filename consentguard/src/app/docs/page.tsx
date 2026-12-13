'use client';

import { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import { Badge, Card, EmptyState, PageHeader, Skeleton } from '@/components/ui';

interface OpenApiDoc {
  info: { title: string; version: string; description?: string };
  paths: Record<string, Record<string, { summary?: string; tags?: string[]; security?: unknown[] }>>;
}

const METHOD_TONE = { get: 'granted', post: 'brand', patch: 'amber', put: 'amber', delete: 'withdrawn' } as const;

/** Public API reference, rendered from the live OpenAPI document at /api/openapi.json. */
export default function DocsPage() {
  const [doc, setDoc] = useState<OpenApiDoc | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/openapi.json')
      .then(async (r) => {
        if (!r.ok) throw new Error(`Request failed (${r.status})`);
        setDoc((await r.json()) as OpenApiDoc);
      })
      .catch((e: Error) => setError(e.message));
  }, []);

  return (
    <div className="mx-auto max-w-5xl px-4 py-10">
      <PageHeader
        title={doc?.info.title ?? 'ConsentGuard API'}
        description={doc?.info.description ?? 'REST API for consent checks, receipts, and webhooks. Authenticate with an API key in the x-api-key header.'}
        crumbs={[{ label: 'Docs' }]}
        actions={<a href="/api/openapi.json" className="btn-soft inline-flex h-10 items-center rounded-xl px-4 text-sm font-semibold">Raw OpenAPI JSON</a>}
      />
      {!doc && !error && <Skeleton className="h-96 w-full" />}
      {error && <EmptyState title="Docs unavailable" body={error} variant="shield" />}
      {doc && (
        <div className="space-y-4">
          <Card>
            <h2 className="mb-2 flex items-center gap-2 font-heading text-base font-bold"><BookOpen className="h-4 w-4 text-brand-500" strokeWidth={1.75} /> Authentication</h2>
            <p className="text-sm text-[color:var(--muted)]">Send <code className="font-mono">x-api-key: cg_live_…</code> from a server. Keys are created in the Developer hub and shown once. Browser sessions use the same routes with a signed-in cookie.</p>
          </Card>
          <Card className="p-0">
            <ul className="divide-y divide-[color:var(--hairline)]">
              {Object.entries(doc.paths).flatMap(([path, methods]) =>
                Object.entries(methods).map(([method, op]) => (
                  <li key={`${method}${path}`} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                    <Badge tone={METHOD_TONE[method as keyof typeof METHOD_TONE] ?? 'neutral'}>{method.toUpperCase()}</Badge>
                    <code className="font-mono text-[13px]">{path}</code>
                    <span className="text-[color:var(--muted)]">{op.summary ?? ''}</span>
                    {op.tags?.[0] && <span className="ml-auto text-xs text-[color:var(--muted)]">{op.tags[0]}</span>}
                  </li>
                )),
              )}
            </ul>
          </Card>
        </div>
      )}
    </div>
  );
}
