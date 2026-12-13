'use client';

import { AnimatePresence, motion, useInView, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { Loader2, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { iconFor } from '@/lib/client/icons';

export function cx(...xs: (string | false | null | undefined)[]) {
  return xs.filter(Boolean).join(' ');
}

/* ---------- Button ---------- */
type BtnVariant = 'brand' | 'ghost' | 'outline' | 'danger' | 'soft';
export function Button({
  variant = 'soft',
  size = 'md',
  loading,
  icon,
  className,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' | 'lg'; loading?: boolean; icon?: ReactNode }) {
  const v: Record<BtnVariant, string> = {
    brand: 'btn-brand',
    ghost: 'text-[color:var(--fg)] hover:bg-black/5 dark:hover:bg-white/10',
    outline: 'border border-[color:var(--hairline)] bg-[color:var(--surface)] hover:border-brand-400/50 hover:bg-brand-50/60 dark:hover:bg-white/10',
    soft: 'bg-brand-500/10 text-brand-600 hover:bg-brand-500/15 dark:text-brand-300',
    danger: 'bg-withdrawn text-white shadow-[0_8px_22px_-10px_rgba(244,63,94,0.8)] hover:brightness-110',
  };
  const s = { sm: 'h-8 px-3 text-xs gap-1.5', md: 'h-10 px-4 text-sm gap-2', lg: 'h-12 px-6 text-base gap-2' }[size];
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={cx(
        'inline-flex select-none items-center justify-center rounded-xl font-semibold transition active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline-2',
        v[variant],
        s,
        className,
      )}
    >
      {loading ? <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden /> : icon}
      {children}
    </button>
  );
}

/* ---------- Card ---------- */
export function Card({ children, className, lift = false, ...rest }: { children: ReactNode; className?: string; lift?: boolean } & React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div {...rest} className={cx('surface p-5 sm:p-6', lift && 'lift', className)}>
      {children}
    </div>
  );
}

/* ---------- Icon tile: Lucide icon inside a soft tinted rounded square ---------- */
const TONE_BG: Record<string, string> = {
  indigo: 'bg-indigo-500/12 text-indigo-600 dark:text-indigo-300 ring-indigo-500/20',
  teal: 'bg-teal-500/12 text-teal-600 dark:text-teal-300 ring-teal-500/20',
  amber: 'bg-amber-500/14 text-amber-600 dark:text-amber-300 ring-amber-500/20',
  rose: 'bg-rose-500/12 text-rose-600 dark:text-rose-300 ring-rose-500/20',
  violet: 'bg-violet-500/12 text-violet-600 dark:text-violet-300 ring-violet-500/20',
  green: 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-300 ring-emerald-500/20',
};
export function IconTile({ icon, tone = 'indigo', size = 'md' }: { icon: string; tone?: string; size?: 'sm' | 'md' | 'lg' }) {
  const Icon = iconFor(icon);
  const box = { sm: 'h-8 w-8 rounded-lg', md: 'h-10 w-10 rounded-xl', lg: 'h-12 w-12 rounded-2xl' }[size];
  const px = { sm: 16, md: 20, lg: 24 }[size];
  return (
    <div className={cx('inline-flex shrink-0 items-center justify-center ring-1', box, TONE_BG[tone] ?? TONE_BG.indigo)} aria-hidden>
      <Icon width={px} height={px} strokeWidth={1.75} />
    </div>
  );
}

/* ---------- Badge (semantic status chips) ---------- */
export type StatusTone = 'granted' | 'pending' | 'withdrawn' | 'neutral' | 'brand' | 'teal' | 'amber';
const BADGE: Record<StatusTone, string> = {
  granted: 'bg-granted-soft text-granted-ink dark:text-emerald-300',
  pending: 'bg-pending-soft text-pending-ink dark:text-amber-300',
  withdrawn: 'bg-withdrawn-soft text-withdrawn-ink dark:text-rose-300',
  neutral: 'bg-black/5 text-[color:var(--muted)] dark:bg-white/10',
  brand: 'bg-brand-500/12 text-brand-600 dark:text-brand-300',
  teal: 'bg-teal-500/12 text-teal-600 dark:text-teal-300',
  amber: 'bg-amber-500/12 text-amber-700 dark:text-amber-300',
};
export function Badge({ tone = 'neutral', children, dot = false }: { tone?: StatusTone; children: ReactNode; dot?: boolean }) {
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap', BADGE[tone])}>
      {dot && <span className={cx('h-1.5 w-1.5 rounded-full bg-current')} aria-hidden />}
      {children}
    </span>
  );
}

export function statusTone(status: string): StatusTone {
  if (status === 'GRANTED' || status === 'ACTIVE' || status === 'DELIVERED' || status === 'COMPLETED') return 'granted';
  if (status === 'PENDING' || status === 'IN_PROGRESS' || status === 'OPEN') return 'pending';
  if (status === 'WITHDRAWN' || status === 'FAILED' || status === 'SUSPENDED' || status === 'ERASED') return 'withdrawn';
  return 'neutral';
}

