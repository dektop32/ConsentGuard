'use client';

import { motion } from 'framer-motion';
import { Activity, Gauge, Percent, ScrollText, ShieldCheck, ShieldAlert, Users, Bookmark, RefreshCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge, Card, CardSkeleton, CountUp, IconTile, PageHeader, Segmented, Skeleton, fadeUp, stagger, EmptyState, cx } from '@/components/ui';
import { TrendArea, PurposeDonut, Heatmap } from '@/components/charts';
import { useApi } from '@/lib/client/use-api';
import { actionLabel, relative } from '@/lib/client/format';
import { useAuth } from '@/lib/client/auth';

interface Overview {
  users: number;
  activePurposes: number;
  consentRate: number;
  withdrawalsThisWeek: number;
  policyVersion: number;
  auditChain: { valid: boolean; checked: number; brokenAt: number | null };
  recentActivity: { id: string; seq: number; action: string; summary: string; actorRole: string; createdAt: string }[];
}
interface Series { date: string; active: number; grants: number; withdrawals: number }
interface ByPurpose { id: string; name: string; tone: string; granted: number; rate: number }

const TONE_HEX: Record<string, string> = { indigo: '#6366f1', teal: '#14b8a6', amber: '#f59e0b', rose: '#f43f5e', violet: '#8b5cf6' };

