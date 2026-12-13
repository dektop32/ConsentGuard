'use client';

import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, Search, Users, Bookmark } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { call } from '@/lib/client/api';
import { NAV_BY_ROLE, useAuth } from '@/lib/client/auth';
import { iconFor } from '@/lib/client/icons';

interface Hit { key: string; label: string; hint?: string; href: string; group: string; icon: string }

/** Ctrl/⌘+K palette: jump to pages, users and purposes. Arrow keys and Enter work. */
export function CommandPalette({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { session } = useAuth();
  const router = useRouter();
  const [q, setQ] = useState('');
  const [remote, setRemote] = useState<Hit[]>([]);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const role = session?.user.role ?? 'USER';

  const pages: Hit[] = useMemo(
    () => (NAV_BY_ROLE[role] ?? []).map((n) => ({ key: `p-${n.href}`, label: n.label, href: n.href, group: 'Pages', icon: n.icon })),
    [role],
  );

  useEffect(() => {
    if (!open) return;
    setQ('');
    setActive(0);
    setTimeout(() => inputRef.current?.focus(), 30);
  }, [open]);

  useEffect(() => {
    if (q.trim().length < 2) {
      setRemote([]);
      return;
    }
    const t = setTimeout(() => {
      call<{ purposes: { id: string; name: string; code: string }[]; users: { id: string; name: string; email: string; city: string }[] }>(`/search?q=${encodeURIComponent(q.trim())}`)
        .then((r) => {
          const hits: Hit[] = [
            ...r.purposes.map((p) => ({ key: `pu-${p.id}`, label: p.name, hint: p.code, href: '/purposes', group: 'Purposes', icon: 'bookmark' })),
            ...r.users.map((u) => ({ key: `u-${u.id}`, label: u.name, hint: `${u.email} · ${u.city}`, href: `/users?open=${u.id}`, group: 'Users', icon: 'users' })),
          ];
          setRemote(hits);
        })
        .catch(() => setRemote([]));
    }, 180);
    return () => clearTimeout(t);
  }, [q]);

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const p = pages.filter((x) => !needle || x.label.toLowerCase().includes(needle));
    return [...p, ...remote];
  }, [pages, remote, q]);

  useEffect(() => setActive(0), [q]);

  const go = (h: Hit) => {
    onClose();
    router.push(h.href);
  };

  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(a + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(a - 1, 0));
    } else if (e.key === 'Enter' && filtered[active]) {
      go(filtered[active]);
    } else if (e.key === 'Escape') {
      onClose();
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[95] flex items-start justify-center px-4 pt-[12vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={onClose} aria-hidden />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            initial={{ opacity: 0, y: -12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ type: 'spring', stiffness: 420, damping: 34 }}
            className="surface relative w-full max-w-xl overflow-hidden rounded-3xl bg-[color:var(--surface-strong)]"
          >
            <div className="flex items-center gap-3 border-b border-[color:var(--hairline)] px-4">
              <Search className="h-5 w-5 text-[color:var(--muted)]" strokeWidth={1.75} aria-hidden />
              <input
                ref={inputRef}
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={onKey}
                placeholder="Jump to a page, user or purpose…"
                aria-label="Search pages, users and purposes"
                aria-activedescendant={filtered[active] ? `cmd-${filtered[active].key}` : undefined}
                className="h-14 w-full bg-transparent text-base outline-none placeholder:text-[color:var(--muted)]"
              />
              <kbd className="hidden rounded-md border border-[color:var(--hairline)] px-1.5 py-0.5 font-mono text-[11px] text-[color:var(--muted)] sm:block">Esc</kbd>
            </div>
            <ul role="listbox" className="scroll-thin max-h-[50vh] overflow-y-auto p-2">
              {filtered.length === 0 && <li className="p-6 text-center text-sm text-[color:var(--muted)]">No matches. Try a page name or a person&apos;s name.</li>}
              {filtered.map((h, i) => {
                const Icon = h.group === 'Users' ? Users : h.group === 'Purposes' ? Bookmark : iconFor(h.icon);
                return (
                  <li
                    key={h.key}
                    id={`cmd-${h.key}`}
                    role="option"
                    aria-selected={i === active}
                    onMouseEnter={() => setActive(i)}
                    onClick={() => go(h)}
                    className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 ${i === active ? 'bg-brand-500/12' : ''}`}
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-500/10 text-brand-600 dark:text-brand-300">
                      <Icon className="h-4 w-4" strokeWidth={1.75} aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-semibold">{h.label}</div>
                      <div className="truncate text-xs text-[color:var(--muted)]">{h.hint ?? h.group}</div>
                    </div>
                    {i === active && <ArrowRight className="h-4 w-4 text-brand-500" strokeWidth={1.75} aria-hidden />}
                  </li>
                );
              })}
            </ul>
            <div className="flex items-center justify-between border-t border-[color:var(--hairline)] px-4 py-2.5 text-[11px] text-[color:var(--muted)]">
              <span>↑↓ to move · Enter to open</span>
              <span className="font-mono">Ctrl K</span>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