/* ---------- Animated switch ---------- */
export function Switch({ checked, onChange, disabled, label }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; label: string }) {
  const reduce = useReducedMotion();
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-300 focus-visible:outline-2',
        checked ? '' : 'bg-slate-300/80 dark:bg-white/15',
        'disabled:cursor-not-allowed disabled:opacity-60',
      )}
      style={checked ? { backgroundImage: 'linear-gradient(135deg,#6366f1,#14b8a6)' } : undefined}
    >
      <motion.span
        animate={{ x: checked ? 20 : 0 }}
        transition={reduce ? { duration: 0 } : { type: 'spring', stiffness: 520, damping: 32 }}
        className="block h-6 w-6 rounded-full bg-white shadow-md"
      />
    </button>
  );
}

/* ---------- Modal and drawer ---------- */
export function Modal({ open, onClose, title, description, children, footer, wide = false }: { open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  const titleId = useId();
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-end justify-center p-0 sm:items-center sm:p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={onClose} aria-hidden />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ opacity: 0, y: 24, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ type: 'spring', stiffness: 380, damping: 32 }}
            className={cx('surface relative flex max-h-[92dvh] w-full flex-col rounded-t-3xl bg-[color:var(--surface-strong)] sm:rounded-3xl', wide ? 'sm:max-w-3xl' : 'sm:max-w-lg')}
          >
            <div className="flex items-start justify-between gap-4 border-b border-[color:var(--hairline)] p-5 sm:p-6">
              <div>
                <h2 id={titleId} className="text-lg font-bold">{title}</h2>
                {description && <p className="mt-1 text-sm text-[color:var(--muted)]">{description}</p>}
              </div>
              <button onClick={onClose} className="rounded-xl p-2 hover:bg-black/5 dark:hover:bg-white/10" aria-label="Close dialog">
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>
            <div className="scroll-thin overflow-y-auto p-5 sm:p-6">{children}</div>
            {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-[color:var(--hairline)] p-4 sm:p-5">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Drawer({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[85]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-slate-950/40 backdrop-blur-[2px]" onClick={onClose} aria-hidden />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label={typeof title === 'string' ? title : 'Details'}
            initial={{ x: '100%' }}
            animate={{ x: 0 }}
            exit={{ x: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 38 }}
            className="surface absolute right-0 top-0 flex h-full w-full flex-col rounded-none bg-[color:var(--surface-strong)] sm:w-[480px] sm:rounded-l-3xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[color:var(--hairline)] p-5">
              <div className="min-w-0 font-heading text-lg font-bold">{title}</div>
              <button onClick={onClose} className="rounded-xl p-2 hover:bg-black/5 dark:hover:bg-white/10" aria-label="Close panel">
                <X className="h-5 w-5" strokeWidth={1.75} />
              </button>
            </div>
            <div className="scroll-thin flex-1 overflow-y-auto p-5">{children}</div>
          </motion.aside>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ---------- Skeletons ---------- */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cx('skeleton', className)} aria-hidden />;
}
export function CardSkeleton({ lines = 3 }: { lines?: number }) {
  return (
    <Card className="space-y-3" aria-busy="true">
      <Skeleton className="h-10 w-10 rounded-xl" />
      <Skeleton className="h-5 w-2/3" />
      {Array.from({ length: lines }).map((_, i) => (
        <Skeleton key={i} className={cx('h-3', i === lines - 1 ? 'w-1/2' : 'w-full')} />
      ))}
    </Card>
  );
}

/* ---------- Count-up number ---------- */
export function CountUp({ value, decimals = 0, suffix = '', duration = 1.2 }: { value: number; decimals?: number; suffix?: string; duration?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: '-20px' });
  const reduce = useReducedMotion();
  const mv = useMotionValue(0);
  const spring = useSpring(mv, { duration: duration * 1000, bounce: 0 });
  const display = useTransform(spring, (v) => v.toFixed(decimals) + suffix);
  const [text, setText] = useState((0).toFixed(decimals) + suffix);
  useEffect(() => {
    if (reduce) {
      setText(value.toFixed(decimals) + suffix);
      return;
    }
    if (inView) mv.set(value);
  }, [inView, value, mv, reduce, decimals, suffix]);
  useEffect(() => display.on('change', (v) => setText(v)), [display]);
  return <span ref={ref} className="tabular-nums">{text}</span>;
}

/* ---------- Progress ring ---------- */
export function Ring({ value, size = 120, stroke = 10, label, sub }: { value: number; size?: number; stroke?: number; label?: ReactNode; sub?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const offset = c - (Math.max(0, Math.min(100, value)) / 100) * c;
  const gid = useId();
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#14b8a6" />
          </linearGradient>
        </defs>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity={0.1} strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${gid})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.2, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        <div className="font-heading text-2xl font-bold">{label}</div>
        {sub && <div className="text-[11px] font-medium uppercase tracking-wider text-[color:var(--muted)]">{sub}</div>}
      </div>
    </div>
  );
}

