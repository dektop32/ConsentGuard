'use client';

import QRCode from 'qrcode';
import { Copy, Download, QrCode } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge, Button, Drawer, EmptyState, IconTile, PageHeader, Segmented, Skeleton, Card, cx } from '@/components/ui';
import { download, errorText } from '@/lib/client/api';
import { copyText, fmtDateTime, shortHash } from '@/lib/client/format';
import { usePaged, useApi } from '@/lib/client/use-api';
import { useToast } from '@/lib/client/toast';

interface Receipt {
  id: string;
  action: 'GRANTED' | 'WITHDRAWN' | 'PENDING';
  purposeName: string;
  policyVersion: number;
  hash: string;
  auditSeq: number;
  createdAt: string;
}

/** Consent receipts: a downloadable PDF with a QR code for each change, plus a verify link. */
export default function ReceiptsPage() {
  const [filter, setFilter] = useState<'ALL' | 'GRANTED' | 'WITHDRAWN'>('ALL');
  const [selected, setSelected] = useState<Receipt | null>(null);
  const q = filter === 'ALL' ? '' : `&action=${filter}`;
  const { items, loading, error, meta } = usePaged<Receipt>(`/receipts?pageSize=50${q}`);
  const toast = useToast();

  const copyLink = async (r: Receipt) => {
    const ok = await copyText(`${window.location.origin}/verify/${r.id}?h=${r.hash}`);
    toast.push({ tone: ok ? 'success' : 'error', title: ok ? 'Verify link copied' : 'Copy blocked by the browser', description: ok ? 'Anyone with this link can check the receipt is genuine.' : undefined });
  };

  return (
    <div>
      <PageHeader
        title="Consent receipts"
        description="Every change to your consent produces a receipt. Download it as a PDF, or scan its QR code to verify it."
        crumbs={[{ label: 'Me' }, { label: 'Receipts' }]}
        actions={<Segmented value={filter} onChange={setFilter} label="Filter receipts" options={[{ value: 'ALL', label: 'All' }, { value: 'GRANTED', label: 'Granted' }, { value: 'WITHDRAWN', label: 'Withdrawn' }]} />}
      />

      {loading && items.length === 0 && <div className="grid gap-3 md:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28 w-full" />)}</div>}
      {error && <EmptyState title="Receipts unavailable" body={errorText(error)} variant="shield" />}
      {!loading && !error && items.length === 0 && (
        <EmptyState title="No receipts yet" body="Grant or withdraw a purpose in the Consent centre and your first receipt appears here." variant="shield" />
      )}

      <ul className="grid gap-3 md:grid-cols-2">
        {items.map((r, i) => (
          <li key={r.id} style={{ animationDelay: `${i * 40}ms` }} className="animate-[fadeUp_0.4s_ease_both]">
            <Card lift className="flex cursor-pointer items-center gap-4 p-4" onClick={() => setSelected(r)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setSelected(r)} aria-label={`Open receipt ${r.id}`}>
              <IconTile icon="qr-code" tone={r.action === 'WITHDRAWN' ? 'rose' : 'teal'} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-semibold">{r.purposeName}</span>
                  <Badge tone={r.action === 'GRANTED' ? 'granted' : r.action === 'WITHDRAWN' ? 'withdrawn' : 'pending'} dot>{r.action === 'GRANTED' ? 'Granted' : r.action === 'WITHDRAWN' ? 'Withdrawn' : 'Pending'}</Badge>
                </div>
                <p className="mt-1 font-mono text-xs text-[color:var(--muted)]">{r.id}</p>
                <p className="mt-0.5 text-xs text-[color:var(--muted)]">{fmtDateTime(r.createdAt)} · policy v{r.policyVersion}</p>
              </div>
              <span className="hidden font-mono text-[11px] text-[color:var(--muted)] sm:block">{shortHash(r.hash)}</span>
            </Card>
          </li>
        ))}
      </ul>
      {meta && meta.total > 0 && <p className="mt-4 text-center text-xs text-[color:var(--muted)]">Showing {items.length} of {meta.total} receipts</p>}

      <ReceiptDrawer receipt={selected} onClose={() => setSelected(null)} onCopy={copyLink} />
    </div>
  );
}

