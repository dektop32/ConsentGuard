'use client';

import { motion, AnimatePresence } from 'framer-motion';
import { Bold, Heading2, GitCompare, List, Minus, Plus, Save, Send, FileText } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, Card, EmptyState, Field, Modal, PageHeader, Skeleton, Switch, cx } from '@/components/ui';
import { call, errorText } from '@/lib/client/api';
import { fmtDate } from '@/lib/client/format';
import { useApi } from '@/lib/client/use-api';
import { useToast } from '@/lib/client/toast';
import { useAuth } from '@/lib/client/auth';

interface Policy { id: string; version: number; title: string; content: string; status: 'DRAFT' | 'PUBLISHED' | 'SUPERSEDED'; forceReconsent: boolean; publishedAt: string | null; createdBy: string; createdAt: string }
interface DiffOp { type: 'equal' | 'add' | 'remove'; text: string }
interface DiffResult { from: { version: number; title: string }; to: { version: number; title: string }; ops: DiffOp[]; stats: { added: number; removed: number; unchanged: number } }

const STATUS_TONE = { DRAFT: 'amber', PUBLISHED: 'granted', SUPERSEDED: 'neutral' } as const;

/** Policy manager: version timeline, a markdown editor for drafts, side-by-side diffs, and publishing with forced re-consent. */
export default function PoliciesPage() {
  const { session } = useAuth();
  const canWrite = session?.user.role === 'ADMIN' || session?.user.role === 'OFFICER';
  const { data, loading, error, reload } = useApi<Policy[]>('/policies');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);

  const list = useMemo(() => data ?? [], [data]);
  const selected = useMemo(() => list.find((p) => p.id === selectedId) ?? list[0] ?? null, [list, selectedId]);

  return (
    <div>
      <PageHeader
        title="Policy manager"
        description="Every published notice is kept as a version. Drafts can be edited; published versions are locked to protect the record."
        crumbs={[{ label: 'Compliance' }, { label: 'Policies' }]}
        actions={canWrite && <Button variant="brand" icon={<Plus className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setNewOpen(true)}>New draft</Button>}
      />

      {loading && !data && <div className="grid gap-4 xl:grid-cols-[320px_1fr]"><Skeleton className="h-96" /><Skeleton className="h-96" /></div>}
      {error && <EmptyState title="Policies unavailable" body={errorText(error)} variant="shield" />}

      {data && (
        <div className="grid gap-4 xl:grid-cols-[320px_1fr]">
          {/* Timeline */}
          <Card className="h-fit">
            <h2 className="mb-4 font-heading text-base font-bold">Version timeline</h2>
            <ol className="relative space-y-1 before:absolute before:bottom-3 before:left-[15px] before:top-3 before:w-px before:bg-[color:var(--hairline)]">
              {list.map((p) => (
                <li key={p.id}>
                  <button onClick={() => setSelectedId(p.id)} aria-current={selected?.id === p.id} className={cx('relative flex w-full items-start gap-3 rounded-xl p-2.5 pl-2 text-left transition hover:bg-black/[0.03] dark:hover:bg-white/[0.04]', selected?.id === p.id && 'bg-brand-500/10 ring-1 ring-brand-500/25')}>
                    <span className={cx('relative z-10 mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ring-4 ring-[color:var(--surface-strong)]', p.status === 'PUBLISHED' ? 'bg-granted text-white' : p.status === 'DRAFT' ? 'bg-pending text-white' : 'bg-slate-300 text-slate-700 dark:bg-white/20 dark:text-white')}>v{p.version}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{p.title}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-[color:var(--muted)]">
                        <Badge tone={STATUS_TONE[p.status]}>{p.status.toLowerCase()}</Badge>
                        {p.forceReconsent && <Badge tone="amber">forced</Badge>}
                      </span>
                      <span className="mt-1 block text-[11px] text-[color:var(--muted)]">{p.publishedAt ? `Published ${fmtDate(p.publishedAt)}` : `Drafted ${fmtDate(p.createdAt)}`}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ol>
          </Card>

          {selected && <PolicyDetail key={selected.id} policy={selected} versions={list} canWrite={!!canWrite} onChanged={reload} />}
        </div>
      )}

      <NewDraftModal open={newOpen} onClose={() => setNewOpen(false)} base={list.find((p) => p.status === 'PUBLISHED') ?? list[0]} onCreated={(id) => { setSelectedId(id); reload(); setNewOpen(false); }} />
    </div>
  );
}

function PolicyDetail({ policy, versions, canWrite, onChanged }: { policy: Policy; versions: Policy[]; canWrite: boolean; onChanged: () => void }) {
  const toast = useToast();
  const [title, setTitle] = useState(policy.title);
  const [content, setContent] = useState(policy.content);
  const [saving, setSaving] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [force, setForce] = useState(true);
  const [mode, setMode] = useState<'read' | 'diff'>('read');
  const [compareTo, setCompareTo] = useState<number | null>(null);
  const taRef = useRef<HTMLTextAreaElement>(null);
  const isDraft = policy.status === 'DRAFT';
  const dirty = title !== policy.title || content !== policy.content;

  const others = versions.filter((v) => v.id !== policy.id);
  const compare = compareTo ?? others[0]?.version ?? null;
  const diff = useApi<DiffResult>(mode === 'diff' && compare !== null ? `/policies/diff?from=${Math.min(compare, policy.version)}&to=${Math.max(compare, policy.version)}` : null);

  const save = async () => {
    setSaving(true);
    try {
      await call(`/policies/${policy.id}`, { method: 'PATCH', body: { title, content } });
      toast.push({ title: 'Draft saved' });
      onChanged();
    } catch (e) {
      toast.push({ tone: 'error', title: 'Could not save', description: errorText(e) });
    } finally {
      setSaving(false);
    }
  };

  const publish = async () => {
    setSaving(true);
    try {
      if (dirty) await call(`/policies/${policy.id}`, { method: 'PATCH', body: { title, content } });
      const r = await call<{ version: number; affectedConsents: number }>(`/policies/${policy.id}/publish`, { method: 'POST', body: { forceReconsent: force } });
      toast.push({ title: `Policy v${r.version} is live`, description: force && r.affectedConsents ? `${r.affectedConsents} consents now need re-confirmation.` : 'Existing choices stay as they are.' });
      setPublishOpen(false);
      onChanged();
    } catch (e) {
      toast.push({ tone: 'error', title: 'Publish failed', description: errorText(e) });
    } finally {
      setSaving(false);
    }
  };

  /** Inserts markdown-lite syntax at the cursor. */
  const insert = (before: string, after = '') => {
    const el = taRef.current;
    if (!el || !isDraft) return;
    const { selectionStart: s, selectionEnd: e, value } = el;
    const next = value.slice(0, s) + before + value.slice(s, e) + after + value.slice(e);
    setContent(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(s + before.length, e + before.length);
    });
  };

  return (
    <Card className="min-w-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-sm text-[color:var(--muted)]">v{policy.version}</span>
            <Badge tone={STATUS_TONE[policy.status]} dot>{policy.status.toLowerCase()}</Badge>
            {policy.forceReconsent && <Badge tone="amber">forces re-consent</Badge>}
          </div>
          <h2 className="mt-1 truncate font-heading text-xl font-bold">{isDraft ? 'Editing draft' : policy.title}</h2>
        </div>
        <div className="flex flex-wrap gap-2">
          <div className="inline-flex rounded-xl border border-[color:var(--hairline)] p-1">
            <button onClick={() => setMode('read')} className={cx('rounded-lg px-3 py-1.5 text-sm font-semibold', mode === 'read' ? 'bg-brand-500/12 text-brand-600 dark:text-brand-300' : 'text-[color:var(--muted)]')}>Read</button>
            <button onClick={() => setMode('diff')} className={cx('flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-sm font-semibold', mode === 'diff' ? 'bg-brand-500/12 text-brand-600 dark:text-brand-300' : 'text-[color:var(--muted)]')}><GitCompare className="h-4 w-4" strokeWidth={1.75} /> Compare</button>
          </div>
          {canWrite && isDraft && <Button variant="outline" icon={<Save className="h-4 w-4" strokeWidth={1.75} />} loading={saving && !publishOpen} onClick={save} disabled={!dirty}>Save draft</Button>}
          {canWrite && isDraft && <Button variant="brand" icon={<Send className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setPublishOpen(true)}>Publish…</Button>}
        </div>
      </div>

      {mode === 'diff' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-sm text-[color:var(--muted)]">Compare with</span>
            <select className="input-base w-auto" value={compare ?? ''} onChange={(e) => setCompareTo(Number(e.target.value))} aria-label="Compare with version">
              {others.map((o) => <option key={o.id} value={o.version}>v{o.version} · {o.title}</option>)}
            </select>
            {diff.data && <span className="text-xs text-[color:var(--muted)]"><span className="font-semibold text-granted-ink dark:text-emerald-300">+{diff.data.stats.added}</span> · <span className="font-semibold text-withdrawn-ink dark:text-rose-300">−{diff.data.stats.removed}</span> lines</span>}
          </div>
          {diff.loading && !diff.data && <Skeleton className="h-64 w-full" />}
          {diff.data && (
            <div className="scroll-thin grid max-h-[60vh] grid-cols-2 gap-px overflow-auto rounded-2xl border border-[color:var(--hairline)] bg-[color:var(--hairline)] font-mono text-xs">
              <div className="bg-[color:var(--surface-strong)] p-2 font-sans text-sm font-semibold">v{diff.data.from.version} · {diff.data.from.title}</div>
              <div className="bg-[color:var(--surface-strong)] p-2 font-sans text-sm font-semibold">v{diff.data.to.version} · {diff.data.to.title}</div>
              {diff.data.ops.map((op, i) => (
                <DiffRow key={i} op={op} />
              ))}
            </div>
          )}
        </div>
      ) : isDraft && canWrite ? (
        <div className="space-y-4">
          <Field label="Title"><input className="input-base" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} /></Field>
          <div>
            <div className="mb-2 flex flex-wrap items-center gap-1" role="toolbar" aria-label="Formatting">
              {[
                { icon: Heading2, label: 'Heading', run: () => insert('\n## ', '\n') },
                { icon: Bold, label: 'Bold', run: () => insert('**', '**') },
                { icon: List, label: 'Bullet list', run: () => insert('\n- ') },
                { icon: Minus, label: 'Divider', run: () => insert('\n---\n') },
              ].map((t) => (
                <button key={t.label} type="button" onClick={t.run} aria-label={t.label} title={t.label} className="flex h-9 w-9 items-center justify-center rounded-lg border border-[color:var(--hairline)] hover:border-brand-400/50 hover:bg-brand-500/5">
                  <t.icon className="h-4 w-4" strokeWidth={1.75} />
                </button>
              ))}
              <span className="ml-auto text-xs text-[color:var(--muted)]">{content.length.toLocaleString('en-IN')} / 20,000</span>
            </div>
            <textarea ref={taRef} className="input-base min-h-[420px] font-mono text-[13px] leading-relaxed" value={content} onChange={(e) => setContent(e.target.value)} maxLength={20000} aria-label="Policy content (markdown)" />
          </div>
        </div>
      ) : (
        <article className="prose-sm max-w-none space-y-2 text-[15px] leading-relaxed">
          <Markdown text={policy.content} />
        </article>
      )}

      <Modal
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        title={`Publish policy v${policy.version}?`}
        description="Publishing locks this version. It becomes the notice every principal sees."
        footer={
          <>
            <Button variant="ghost" onClick={() => setPublishOpen(false)}>Cancel</Button>
            <Button variant="brand" loading={saving} onClick={publish} icon={<Send className="h-4 w-4" strokeWidth={1.75} />}>Publish now</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start justify-between gap-4 rounded-2xl border border-[color:var(--hairline)] p-4">
            <div>
              <p className="font-semibold">Force re-consent</p>
              <p className="mt-1 text-sm text-[color:var(--muted)]">Principals must re-confirm optional purposes before they count as granted again. Essential purposes carry over automatically.</p>
            </div>
            <Switch checked={force} onChange={setForce} label="Force re-consent" />
          </div>
          <p className="text-sm text-[color:var(--muted)]">A banner and a review modal appear for every principal the next time they sign in.</p>
        </div>
      </Modal>
    </Card>
  );
}

