'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { Check, Copy, KeyRound, Play, Plus, RefreshCw, Send, Trash2, Webhook as WebhookIcon } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, Skeleton, Switch, cx, fadeUp, stagger } from '@/components/ui';
import { call, errorText } from '@/lib/client/api';
import { fmtDateTime, relative, shortHash, copyText } from '@/lib/client/format';
import { useApi, usePaged } from '@/lib/client/use-api';
import { useToast } from '@/lib/client/toast';
import { CopyButton } from '@/components/copy-button';
import { WEBHOOK_EVENTS } from '@/lib/constants';

interface ApiKeyRow { id: string; name: string; prefix: string; scopes: string; createdAt: string; lastUsedAt: string | null; revokedAt: string | null }
interface Hook { id: string; name: string; url: string; events: string[]; active: boolean; createdAt: string; delivered: number; failed: number; pending: number }
interface Delivery { id: string; event: string; status: 'PENDING' | 'DELIVERED' | 'FAILED'; attempts: number; responseCode: number | null; lastError: string; createdAt: string; deliveredAt: string | null }

type Tab = 'keys' | 'playground' | 'snippets' | 'webhooks';
const TABS: { id: Tab; label: string }[] = [
  { id: 'keys', label: 'API keys' },
  { id: 'playground', label: 'Playground' },
  { id: 'snippets', label: 'Code snippets' },
  { id: 'webhooks', label: 'Webhooks' },
];

/** Developer hub: API keys, a live consent-check playground, code snippets, and webhooks with a test event. */
export default function DeveloperPage() {
  const [tab, setTab] = useState<Tab>('keys');
  const [lastKey, setLastKey] = useState<string>('');
  return (
    <div>
      <PageHeader
        title="Developer hub"
        description="Connect other services to ConsentGuard. Check consent before you process data, and receive signed events when it changes."
        crumbs={[{ label: 'Platform' }, { label: 'Developer' }]}
      />
      <div role="tablist" aria-label="Developer sections" className="scroll-thin mb-5 flex gap-1 overflow-x-auto rounded-2xl border border-[color:var(--hairline)] bg-[color:var(--surface)] p-1">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)} className={cx('relative whitespace-nowrap rounded-xl px-4 py-2 text-sm font-semibold transition', tab === t.id ? 'text-brand-600 dark:text-brand-300' : 'text-[color:var(--muted)] hover:text-[color:var(--fg)]')}>
            {tab === t.id && <motion.span layoutId="dev-tab" className="absolute inset-0 rounded-xl bg-brand-500/10" transition={{ type: 'spring', stiffness: 500, damping: 36 }} />}
            <span className="relative">{t.label}</span>
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          {tab === 'keys' && <KeysPanel onCreated={setLastKey} />}
          {tab === 'playground' && <Playground initialKey={lastKey} />}
          {tab === 'snippets' && <Snippets keyHint={lastKey || 'cg_live_YOUR_KEY'} />}
          {tab === 'webhooks' && <WebhooksPanel />}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

