'use client';

import { motion } from 'framer-motion';
import { ArrowDownUp, Bell, Plus, Search, ShieldOff, ShieldCheck, Trash2, UserRoundCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, CountUp, Drawer, EmptyState, Field, IconTile, Modal, PageHeader, Ring, Skeleton, cx, statusTone, stagger, fadeUp } from '@/components/ui';
import { call, errorText } from '@/lib/client/api';
import { actionLabel, fmtDate, fmtDateTime, relative, shortHash } from '@/lib/client/format';
import { useApi, usePaged } from '@/lib/client/use-api';
import { useToast } from '@/lib/client/toast';
import { useAuth } from '@/lib/client/auth';
import { CopyButton } from '@/components/copy-button';

interface UserRow { id: string; name: string; email: string; city: string; status: string; role: string; initials: string; grantedCount: number; lastLoginAt: string | null; createdAt: string }
interface Detail {
  user: { id: string; name: string; email: string; city: string; status: string; role: string; initials: string; createdAt: string; lastLoginAt: string | null };
  healthScore: number;
  consents: { purpose: { id: string; name: string; icon: string; tone: string; mandatory: boolean }; consent: { status: string; policyVersion: number; grantedAt: string | null; withdrawnAt: string | null } | null }[];
  receipts: { id: string; action: string; policyVersion: number; hash: string; createdAt: string }[];
  requests: { id: string; type: string; status: string; createdAt: string }[];
  timeline: { id: string; seq: number; action: string; summary: string; actorRole: string; createdAt: string; hash: string }[];
}

