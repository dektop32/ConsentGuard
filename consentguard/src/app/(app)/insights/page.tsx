'use client';

import { Download, FileBarChart2 } from 'lucide-react';
import { useState } from 'react';
import { Badge, Button, Card, CardSkeleton, CountUp, EmptyState, IconTile, PageHeader, Segmented, Skeleton, Ring, stagger, fadeUp, cx } from '@/components/ui';
import { download, errorText } from '@/lib/client/api';
import { useApi } from '@/lib/client/use-api';
import { useToast } from '@/lib/client/toast';
import { TrendArea, PurposeDonut, RateBars, Heatmap } from '@/components/charts';
import { motion } from 'framer-motion';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

interface Overview { users: number; activePurposes: number; consentRate: number; withdrawalsThisWeek: number; policyVersion: number; auditChain: { valid: boolean; checked: number; brokenAt: number | null; headHash: string }; recentActivity: { id: string; seq: number; action: string; summary: string; actorRole: string; createdAt: string }[] }
interface Series { date: string; active: number; grants: number; withdrawals: number }
interface PurposeStat { id: string; name: string; granted: number; rate: number; color?: string }
interface Funnel { days: number; steps: { label: string; value: number; rate: number }[] }
interface PolicyImpact { version: number; title: string; status: string; forceReconsent: boolean; grants: number; withdrawals: number; reconsent: number; withdrawalRate: number }
interface Heat { grid: number[][]; max: number; timezone: string }

const PURPOSE_COLORS = ['#6366f1', '#14b8a6', '#f59e0b', '#f43f5e', '#8b5cf6'];