function KeysPanel({ onCreated }: { onCreated: (k: string) => void }) {
  const { data, loading, error, reload } = useApi<ApiKeyRow[]>('/api-keys');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [revealed, setRevealed] = useState<{ name: string; key: string } | null>(null);
  const toast = useToast();

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await call<{ name: string; key: string }>('/api-keys', { method: 'POST', body: { name } });
      setRevealed({ name: r.name, key: r.key });
      onCreated(r.key);
      setName('');
      reload();
    } catch (err) {
      toast.push({ tone: 'error', title: 'Could not create key', description: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  const revoke = async (k: ApiKeyRow) => {
    if (!window.confirm(`Revoke “${k.name}”? Services using it will stop working immediately.`)) return;
    try {
      await call(`/api-keys/${k.id}`, { method: 'DELETE' });
      toast.push({ title: 'Key revoked' });
      reload();
    } catch (err) {
      toast.push({ tone: 'error', title: 'Could not revoke', description: errorText(err) });
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_340px]">
      <Card>
        <h2 className="mb-1 font-heading text-base font-bold">API keys</h2>
        <p className="mb-4 text-sm text-[color:var(--muted)]">Keys are stored as SHA-256 hashes. The full value appears once, when you create it.</p>
        {loading && !data && <Skeleton className="h-32 w-full" />}
        {error && <p className="text-sm text-withdrawn-ink">{errorText(error)}</p>}
        {data && data.length === 0 && <EmptyState title="No keys yet" body="Create a key to let a service check consent." variant="shield" />}
        {data && data.length > 0 && (
          <motion.ul variants={stagger} initial="hidden" animate="show" className="divide-y divide-[color:var(--hairline)]">
            {data.map((k) => (
              <motion.li key={k.id} variants={fadeUp} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-brand-500/10 text-brand-600 dark:text-brand-300"><KeyRound className="h-4 w-4" strokeWidth={1.75} /></span>
                  <div className="min-w-0">
                    <p className="truncate font-semibold">{k.name}</p>
                    <p className="font-mono text-xs text-[color:var(--muted)]">{k.prefix}… · scope {k.scopes} · last used {relative(k.lastUsedAt)}</p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {k.revokedAt ? <Badge tone="withdrawn">revoked</Badge> : <Badge tone="granted" dot>active</Badge>}
                  {!k.revokedAt && <Button size="sm" variant="ghost" className="text-withdrawn-ink" icon={<Trash2 className="h-4 w-4" strokeWidth={1.75} />} onClick={() => revoke(k)}>Revoke</Button>}
                </div>
              </motion.li>
            ))}
          </motion.ul>
        )}
      </Card>

      <Card>
        <h2 className="mb-1 font-heading text-base font-bold">Create a key</h2>
        <p className="mb-4 text-sm text-[color:var(--muted)]">Name it after the service that will use it.</p>
        <form onSubmit={create} className="space-y-4">
          <Field label="Key name"><input className="input-base" required minLength={3} maxLength={60} placeholder="e.g. Billing service" value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <Button type="submit" variant="brand" loading={busy} icon={<Plus className="h-4 w-4" strokeWidth={1.75} />} className="w-full">Generate key</Button>
        </form>
      </Card>

      <Modal open={!!revealed} onClose={() => setRevealed(null)} title="Copy your new key" description="This is the only time the full key is shown. Store it in your secrets manager.">
        {revealed && (
          <div className="space-y-4">
            <p className="text-sm text-[color:var(--muted)]">{revealed.name}</p>
            <div className="flex items-center gap-3 rounded-xl border border-[color:var(--hairline)] bg-black/[0.03] p-3 font-mono text-xs dark:bg-white/[0.04]">
              <span className="min-w-0 flex-1 break-all">{revealed.key}</span>
              <CopyButton value={revealed.key} label="Copy key" />
            </div>
            <Button variant="brand" className="w-full" onClick={() => setRevealed(null)}>I have stored it</Button>
          </div>
        )}
      </Modal>
    </div>
  );
}

function Playground({ initialKey }: { initialKey: string }) {
  const [key, setKey] = useState(initialKey);
  const [subject, setSubject] = useState('arjun.sharma@consentguard.in');
  const [purpose, setPurpose] = useState('MARKETING');
  const [method, setMethod] = useState<'GET' | 'POST'>('GET');
  const [running, setRunning] = useState(false);
  const [out, setOut] = useState<{ status: number; ms: number; body: string } | null>(null);
  const toast = useToast();
  const [prevInit, setPrevInit] = useState(initialKey);
  if (initialKey !== prevInit) {
    setPrevInit(initialKey);
    if (initialKey) setKey(initialKey);
  }

  const send = async () => {
    setRunning(true);
    const started = performance.now();
    const url = `/api/v1/consents/check?subject=${encodeURIComponent(subject)}&purpose=${encodeURIComponent(purpose)}`;
    try {
      const res = method === 'GET'
        ? await fetch(url, { headers: { 'x-api-key': key } })
        : await fetch('/api/v1/consents/check', { method: 'POST', headers: { 'x-api-key': key, 'content-type': 'application/json' }, body: JSON.stringify({ subject, purpose }) });
      const text = await res.text();
      let pretty = text;
      try {
        pretty = JSON.stringify(JSON.parse(text), null, 2);
      } catch {
        /* keep raw */
      }
      setOut({ status: res.status, ms: Math.round(performance.now() - started), body: pretty });
    } catch (e) {
      toast.push({ tone: 'error', title: 'Request failed', description: (e as Error).message });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      <Card className="space-y-4">
        <h2 className="font-heading text-base font-bold">Consent check</h2>
        <p className="text-sm text-[color:var(--muted)]">Ask whether a principal may be processed for a purpose right now. Requests use your key, not your browser session.</p>
        <Field label="API key" hint="Paste a key, or create one in the API keys tab">
          <input className="input-base font-mono text-xs" value={key} onChange={(e) => setKey(e.target.value)} placeholder="cg_live_…" aria-label="API key" />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Subject (email)"><input className="input-base" value={subject} onChange={(e) => setSubject(e.target.value)} /></Field>
          <Field label="Purpose code">
            <select className="input-base" value={purpose} onChange={(e) => setPurpose(e.target.value)}>
              {['SERVICE_DELIVERY', 'MARKETING', 'PERSONALISATION', 'ANALYTICS', 'PARTNER_SHARING'].map((p) => <option key={p}>{p}</option>)}
            </select>
          </Field>
        </div>
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex rounded-xl border border-[color:var(--hairline)] p-1 text-sm">
            {(['GET', 'POST'] as const).map((m) => (
              <button key={m} onClick={() => setMethod(m)} className={cx('rounded-lg px-3 py-1.5 font-mono font-semibold', method === m ? 'bg-brand-500/12 text-brand-600 dark:text-brand-300' : 'text-[color:var(--muted)]')}>{m}</button>
            ))}
          </div>
          <Button variant="brand" loading={running} disabled={!key} icon={<Play className="h-4 w-4" strokeWidth={2} />} onClick={send}>Send request</Button>
        </div>
      </Card>
      <Card className="min-h-[280px]">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-heading text-base font-bold">Response</h2>
          {out && <div className="flex items-center gap-2 text-xs"><Badge tone={out.status < 300 ? 'granted' : 'withdrawn'} dot>{out.status}</Badge><span className="text-[color:var(--muted)]">{out.ms} ms</span></div>}
        </div>
        {out ? (
          <pre className="scroll-thin max-h-96 overflow-auto rounded-xl bg-slate-950 p-4 font-mono text-xs leading-relaxed text-slate-100">{out.body}</pre>
        ) : (
          <p className="rounded-xl border border-dashed border-[color:var(--hairline)] p-6 text-center text-sm text-[color:var(--muted)]">Send a request to see the live response.</p>
        )}
      </Card>
    </div>
  );
}

function Snippets({ keyHint }: { keyHint: string }) {
  const base = typeof window === 'undefined' ? 'https://your-app.example' : window.location.origin;
  const snippets = useMemo(() => ({
    curl: `curl -s "${base}/api/v1/consents/check?subject=arjun.sharma@consentguard.in&purpose=MARKETING" \\\n  -H "x-api-key: ${keyHint}"`,
    js: `const res = await fetch("${base}/api/v1/consents/check?" + new URLSearchParams({\n  subject: "arjun.sharma@consentguard.in",\n  purpose: "MARKETING",\n}), { headers: { "x-api-key": process.env.CG_API_KEY } });\nconst { data } = await res.json();\nif (!data.allowed) throw new Error("Consent not granted");`,
    java: `HttpRequest req = HttpRequest.newBuilder()\n    .uri(URI.create("${base}/api/v1/consents/check?subject=arjun.sharma%40consentguard.in&purpose=MARKETING"))\n    .header("x-api-key", System.getenv("CG_API_KEY"))\n    .GET().build();\nHttpResponse<String> res = HttpClient.newHttpClient().send(req, HttpResponse.BodyHandlers.ofString());\nSystem.out.println(res.body()); // {"data":{"allowed":true,...}}`,
  }), [base, keyHint]);
  const [lang, setLang] = useState<keyof typeof snippets>('curl');
  return (
    <Card>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-base font-bold">Code snippets</h2>
          <p className="text-sm text-[color:var(--muted)]">Set <code className="font-mono">CG_API_KEY</code> in your environment. Never ship a key in browser code.</p>
        </div>
        <Segmented2 value={lang} onChange={setLang} options={Object.keys(snippets) as (keyof typeof snippets)[]} />
      </div>
      <SnippetBlock code={snippets[lang]} />
    </Card>
  );
}

function Segmented2<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: T[] }) {
  return (
    <div className="inline-flex rounded-xl border border-[color:var(--hairline)] p-1 text-sm">
      {options.map((o) => (
        <button key={o} onClick={() => onChange(o)} className={cx('rounded-lg px-3 py-1.5 font-semibold uppercase', value === o ? 'bg-brand-500/12 text-brand-600 dark:text-brand-300' : 'text-[color:var(--muted)]')}>{o}</button>
      ))}
    </div>
  );
}

function SnippetBlock({ code }: { code: string }) {
  const [done, setDone] = useState(false);
  return (
    <div className="relative">
      <pre className="scroll-thin overflow-auto rounded-xl bg-slate-950 p-4 pr-12 font-mono text-xs leading-relaxed text-slate-100">{code}</pre>
      <button
        onClick={async () => {
          if (await copyText(code)) {
            setDone(true);
            setTimeout(() => setDone(false), 1400);
          }
        }}
        aria-label={done ? 'Copied' : 'Copy snippet'}
        className="absolute right-3 top-3 rounded-lg bg-white/10 p-1.5 text-slate-200 hover:bg-white/20"
      >
        {done ? <Check className="h-4 w-4" strokeWidth={2} /> : <Copy className="h-4 w-4" strokeWidth={1.75} />}
      </button>
    </div>
  );
}

function WebhooksPanel() {
  const { data, loading, error, reload } = useApi<Hook[]>('/webhooks');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<Hook | null>(null);
  const [secret, setSecret] = useState<{ name: string; secret: string } | null>(null);
  const toast = useToast();

  const test = async (h: Hook) => {
    try {
      const r = await call<{ status: string; delivery: Delivery }>(`/webhooks/${h.id}/test`, { method: 'POST' });
      toast.push({ title: r.status === 'DELIVERED' ? 'Test event delivered' : 'Test event queued', description: r.status === 'DELIVERED' ? 'Your endpoint accepted the signed payload.' : 'It will retry automatically.' });
      reload();
      if (active?.id === h.id) setActive({ ...h });
    } catch (e) {
      toast.push({ tone: 'error', title: 'Test failed', description: errorText(e) });
    }
  };

  const toggle = async (h: Hook, v: boolean) => {
    try {
      await call(`/webhooks/${h.id}`, { method: 'PATCH', body: { active: v } });
      toast.push({ title: v ? 'Endpoint enabled' : 'Endpoint paused' });
      reload();
    } catch (e) {
      toast.push({ tone: 'error', title: 'Could not update', description: errorText(e) });
    }
  };

  const remove = async (h: Hook) => {
    if (!window.confirm(`Delete “${h.name}” and its delivery history?`)) return;
    try {
      await call(`/webhooks/${h.id}`, { method: 'DELETE' });
      toast.push({ title: 'Endpoint deleted' });
      reload();
    } catch (e) {
      toast.push({ tone: 'error', title: 'Could not delete', description: errorText(e) });
    }
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_1fr]">
      <Card>
        <div className="mb-4 flex items-center justify-between gap-3">
          <div>
            <h2 className="font-heading text-base font-bold">Endpoints</h2>
            <p className="text-sm text-[color:var(--muted)]">Signed with HMAC-SHA256 and retried with backoff.</p>
          </div>
          <Button variant="brand" size="sm" icon={<Plus className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setOpen(true)}>Add endpoint</Button>
        </div>
        {loading && !data && <Skeleton className="h-40 w-full" />}
        {error && <p className="text-sm text-withdrawn-ink">{errorText(error)}</p>}
        {data && data.length === 0 && <EmptyState title="No endpoints" body="Add one, or use the built-in receiver to try events out." variant="inbox" />}
        <ul className="space-y-2">
          {data?.map((h) => (
            <li key={h.id} className={cx('rounded-2xl border p-4 transition', active?.id === h.id ? 'border-brand-400/60 bg-brand-500/[0.04]' : 'border-[color:var(--hairline)]')}>
              <button className="block w-full text-left" onClick={() => setActive(h)} aria-pressed={active?.id === h.id}>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2 font-semibold"><WebhookIcon className="h-4 w-4 shrink-0 text-brand-500" strokeWidth={1.75} /><span className="truncate">{h.name}</span></span>
                  <Badge tone={h.active ? 'granted' : 'neutral'} dot>{h.active ? 'live' : 'paused'}</Badge>
                </div>
                <p className="mt-1 truncate font-mono text-xs text-[color:var(--muted)]">{h.url}</p>
                <p className="mt-2 text-xs text-[color:var(--muted)]"><span className="text-granted-ink dark:text-emerald-300">{h.delivered} delivered</span> · <span className="text-withdrawn-ink dark:text-rose-300">{h.failed} failed</span> · {h.pending} pending</p>
              </button>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" icon={<Send className="h-3.5 w-3.5" strokeWidth={1.75} />} onClick={() => test(h)}>Send test event</Button>
                <Switch checked={h.active} onChange={(v) => toggle(h, v)} label={`${h.active ? 'Pause' : 'Enable'} ${h.name}`} />
                <Button size="sm" variant="ghost" className="ml-auto text-withdrawn-ink" onClick={() => remove(h)}>Delete</Button>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card>
        {active ? <DeliveryPanel hook={active} onRetried={reload} /> : <EmptyState title="Select an endpoint" body="Its recent deliveries, status codes and retry controls appear here." variant="chart" />}
      </Card>

      <CreateHookModal open={open} onClose={() => setOpen(false)} onCreated={(name, s) => { setSecret({ name, secret: s }); setOpen(false); reload(); }} />
      <Modal open={!!secret} onClose={() => setSecret(null)} title="Signing secret" description="Use this to verify the X-ConsentGuard-Signature header. It is shown once.">
        {secret && (
          <div className="space-y-4">
            <p className="text-sm text-[color:var(--muted)]">{secret.name}</p>
            <div className="flex items-center gap-3 rounded-xl border border-[color:var(--hairline)] p-3 font-mono text-xs"><span className="min-w-0 flex-1 break-all">{secret.secret}</span><CopyButton value={secret.secret} label="Copy secret" /></div>
            <Button variant="brand" className="w-full" onClick={() => setSecret(null)}>Done</Button>
          </div>
        )}
      </Modal>
    </div>
  );
}

function DeliveryPanel({ hook, onRetried }: { hook: Hook; onRetried: () => void }) {
  const [status, setStatus] = useState<'' | 'PENDING' | 'DELIVERED' | 'FAILED'>('');
  const { items: rows, loading, reload } = usePaged<Delivery>(`/webhooks/${hook.id}/deliveries?pageSize=20${status ? `&status=${status}` : ''}`);
  const toast = useToast();
  const retry = async (d: Delivery) => {
    try {
      await call(`/webhooks/deliveries/${d.id}/retry`, { method: 'POST' });
      toast.push({ title: 'Retry scheduled' });
      reload();
      onRetried();
    } catch (e) {
      toast.push({ tone: 'error', title: 'Retry failed', description: errorText(e) });
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-heading text-base font-bold">Deliveries · {hook.name}</h2>
          <p className="font-mono text-xs text-[color:var(--muted)]">{hook.url}</p>
        </div>
        <div className="flex gap-2">
          <select className="input-base w-auto py-1.5 text-sm" value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Filter deliveries">
            <option value="">All</option><option value="DELIVERED">Delivered</option><option value="FAILED">Failed</option><option value="PENDING">Pending</option>
          </select>
          <Button size="sm" variant="ghost" icon={<RefreshCw className="h-4 w-4" strokeWidth={1.75} />} onClick={reload} aria-label="Refresh deliveries" />
        </div>
      </div>
      {loading && rows.length === 0 && <Skeleton className="h-40 w-full" />}
      {!loading && rows.length === 0 && <p className="rounded-xl border border-dashed border-[color:var(--hairline)] p-6 text-center text-sm text-[color:var(--muted)]">No deliveries yet. Send a test event.</p>}
      <ul className="divide-y divide-[color:var(--hairline)] text-sm">
        {rows.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
            <div className="min-w-0">
              <p className="font-mono text-xs font-semibold">{d.event}</p>
              <p className="text-xs text-[color:var(--muted)]">{fmtDateTime(d.createdAt)} · {d.attempts} attempt{d.attempts === 1 ? '' : 's'} · {shortHash(d.id)}{d.lastError ? ` · ${d.lastError}` : ''}</p>
            </div>
            <div className="flex items-center gap-2">
              <Badge tone={d.status === 'DELIVERED' ? 'granted' : d.status === 'FAILED' ? 'withdrawn' : 'pending'}>{d.responseCode ?? d.status.toLowerCase()}</Badge>
              {d.status !== 'DELIVERED' && <Button size="sm" variant="outline" onClick={() => retry(d)}>Retry</Button>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CreateHookModal({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (name: string, secret: string) => void }) {
  const [form, setForm] = useState({ name: '', url: 'builtin', events: ['consent.granted', 'consent.withdrawn'] as string[] });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const toggleEvent = (e: string) => setForm((f) => ({ ...f, events: f.events.includes(e) ? f.events.filter((x) => x !== e) : [...f.events, e] }));
  const submit = async (ev: FormEvent) => {
    ev.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const r = await call<{ name: string; secret: string }>('/webhooks', { method: 'POST', body: form });
      onCreated(r.name, r.secret);
    } catch (e) {
      setErr(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="Add a webhook endpoint" description="Use “builtin” as the URL to deliver events to ConsentGuard’s own receiver for testing.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Name"><input required minLength={3} className="input-base" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Endpoint URL" hint="https:// in production; http://localhost allowed for development">
          <input required className="input-base font-mono text-xs" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} />
        </Field>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Events</legend>
          <div className="flex flex-wrap gap-2">
            {WEBHOOK_EVENTS.map((ev) => (
              <button type="button" key={ev} aria-pressed={form.events.includes(ev)} onClick={() => toggleEvent(ev)} className={cx('rounded-full border px-3 py-1 font-mono text-xs transition', form.events.includes(ev) ? 'border-brand-400 bg-brand-500/12 text-brand-600 dark:text-brand-300' : 'border-[color:var(--hairline)] text-[color:var(--muted)]')}>{ev}</button>
            ))}
          </div>
        </fieldset>
        {err && <p role="alert" className="text-sm text-withdrawn-ink">{err}</p>}
        <div className="flex justify-end gap-2"><Button type="button" variant="ghost" onClick={onClose}>Cancel</Button><Button type="submit" variant="brand" loading={busy} disabled={form.events.length === 0}>Create endpoint</Button></div>
      </form>
    </Modal>
  );
}
