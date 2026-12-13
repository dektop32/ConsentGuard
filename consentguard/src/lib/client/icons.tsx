'use client';

import {
  Activity, Bell, Briefcase, CheckCircle2, ClipboardList, Code2, FileText, Fingerprint, Gauge, KeyRound, Link2,
  Lock, LogOut, Megaphone, QrCode, Scroll, ScrollText, Settings, ShieldCheck, Sparkles, Users, Webhook, Bookmark, Trash2, Download,
  type LucideIcon,
} from 'lucide-react';

/** Maps the icon names stored on purposes (and used in navigation) to Lucide components. */
export const ICONS: Record<string, LucideIcon> = {
  'shield-check': ShieldCheck,
  bell: Bell,
  sparkles: Sparkles,
  activity: Activity,
  'link-2': Link2,
  fingerprint: Fingerprint,
  'scroll-text': ScrollText,
  scroll: Scroll,
  'key-round': KeyRound,
  download: Download,
  'trash-2': Trash2,
  'qr-code': QrCode,
  lock: Lock,
  gauge: Gauge,
  users: Users,
  briefcase: Briefcase,
  bookmark: Bookmark,
  'file-text': FileText,
  'clipboard-list': ClipboardList,
  code: Code2,
  webhook: Webhook,
  settings: Settings,
  logout: LogOut,
  check: CheckCircle2,
};

export function iconFor(name: string): LucideIcon {
  return ICONS[name] ?? ShieldCheck;
}