/** Admin and officer home: KPIs, trends, purpose mix, activity heatmap and a live feed. */
export default function DashboardPage() {
  const { session } = useAuth();
  const [days, setDays] = useState<'30' | '60' | '90'>('30');
  const ov = useApi<Overview>('/analytics/overview');
  const ts = useApi<Series[]>(`/analytics/timeseries?days=${days}`);
  const bp = useApi<ByPurpose[]>('/analytics/by-purpose');
  const hm = useApi<{ grid: number[][]; max: number }>('/analytics/heatmap');

  // Live feed: refresh overview quietly every 20 seconds.
  useEffect(() => {
    const t = setInterval(() => ov.reload(), 20000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const o = ov.data;
  const kpis = [
    { label: 'Active principals', icon: 'users', tone: 'indigo', value: o?.users, render: (v: number) => <CountUp value={v} /> },
    { label: 'Active purposes', icon: 'bookmark', tone: 'teal', value: o?.activePurposes, render: (v: number) => <CountUp value={v} /> },
    { label: 'Optional consent rate', icon: 'percent', tone: 'violet', value: o?.consentRate, render: (v: number) => <CountUp value={v} decimals={1} suffix="%" /> },
    { label: 'Withdrawals (7 days)', icon: 'activity', tone: 'rose', value: o?.withdrawalsThisWeek, render: (v: number) => <CountUp value={v} /> },
    { label: 'Policy version', icon: 'scroll-text', tone: 'amber', value: o?.policyVersion, render: (v: number) => <span>v{v}</span> },
    {
      label: 'Audit chain',
      icon: o?.auditChain.valid === false ? 'lock' : 'shield-check',
      tone: o?.auditChain.valid === false ? 'rose' : 'green',
      value: o ? 1 : undefined,
      render: () =>
        o ? (
          <span className="flex items-center gap-2 text-base">
            {o.auditChain.valid ? <ShieldCheck className="h-5 w-5 text-granted" strokeWidth={1.75} /> : <ShieldAlert className="h-5 w-5 text-withdrawn" strokeWidth={1.75} />}
            {o.auditChain.valid ? `Intact · ${o.auditChain.checked}` : `Broken at #${o.auditChain.brokenAt}`}
          </span>
        ) : null,
    },
  ];

  const donut = (bp.data ?? []).map((p) => ({ name: p.name, granted: p.granted, color: TONE_HEX[p.tone] ?? '#6366f1' }));

  return (
    <div>
      <PageHeader
        title={`Good to see you, ${session?.user.name.split(' ')[0] ?? ''}`}
        description="A live view of consent across all principals, purposes and policy versions."
        crumbs={[{ label: 'Workspace' }, { label: 'Dashboard' }]}
        actions={
          <button onClick={() => { ov.reload(); ts.reload(); bp.reload(); hm.reload(); }} className="inline-flex h-10 items-center gap-2 rounded-xl border border-[color:var(--hairline)] bg-[color:var(--surface)] px-3 text-sm font-semibold hover:border-brand-400/50">
            <RefreshCw className="h-4 w-4" strokeWidth={1.75} /> Refresh
          </button>
        }
      />

      {/* KPI cards */}
      <motion.div variants={stagger} initial="hidden" animate="show" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-6">
        {kpis.map((k) => (
          <motion.div key={k.label} variants={fadeUp} className="surface lift p-4 sm:p-5">
            <IconTile icon={k.icon} tone={k.tone} size="sm" />
            <p className="mt-4 text-xs font-semibold uppercase tracking-wider text-[color:var(--muted)]">{k.label}</p>
            <div className="mt-1 font-heading text-2xl font-extrabold tracking-tight">
              {k.value === undefined ? <Skeleton className="h-7 w-20" /> : k.render(k.value)}
            </div>
          </motion.div>
        ))}
      </motion.div>

      <div className="mt-6 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-lg font-bold">Consent over time</h2>
              <p className="text-sm text-[color:var(--muted)]">Active grants and new grants per day (IST)</p>
            </div>
            <Segmented value={days} onChange={setDays} label="Date range" options={[{ value: '30', label: '30d' }, { value: '60', label: '60d' }, { value: '90', label: '90d' }]} />
          </div>
          {ts.loading && !ts.data ? <Skeleton className="h-64 w-full" /> : ts.data ? <TrendArea data={ts.data} /> : <EmptyState title="No trend yet" body="Trends appear once consent events are recorded." variant="chart" />}
        </Card>

        <Card>
          <h2 className="font-heading text-lg font-bold">Grants by purpose</h2>
          <p className="mb-4 text-sm text-[color:var(--muted)]">Share of active grants</p>
          {bp.loading && !bp.data ? <Skeleton className="h-44 w-full" /> : <PurposeDonut data={donut} />}
        </Card>

        <Card className="xl:col-span-2">
          <h2 className="font-heading text-lg font-bold">Activity heatmap</h2>
          <p className="mb-4 text-sm text-[color:var(--muted)]">When consent events happen, by weekday and hour (IST, last 60 days)</p>
          {hm.loading && !hm.data ? <Skeleton className="h-48 w-full" /> : hm.data ? <Heatmap grid={hm.data.grid} max={hm.data.max} /> : null}
        </Card>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-heading text-lg font-bold">Live activity</h2>
            <span className="flex items-center gap-1.5 text-xs font-semibold text-granted-ink dark:text-emerald-300">
              <span className="relative flex h-2 w-2"><span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-granted opacity-75" /><span className="relative inline-flex h-2 w-2 rounded-full bg-granted" /></span>
              Live
            </span>
          </div>
          {ov.loading && !o ? (
            <div className="space-y-3">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-12 w-full" />)}</div>
          ) : o && o.recentActivity.length ? (
            <motion.ul variants={stagger} initial="hidden" animate="show" className="space-y-1">
              {o.recentActivity.slice(0, 8).map((a) => (
                <motion.li key={a.id} variants={fadeUp} className="flex items-start gap-3 rounded-xl p-2 hover:bg-black/[0.03] dark:hover:bg-white/[0.04]">
                  <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', a.action.includes('withdrawn') ? 'bg-withdrawn' : a.action.includes('granted') ? 'bg-granted' : 'bg-brand-500')} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{actionLabel(a.action)}</p>
                    <p className="truncate text-xs text-[color:var(--muted)]">{a.summary}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-[color:var(--muted)]">{relative(a.createdAt)}</span>
                </motion.li>
              ))}
            </motion.ul>
          ) : (
            <EmptyState title="Quiet for now" body="New consent events will stream in here." variant="inbox" />
          )}
        </Card>
      </div>

      {ov.error && <p className="mt-6 text-sm text-withdrawn-ink">Could not load the dashboard: {ov.error.message}</p>}
      {!o && !ov.error && <div className="mt-6"><CardSkeleton /></div>}
      <span className="sr-only"><Gauge /><Percent /><Users /><Bookmark /><ScrollText /><Activity /></span>
    </div>
  );
}
