'use client';

import { Reorder, useDragControls } from 'framer-motion';
import { ArrowDownAZ, ArrowUpAZ, GripVertical, Pencil, Plus, Search, Trash2, Lock } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Badge, Button, Card, EmptyState, Field, IconTile, Modal, PageHeader, Skeleton, Switch, cx } from '@/components/ui';
import { call, errorText } from '@/lib/client/api';
import { usePaged } from '@/lib/client/use-api';
import { useToast } from '@/lib/client/toast';
import { useAuth } from '@/lib/client/auth';
import { TONES } from '@/lib/constants';

export interface Purpose {
  id: string;
  code: string;
  name: string;
  description: string;
  whyNeeded: string;
  dataCategories: string[];
  retentionDays: number;
  consentValidityDays: number;
  mandatory: boolean;
  active: boolean;
  icon: string;
  tone: string;
  position: number;
}

type SortKey = 'position' | 'name' | 'retentionDays';

/** Purposes: searchable and sortable table, drag-to-reorder, inline rename, activate or deactivate. */
export default function PurposesPage() {
  const { session } = useAuth();
  const canWrite = session?.user.role === 'ADMIN' || session?.user.role === 'OFFICER';
  const isAdmin = session?.user.role === 'ADMIN';
  const { items: all, setItems, meta, loading, error, reload } = usePaged<Purpose>('/purposes?pageSize=100');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<SortKey>('position');
  const [dir, setDir] = useState<'asc' | 'desc'>('asc');
  const [editing, setEditing] = useState<Purpose | 'new' | null>(null);
  const toast = useToast();

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const filtered = all.filter((p) => !needle || p.name.toLowerCase().includes(needle) || p.code.toLowerCase().includes(needle) || p.description.toLowerCase().includes(needle));
    const sorted = [...filtered].sort((a, b) => {
      const av = a[sort];
      const bv = b[sort];
      const r = typeof av === 'number' ? (av as number) - (bv as number) : String(av).localeCompare(String(bv));
      return dir === 'asc' ? r : -r;
    });
    return sorted;
  }, [all, q, sort, dir]);

  void meta;
  const reorderable = !q && sort === 'position' && dir === 'asc';

  const persistOrder = async (ordered: Purpose[]) => {
    const prev = all;
    setItems(ordered.map((p, i) => ({ ...p, position: i })));
    try {
      await call('/purposes/reorder', { method: 'POST', body: { ids: ordered.map((p) => p.id) } });
      toast.push({ title: 'New order saved', description: 'Purposes appear in this order in the consent centre.' });
    } catch (e) {
      setItems(prev);
      toast.push({ tone: 'error', title: 'Could not reorder', description: errorText(e) });
    }
  };

  const patch = async (p: Purpose, body: Partial<Purpose>, message: string) => {
    const prev = all;
    setItems(all.map((x) => (x.id === p.id ? { ...x, ...body } : x)));
    try {
      await call(`/purposes/${p.id}`, { method: 'PATCH', body });
      toast.push({ title: message });
    } catch (e) {
      setItems(prev);
      toast.push({ tone: 'error', title: 'Change not saved', description: errorText(e) });
    }
  };

  const toggleSort = (k: SortKey) => {
    if (sort === k) setDir(dir === 'asc' ? 'desc' : 'asc');
    else {
      setSort(k);
      setDir('asc');
    }
  };

  const remove = async (p: Purpose) => {
    if (!window.confirm(`Delete “${p.name}”? This only works for purposes nobody has consented to.`)) return;
    try {
      await call(`/purposes/${p.id}`, { method: 'DELETE' });
      toast.push({ title: 'Purpose deleted' });
      reload();
    } catch (e) {
      toast.push({ tone: 'error', title: 'Could not delete', description: errorText(e) });
    }
  };

  return (
    <div>
      <PageHeader
        title="Purposes"
        description="Each purpose is a reason we process data. Keep the plain-language explanation honest, and pause anything you no longer need."
        crumbs={[{ label: 'Compliance' }, { label: 'Purposes' }]}
        actions={canWrite && <Button variant="brand" icon={<Plus className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setEditing('new')}>New purpose</Button>}
      />

      <Card className="mb-4 flex flex-wrap items-center gap-3 p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--muted)]" strokeWidth={1.75} aria-hidden />
          <input className="input-base pl-9" placeholder="Search purposes by name, code or description" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search purposes" />
        </div>
        <span className="text-xs text-[color:var(--muted)]">{reorderable ? 'Drag rows to reorder' : 'Clear search and sort to reorder'}</span>
      </Card>

      {loading && all.length === 0 && <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-16 w-full" />)}</div>}
      {error && <EmptyState title="Purposes unavailable" body={errorText(error)} variant="shield" />}
      {!loading && rows.length === 0 && !error && <EmptyState title={q ? 'No purposes match' : 'No purposes yet'} body={q ? 'Try a different word, or clear the search.' : 'Create your first purpose to start collecting consent.'} variant="search" />}

      {rows.length > 0 && (
        <div className="surface overflow-hidden">
          <div className="hidden grid-cols-[28px_minmax(0,2.4fr)_minmax(0,1fr)_110px_110px_90px_96px] gap-3 border-b border-[color:var(--hairline)] px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-[color:var(--muted)] md:grid">
            <span />
            <SortHead label="Purpose" active={sort === 'name'} dir={dir} onClick={() => toggleSort('name')} />
            <span>Code</span>
            <SortHead label="Retention" active={sort === 'retentionDays'} dir={dir} onClick={() => toggleSort('retentionDays')} />
            <span>Validity</span>
            <span>Active</span>
            <span className="text-right">Actions</span>
          </div>
          <Reorder.Group axis="y" values={rows} onReorder={(next) => reorderable && canWrite && persistOrder(next)} as="ul" className="divide-y divide-[color:var(--hairline)]">
            {rows.map((p) => (
              <PurposeRow key={p.id} p={p} draggable={reorderable && !!canWrite} canWrite={!!canWrite} isAdmin={!!isAdmin} onPatch={patch} onEdit={() => setEditing(p)} onDelete={() => remove(p)} />
            ))}
          </Reorder.Group>
        </div>
      )}

      <PurposeForm key={editing === 'new' ? 'new' : editing?.id ?? 'none'} open={!!editing} value={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); reload(); }} />
    </div>
  );
}

