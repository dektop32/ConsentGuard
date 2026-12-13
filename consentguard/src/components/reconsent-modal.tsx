'use client';

import { useEffect, useState } from 'react';
import { Button, IconTile, Modal, Badge } from './ui';
import { call } from '@/lib/client/api';
import { useToast } from '@/lib/client/toast';
import { useAuth } from '@/lib/client/auth';
import { useApi } from '@/lib/client/use-api';

interface ConsentItem { id: string; name: string; description: string; icon: string; tone: string; mandatory: boolean; consent: { status: string }; needsReconsent: boolean }

/**
 * Shown to principals when a policy version requires re-confirmation.
 * They can confirm all pending purposes at once, or leave them pending.
 */
export function ReconsentBanner() {
  const { session, refresh } = useAuth();
  const [open, setOpen] = useState(false);
  const [seenKey, setSeenKey] = useState<string | null>(null);
  const { data } = useApi<{ items: ConsentItem[]; policyVersion: number }>(session && session.reconsentRequired ? '/consents' : null);
  const [busy, setBusy] = useState(false);
  const toast = useToast();

  // Show the modal once per policy version per browser, but keep the banner until resolved.
  useEffect(() => {
    if (!session?.reconsentRequired) return;
    const key = `cg-reconsent-${session.policyVersion}`;
    setSeenKey(key);
    if (!localStorage.getItem(key)) {
      const t = setTimeout(() => setOpen(true), 900);
      return () => clearTimeout(t);
    }
  }, [session?.reconsentRequired, session?.policyVersion]);

  if (!session?.reconsentRequired) return null;
  const pending = (data?.items ?? []).filter((i) => i.needsReconsent);

  const confirmAll = async () => {
    setBusy(true);
    try {
      const r = await call<{ updated: number }>('/consents/reconsent', { method: 'POST' });
      toast.push({ title: 'Thanks for re-confirming', description: `${r.updated} purpose${r.updated === 1 ? '' : 's'} updated to the latest policy.` });
      await refresh();
      setOpen(false);
      if (seenKey) localStorage.setItem(seenKey, '1');
    } catch (e) {
      toast.push({ tone: 'error', title: 'Could not confirm', description: (e as Error).message });
    } finally {
      setBusy(false);
    }
  };

  const later = () => {
    setOpen(false);
    if (seenKey) localStorage.setItem(seenKey, '1');
  };

  return (
    <>
      <div className="surface mb-6 flex flex-col gap-3 border-amber-400/40 bg-amber-500/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between" role="status">
        <div className="flex items-center gap-3">
          <IconTile icon="scroll-text" tone="amber" />
          <div>
            <p className="font-semibold">Our privacy notice was updated</p>
            <p className="text-sm text-[color:var(--muted)]">Please review and re-confirm the purposes that changed. Takes about 30 seconds.</p>
          </div>
        </div>
        <Button variant="brand" size="sm" onClick={() => setOpen(true)}>Review changes</Button>
      </div>
      <Modal
        open={open}
        onClose={later}
        title="Review the updated notice"
        description="We changed how some purposes work. Your choice is always yours."
        footer={
          <>
            <Button variant="ghost" onClick={later}>Decide later</Button>
            <Button variant="brand" loading={busy} onClick={confirmAll} disabled={pending.length === 0}>Confirm my choices</Button>
          </>
        }
      >
        <ul className="space-y-3">
          {pending.map((p) => (
            <li key={p.id} className="flex items-start gap-3 rounded-2xl border border-[color:var(--hairline)] p-3">
              <IconTile icon={p.icon} tone={p.tone} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold">{p.name}</span>
                  <Badge tone="pending" dot>Needs re-confirm</Badge>
                </div>
                <p className="mt-1 text-sm text-[color:var(--muted)]">{p.description}</p>
              </div>
            </li>
          ))}
          {pending.length === 0 && <li className="text-sm text-[color:var(--muted)]">Nothing else to review. You are all set.</li>}
        </ul>
        <p className="mt-4 text-xs text-[color:var(--muted)]">Choosing &ldquo;Decide later&rdquo; keeps these purposes paused until you confirm them in the Consent Centre.</p>
      </Modal>
    </>
  );
}