/* ---------- Segmented control ---------- */
export function Segmented<T extends string>({ value, onChange, options, label }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl border border-[color:var(--hairline)] bg-black/[0.03] p-1 dark:bg-white/[0.04]">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cx('relative rounded-lg px-3 py-1.5 text-sm font-semibold transition', active ? 'text-[color:var(--fg)]' : 'text-[color:var(--muted)] hover:text-[color:var(--fg)]')}
          >
            {active && <motion.span layoutId={`seg-${label}`} className="absolute inset-0 rounded-lg bg-[color:var(--surface-strong)] shadow-sm" transition={{ type: 'spring', stiffness: 500, damping: 35 }} />}
            <span className="relative">{o.label}</span>
          </button>
        );
      })}
    </div>
  );
}

/* ---------- Form controls ---------- */
export function Field({ label, error, hint, children }: { label: string; error?: string | null; hint?: string; children: ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-xs font-semibold uppercase tracking-wider text-[color:var(--muted)]">{label}</span>
      {children}
      {error ? <span className="block text-xs font-medium text-withdrawn-ink dark:text-rose-300">{error}</span> : hint ? <span className="block text-xs text-[color:var(--muted)]">{hint}</span> : null}
    </label>
  );
}

/* ---------- Empty state with a custom illustration ---------- */
export function EmptyState({ title, body, action, variant = 'inbox' }: { title: string; body: string; action?: ReactNode; variant?: 'inbox' | 'shield' | 'chart' | 'search' }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
      <svg width="132" height="104" viewBox="0 0 132 104" aria-hidden className="mb-4">
        <defs>
          <linearGradient id="es-g" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#6366f1" stopOpacity=".9" />
            <stop offset="1" stopColor="#14b8a6" stopOpacity=".9" />
          </linearGradient>
        </defs>
        <ellipse cx="66" cy="92" rx="48" ry="6" fill="currentColor" opacity=".08" />
        {variant === 'shield' && <path d="M66 10 L100 22 V50 C100 72 86 86 66 94 C46 86 32 72 32 50 V22 Z" fill="url(#es-g)" opacity=".2" stroke="url(#es-g)" strokeWidth="2" />}
        {variant === 'chart' && (
          <>
            <rect x="30" y="50" width="14" height="36" rx="4" fill="url(#es-g)" opacity=".5" />
            <rect x="52" y="32" width="14" height="54" rx="4" fill="url(#es-g)" opacity=".7" />
            <rect x="74" y="20" width="14" height="66" rx="4" fill="url(#es-g)" />
          </>
        )}
        {variant === 'search' && (
          <>
            <circle cx="60" cy="44" r="26" fill="none" stroke="url(#es-g)" strokeWidth="6" />
            <path d="M80 64 L100 84" stroke="url(#es-g)" strokeWidth="7" strokeLinecap="round" />
          </>
        )}
        {variant === 'inbox' && (
          <>
            <rect x="26" y="26" width="80" height="54" rx="14" fill="url(#es-g)" opacity=".18" stroke="url(#es-g)" strokeWidth="2" />
            <path d="M30 56 H50 L56 66 H76 L82 56 H102" fill="none" stroke="url(#es-g)" strokeWidth="3" strokeLinejoin="round" />
          </>
        )}
        <circle cx="112" cy="18" r="5" fill="#14b8a6" opacity=".6" />
        <circle cx="18" cy="30" r="3" fill="#6366f1" opacity=".6" />
      </svg>
      <h3 className="text-base font-bold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[color:var(--muted)]">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

/* ---------- Page header with breadcrumbs ---------- */
export function PageHeader({ title, description, actions, crumbs }: { title: string; description?: string; actions?: ReactNode; crumbs?: { label: string; href?: string }[] }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {crumbs && crumbs.length > 0 && (
          <nav aria-label="Breadcrumb" className="mb-2 flex flex-wrap items-center gap-1.5 text-xs text-[color:var(--muted)]">
            {crumbs.map((c, i) => (
              <span key={c.label} className="flex items-center gap-1.5">
                {i > 0 && <span aria-hidden>/</span>}
                {c.href ? <a href={c.href} className="hover:text-[color:var(--fg)]">{c.label}</a> : <span>{c.label}</span>}
              </span>
            ))}
          </nav>
        )}
        <h1 className="font-heading text-2xl font-extrabold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-[color:var(--muted)]">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

/* ---------- Animated container for staggered entrances ---------- */
export const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};
export const fadeUp = {
  hidden: { opacity: 0, y: 14 },
  show: { opacity: 1, y: 0, transition: { duration: 0.45, ease: [0.2, 0.8, 0.2, 1] as [number, number, number, number] } },
};