function DiffRow({ op }: { op: DiffOp }) {
  const left = op.type === 'add' ? null : op;
  const right = op.type === 'remove' ? null : op;
  const cell = (x: DiffOp | null, side: 'l' | 'r') => (
    <div className={cx('min-h-[1.6em] whitespace-pre-wrap break-words px-3 py-0.5', x?.type === 'remove' && 'bg-withdrawn/12 text-withdrawn-ink dark:text-rose-300', x?.type === 'add' && 'bg-granted/12 text-granted-ink dark:text-emerald-300', !x && 'bg-black/[0.02] dark:bg-white/[0.02]')} data-side={side}>
      {x ? (x.type === 'remove' ? '− ' : x.type === 'add' ? '+ ' : '  ') + x.text : ''}
    </div>
  );
  return (
    <>
      {cell(left, 'l')}
      {cell(right, 'r')}
    </>
  );
}

/** Tiny, safe markdown renderer: headings, bold, bullets, rules. No raw HTML is ever injected. */
function Markdown({ text }: { text: string }) {
  const blocks = text.split('\n');
  return (
    <AnimatePresence initial={false}>
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-2">
        {blocks.map((line, i) => {
          if (line.startsWith('# ')) return <h1 key={i} className="pt-2 font-heading text-2xl font-extrabold">{inline(line.slice(2))}</h1>;
          if (line.startsWith('## ')) return <h2 key={i} className="pt-4 font-heading text-lg font-bold">{inline(line.slice(3))}</h2>;
          if (line.startsWith('- ')) return <li key={i} className="ml-5 list-disc marker:text-brand-500">{inline(line.slice(2))}</li>;
          if (line.trim() === '---') return <hr key={i} className="my-4 border-[color:var(--hairline)]" />;
          if (!line.trim()) return <div key={i} className="h-1" />;
          return <p key={i}>{inline(line)}</p>;
        })}
      </motion.div>
    </AnimatePresence>
  );
}