function SortHead({ label, active, dir, onClick }: { label: string; active: boolean; dir: 'asc' | 'desc'; onClick: () => void }) {
  const Icon = dir === 'asc' ? ArrowDownAZ : ArrowUpAZ;
  return (
    <button onClick={onClick} className={cx('flex items-center gap-1 text-left hover:text-[color:var(--fg)]', active && 'text-[color:var(--fg)]')} aria-label={`Sort by ${label}`}>
      {label}
      {active && <Icon className="h-3.5 w-3.5" strokeWidth={1.75} />}
    </button>
  );
}

function PurposeRow({ p, draggable, canWrite, isAdmin, onPatch, onEdit, onDelete }: { p: Purpose; draggable: boolean; canWrite: boolean; isAdmin: boolean; onPatch: (p: Purpose, body: Partial<Purpose>, msg: string) => void; onEdit: () => void; onDelete: () => void }) {
  const controls = useDragControls();
  const [editName, setEditName] = useState(false);
  const [name, setName] = useState(p.name);
  return (
    <Reorder.Item value={p} dragListener={false} dragControls={controls} as="li" className="grid grid-cols-1 items-center gap-2 bg-transparent px-4 py-3 md:grid-cols-[28px_minmax(0,2.4fr)_minmax(0,1fr)_110px_110px_90px_96px] md:gap-3" whileDrag={{ scale: 1.01, boxShadow: '0 18px 40px -18px rgba(79,70,229,.5)', backgroundColor: 'rgba(99,102,241,0.06)' }}>
      <button
        onPointerDown={(e) => draggable && controls.start(e)}
        className={cx('hidden h-8 w-7 touch-none items-center justify-center rounded-md md:flex', draggable ? 'cursor-grab text-[color:var(--muted)] hover:bg-black/5 active:cursor-grabbing dark:hover:bg-white/10' : 'cursor-not-allowed opacity-30')}
        aria-label={draggable ? `Drag to reorder ${p.name}` : 'Reordering is off while searching or sorting'}
        disabled={!draggable}
      >
        <GripVertical className="h-4 w-4" strokeWidth={1.75} />
      </button>
      <div className="flex min-w-0 items-center gap-3">
        <IconTile icon={p.icon} tone={p.tone} size="sm" />
        <div className="min-w-0 flex-1">
          {editName && canWrite ? (
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onBlur={() => {
                setEditName(false);
                if (name.trim() && name !== p.name) onPatch(p, { name: name.trim() }, 'Name updated');
                else setName(p.name);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                if (e.key === 'Escape') {
                  setName(p.name);
                  setEditName(false);
                }
              }}
              className="input-base py-1 text-sm font-semibold"
              aria-label="Purpose name"
            />
          ) : (
            <button onDoubleClick={() => canWrite && setEditName(true)} onClick={() => canWrite && setEditName(true)} className="block max-w-full truncate text-left font-semibold" title={canWrite ? 'Click to rename' : undefined}>
              {p.name}
            </button>
          )}
          <p className="truncate text-xs text-[color:var(--muted)]">{p.description}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2 md:block">
        <span className="font-mono text-xs text-[color:var(--muted)]">{p.code}</span>
        {p.mandatory && <Badge tone="brand"><Lock className="h-3 w-3" strokeWidth={2} /> Essential</Badge>}
      </div>
      <div className="text-sm"><span className="md:hidden text-[color:var(--muted)]">Retention: </span>{Math.round(p.retentionDays / 30)} mo</div>
      <div className="text-sm"><span className="md:hidden text-[color:var(--muted)]">Validity: </span>{p.mandatory ? 'Ongoing' : `${p.consentValidityDays} d`}</div>
      <div className="flex items-center gap-2">
        <Switch
          checked={p.active}
          disabled={!canWrite || p.mandatory}
          label={`${p.active ? 'Pause' : 'Activate'} ${p.name}`}
          onChange={(v) => onPatch(p, { active: v }, v ? 'Purpose activated' : 'Purpose paused: no new grants')}
        />
        <Badge tone={p.active ? 'granted' : 'neutral'}>{p.active ? 'On' : 'Paused'}</Badge>
      </div>
      <div className="flex justify-end gap-1">
        {canWrite && <Button size="sm" variant="ghost" onClick={onEdit} aria-label={`Edit ${p.name}`} icon={<Pencil className="h-4 w-4" strokeWidth={1.75} />} />}
        {isAdmin && !p.mandatory && <Button size="sm" variant="ghost" onClick={onDelete} aria-label={`Delete ${p.name}`} className="text-withdrawn-ink" icon={<Trash2 className="h-4 w-4" strokeWidth={1.75} />} />}
      </div>
    </Reorder.Item>
  );
}

