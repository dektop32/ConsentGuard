'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, XCircle } from 'lucide-react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { LogoMark } from '@/components/logo';
import { Skeleton } from '@/components/ui';
import { fmtDateTime, shortHash } from '@/lib/client/format';

interface VerifyResult {
  found: boolean;
  valid: boolean;
  receiptId?: string;
  purposeName?: string;
  action?: string;
  policyVersion?: number;
  recordedAt?: string;
  hash?: string;
  auditSeq?: number;
}

/** Public verification page opened from a receipt QR code. Shows no personal data. */
export default function VerifyPage() {
  const { id } = useParams<{ id: string }>();
  const search = useSearchParams();
  const h = search.get('h') ?? '';
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [failed, setFailed] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    fetch(`/api/v1/receipts/verify/${encodeURIComponent(id)}?h=${encodeURIComponent(h)}`)
      .then((r) => r.json())
      .then((b: { data: VerifyResult }) => setResult(b.data))
      .catch(() => setFailed(true));
  }, [id, h]);

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center p-6">
      <div className="mb-8 flex items-center gap-3">
        <LogoMark size={32} />
        <span className="font-heading text-lg font-extrabold">Consent<span className="text-gradient">Guard</span></span>
      </div>
      <motion.div initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="surface w-full max-w-md p-8 text-center">
        {!result && !failed && <div className="space-y-4"><Skeleton className="mx-auto h-16 w-16 rounded-full" /><Skeleton className="mx-auto h-6 w-48" /><Skeleton className="h-24 w-full" /></div>}
        {failed && <p className="text-sm text-withdrawn-ink">We could not reach the verification service. Please try again.</p>}
        {result && (
          <>
            <motion.div initial={reduce ? false : { scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 260, damping: 16 }} className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-granted-soft">
              {result.found && result.valid ? <CheckCircle2 className="h-11 w-11 text-granted" strokeWidth={1.75} /> : <XCircle className="h-11 w-11 text-withdrawn" strokeWidth={1.75} />}
            </motion.div>
            <h1 className="font-heading text-2xl font-extrabold">{!result.found ? 'Receipt not found' : result.valid ? 'Receipt verified' : 'Verification failed'}</h1>
            <p className="mt-2 text-sm text-[color:var(--muted)]">
              {!result.found
                ? 'No receipt matches this code. Check the QR code or ask for a new receipt.'
                : result.valid
                  ? 'This receipt matches our audit trail. The record has not been altered.'
                  : 'The hash on this receipt does not match our records. Do not rely on it, and contact the Grievance Officer.'}
            </p>
            {result.found && (
              <dl className="mt-6 space-y-3 rounded-2xl border border-[color:var(--hairline)] p-4 text-left text-sm">
                <div className="flex justify-between gap-4"><dt className="text-[color:var(--muted)]">Receipt</dt><dd className="font-mono">{result.receiptId}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-[color:var(--muted)]">Purpose</dt><dd className="text-right font-semibold">{result.purposeName}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-[color:var(--muted)]">Action</dt><dd className="font-semibold capitalize">{(result.action ?? '').toLowerCase()}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-[color:var(--muted)]">Policy</dt><dd>v{result.policyVersion}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-[color:var(--muted)]">Recorded</dt><dd>{fmtDateTime(result.recordedAt)}</dd></div>
                <div className="flex justify-between gap-4"><dt className="text-[color:var(--muted)]">Hash</dt><dd className="font-mono text-xs">{shortHash(result.hash)}</dd></div>
              </dl>
            )}
          </>
        )}
      </motion.div>
      <p className="mt-6 text-xs text-[color:var(--muted)]">Verification shows no personal data. <Link href="/login" className="font-semibold text-brand-500 hover:underline">Sign in</Link> to manage your consent.</p>
    </div>
  );
}