/** Insights: trends, purpose performance, consent funnel, policy impact, heatmap, and a PDF compliance report. */
export default function InsightsPage() {
  const [days, setDays] = useState<'30' | '60' | '90'>('30');
  const overview = useApi<Overview>('/analytics/overview');
  const series = useApi<Series[]>(`/analytics/timeseries?days=${days}`);
  const purposes = useApi<PurposeStat[]>('/analytics/by-purpose');
  const funnel = useApi<Funnel>(`/analytics/funnel?days=${days}`);
  const policies = useApi<PolicyImpact[]>('/analytics/policy-impact');
  const heat = useApi<Heat>('/analytics/heatmap');
  const toast = useToast();
  const [pdfBusy, setPdfBusy] = useState(false);

  const pdf = async () => {
    setPdfBusy(true);
    try {
      await download('/analytics/report', 'consentguard-compliance-report.pdf');
      toast.push({ title: 'Report downloaded' });
    } catch (e) {
      toast.push({ tone: 'error', title: 'Report failed', description: errorText(e) });
    } finally {
      setPdfBusy(false);
    }
  };

  const o = overview.data;
  return (
    <div>
      <PageHeader
        title="Insights"
        description="How consent behaves over time, which purposes people trust, and how each policy change landed."
        crumbs={[{ label: 'Governance' }, { label: 'Insights' }]}
        actions={
          <>
            <Segmented label="Time range" value={days} onChange={setDays} options={[{ value: '30', label: '30 days' }, { value: '60', label: '60 days' }, { value: '90', label: '90 days' }]} />
            <Button variant="brand" loading={pdfBusy} icon={<Download className="h-4 w-4" strokeWidth={1.75} />} onClick={pdf}>PDF report</Button>
          </>
        }
      />

      {overview.loading && !o && <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{Array.from({ length: 4 }).map((_, i) => <CardSkeleton key={i} />)}</div>}
      {o && (
        <motion.div variants={stagger} initial="hidden" animate="show" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {[
            { label: 'Active principals', value: o.users, tone: 'indigo', icon: 'users' },
            { label: 'Consent rate', value: o.consentRate, suffix: '%', decimals: 1, tone: 'teal', icon: 'shield-check' },
            { label: 'Withdrawals (7d)', value: o.withdrawalsThisWeek, tone: 'rose', icon: 'undo' },
            { label: 'Policy in force', value: o.policyVersion, prefix: 'v', tone: 'amber', icon: 'file-text' },
          ].map((k) => (
            <motion.div key={k.label} variants={fadeUp}>
              <Card lift className="flex items-center gap-4">
                <IconTile icon={k.icon} tone={k.tone} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[color:var(--muted)]">{k.label}</p>
                  <p className="font-heading text-2xl font-extrabold tabular-nums">{k.prefix}<CountUp value={k.value} decimals={k.decimals ?? 0} suffix={k.suffix ?? ''} /></p>
                </div>
              </Card>
            </motion.div>
          ))}
        </motion.div>
      )}

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="font-heading text-base font-bold">Consent trend</h2>
            <span className="text-xs text-[color:var(--muted)]">Active grants vs daily changes</span>
          </div>
          {series.loading && !series.data ? <Skeleton className="h-64 w-full" /> : series.data && <TrendArea data={series.data} />}
        </Card>

        <Card>
          <h2 className="mb-4 font-heading text-base font-bold">Consent funnel</h2>
          {funnel.data ? (
            <div className="space-y-4">
              {funnel.data.steps.map((s, i) => (
                <div key={s.label}>
                  <div className="mb-1.5 flex items-center justify-between text-sm">
                    <span className="font-medium">{s.label}</span>
                    <span className="tabular-nums text-[color:var(--muted)]">{s.value.toLocaleString('en-IN')} · {s.rate}%</span>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-black/5 dark:bg-white/10">
                    <motion.div initial={{ width: 0 }} animate={{ width: `${Math.max(2, s.rate)}%` }} transition={{ duration: 0.9, delay: i * 0.12, ease: 'easeOut' }} className="h-full rounded-full bg-brand-gradient" />
                  </div>
                </div>
              ))}
            </div>
          ) : <Skeleton className="h-64 w-full" />}
        </Card>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-3">
        <Card>
          <h2 className="mb-2 font-heading text-base font-bold">Purpose mix</h2>
          {purposes.data ? <PurposeDonut data={purposes.data.map((p, i) => ({ name: p.name, granted: p.granted, color: p.color ?? PURPOSE_COLORS[i % PURPOSE_COLORS.length] }))} /> : <Skeleton className="h-60 w-full" />}
        </Card>
        <Card>
          <h2 className="mb-2 font-heading text-base font-bold">Opt-in rate by purpose</h2>
          {purposes.data ? <RateBars data={purposes.data.map((p, i) => ({ name: p.name, rate: p.rate, color: p.color ?? PURPOSE_COLORS[i % PURPOSE_COLORS.length] }))} /> : <Skeleton className="h-60 w-full" />}
        </Card>
        <Card>
          <h2 className="mb-2 font-heading text-base font-bold">Audit integrity</h2>
          {o ? (
            <div className="flex flex-col items-center gap-3 py-2">
              <Ring value={o.auditChain.valid ? 100 : 0} size={120} stroke={10} label={<span className="text-sm font-bold">{o.auditChain.valid ? 'Intact' : 'Broken'}</span>} />
              <p className="text-center text-sm text-[color:var(--muted)]">{o.auditChain.checked.toLocaleString('en-IN')} entries chained with SHA-256.</p>
              <Badge tone={o.auditChain.valid ? 'granted' : 'withdrawn'} dot>{o.auditChain.valid ? 'Verified' : `Broken at #${o.auditChain.brokenAt}`}</Badge>
            </div>
          ) : <Skeleton className="h-60 w-full" />}
        </Card>
      </div>

      <Card className="mt-4">
        <h2 className="mb-1 font-heading text-base font-bold">Policy impact</h2>
        <p className="mb-4 text-sm text-[color:var(--muted)]">How each published version changed grants and withdrawals.</p>
        {policies.data && policies.data.length > 0 ? (
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={policies.data} margin={{ left: -10, right: 8, top: 8 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,.2)" vertical={false} />
                  <XAxis dataKey={(p: PolicyImpact) => `v${p.version}`} tick={{ fontSize: 12 }} stroke="#94a3b8" />
                  <YAxis tick={{ fontSize: 12 }} stroke="#94a3b8" />
                  <Tooltip contentStyle={{ borderRadius: 12, border: 'none', boxShadow: '0 10px 30px -10px rgba(15,23,42,.3)' }} />
                  <Bar dataKey="grants" name="Grants" fill="#6366f1" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="withdrawals" name="Withdrawals" fill="#f43f5e" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="reconsent" name="Re-consents" fill="#14b8a6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <ul className="divide-y divide-[color:var(--hairline)] text-sm">
              {policies.data.map((p) => (
                <li key={p.version} className="flex items-center justify-between gap-3 py-2.5">
                  <span className="min-w-0"><span className="font-mono text-xs text-[color:var(--muted)]">v{p.version}</span> <span className="font-medium">{p.title}</span> {p.forceReconsent && <Badge tone="amber">forced</Badge>}</span>
                  <span className={cx('tabular-nums font-semibold', p.withdrawalRate > 10 ? 'text-withdrawn-ink' : 'text-granted-ink dark:text-emerald-300')}>{p.withdrawalRate}% withdrawn</span>
                </li>
              ))}
            </ul>
          </div>
        ) : policies.loading ? <Skeleton className="h-48 w-full" /> : <EmptyState title="No published policies yet" body="Publish a version to see its impact." variant="chart" />}
      </Card>

      <Card className="mt-4">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="font-heading text-base font-bold">When consent changes happen</h2>
            <p className="text-xs text-[color:var(--muted)]">Hour of day × weekday, {heat.data?.timezone ?? 'IST'}</p>
          </div>
          <FileBarChart2 className="h-5 w-5 text-brand-500" strokeWidth={1.75} />
        </div>
        {heat.data ? <Heatmap grid={heat.data.grid} max={heat.data.max} /> : <Skeleton className="h-40 w-full" />}
      </Card>
    </div>
  );
}