/** Users table with search, filters, sorting, bulk actions and a full consent-timeline drawer. */
export default function UsersPage() {
  const { session } = useAuth();
  const role = session?.user.role;
  const isAdmin = role === 'ADMIN';
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [sort, setSort] = useState<'createdAt' | 'name' | 'email'>('createdAt');
  const [dir, setDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [openId, setOpenId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const qs = `/users?page=${page}&pageSize=12&sort=${sort}&dir=${dir}${q ? `&q=${encodeURIComponent(q)}` : ''}${status ? `&status=${status}` : ''}`;
  const { items, meta, loading, error, reload } = usePaged<UserRow>(qs);
  const toast = useToast();

  // Deep link from the command palette: /users?open=<id>
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('open');
    if (id) setOpenId(id);
  }, []);

  const toggleSort = (k: typeof sort) => {
    if (sort === k) setDir(dir === 'asc' ? 'desc' : 'asc');
    else {
      setSort(k);
      setDir('asc');
    }
  };

  const bulk = async (action: 'suspend' | 'activate' | 'remind') => {
    try {
      const r = await call<{ affected: number }>('/users/bulk', { method: 'POST', body: { ids: [...selected], action } });
      toast.push({ title: action === 'remind' ? 'Reminders sent' : action === 'suspend' ? 'Accounts suspended' : 'Accounts reactivated', description: `${r.affected} of ${selected.size} updated.` });
      setSelected(new Set());
      reload();
    } catch (e) {
      toast.push({ tone: 'error', title: 'Bulk action failed', description: errorText(e) });
    }
  };

  const allOnPage = items.length > 0 && items.every((u) => selected.has(u.id));

  return (
    <div>
      <PageHeader
        title="Users"
        description="Data principals and their consent footprint. Open a row to see every change, with timestamps and audit hashes."
        crumbs={[{ label: 'Compliance' }, { label: 'Users' }]}
        actions={<Button variant="brand" icon={<Plus className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setAddOpen(true)}>Add user</Button>}
      />

      <Card className="mb-4 flex flex-wrap items-center gap-3 p-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[color:var(--muted)]" strokeWidth={1.75} aria-hidden />
          <input className="input-base pl-9" placeholder="Search name, email or city" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Search users" />
        </div>
        <select className="input-base w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Filter by status">
          <option value="">All statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="ERASED">Erased</option>
        </select>
      </Card>

      {selected.size > 0 && (
        <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} className="surface mb-4 flex flex-wrap items-center gap-2 p-3">
          <span className="px-2 text-sm font-semibold">{selected.size} selected</span>
          <Button size="sm" variant="outline" icon={<Bell className="h-4 w-4" strokeWidth={1.75} />} onClick={() => bulk('remind')}>Send reminder</Button>
          <Button size="sm" variant="outline" icon={<ShieldOff className="h-4 w-4" strokeWidth={1.75} />} onClick={() => bulk('suspend')}>Suspend</Button>
          <Button size="sm" variant="outline" icon={<ShieldCheck className="h-4 w-4" strokeWidth={1.75} />} onClick={() => bulk('activate')}>Reactivate</Button>
          <Button size="sm" variant="ghost" onClick={() => setSelected(new Set())}>Clear</Button>
        </motion.div>
      )}

      {loading && items.length === 0 && <div className="space-y-2">{Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>}
      {error && <EmptyState title="Users unavailable" body={errorText(error)} variant="shield" />}
      {!loading && !error && items.length === 0 && <EmptyState title="No one matches" body="Try a different search or clear the filters." variant="search" />}

      {items.length > 0 && (
        <div className="surface overflow-hidden">
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="border-b border-[color:var(--hairline)] text-[11px] uppercase tracking-wider text-[color:var(--muted)]">
                <tr>
                  <th className="w-12 px-4 py-3"><input type="checkbox" aria-label="Select all on this page" checked={allOnPage} onChange={(e) => setSelected(e.target.checked ? new Set([...selected, ...items.map((i) => i.id)]) : new Set([...selected].filter((id) => !items.some((i) => i.id === id))))} className="h-4 w-4 accent-indigo-500" /></th>
                  <th className="px-4 py-3"><button onClick={() => toggleSort('name')} className="flex items-center gap-1 hover:text-[color:var(--fg)]">Name <ArrowDownUp className="h-3 w-3" strokeWidth={1.75} /></button></th>
                  <th className="px-4 py-3">City</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Granted</th>
                  <th className="px-4 py-3">Last login</th>
                  <th className="px-4 py-3"><button onClick={() => toggleSort('createdAt')} className="flex items-center gap-1 hover:text-[color:var(--fg)]">Joined <ArrowDownUp className="h-3 w-3" strokeWidth={1.75} /></button></th>
                </tr>
              </thead>
              <motion.tbody variants={stagger} initial="hidden" animate="show">
                {items.map((u) => (
                  <motion.tr key={u.id} variants={fadeUp} onClick={() => setOpenId(u.id)} className="cursor-pointer border-b border-[color:var(--hairline)] last:border-0 hover:bg-brand-500/[0.04]">
                    <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input type="checkbox" aria-label={`Select ${u.name}`} checked={selected.has(u.id)} onChange={(e) => setSelected((s) => { const n = new Set(s); e.target.checked ? n.add(u.id) : n.delete(u.id); return n; })} className="h-4 w-4 accent-indigo-500" />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-xs font-bold text-white">{u.initials}</div>
                        <div className="min-w-0">
                          <p className="truncate font-semibold">{u.name}</p>
                          <p className="truncate text-xs text-[color:var(--muted)]">{u.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-[color:var(--muted)]">{u.city || '—'}</td>
                    <td className="px-4 py-3"><Badge tone={statusTone(u.status)} dot>{u.status.toLowerCase()}</Badge></td>
                    <td className="px-4 py-3 font-semibold tabular-nums">{u.role === 'USER' ? u.grantedCount : '—'}</td>
                    <td className="px-4 py-3 text-[color:var(--muted)]">{relative(u.lastLoginAt)}</td>
                    <td className="px-4 py-3 text-[color:var(--muted)]">{fmtDate(u.createdAt)}</td>
                  </motion.tr>
                ))}
              </motion.tbody>
            </table>
          </div>
          {meta && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[color:var(--hairline)] px-4 py-3 text-sm">
              <span className="text-[color:var(--muted)]">{meta.total} people · page {meta.page} of {meta.totalPages}</span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
                <Button size="sm" variant="outline" disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)}>Next</Button>
              </div>
            </div>
          )}
        </div>
      )}

      <UserDrawer id={openId} isAdmin={isAdmin} onClose={() => setOpenId(null)} onChanged={reload} />
      <AddUserModal open={addOpen} onClose={() => setAddOpen(false)} isAdmin={isAdmin} onCreated={() => { reload(); }} />
    </div>
  );
}

