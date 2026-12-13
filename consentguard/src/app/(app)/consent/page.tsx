'use client';

import confetti from 'canvas-confetti';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown, Info, Lock, ReceiptText, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import { Badge, Button, Card, CardSkeleton, CountUp, EmptyState, IconTile, PageHeader, Ring, Switch, cx, fadeUp, stagger } from '@/components/ui';
import { call, errorText } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';
import { useToast } from '@/lib/client/toast';
import { useAuth } from '@/lib/client/auth';
import { DAYS_LEFT, fmtDate } from '@/lib/client/format';

interface ConsentItem {
  id: string;
  code: string;
  name: string;
  description: string;
  whyNeeded: string;
  dataCategories: string[];
  retentionDays: number;
  consentValidityDays: number;
  mandatory: boolean;
  icon: string;
  tone: string;
  consent: { status: 'GRANTED' | 'PENDING' | 'WITHDRAWN'; expiresAt: string | null; policyVersion: number };
  needsReconsent: boolean;
}
interface ConsentPayload { policyVersion: number; healthScore: number; items: ConsentItem[] }

const STATUS_TEXT: Record<string, { label: string; tone: 'granted' | 'pending' | 'withdrawn' }> = {
  GRANTED: { label: 'Granted', tone: 'granted' },
  PENDING: { label: 'Pending', tone: 'pending' },
  WITHDRAWN: { label: 'Withdrawn', tone: 'withdrawn' },
};

/** End-user consent centre: purposes as cards with animated toggles and a consent health score. */
export default function ConsentCentrePage() {
  const { session, refresh } = useAuth();
  const toast = useToast();
  const { data, setData, loading, error, reload } = useApi<ConsentPayload>('/consents');
  const [pendingIds, setPendingIds] = useState<Record<string, true>>({});

  const items = data?.items ?? [];
  const granted = items.filter((i) => i.consent.status === 'GRANTED').length;
  const pending = items.filter((i) => i.consent.status === 'PENDING' && !i.mandatory).length;
  const withdrawn = items.filter((i) => i.consent.status === 'WITHDRAWN').length;

  const toggle = async (item: ConsentItem, next: boolean) => {
    if (!data || item.mandatory) return;
    const prev = item.consent;
    const nextStatus = next ? 'GRANTED' : 'WITHDRAWN';
    // Optimistic update: flip the switch now, roll back if the server refuses.
    setData({ ...data, items: data.items.map((i) => (i.id === item.id ? { ...i, consent: { ...i.consent, status: nextStatus }, needsReconsent: false } : i)) });
    setPendingIds((p) => ({ ...p, [item.id]: true }));
    try {
      const res = await call<{ changed: boolean; receipt: { id: string } | null }>(next ? '/consents/grant' : '/consents/withdraw', { method: 'POST', body: { purposeId: item.id } });
      void refresh();
      if (next && res.changed) {
        const firstEver = localStorage.getItem('cg-first-grant') === null;
        if (firstEver) {
          localStorage.setItem('cg-first-grant', '1');
          confetti({ particleCount: 110, spread: 75, origin: { y: 0.3 }, colors: ['#6366f1', '#14b8a6', '#a5b4fc', '#5eead4'] });
        }
      }
      toast.push({
        title: next ? `${item.name} granted` : `${item.name} withdrawn`,
        description: res.receipt ? `Receipt ${res.receipt.id} saved. Your receipts are in one place.` : 'No change was needed.',
        action: res.receipt ? { label: 'Open receipts', href: '/receipts' } : undefined,
      });
    } catch (e) {
      setData({ ...data, items: data.items.map((i) => (i.id === item.id ? { ...i, consent: prev } : i)) });
      toast.push({ tone: 'error', title: 'That didn’t save', description: errorText(e) });
    } finally {
      setPendingIds((p) => {
        const c = { ...p };
        delete c[item.id];
        return c;
      });
    }
  };

  return (
    <div>
      <PageHeader
        title={`Hi ${session?.user.name.split(' ')[0] ?? 'there'}, you're in control`}
        description="Choose what we may do with your data. You can change any optional choice at any time, and every change gets a receipt."
        crumbs={[{ label: 'Me' }, { label: 'Consent centre' }]}
        actions={<Link href="/data-rights" className="inline-flex h-10 items-center gap-2 rounded-xl border border-[color:var(--hairline)] bg-[color:var(--surface)] px-4 text-sm font-semibold hover:border-brand-400/50"><ShieldCheck className="h-4 w-4" strokeWidth={1.75} /> Your data rights</Link>}
      />

      {/* Health score and summary */}
      <Card className="mb-6 flex flex-col items-center gap-6 sm:flex-row">
        {loading && !data ? (
          <div className="h-[120px] w-[120px] skeleton rounded-full" />
        ) : (
          <div className="flex flex-col items-center">
            <Ring value={data?.healthScore ?? 0} size={124} stroke={11} label={<CountUp value={data?.healthScore ?? 0} suffix="%" />} sub="Health" />
          </div>
        )}
        <div className="grid w-full flex-1 grid-cols-3 gap-3 text-center">
          {[
            { label: 'Granted', value: granted, tone: 'granted' as const },
            { label: 'Pending', value: pending, tone: 'pending' as const },
            { label: 'Withdrawn', value: withdrawn, tone: 'withdrawn' as const },
          ].map((s) => (
            <div key={s.label} className="rounded-2xl border border-[color:var(--hairline)] p-4">
              <div className="font-heading text-3xl font-extrabold"><CountUp value={s.value} /></div>
              <Badge tone={s.tone} dot>{s.label}</Badge>
            </div>
          ))}
          <p className="col-span-3 text-left text-xs text-[color:var(--muted)]">
            Consent health counts optional purposes that are granted and still current. Essential purposes are always on because the service needs them.
          </p>
        </div>
      </Card>

      {data?.policyVersion && (
        <p className="mb-4 flex items-center gap-2 text-sm text-[color:var(--muted)]">
          <Info className="h-4 w-4" strokeWidth={1.75} /> Current privacy notice: <span className="font-semibold text-[color:var(--fg)]">v{data.policyVersion}</span>
        </p>
      )}

      {error && <EmptyState title="We couldn't load your choices" body={error.message} action={<Button variant="outline" onClick={reload}>Try again</Button>} variant="shield" />}

      {loading && !data && (
        <div className="grid gap-4 md:grid-cols-2">{Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} lines={4} />)}</div>
      )}

      {data && items.length === 0 && <EmptyState title="No purposes yet" body="When we add purposes, you will see them here." variant="shield" />}

      <motion.div variants={stagger} initial="hidden" animate="show" className="grid gap-4 md:grid-cols-2">
        {items.map((item) => (
          <PurposeCard key={item.id} item={item} busy={!!pendingIds[item.id]} onToggle={(v) => toggle(item, v)} />
        ))}
      </motion.div>
    </div>
  );
}

