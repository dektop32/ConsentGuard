'use client';

import { Save } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Button, Card, Field, IconTile, PageHeader, Segmented, Switch, Badge } from '@/components/ui';
import { call, errorText } from '@/lib/client/api';
import { useAuth } from '@/lib/client/auth';
import { useTheme, type ThemeChoice } from '@/lib/client/theme';
import { useToast } from '@/lib/client/toast';
import { fmtDate } from '@/lib/client/format';

const LANGS = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'हिन्दी' },
  { value: 'kn', label: 'ಕನ್ನಡ' },
] as const;

/** Profile, appearance, notification preferences and language. */
export default function SettingsPage() {
  const { session, refresh, setUser } = useAuth();
  const { choice, setChoice } = useTheme();
  const toast = useToast();
  const u = session?.user;
  const [form, setForm] = useState({ name: '', city: '', phone: '', language: 'en' as 'en' | 'hi' | 'kn', notifyEmail: true, notifyInApp: true });
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!u) return;
    setForm({ name: u.name, city: u.city, phone: u.phone, language: u.language, notifyEmail: u.notifyEmail, notifyInApp: u.notifyInApp });
  }, [u?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async (e: FormEvent) => {
    e.preventDefault();
    setErrors({});
    if (form.name.trim().length < 2) return setErrors({ name: 'Name is too short.' });
    if (form.phone && !/^(\+91[\s-]?)?[6-9]\d{9}$/.test(form.phone)) return setErrors({ phone: 'Enter a valid Indian mobile number.' });
    setSaving(true);
    try {
      const updated = await call<Partial<typeof form>>('/me', { method: 'PATCH', body: form });
      setUser(updated);
      await refresh();
      toast.push({ title: 'Settings saved', description: 'Your preferences are up to date.' });
    } catch (err) {
      toast.push({ tone: 'error', title: 'Could not save', description: errorText(err) });
    } finally {
      setSaving(false);
    }
  };

  const setTheme = (c: ThemeChoice) => {
    setChoice(c);
    void call('/me', { method: 'PATCH', body: { theme: c } }).catch(() => undefined);
  };

  if (!u) return null;
  return (
    <div>
      <PageHeader title="Settings" description="Your profile, look and feel, and how we reach you." crumbs={[{ label: 'Account' }, { label: 'Settings' }]} />
      <div className="grid gap-4 xl:grid-cols-3">
        <Card className="xl:col-span-2">
          <form onSubmit={save} className="space-y-5" noValidate>
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-gradient text-xl font-bold text-white shadow-glow">{u.initials}</div>
              <div>
                <p className="font-heading text-lg font-bold">{u.name}</p>
                <p className="text-sm text-[color:var(--muted)]">{u.email}</p>
                <div className="mt-1 flex flex-wrap gap-2"><Badge tone="brand">{session?.roleLabel}</Badge><Badge tone="neutral">Joined {fmtDate(u.createdAt)}</Badge></div>
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Full name" error={errors.name}>
                <input className="input-base" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </Field>
              <Field label="City">
                <input className="input-base" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
              </Field>
              {u.role === 'USER' && (
                <Field label="Mobile (optional)" error={errors.phone} hint="Used for OTP and WhatsApp consent updates">
                  <input className="input-base" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="+91 98xxxxxx10" />
                </Field>
              )}
              <Field label="Language">
                <Segmented value={form.language} onChange={(v) => setForm({ ...form, language: v })} label="Language" options={LANGS.map((l) => ({ value: l.value, label: l.label }))} />
              </Field>
            </div>
            <div className="flex justify-end">
              <Button type="submit" variant="brand" loading={saving} icon={<Save className="h-4 w-4" strokeWidth={1.75} />}>Save changes</Button>
            </div>
          </form>
        </Card>

        <div className="space-y-4">
          <Card>
            <h2 className="mb-3 font-heading text-lg font-bold">Appearance</h2>
            <Segmented value={choice} onChange={setTheme} label="Theme" options={[{ value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }, { value: 'system', label: 'System' }]} />
            <p className="mt-3 text-xs text-[color:var(--muted)]">System follows your device setting and updates automatically.</p>
          </Card>
          <Card>
            <h2 className="mb-4 font-heading text-lg font-bold">Notifications</h2>
            <div className="space-y-4">
              {[
                { key: 'notifyInApp', label: 'In-app alerts', body: 'Consent receipts, policy changes and reminders' },
                { key: 'notifyEmail', label: 'Email updates', body: 'Important notices sent to your inbox' },
              ].map((n) => (
                <div key={n.key} className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-semibold">{n.label}</p>
                    <p className="text-xs text-[color:var(--muted)]">{n.body}</p>
                  </div>
                  <Switch
                    checked={form[n.key as 'notifyInApp' | 'notifyEmail']}
                    label={n.label}
                    onChange={async (v) => {
                      setForm((f) => ({ ...f, [n.key]: v }));
                      await call('/me', { method: 'PATCH', body: { [n.key]: v } }).catch(() => undefined);
                    }}
                  />
                </div>
              ))}
            </div>
          </Card>
          <Card className="flex items-start gap-3">
            <IconTile icon="lock" tone="teal" size="sm" />
            <p className="text-sm text-[color:var(--muted)]">Your password and sessions are managed by your administrator in this demo. Access tokens expire after 15 minutes.</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