function UserDrawer({ id, isAdmin, onClose, onChanged }: { id: string | null; isAdmin: boolean; onClose: () => void; onChanged: () => void }) {
  const { data, loading, error, reload } = useApi<Detail>(id ? `/users/${id}` : null);
  const toast = useToast();
  const [eraseOpen, setEraseOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const u = data?.user;

  const setStatus = async (next: 'ACTIVE' | 'SUSPENDED') => {
    setBusy(true);
    try {
      await call(`/users/${id}`, { method: 'PATCH', body: { status: next } });
      toast.push({ title: next === 'SUSPENDED' ? 'Account suspended' : 'Account reactivated' });
      reload();
      onChanged();
    } catch (e) {
      toast.push({ tone: 'error', title: 'Could not change status', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  const erase = async () => {
    setBusy(true);
    try {
      await call(`/users/${id}/erase`, { method: 'POST' });
      toast.push({ title: 'Principal erased', description: 'Personal data removed. Audit entries kept in anonymised form.' });
      setEraseOpen(false);
      onChanged();
      onClose();
    } catch (e) {
      toast.push({ tone: 'error', title: 'Erasure failed', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open={!!id} onClose={onClose} title={u?.name ?? 'User'}>
      {loading && !data && <div className="space-y-3"><Skeleton className="h-16 w-full" /><Skeleton className="h-40 w-full" /><Skeleton className="h-60 w-full" /></div>}
      {error && <p className="text-sm text-withdrawn-ink">{error.message}</p>}
      {data && u && (
        <div className="space-y-6">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-brand-gradient text-lg font-bold text-white">{u.initials}</div>
            <div className="min-w-0">
              <p className="truncate font-semibold">{u.email}</p>
              <p className="text-sm text-[color:var(--muted)]">{u.city || 'No city'} · joined {fmtDate(u.createdAt)}</p>
              <div className="mt-1.5 flex gap-2"><Badge tone={statusTone(u.status)} dot>{u.status.toLowerCase()}</Badge><Badge tone="brand">{u.role.toLowerCase()}</Badge></div>
            </div>
          </div>

          {u.role === 'USER' && (
            <div className="grid grid-cols-[110px_1fr] items-center gap-4 rounded-2xl border border-[color:var(--hairline)] p-4">
              <Ring value={data.healthScore} size={100} stroke={9} label={<CountUp value={data.healthScore} suffix="%" />} sub="Health" />
              <ul className="space-y-2">
                {data.consents.filter((c) => !c.purpose.mandatory).map((c) => (
                  <li key={c.purpose.id} className="flex items-center justify-between gap-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2"><IconTile icon={c.purpose.icon} tone={c.purpose.tone} size="sm" /><span className="truncate">{c.purpose.name}</span></span>
                    <Badge tone={statusTone(c.consent?.status ?? 'PENDING') === 'granted' ? 'granted' : c.consent?.status === 'WITHDRAWN' ? 'withdrawn' : 'pending'}>{c.consent?.status?.toLowerCase() ?? 'pending'}</Badge>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <section aria-labelledby="timeline-h">
            <h3 id="timeline-h" className="mb-3 font-heading text-base font-bold">Consent timeline</h3>
            {data.timeline.length === 0 && <p className="text-sm text-[color:var(--muted)]">No activity recorded yet.</p>}
            <ol className="relative space-y-4 border-l border-[color:var(--hairline)] pl-5">
              {data.timeline.slice(0, 25).map((t) => (
                <li key={t.id} className="relative">
                  <span className={cx('absolute -left-[26px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-[color:var(--surface-strong)]', t.action.includes('withdrawn') ? 'bg-withdrawn' : t.action.includes('granted') ? 'bg-granted' : 'bg-brand-500')} aria-hidden />
                  <p className="text-sm font-semibold">{actionLabel(t.action)}</p>
                  <p className="text-xs text-[color:var(--muted)]">{t.summary}</p>
                  <p className="mt-1 flex items-center gap-2 font-mono text-[11px] text-[color:var(--muted)]">{fmtDateTime(t.createdAt)} · #{t.seq} · {shortHash(t.hash)} <CopyButton value={t.hash} label="Copy hash" /></p>
                </li>
              ))}
            </ol>
          </section>

          {data.receipts.length > 0 && (
            <section aria-labelledby="rcp-h">
              <h3 id="rcp-h" className="mb-2 font-heading text-base font-bold">Receipts</h3>
              <ul className="space-y-2 text-sm">
                {data.receipts.slice(0, 6).map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 rounded-xl border border-[color:var(--hairline)] p-2.5">
                    <span className="font-mono text-xs">{r.id}</span>
                    <span className="text-xs text-[color:var(--muted)]">{r.action.toLowerCase()} · v{r.policyVersion}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {data.requests.length > 0 && (
            <section aria-labelledby="req-h">
              <h3 id="req-h" className="mb-2 font-heading text-base font-bold">Data requests</h3>
              <ul className="space-y-2 text-sm">
                {data.requests.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-2 rounded-xl border border-[color:var(--hairline)] p-2.5">
                    <span>{r.type.toLowerCase()} · {fmtDate(r.createdAt)}</span>
                    <Badge tone={statusTone(r.status)}>{r.status.replace('_', ' ').toLowerCase()}</Badge>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {u.role === 'USER' && u.status !== 'ERASED' && (
            <section className="space-y-2 border-t border-[color:var(--hairline)] pt-5">
              <h3 className="font-heading text-base font-bold">Actions</h3>
              <div className="flex flex-wrap gap-2">
                {u.status === 'ACTIVE' ? (
                  <Button size="sm" variant="outline" loading={busy} icon={<ShieldOff className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setStatus('SUSPENDED')}>Suspend</Button>
                ) : (
                  <Button size="sm" variant="outline" loading={busy} icon={<UserRoundCheck className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setStatus('ACTIVE')}>Reactivate</Button>
                )}
                {isAdmin && <Button size="sm" variant="danger" icon={<Trash2 className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setEraseOpen(true)}>Erase data</Button>}
              </div>
            </section>
          )}

          <Modal
            open={eraseOpen}
            onClose={() => setEraseOpen(false)}
            title={`Erase ${u.name}?`}
            description="This removes personal data and consents. It cannot be undone. Audit entries are kept without personal details."
            footer={<><Button variant="ghost" onClick={() => setEraseOpen(false)}>Cancel</Button><Button variant="danger" loading={busy} onClick={erase}>Erase permanently</Button></>}
          >
            <p className="text-sm text-[color:var(--muted)]">Use this for verified erasure requests or court orders. Every erasure is recorded in the audit chain.</p>
          </Modal>
        </div>
      )}
    </Drawer>
  );
}

function AddUserModal({ open, onClose, isAdmin, onCreated }: { open: boolean; onClose: () => void; isAdmin: boolean; onCreated: () => void }) {
  const [form, setForm] = useState({ name: '', email: '', city: '', role: 'USER' });
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ tempPassword: string; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const toast = useToast();

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await call<{ tempPassword: string; user: { name: string } }>('/users', { method: 'POST', body: form });
      setResult({ tempPassword: r.tempPassword, name: r.user.name });
      onCreated();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setResult(null);
    setForm({ name: '', email: '', city: '', role: 'USER' });
    setError(null);
    onClose();
    toast.push({ title: 'Account created' });
  };

  return (
    <Modal open={open} onClose={reset} title={result ? 'Account created' : 'Add a user'} description={result ? 'Share this temporary password securely. It is shown once.' : 'Creates a data principal with pending consents to review.'}>
      {result ? (
        <div className="space-y-4">
          <p className="text-sm">{result.name} can sign in with:</p>
          <div className="flex items-center justify-between gap-3 rounded-xl border border-[color:var(--hairline)] p-3 font-mono text-sm">
            <span className="break-all">{result.tempPassword}</span>
            <CopyButton value={result.tempPassword} label="Copy password" />
          </div>
          <Button variant="brand" onClick={reset} className="w-full">Done</Button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Field label="Full name"><input required className="input-base" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Email"><input required type="email" className="input-base" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="City"><input className="input-base" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} /></Field>
          {isAdmin && (
            <Field label="Role">
              <select className="input-base" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                <option value="USER">Data principal</option>
                <option value="OFFICER">Compliance officer</option>
                <option value="AUDITOR">Auditor</option>
              </select>
            </Field>
          )}
          {error && <p role="alert" className="text-sm text-withdrawn-ink">{error}</p>}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={reset}>Cancel</Button>
            <Button type="submit" variant="brand" loading={busy}>Create account</Button>
          </div>
        </form>
      )}
    </Modal>
  );
}