function PurposeCard({ item, busy, onToggle }: { item: ConsentItem; busy: boolean; onToggle: (v: boolean) => void }) {
  const [open, setOpen] = useState(false);
  const reduce = useReducedMotion();
  const st = STATUS_TEXT[item.consent.status] ?? STATUS_TEXT.PENDING;
  const left = item.consent.expiresAt ? DAYS_LEFT(item.consent.expiresAt) : null;
  const on = item.consent.status === 'GRANTED';
  const checkboxId = `purpose-${item.id}`;
  return (
    <motion.article variants={fadeUp} className={cx('surface lift flex flex-col p-5 sm:p-6', item.needsReconsent && 'ring-2 ring-amber-400/50')} aria-labelledby={`${checkboxId}-title`}>
      <div className="flex items-start gap-4">
        <IconTile icon={item.icon} tone={item.tone} size="lg" />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id={`${checkboxId}-title`} className="font-heading text-lg font-bold leading-tight">{item.name}</h2>
            {item.mandatory && <Badge tone="brand"><Lock className="h-3 w-3" strokeWidth={2} /> Essential</Badge>}
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-2">
            <Badge tone={st.tone} dot>{st.label}</Badge>
            {item.needsReconsent && <Badge tone="amber">Re-confirm to continue</Badge>}
            {left !== null && left > 0 && left <= 30 && item.consent.status === 'GRANTED' && <Badge tone="amber">Renews in {left} days</Badge>}
          </div>
        </div>
        <Switch checked={on} disabled={item.mandatory || busy} onChange={onToggle} label={`${on ? 'Withdraw' : 'Grant'} consent for ${item.name}`} />
      </div>

      <p className="mt-4 text-sm leading-relaxed text-[color:var(--fg)]/90">{item.description}</p>

      <div className="mt-4 flex flex-wrap gap-1.5" aria-label="Data we use">
        {item.dataCategories.map((c) => (
          <span key={c} className="rounded-lg bg-black/[0.04] px-2 py-1 text-xs font-medium text-[color:var(--muted)] dark:bg-white/[0.06]">{c}</span>
        ))}
      </div>

      <dl className="mt-4 grid grid-cols-2 gap-3 rounded-2xl bg-black/[0.025] p-3 text-xs dark:bg-white/[0.035]">
        <div><dt className="text-[color:var(--muted)]">Kept for</dt><dd className="font-semibold">{Math.round(item.retentionDays / 30)} months</dd></div>
        <div><dt className="text-[color:var(--muted)]">{item.mandatory ? 'Basis' : 'Valid for'}</dt><dd className="font-semibold">{item.mandatory ? 'Needed to run the service' : `${item.consentValidityDays} days`}</dd></div>
        {item.consent.expiresAt && <div className="col-span-2"><dt className="text-[color:var(--muted)]">Next renewal</dt><dd className="font-semibold">{fmtDate(item.consent.expiresAt)}</dd></div>}
      </dl>

      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="mt-4 flex items-center gap-1.5 self-start text-sm font-semibold text-brand-500 hover:underline">
        Why we need this
        <motion.span animate={{ rotate: open ? 180 : 0 }} transition={reduce ? { duration: 0 } : { duration: 0.25 }}><ChevronDown className="h-4 w-4" strokeWidth={1.75} /></motion.span>
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.25 }} className="overflow-hidden">
            <p className="mt-2 rounded-xl border border-brand-500/20 bg-brand-500/[0.06] p-3 text-sm">{item.whyNeeded}</p>
          </motion.div>
        )}
      </AnimatePresence>

      {item.mandatory && (
        <p className="mt-4 flex items-center gap-2 text-xs text-[color:var(--muted)]">
          <ReceiptText className="h-4 w-4" strokeWidth={1.75} /> Essential purposes can't be switched off, but you can still ask for a copy of your data.
        </p>
      )}
    </motion.article>
  );
}
