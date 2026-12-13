'use client';

import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Line, LineChart, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useTheme } from '@/lib/client/theme';

/** Chart colours for light/dark. Keeps Recharts text readable in both themes. */
function palette(dark: boolean) {
  return { grid: dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.07)', text: dark ? '#8b93b0' : '#64748b', tip: dark ? '#121528' : '#ffffff' };
}

const TOOLTIP_STYLE = (dark: boolean) => ({
  background: dark ? 'rgba(18,21,40,0.95)' : 'rgba(255,255,255,0.97)',
  border: '1px solid rgba(148,163,184,0.25)',
  borderRadius: 12,
  fontSize: 12,
  boxShadow: '0 12px 30px -12px rgba(15,23,42,0.35)',
});

export function TrendArea({ data, height = 260 }: { data: { date: string; active: number; grants: number; withdrawals: number }[]; height?: number }) {
  const { resolved } = useTheme();
  const p = palette(resolved === 'dark');
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 10, right: 8, left: -12, bottom: 0 }}>
          <defs>
            <linearGradient id="gActive" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity={0.45} />
              <stop offset="100%" stopColor="#6366f1" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="gGrant" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#14b8a6" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#14b8a6" stopOpacity={0} />
            </linearGradient>
          </defs>
          <CartesianGrid stroke={p.grid} vertical={false} />
          <XAxis dataKey="date" tick={{ fill: p.text, fontSize: 11 }} tickFormatter={(d: string) => d.slice(5)} minTickGap={24} axisLine={false} tickLine={false} />
          <YAxis tick={{ fill: p.text, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE(resolved === 'dark')} labelFormatter={(l) => `Day ${l}`} />
          <Area type="monotone" dataKey="active" name="Active consents" stroke="#6366f1" strokeWidth={2.5} fill="url(#gActive)" isAnimationActive />
          <Area type="monotone" dataKey="grants" name="New grants" stroke="#14b8a6" strokeWidth={2} fill="url(#gGrant)" />
          <Legend wrapperStyle={{ fontSize: 12 }} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PurposeDonut({ data }: { data: { name: string; granted: number; color: string }[] }) {
  const { resolved } = useTheme();
  const total = data.reduce((s, d) => s + d.granted, 0);
  return (
    <div className="grid items-center gap-4 sm:grid-cols-[180px_1fr]">
      <div className="relative mx-auto h-44 w-44">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie data={data} dataKey="granted" nameKey="name" innerRadius={58} outerRadius={80} paddingAngle={3} stroke="none" isAnimationActive>
              {data.map((d) => <Cell key={d.name} fill={d.color} />)}
            </Pie>
            <Tooltip contentStyle={TOOLTIP_STYLE(resolved === 'dark')} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-heading text-2xl font-extrabold">{total.toLocaleString('en-IN')}</span>
          <span className="text-[11px] uppercase tracking-wider text-[color:var(--muted)]">grants</span>
        </div>
      </div>
      <ul className="space-y-2.5">
        {data.map((d) => (
          <li key={d.name} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.color }} aria-hidden />
              <span className="truncate">{d.name}</span>
            </span>
            <span className="font-semibold tabular-nums">{d.granted.toLocaleString('en-IN')}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function RateBars({ data }: { data: { name: string; rate: number; color: string }[] }) {
  const { resolved } = useTheme();
  const p = palette(resolved === 'dark');
  return (
    <div style={{ height: 280 }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 24, left: 8, bottom: 0 }}>
          <CartesianGrid stroke={p.grid} horizontal={false} />
          <XAxis type="number" domain={[0, 100]} unit="%" tick={{ fill: p.text, fontSize: 11 }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={150} tick={{ fill: p.text, fontSize: 11 }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={TOOLTIP_STYLE(resolved === 'dark')} formatter={(v: number) => `${v}% opt-in`} />
          <Bar dataKey="rate" radius={[0, 8, 8, 0]} isAnimationActive>
            {data.map((d) => <Cell key={d.name} fill={d.color} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function MiniLine({ data, dataKey, color = '#6366f1', height = 120 }: { data: Record<string, unknown>[]; dataKey: string; color?: string; height?: number }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 6, right: 4, left: 4, bottom: 0 }}>
          <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2.5} dot={false} isAnimationActive />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Weekday x hour activity grid (IST). Colour intensity scales with count. */
export function Heatmap({ grid, max }: { grid: number[][]; max: number }) {
  const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  return (
    <div className="scroll-thin overflow-x-auto">
      <div className="min-w-[560px]">
        <div className="grid grid-cols-[44px_repeat(24,minmax(0,1fr))] gap-1 text-[10px] text-[color:var(--muted)]">
          <span />
          {Array.from({ length: 24 }).map((_, h) => (
            <span key={h} className="text-center">{h % 3 === 0 ? h : ''}</span>
          ))}
        </div>
        {grid.map((row, d) => (
          <div key={d} className="mt-1 grid grid-cols-[44px_repeat(24,minmax(0,1fr))] gap-1">
            <span className="flex items-center text-[11px] font-medium text-[color:var(--muted)]">{days[d]}</span>
            {row.map((v, h) => {
              const alpha = max ? 0.08 + (v / max) * 0.92 : 0.06;
              return (
                <div
                  key={h}
                  title={`${days[d]} ${h}:00 · ${v} events`}
                  className="aspect-square rounded-[5px] transition-transform hover:scale-125"
                  style={{ background: v ? `rgba(99,102,241,${alpha})` : 'rgba(148,163,184,0.12)', boxShadow: v / Math.max(max, 1) > 0.6 ? '0 0 10px rgba(20,184,166,0.35)' : undefined }}
                  aria-label={`${days[d]} ${h}:00, ${v} events`}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
