'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { Link2, Search, ShieldCheck, ShieldAlert, Play } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, EmptyState, PageHeader, Skeleton, cx, stagger, fadeUp } from '@/components/ui';
import { call, errorText } from '@/lib/client/api';
import { actionLabel, fmtDateTime, shortHash } from '@/lib/client/format';
import { usePaged } from '@/lib/client/use-api';
import { useAuth } from '@/lib/client/auth';
import { CopyButton } from '@/components/copy-button';

interface AuditRow { id: string; seq: number; action: string; actorRole: string; subjectId: string; purposeId: string; summary: string; payload: string; createdAt: string; prevHash: string; hash: string }
interface Block { seq: number; hash: string; action: string; createdAt: string; valid: boolean }
interface VerifyResponse { valid: boolean; checked: number; brokenAt: number | null; reason: string | null; headHash: string; blocks: Block[] }

/** Audit trail: hash-chained, append-only log with filters, plus an animated chain verification. */
export default function AuditPage() {
  const { session } = useAuth();
  const canVerify = session?.user.role === 'ADMIN' || session?.user.role === 'AUDITOR';
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [expanded, setExpanded] = useState<string | null>(null);
  const qs = `/audit?page=${page}&pageSize=25${q ? `&q=${encodeURIComponent(q)}` : ''}${action ? `&action=${encodeURIComponent(action)}` : ''}`;
  const { items, meta, loading, error } = usePaged<AuditRow>(qs);

  return (
    <div>
      <PageHeader
        title="Audit trail"
        description="Every consent change is chained by SHA-256. Editing or deleting any entry breaks every hash after it, and verification finds the first break."
        crumbs={[{ label: 'Governance' }, { label: 'Audit trail' }]}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="min-w-0 space-y-4">
          <Card className="flex flex-wrap items-center gap-3 p-3">
            <div className="relative min-w-[200px] flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--muted)]" strokeWidth={1.75} aria-hidden />
              <input className="input-base pl-9" placeholder="Search summaries" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search audit summaries" />
            </div>
            <select className="input-base w-auto" value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} aria-label="Filter by action">
              <option value="">All actions</option>
              <option value="consent.">Consent changes</option>
              <option value="policy.">Policy changes</option>
              <option value="user.">User changes</option>
              <option value="webhook.">Webhooks</option>
              <option value="audit.">Audit checks</option>
            </select>
          </Card>

          {loading && items.length === 0 && <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>}
          {error && <EmptyState title="Audit trail unavailable" body={errorText(error)} variant="shield" />}
          {!loading && !error && items.length === 0 && <EmptyState title="No entries match" body="Clear the filters to see the full chain." variant="search" />}

          <motion.ol variants={stagger} initial="hidden" animate="show" className="space-y-2">
            {items.map((row) => {
              const open = expanded === row.id;
              return (
                <motion.li key={row.id} variants={fadeUp} className="surface overflow-hidden">
                  <button onClick={() => setExpanded(open ? null : row.id)} className="flex w-full items-start gap-3 p-4 text-left" aria-expanded={open}>
                    <span className="mt-0.5 flex h-8 min-w-[52px] items-center justify-center rounded-lg bg-brand-500/10 font-mono text-xs font-bold text-brand-600 dark:text-brand-300">#{row.seq}</span>
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold">{actionLabel(row.action)}</span>
                        <Badge tone="neutral">{row.actorRole.toLowerCase()}</Badge>
                      </span>
                      <span className="mt-0.5 block truncate text-sm text-[color:var(--muted)]">{row.summary}</span>
                      <span className="mt-1 block font-mono text-[11px] text-[color:var(--muted)]">{fmtDateTime(row.createdAt)} · {shortHash(row.hash)}</span>
                    </span>
                  </button>
                  <AnimatePresence initial={false}>
                    {open && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-[color:var(--hairline)]">
                        <dl className="grid gap-3 p-4 text-xs sm:grid-cols-2">
                          <Field label="Hash" value={row.hash} />
                          <Field label="Previous hash" value={row.prevHash} />
                          <Field label="Subject (pseudonymous)" value={row.subjectId || '—'} />
                          <Field label="Action" value={row.action} />
                          <div className="sm:col-span-2">
                            <dt className="mb-1 font-semibold text-[color:var(--muted)]">Payload</dt>
                            <dd className="scroll-thin max-h-40 overflow-auto rounded-xl bg-black/[0.04] p-3 font-mono dark:bg-white/[0.05]">{prettyJson(row.payload)}</dd>
                          </div>
                        </dl>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.li>
              );
            })}
          </motion.ol>

          {meta && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-[color:var(--muted)]">{meta.total.toLocaleString('en-IN')} entries · page {meta.page} of {meta.totalPages}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                <Button size="sm" variant="outline" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          )}
        </div>

        <aside className="xl:sticky xl:top-24 xl:self-start">
          {canVerify ? <ChainVerifier /> : (
            <Card>
              <div className="flex items-start gap-3">
                <Link2 className="h-5 w-5 text-brand-500" strokeWidth={1.75} />
                <div>
                  <p className="font-semibold">Chain verification</p>
                  <p className="mt-1 text-sm text-[color:var(--muted)]">Only auditors and administrators can run a full verification. Your role can still browse the trail.</p>
                </div>
              </div>
            </Card>
          )}
        </aside>
      </div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="mb-1 font-semibold text-[color:var(--muted)]">{label}</dt>
      <dd className="flex items-center gap-2 break-all font-mono">{value}{value !== '—' && <CopyButton value={value} label={`Copy ${label.toLowerCase()}`} />}</dd>
    </div>
  );
}

function prettyJson(raw: string) {
  try {
    return JSON.stringify(JSON.parse(raw), null, 2);
  } catch {
    return raw;
  }
}

/** Walks the chain block by block, then reports the first broken entry if any. */
function ChainVerifier() {
  const [state, setState] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [result, setResult] = useState<VerifyResponse | null>(null);
  const [cursor, setCursor] = useState(-1);
  const [err, setErr] = useState<string | null>(null);

  const run = async () => {
    setState('running');
    setErr(null);
    setCursor(-1);
    setResult(null);
    try {
      const r = await call<VerifyResponse>('/audit/verify');
      setResult(r);
      // Animate the walk. Cap the total time so long chains still finish in about 3 seconds.
      const total = r.blocks.length;
      const step = Math.max(8, Math.min(60, Math.floor(3000 / Math.max(total, 1))));
      for (let i = 0; i < total; i++) {
        setCursor(i);
        if (r.brokenAt !== null && r.blocks[i].seq === r.brokenAt) break;
        await new Promise((res) => setTimeout(res, step));
      }
      setCursor(r.blocks.length);
      setState('done');
    } catch (e) {
      setErr(errorText(e));
      setState('error');
    }
  };

  const shown = result?.blocks ?? [];
  return (
    <Card>
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <p className="font-heading text-base font-bold">Chain integrity</p>
          <p className="text-xs text-[color:var(--muted)]">Recomputes every hash from its neighbour</p>
        </div>
        <Button variant="brand" size="sm" loading={state === 'running'} icon={<Play className="h-3.5 w-3.5" strokeWidth={2} />} onClick={run}>Verify</Button>
      </div>

      {state === 'idle' && <p className="rounded-xl border border-dashed border-[color:var(--hairline)] p-4 text-sm text-[color:var(--muted)]">Run a verification to walk the chain. The result is itself written to the audit trail.</p>}

      {state !== 'idle' && shown.length > 0 && (
        <div className="scroll-thin mb-4 flex max-h-56 flex-wrap gap-1.5 overflow-auto" aria-live="polite">
          {shown.map((b, i) => {
            const reached = i <= cursor;
            const broken = result?.brokenAt === b.seq;
            return (
              <motion.span
                key={b.seq}
                initial={false}
                animate={{ scale: reached ? 1 : 0.85, opacity: reached ? 1 : 0.35 }}
                title={`#${b.seq} ${b.hash}`}
                className={cx('flex h-7 w-7 items-center justify-center rounded-md font-mono text-[10px] font-bold', !reached && 'bg-black/5 dark:bg-white/5', reached && !broken && 'bg-granted/20 text-granted-ink dark:text-emerald-300', broken && 'bg-withdrawn text-white')}
              >
                {b.seq % 1000}
              </motion.span>
            );
          })}
        </div>
      )}

      {state === 'done' && result && (
        result.valid ? (
          <div className="flex items-start gap-3 rounded-2xl bg-granted/10 p-4">
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-granted-ink dark:text-emerald-300" strokeWidth={1.75} />
            <div className="min-w-0">
              <p className="font-semibold text-granted-ink dark:text-emerald-300">Chain intact</p>
              <p className="text-sm text-[color:var(--muted)]">{result.checked.toLocaleString('en-IN')} entries verified.</p>
              <p className="mt-2 flex items-center gap-1 font-mono text-[11px] text-[color:var(--muted)]">Head {shortHash(result.headHash)} <CopyButton value={result.headHash} label="Copy head hash" /></p>
            </div>
          </div>
        ) : (
          <div className="flex items-start gap-3 rounded-2xl bg-withdrawn/10 p-4">
            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-withdrawn-ink dark:text-rose-300" strokeWidth={1.75} />
            <div className="min-w-0">
              <p className="font-semibold text-withdrawn-ink dark:text-rose-300">First broken entry: #{result.brokenAt}</p>
              <p className="text-sm text-[color:var(--muted)]">{result.reason ?? 'The stored hash does not match the content.'}</p>
            </div>
          </div>
        )
      )}
      {state === 'error' && <p role="alert" className="text-sm text-withdrawn-ink">{err}</p>}
      {state === 'running' && <p className="text-sm text-[color:var(--muted)]">Walking {shown.length || 'the'} blocks…</p>}
    </Card>
  );
}
