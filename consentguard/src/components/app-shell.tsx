'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { Bell, ChevronsLeft, ChevronsRight, LogOut, Monitor, Moon, Search, Settings, Sun, UserRound } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { LogoMark } from './logo';
import { Badge, IconTile, Skeleton, cx } from './ui';
import { CommandPalette } from './command-palette';
import { ReconsentBanner } from './reconsent-modal';
import { useAuth, NAV_BY_ROLE } from '@/lib/client/auth';
import { call } from '@/lib/client/api';
import { useTheme, type ThemeChoice } from '@/lib/client/theme';
import { useToast } from '@/lib/client/toast';
import { iconFor } from '@/lib/client/icons';

interface Notif { id: string; title: string; body: string; read: boolean; kind: string; createdAt: string }

/** Authenticated layout: sidebar on desktop, bottom tabs on phones, top bar everywhere. */
export function AppShell({ children }: { children: ReactNode }) {
  const { session, loading, signOut } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => {
    setCollapsed(localStorage.getItem('cg-collapsed') === '1');
  }, []);
  useEffect(() => {
    if (!loading && !session) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
  }, [loading, session, router, pathname]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((c) => {
      localStorage.setItem('cg-collapsed', c ? '0' : '1');
      return !c;
    });
  };

  if (loading || !session) {
    return (
      <div className="flex min-h-dvh" aria-busy="true" aria-label="Loading your workspace">
        <div className="hidden w-64 space-y-3 p-5 md:block">
          <Skeleton className="h-10 w-40" />
          {Array.from({ length: 6 }).map((_, i) => <Skeleton key={i} className="h-9 w-full" />)}
        </div>
        <div className="flex-1 space-y-4 p-6">
          <Skeleton className="h-8 w-64" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-36 w-full" />)}</div>
        </div>
      </div>
    );
  }

  const role = session.user.role;
  const nav = NAV_BY_ROLE[role] ?? [];
  const crumb = pathname.split('/').filter(Boolean);

  return (
    <div className="flex min-h-dvh">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[200] focus:rounded-lg focus:bg-brand-500 focus:px-3 focus:py-2 focus:text-white">Skip to content</a>

      {/* Desktop sidebar */}
      <aside className={cx('sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-[color:var(--hairline)] bg-[color:var(--surface)] backdrop-blur-xl transition-[width] duration-300 md:flex', collapsed ? 'w-[76px]' : 'w-64')} aria-label="Primary">
        <div className="flex h-16 items-center gap-3 px-4">
          <LogoMark size={34} />
          {!collapsed && <span className="font-heading text-lg font-extrabold tracking-tight">Consent<span className="text-gradient">Guard</span></span>}
        </div>
        <nav className="scroll-thin flex-1 space-y-1 overflow-y-auto px-3 py-2">
          {nav.map((n) => {
            const active = pathname === n.href || pathname.startsWith(`${n.href}/`);
            const Icon = iconFor(n.icon);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? 'page' : undefined}
                title={collapsed ? n.label : undefined}
                className={cx('group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition', active ? 'text-[color:var(--fg)]' : 'text-[color:var(--muted)] hover:bg-black/[0.04] hover:text-[color:var(--fg)] dark:hover:bg-white/[0.06]', collapsed && 'justify-center px-0')}
              >
                {active && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl bg-brand-500/12 ring-1 ring-brand-500/25" transition={{ type: 'spring', stiffness: 500, damping: 40 }} />}
                <span className="relative"><Icon className={cx('h-[18px] w-[18px]', active && 'text-brand-500')} strokeWidth={1.75} aria-hidden /></span>
                {!collapsed && <span className="relative truncate">{n.label}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="space-y-2 border-t border-[color:var(--hairline)] p-3">
          <button onClick={toggleCollapsed} className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-xs font-semibold text-[color:var(--muted)] hover:bg-black/[0.04] dark:hover:bg-white/[0.06]" aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}>
            {collapsed ? <ChevronsRight className="h-4 w-4" strokeWidth={1.75} /> : <ChevronsLeft className="h-4 w-4" strokeWidth={1.75} />}
            {!collapsed && 'Collapse'}
          </button>
          <div className={cx('flex items-center gap-3 rounded-xl p-2', collapsed && 'justify-center')}>
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-gradient text-xs font-bold text-white">{session.user.initials}</div>
            {!collapsed && (
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{session.user.name}</p>
                <p className="truncate text-xs text-[color:var(--muted)]">{session.roleLabel}</p>
              </div>
            )}
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-[color:var(--hairline)] bg-[color:var(--surface)] px-4 backdrop-blur-xl sm:px-6">
          <div className="flex min-w-0 items-center gap-3 md:hidden">
            <LogoMark size={28} />
            <span className="font-heading font-extrabold">ConsentGuard</span>
          </div>
          <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm text-[color:var(--muted)] md:flex">
            <span>ConsentGuard</span>
            {crumb.map((c, i) => (
              <span key={i} className="flex items-center gap-1.5">
                <span aria-hidden>/</span>
                <span className={cx('capitalize', i === crumb.length - 1 && 'font-semibold text-[color:var(--fg)]')}>{c.replace(/-/g, ' ')}</span>
              </span>
            ))}
          </nav>
          <button
            onClick={() => setPaletteOpen(true)}
            className="ml-auto flex h-10 w-full max-w-xs items-center gap-2 rounded-xl border border-[color:var(--hairline)] bg-black/[0.03] px-3 text-sm text-[color:var(--muted)] hover:border-brand-400/50 dark:bg-white/[0.04] md:ml-6 md:w-72"
            aria-label="Open search and command palette"
          >
            <Search className="h-4 w-4" strokeWidth={1.75} aria-hidden />
            <span className="flex-1 text-left">Search or jump to…</span>
            <kbd className="hidden rounded-md border border-[color:var(--hairline)] px-1.5 py-0.5 font-mono text-[10px] sm:block">Ctrl K</kbd>
          </button>
          <ThemeToggle />
          <NotificationBell />
          <AvatarMenu onSignOut={signOut} />
        </header>

        <main id="main" className="flex-1 px-4 pb-28 pt-6 sm:px-6 md:pb-10 lg:px-10">
          {role === 'USER' && <ReconsentBanner />}
          <AnimatePresence mode="wait">
            <motion.div key={pathname} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}>
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav aria-label="Primary mobile" className="fixed inset-x-3 bottom-3 z-40 flex items-center justify-around rounded-2xl border border-[color:var(--hairline)] bg-[color:var(--surface-strong)]/90 p-1.5 shadow-layered backdrop-blur-xl md:hidden">
        {nav.slice(0, 5).map((n) => {
          const active = pathname === n.href || pathname.startsWith(`${n.href}/`);
          const Icon = iconFor(n.icon);
          return (
            <Link key={n.href} href={n.href} aria-current={active ? 'page' : undefined} className={cx('flex min-h-[52px] min-w-[56px] flex-col items-center justify-center gap-0.5 rounded-xl px-2 text-[10px] font-semibold', active ? 'text-brand-500' : 'text-[color:var(--muted)]')}>
              <span className={cx('flex h-8 w-8 items-center justify-center rounded-lg', active && 'bg-brand-500/12')}>
                <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden />
              </span>
              <span className="truncate">{n.label.split(' ')[0]}</span>
            </Link>
          );
        })}
      </nav>

      <CommandPalette open={paletteOpen} onClose={() => setPaletteOpen(false)} />
    </div>
  );
}

function ThemeToggle() {
  const { choice, setChoice, resolved } = useTheme();
  const order: ThemeChoice[] = ['light', 'dark', 'system'];
  const next = order[(order.indexOf(choice) + 1) % order.length];
  const Icon = choice === 'system' ? Monitor : resolved === 'dark' ? Moon : Sun;
  return (
    <button
      onClick={() => setChoice(next)}
      className="flex h-10 w-10 items-center justify-center rounded-xl hover:bg-black/5 dark:hover:bg-white/10"
      aria-label={`Theme: ${choice}. Switch to ${next}.`}
      title={`Theme: ${choice}`}
    >
      <Icon className="h-5 w-5" strokeWidth={1.75} aria-hidden />
    </button>
  );
}

function NotificationBell() {
  const { session, refresh } = useAuth();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Notif[]>([]);
  const [unread, setUnread] = useState(session?.unreadNotifications ?? 0);
  const ref = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => setUnread(session?.unreadNotifications ?? 0), [session?.unreadNotifications]);

  const load = useCallback(() => {
    call<Notif[]>('/notifications?pageSize=6')
      .then((rows) => setItems(rows))
      .catch(() => undefined);
  }, []);

  // Re-read the session every minute so new reminders show up without a reload.
  useEffect(() => {
    const t = setInterval(() => void refresh(), 60_000);
    return () => clearInterval(t);
  }, [refresh]);

  useEffect(() => {
    if (!open) return;
    load();
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [open, load]);

  const markAll = async () => {
    await call('/notifications/read-all', { method: 'POST' }).catch(() => undefined);
    setUnread(0);
    load();
  };

  const openItem = async (n: Notif) => {
    if (!n.read) {
      await call(`/notifications/${n.id}`, { method: 'PATCH', body: { read: true } }).catch(() => undefined);
      setUnread((u) => Math.max(0, u - 1));
    }
    setOpen(false);
    router.push('/notifications');
  };

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="relative flex h-10 w-10 items-center justify-center rounded-xl hover:bg-black/5 dark:hover:bg-white/10" aria-label={`Notifications, ${unread} unread`} aria-expanded={open} aria-haspopup="true">
        <Bell className="h-5 w-5" strokeWidth={1.75} aria-hidden />
        {unread > 0 && (
          <motion.span key={unread} initial={{ scale: 0.4 }} animate={{ scale: 1 }} className="absolute right-1.5 top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-withdrawn px-1 text-[10px] font-bold text-white">
            {unread > 9 ? '9+' : unread}
          </motion.span>
        )}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: -6, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} className="surface absolute right-0 top-12 z-50 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-2xl bg-[color:var(--surface-strong)] shadow-layered" role="menu">
            <div className="flex items-center justify-between border-b border-[color:var(--hairline)] p-3">
              <span className="font-semibold">Notifications</span>
              <button onClick={markAll} className="text-xs font-semibold text-brand-500 hover:underline">Mark all read</button>
            </div>
            <ul className="scroll-thin max-h-80 overflow-y-auto">
              {items.length === 0 && <li className="p-6 text-center text-sm text-[color:var(--muted)]">You&apos;re all caught up.</li>}
              {items.map((n) => (
                <li key={n.id}>
                  <button onClick={() => openItem(n)} className="flex w-full gap-3 p-3 text-left hover:bg-black/[0.03] dark:hover:bg-white/[0.04]">
                    <span className={cx('mt-1.5 h-2 w-2 shrink-0 rounded-full', n.read ? 'bg-transparent' : 'bg-brand-500')} aria-hidden />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold">{n.title}</span>
                      <span className="line-clamp-2 text-xs text-[color:var(--muted)]">{n.body}</span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <Link href="/notifications" onClick={() => setOpen(false)} className="block border-t border-[color:var(--hairline)] p-3 text-center text-sm font-semibold text-brand-500 hover:bg-brand-500/5">View all</Link>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function AvatarMenu({ onSignOut }: { onSignOut: () => void }) {
  const { session } = useAuth();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const toast = useToast();
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    const onEsc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onEsc);
    };
  }, [open]);
  if (!session) return null;
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen((o) => !o)} className="flex h-10 w-10 items-center justify-center rounded-full bg-brand-gradient text-xs font-bold text-white shadow-glow" aria-label={`Account menu for ${session.user.name}`} aria-expanded={open} aria-haspopup="menu">
        {session.user.initials}
      </button>
      <AnimatePresence>
        {open && (
          <motion.div role="menu" initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} className="surface absolute right-0 top-12 z-50 w-64 overflow-hidden rounded-2xl bg-[color:var(--surface-strong)] p-2 shadow-layered">
            <div className="flex items-center gap-3 p-3">
              <IconTile icon="shield-check" size="sm" tone="teal" />
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold">{session.user.name}</p>
                <p className="truncate text-xs text-[color:var(--muted)]">{session.user.email}</p>
              </div>
            </div>
            <div className="px-3 pb-2"><Badge tone="brand">{session.roleLabel}</Badge></div>
            <div className="my-1 h-px bg-[color:var(--hairline)]" />
            <Link role="menuitem" href="/settings" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"><UserRound className="h-4 w-4" strokeWidth={1.75} /> Profile</Link>
            <Link role="menuitem" href="/settings" onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"><Settings className="h-4 w-4" strokeWidth={1.75} /> Settings</Link>
            <button role="menuitem" onClick={() => { toast.push({ title: 'Signing you out', description: 'Your consent choices are saved.' }); onSignOut(); }} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-withdrawn-ink hover:bg-withdrawn/10 dark:text-rose-300"><LogOut className="h-4 w-4" strokeWidth={1.75} /> Sign out</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export { LogoMark };