function PurposeForm({ open, value, onClose, onSaved }: { open: boolean; value: Purpose | null; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: value?.name ?? '',
    description: value?.description ?? '',
    whyNeeded: value?.whyNeeded ?? '',
    categories: value?.dataCategories.join(', ') ?? '',
    retentionDays: value?.retentionDays ?? 365,
    consentValidityDays: value?.consentValidityDays ?? 365,
    tone: value?.tone ?? 'indigo',
    mandatory: value?.mandatory ?? false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  const save = async () => {
    const e: Record<string, string> = {};
    if (form.name.trim().length < 3) e.name = 'Use at least 3 characters.';
    if (form.description.trim().length < 10) e.description = 'Explain it in at least 10 characters, in plain language.';
    if (form.whyNeeded.trim().length < 10) e.whyNeeded = 'Say why we need it (10+ characters).';
    const cats = form.categories.split(',').map((s) => s.trim()).filter(Boolean);
    if (cats.length === 0) e.categories = 'List at least one data category.';
    setErrors(e);
    if (Object.keys(e).length) return;
    setBusy(true);
    const body = { name: form.name.trim(), description: form.description.trim(), whyNeeded: form.whyNeeded.trim(), dataCategories: cats, retentionDays: Number(form.retentionDays), consentValidityDays: Number(form.consentValidityDays), tone: form.tone };
    try {
      if (value) {
        await call(`/purposes/${value.id}`, { method: 'PATCH', body });
        toast.push({ title: 'Purpose saved' });
      } else {
        await call('/purposes', { method: 'POST', body: { ...body, mandatory: form.mandatory, icon: 'shield-check' } });
        toast.push({ title: 'Purpose created', description: 'It is live for new consent requests.' });
      }
      onSaved();
    } catch (err) {
      toast.push({ tone: 'error', title: 'Could not save', description: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={value ? `Edit ${value.name}` : 'New purpose'} description="Write for a person, not a lawyer. Users read this before they decide." wide footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="brand" loading={busy} onClick={save}>Save purpose</Button></>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Name" error={errors.name}><input className="input-base" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Colour"><select className="input-base" value={form.tone} onChange={(e) => setForm({ ...form, tone: e.target.value })}>{TONES.map((t) => <option key={t} value={t}>{t}</option>)}</select></Field>
        <div className="sm:col-span-2"><Field label="Plain-language description" error={errors.description}><textarea className="input-base min-h-20" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field></div>
        <div className="sm:col-span-2"><Field label="Why we need this" error={errors.whyNeeded}><textarea className="input-base min-h-20" value={form.whyNeeded} onChange={(e) => setForm({ ...form, whyNeeded: e.target.value })} /></Field></div>
        <div className="sm:col-span-2"><Field label="Data categories" hint="Comma-separated, e.g. Name, Email address" error={errors.categories}><input className="input-base" value={form.categories} onChange={(e) => setForm({ ...form, categories: e.target.value })} /></Field></div>
        <Field label="Retention (days)"><input type="number" min={1} max={3650} className="input-base" value={form.retentionDays} onChange={(e) => setForm({ ...form, retentionDays: Number(e.target.value) })} /></Field>
        <Field label="Consent validity (days)"><input type="number" min={1} max={3650} className="input-base" value={form.consentValidityDays} onChange={(e) => setForm({ ...form, consentValidityDays: Number(e.target.value) })} /></Field>
        {!value && (
          <div className="sm:col-span-2 flex items-center justify-between rounded-2xl border border-[color:var(--hairline)] p-4">
            <div><p className="font-semibold">Essential purpose</p><p className="text-xs text-[color:var(--muted)]">Essential purposes are always on and cannot be paused.</p></div>
            <Switch checked={form.mandatory} onChange={(v) => setForm({ ...form, mandatory: v })} label="Essential purpose" />
          </div>
        )}
      </div>
    </Modal>
  );
}