function inline(s: string) {
  return s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={i} className="font-semibold">{part.slice(2, -2)}</strong> : <span key={i}>{part}</span>,
  );
}

function NewDraftModal({ open, onClose, base, onCreated }: { open: boolean; onClose: () => void; base?: Policy; onCreated: (id: string) => void }) {
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  useEffect(() => {
    if (open && base) {
      setTitle(`Revision of v${base.version}`);
      setContent(base.content);
    }
  }, [open, base]);
  const create = async () => {
    setBusy(true);
    try {
      const p = await call<Policy>('/policies', { method: 'POST', body: { title, content } });
      toast.push({ title: `Draft v${p.version} created` });
      onCreated(p.id);
    } catch (e) {
      toast.push({ tone: 'error', title: 'Could not create draft', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open={open} onClose={onClose} title="New policy draft" description="Starts from the current published notice, so you only change what matters." footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="brand" loading={busy} onClick={create} disabled={title.length < 4 || content.length < 20}>Create draft</Button></>}>
      <div className="space-y-4">
        <Field label="Title"><input className="input-base" value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
        <Field label="Starting content"><textarea className="input-base min-h-40 font-mono text-xs" value={content} onChange={(e) => setContent(e.target.value)} /></Field>
        <p className="flex items-center gap-2 text-xs text-[color:var(--muted)]"><FileText className="h-4 w-4" strokeWidth={1.75} /> You can refine the text in the editor before publishing.</p>
      </div>
    </Modal>
  );
}
