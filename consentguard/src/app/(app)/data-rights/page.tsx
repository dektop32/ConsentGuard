'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Download, FileJson, FileSpreadsheet, Plus, Trash2, TriangleAlert } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Badge, Button, Card, EmptyState, Field, IconTile, Modal, PageHeader, Skeleton, statusTone } from '@/components/ui';
import { call, download, errorText } from '@/lib/client/api';
import { fmtDate } from '@/lib/client/format';
import { useApi } from '@/lib/client/use-api';
import { useToast } from '@/lib/client/toast';
import { useAuth } from '@/lib/client/auth';

interface DataRequest { id: string; type: string; status: string; note: string; createdAt: string; completedAt: string | null }

const TYPE_LABEL: Record<string, string> = { ACCESS: 'Access my data', CORRECTION: 'Correct my data', EXPORT: 'Export my data', ERASURE: 'Erase my data' };

/** Data-rights hub: export, correct or erase your data, and track every request. */
export default function DataRightsPage() {
  const toast = useToast();
  const router = useRouter();
  const { refresh } = useAuth();
  const { data: reqs, loading, reload } = useApi<DataRequest[]>('/me/data-requests');
  const [newOpen, setNewOpen] = useState(false);
  const [type, setType] = useState<'ACCESS' | 'CORRECTION' | 'EXPORT'>('ACCESS');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [confirm, setConfirm] = useState('');

  const exportAs = async (format: 'json' | 'csv') => {
    try {
      await download(`/me/export?format=${format}`, `consentguard-export.${format}`);
      toast.push({ title: `Your data is downloaded as ${format.toUpperCase()}`, description: 'The export is recorded in your audit trail.' });
      reload();
    } catch (e) {
      toast.push({ tone: 'error', title: 'Export failed', description: errorText(e) });
    }
  };

  const submitRequest = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await call('/me/data-requests', { method: 'POST', body: { type, note } });
      toast.push({ title: 'Request received', description: 'We respond within 90 days, usually much sooner.' });
      setNewOpen(false);
      setNote('');
      reload();
    } catch (err) {
      toast.push({ tone: 'error', title: 'Could not open the request', description: errorText(err) });
    } finally {
      setBusy(false);
    }
  };

  const erase = async () => {
    setBusy(true);
    try {
      await call('/me/erase', { method: 'POST', body: { confirm } });
      toast.push({ title: 'Your data has been erased', description: 'Consents and personal details are removed. The audit trail keeps anonymised entries.' });
      await refresh();
      router.replace('/login');
    } catch (err) {
      toast.push({ tone: 'error', title: 'Erasure did not complete', description: errorText(err) });
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeader title="Your data rights" description="Under the DPDP Act you can see, correct and erase your personal data, and withdraw consent at any time." crumbs={[{ label: 'Me' }, { label: 'Data rights' }]} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="flex items-start gap-4">
            <IconTile icon="download" tone="indigo" size="lg" />
            <div className="flex-1">
              <h2 className="font-heading text-lg font-bold">Download my data</h2>
              <p className="mt-1 text-sm text-[color:var(--muted)]">Your profile, consents, receipts, notifications and audit entries about you. Choose JSON for a complete copy or CSV for a spreadsheet.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="brand" icon={<FileJson className="h-4 w-4" strokeWidth={1.75} />} onClick={() => exportAs('json')}>Download JSON</Button>
                <Button variant="outline" icon={<FileSpreadsheet className="h-4 w-4" strokeWidth={1.75} />} onClick={() => exportAs('csv')}>Download CSV</Button>
              </div>
            </div>
          </div>
        </Card>

        <Card>
          <div className="flex items-start gap-4">
            <IconTile icon="scroll-text" tone="teal" size="md" />
            <div>
              <h2 className="font-heading text-lg font-bold">Grievances</h2>
              <p className="mt-1 text-sm text-[color:var(--muted)]">Write to our Grievance Officer. We respond within 90 days.</p>
              <a href="mailto:grievance@consentguard.in" className="mt-3 inline-block text-sm font-semibold text-brand-500 hover:underline">grievance@consentguard.in</a>
            </div>
          </div>
        </Card>
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-lg font-bold">Request tracker</h2>
              <p className="text-sm text-[color:var(--muted)]">Every request you open, and where it stands</p>
            </div>
            <Button variant="brand" size="sm" icon={<Plus className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setNewOpen(true)}>New request</Button>
          </div>
          {loading && !reqs && <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-14 w-full" />)}</div>}
          {reqs && reqs.length === 0 && <EmptyState title="No requests yet" body="Open a request when you want a copy, a correction, or a closer look at what we hold." variant="inbox" />}
          <ul className="divide-y divide-[color:var(--hairline)]">
            {(reqs ?? []).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{TYPE_LABEL[r.type] ?? r.type}</p>
                  <p className="text-xs text-[color:var(--muted)]">Opened {fmtDate(r.createdAt)}{r.note ? ` · ${r.note}` : ''}</p>
                </div>
                <Badge tone={statusTone(r.status)} dot>{r.status.replace('_', ' ').toLowerCase()}</Badge>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="border-withdrawn/30">
          <div className="flex items-start gap-4">
            <IconTile icon="trash-2" tone="rose" size="md" />
            <div>
              <h2 className="font-heading text-lg font-bold text-withdrawn-ink dark:text-rose-300">Delete my account</h2>
              <p className="mt-1 text-sm text-[color:var(--muted)]">This erases your personal data and consents. Receipts and audit entries stay, without your name or contact details.</p>
              <Button variant="danger" size="sm" className="mt-4" icon={<Trash2 className="h-4 w-4" strokeWidth={1.75} />} onClick={() => setDeleteOpen(true)}>Delete my data</Button>
            </div>
          </div>
        </Card>
      </div>

      <Modal open={newOpen} onClose={() => setNewOpen(false)} title="New data request" description="Tell us what you need. We confirm by email.">
        <form onSubmit={submitRequest} className="space-y-4">
          <Field label="Request type">
            <select className="input-base" value={type} onChange={(e) => setType(e.target.value as typeof type)}>
              <option value="ACCESS">Access: tell me what you hold</option>
              <option value="CORRECTION">Correction: fix something</option>
              <option value="EXPORT">Export: send me a copy</option>
            </select>
          </Field>
          <Field label="Details (optional)" hint="Up to 300 characters">
            <textarea className="input-base min-h-24" maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setNewOpen(false)}>Cancel</Button>
            <Button type="submit" variant="brand" loading={busy}>Submit request</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title="Delete your account?"
        description="This cannot be undone. Type DELETE MY DATA to confirm."
        footer={
          <>
            <Button variant="ghost" onClick={() => setDeleteOpen(false)}>Keep my account</Button>
            <Button variant="danger" disabled={confirm !== 'DELETE MY DATA'} loading={busy} onClick={erase}>Erase everything</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex gap-3 rounded-xl border border-pending/40 bg-pending-soft p-3 text-sm">
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-pending-ink" strokeWidth={1.75} />
            <p>Your consents will be removed, you will be signed out, and you will not be able to sign in again.</p>
          </div>
          <Field label="Type DELETE MY DATA to confirm">
            <input className="input-base font-mono" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="DELETE MY DATA" autoComplete="off" />
          </Field>
        </div>
      </Modal>
      <AnimatePresence />
      <motion.span className="sr-only" />
    </div>
  );
}