function ReceiptDrawer({ receipt, onClose, onCopy }: { receipt: Receipt | null; onClose: () => void; onCopy: (r: Receipt) => void }) {
  const [qr, setQr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const detail = useApi<{ integrityValid: boolean; subjectName: string }>(receipt ? `/receipts/${receipt.id}` : null);

  useEffect(() => {
    if (!receipt) return;
    const url = `${window.location.origin}/verify/${receipt.id}?h=${receipt.hash}`;
    QRCode.toDataURL(url, { margin: 1, width: 220, color: { dark: '#1a1a2e', light: '#ffffff' } }).then(setQr).catch(() => setQr(null));
  }, [receipt]);

  const pdf = async () => {
    if (!receipt) return;
    setBusy(true);
    try {
      await download(`/receipts/${receipt.id}/pdf`, `${receipt.id}.pdf`);
      toast.push({ title: 'Receipt PDF downloaded' });
    } catch (e) {
      toast.push({ tone: 'error', title: 'Could not create the PDF', description: errorText(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Drawer open={!!receipt} onClose={onClose} title={receipt?.id ?? 'Receipt'}>
      {receipt && (
        <div className="space-y-5">
          <div className="flex items-center gap-3">
            <IconTile icon="qr-code" tone="teal" size="lg" />
            <div>
              <p className="font-semibold">{receipt.purposeName}</p>
              <p className="text-sm text-[color:var(--muted)]">{receipt.action === 'GRANTED' ? 'Consent granted' : 'Consent withdrawn'} · {fmtDateTime(receipt.createdAt)}</p>
            </div>
          </div>

          <div className="flex flex-col items-center rounded-2xl border border-[color:var(--hairline)] bg-white p-5">
            {qr ? (
              // QR is a local data URL, so next/image optimisation does not apply.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qr} alt={`QR code for receipt ${receipt.id}`} width={200} height={200} />
            ) : (
              <div className="flex h-[200px] w-[200px] items-center justify-center"><QrCode className="h-12 w-12 text-slate-300" strokeWidth={1.25} /></div>
            )}
            <p className="mt-3 text-center text-xs text-slate-500">Scan to verify this receipt against the audit trail</p>
          </div>

          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl border border-[color:var(--hairline)] p-3"><dt className="text-xs text-[color:var(--muted)]">Policy version</dt><dd className="font-semibold">v{receipt.policyVersion}</dd></div>
            <div className="rounded-xl border border-[color:var(--hairline)] p-3"><dt className="text-xs text-[color:var(--muted)]">Audit entry</dt><dd className="font-mono font-semibold">#{receipt.auditSeq}</dd></div>
            <div className="col-span-2 rounded-xl border border-[color:var(--hairline)] p-3">
              <dt className="text-xs text-[color:var(--muted)]">SHA-256 receipt hash</dt>
              <dd className="mt-1 break-all font-mono text-xs">{receipt.hash}</dd>
            </div>
          </dl>

          <div className={cx('flex items-center gap-2 rounded-xl p-3 text-sm font-semibold', detail.data?.integrityValid === false ? 'bg-withdrawn-soft text-withdrawn-ink' : 'bg-granted-soft text-granted-ink dark:text-emerald-300')}>
            {detail.loading && !detail.data ? 'Checking integrity…' : detail.data?.integrityValid === false ? 'Integrity check failed for this receipt' : 'Integrity check passed: the hash matches the stored record'}
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="brand" icon={<Download className="h-4 w-4" strokeWidth={1.75} />} loading={busy} onClick={pdf}>Download PDF</Button>
            <Button variant="outline" icon={<Copy className="h-4 w-4" strokeWidth={1.75} />} onClick={() => onCopy(receipt)}>Copy verify link</Button>
          </div>
        </div>
      )}
    </Drawer>
  );
}
