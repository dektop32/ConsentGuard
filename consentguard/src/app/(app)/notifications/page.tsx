'use client';

import { Bell, BellOff, CheckCheck, Scale, ShieldAlert, Timer, Info } from 'lucide-react';
import { useState } from 'react';
import { Button, EmptyState, IconTile, PageHeader, Segmented, Skeleton, Card, cx } from '@/components/ui';
import { call, errorText } from '@/lib/client/api';
import { relative } from '@/lib/client/format';
import { usePaged } from '@/lib/client/use-api';
import { useToast } from '@/lib/client/toast';

interface Notif { id: string; kind: string; title: string; body: string; read: boolean; createdAt: string }

const KIND: Record<string, { icon: string; tone: string; Icon: typeof Info }> = {
  consent: { icon: 'shield-check', tone: 'teal', Icon: Bell },
  policy: { icon: 'scroll-text', tone: 'amber', Icon: Scale },
  reminder: { icon: 'bell', tone: 'indigo', Icon: Timer },
  security: { icon: 'lock', tone: 'rose', Icon: ShieldAlert },
  info: { icon: 'sparkles', tone: 'violet', Icon: Info },
};

/** Full notification centre with unread filter and mark-all-read. */
export default function NotificationsPage() {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const { items, setItems, loading, error, reload } = usePaged<Notif>(`/notifications?pageSize=50${filter === 'unread' ? '&unread=true' : ''}`);
  const toast = useToast();

  const toggleRead = async (n: Notif) => {
    const next = !n.read;
    setItems((xs) => xs.map((x) => (x.id === n.id ? { ...x, read: next } : x)));
    try {
      await call(`/notifications/${n.id}`, { method: 'PATCH', body: { read: next } });
    } catch (e) {
      setItems((xs) => xs.map((x) => (x.id === n.id ? { ...x, read: n.read } : x)));
      toast.push({ tone: 'error', title: 'Could not update', description: errorText(e) });
    }
  };

  const markAll = async () => {
    await call('/notifications/read-all', { method: 'POST' });
    toast.push({ title: 'All caught up', description: 'Every notification is marked as read.' });
    reload();
  };

  const unread = items.filter((i) => !i.read).length;

  return (
    <div>
      <PageHeader
        title="Notifications"
        description="Consent confirmations, policy updates, expiry reminders and security notices."
        crumbs={[{ label: 'Workspace' }, { label: 'Notifications' }]}
        actions={
          <>
            <Segmented value={filter} onChange={setFilter} label="Show" options={[{ value: 'all', label: 'All' }, { value: 'unread', label: 'Unread' }]} />
            <Button variant="outline" icon={<CheckCheck className="h-4 w-4" strokeWidth={1.75} />} onClick={markAll}>Mark all read</Button>
          </>
        }
      />
      {loading && items.length === 0 && <div className="space-y-3">{Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}</div>}
      {error && <EmptyState title="Notifications unavailable" body={errorText(error)} variant="shield" />}
      {!loading && !error && items.length === 0 && <EmptyState title={filter === 'unread' ? 'Nothing unread' : 'No notifications yet'} body="When something needs your attention, it lands here." variant="inbox" />}
      <ul className="space-y-3">
        {items.map((n) => {
          const k = KIND[n.kind] ?? KIND.info;
          return (
            <li key={n.id}>
              <Card className={cx('flex items-start gap-4 p-4 transition', !n.read && 'border-brand-400/40')}>
                <IconTile icon={k.icon} tone={k.tone} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold">{n.title}</p>
                    {!n.read && <span className="rounded-full bg-brand-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">New</span>}
                  </div>
                  <p className="mt-1 text-sm text-[color:var(--muted)]">{n.body}</p>
                  <p className="mt-2 text-xs text-[color:var(--muted)]">{relative(n.createdAt)}</p>
                </div>
                <Button size="sm" variant="ghost" onClick={() => toggleRead(n)} aria-label={n.read ? 'Mark as unread' : 'Mark as read'} icon={n.read ? <BellOff className="h-4 w-4" strokeWidth={1.75} /> : <CheckCheck className="h-4 w-4" strokeWidth={1.75} />}>
                  {n.read ? 'Unread' : 'Read'}
                </Button>
              </Card>
            </li>
          );
        })}
      </ul>
      {unread > 0 && <p className="mt-4 text-center text-xs text-[color:var(--muted)]">{unread} unread on this page</p>}
    </div>
  );
}
