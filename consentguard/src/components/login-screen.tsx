'use client';

import { motion, useReducedMotion } from 'framer-motion';
import { Eye, EyeOff, Fingerprint, Lock, ScrollText, ShieldCheck, Sparkles, ArrowRight } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { LogoMark } from './logo';
import { Button, Field, IconTile, Segmented, cx } from './ui';
import { call, errorText, ClientError } from '@/lib/client/api';
import { homeFor, useAuth } from '@/lib/client/auth';
import { useToast } from '@/lib/client/toast';

const ROLE_OPTIONS = [
  { value: 'ADMIN', label: 'Admin' },
  { value: 'OFFICER', label: 'Officer' },
  { value: 'AUDITOR', label: 'Auditor' },
  { value: 'USER', label: 'User' },
] as const;

const DEMO = [
  { role: 'ADMIN', label: 'Admin / Compliance Officer', email: 'admin@consentguard.in', blurb: 'Purposes, policies, analytics, integrity', tone: 'indigo', icon: 'shield-check' },
  { role: 'OFFICER', label: 'Compliance Officer', email: 'officer@consentguard.in', blurb: 'Users, policies, insights', tone: 'teal', icon: 'scroll-text' },
  { role: 'AUDITOR', label: 'Auditor', email: 'auditor@consentguard.in', blurb: 'Read-only audit trail', tone: 'amber', icon: 'fingerprint' },
  { role: 'USER', label: 'Data principal', email: 'user@consentguard.in', blurb: 'Consent centre, receipts, rights', tone: 'violet', icon: 'sparkles' },
] as const;

const PASSWORD_DEMO = 'Demo@1234';

/** Split-screen landing and role-based sign-in with one-click demo accounts. */
export function LoginScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const { refresh } = useAuth();
  const toast = useToast();
  const reduce = useReducedMotion();
  const [role, setRole] = useState<(typeof ROLE_OPTIONS)[number]['value']>('ADMIN');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const signIn = async (who: string, pwd: string, r: string) => {
    setBusy(who);
    setError(null);
    try {
      const res = await call<{ user: { role: string } }>('/auth/login', { method: 'POST', body: { email: who, password: pwd, role: r } });
      await refresh();
      toast.push({ title: `Welcome back, ${res.user.role === 'USER' ? 'Arjun' : 'team'}`, description: 'Signed in securely.' });
      const next = params.get('next');
      router.replace(next && next.startsWith('/') ? next : homeFor(res.user.role));
    } catch (err) {
      const msg = err instanceof ClientError && err.status === 423 ? err.message : errorText(err, 'Could not sign you in.');
      setError(msg);
      setBusy(null);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!email || !password) {
      setError('Enter your email and password.');
      return;
    }
    void signIn(email.trim().toLowerCase(), password, role);
  };

  const feature = [
    { icon: 'shield-check', tone: 'indigo', title: 'Consent you can prove', body: 'Every grant and withdrawal gets a receipt with a QR code and a SHA-256 hash.' },
    { icon: 'fingerprint', tone: 'teal', title: 'Tamper-evident audit trail', body: 'An append-only hash chain. Verify it any time and see the first broken entry.' },
    { icon: 'scroll-text', tone: 'amber', title: 'Policy changes, handled', body: 'Publish a new notice with forced re-consent, and users see a clear banner.' },
  ];

  return (
    <div className="grid min-h-dvh lg:grid-cols-[1.1fr_0.9fr]">
      {/* Hero */}
      <section className="relative flex flex-col justify-between overflow-hidden p-8 sm:p-12 lg:p-16">
        <div className="flex items-center gap-3">
          <LogoMark size={40} animate />
          <span className="font-heading text-xl font-extrabold tracking-tight">Consent<span className="text-gradient">Guard</span></span>
        </div>
        <motion.div initial={reduce ? false : { opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6 }} className="my-10 max-w-xl lg:my-0">
          <span className="mb-5 inline-flex items-center gap-2 rounded-full border border-[color:var(--hairline)] bg-[color:var(--surface)] px-3 py-1 text-xs font-semibold text-[color:var(--muted)] backdrop-blur">
            <ShieldCheck className="h-3.5 w-3.5 text-teal-500" strokeWidth={1.75} aria-hidden /> Built for India&apos;s DPDP Act, 2023
          </span>
          <h1 className="font-heading text-4xl font-extrabold leading-[1.05] tracking-tight sm:text-5xl lg:text-6xl">
            Consent you can <span className="text-gradient">prove.</span>
          </h1>
          <p className="mt-5 max-w-lg text-base text-[color:var(--muted)] sm:text-lg">
            Manage purposes, publish notices, honour withdrawals and show regulators a verifiable trail, in one calm workspace.
          </p>
          <ul className="mt-8 grid gap-3">
            {feature.map((f, i) => (
              <motion.li
                key={f.title}
                initial={reduce ? false : { opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.25 + i * 0.1, duration: 0.45 }}
                className="surface flex items-start gap-4 p-4"
              >
                <IconTile icon={f.icon} tone={f.tone} />
                <div>
                  <p className="font-semibold">{f.title}</p>
                  <p className="text-sm text-[color:var(--muted)]">{f.body}</p>
                </div>
              </motion.li>
            ))}
          </ul>
        </motion.div>
        <p className="text-xs text-[color:var(--muted)]">Demo data only. Built with privacy by design: no third-party trackers.</p>
      </section>

      {/* Sign-in */}
      <section className="flex items-center justify-center p-6 sm:p-10">
        <motion.div initial={reduce ? false : { opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.45 }} className="surface w-full max-w-md p-6 sm:p-8">
          <div className="mb-6">
            <h2 className="font-heading text-2xl font-bold">Sign in</h2>
            <p className="text-sm text-[color:var(--muted)]">Choose your role, then sign in. Each role sees only what it needs.</p>
          </div>

          <div className="mb-5">
            <Segmented value={role} onChange={setRole} options={ROLE_OPTIONS.map((r) => ({ value: r.value, label: r.label }))} label="Sign in as" />
          </div>

          <form onSubmit={submit} className="space-y-4" noValidate>
            <Field label="Work email">
              <input className="input-base" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.in" required />
            </Field>
            <Field label="Password">
              <div className="relative">
                <input className="input-base pr-11" type={show ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required />
                <button type="button" onClick={() => setShow((s) => !s)} className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-[color:var(--muted)] hover:bg-black/5 dark:hover:bg-white/10" aria-label={show ? 'Hide password' : 'Show password'}>
                  {show ? <EyeOff className="h-4 w-4" strokeWidth={1.75} /> : <Eye className="h-4 w-4" strokeWidth={1.75} />}
                </button>
              </div>
            </Field>
            {error && (
              <div role="alert" className="flex items-start gap-2 rounded-xl border border-withdrawn/30 bg-withdrawn-soft p-3 text-sm font-medium text-withdrawn-ink dark:text-rose-300">
                <Lock className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={1.75} /> {error}
              </div>
            )}
            <Button type="submit" variant="brand" size="lg" className="w-full" loading={busy !== null && busy === email.trim().toLowerCase()} icon={<ArrowRight className="h-4 w-4" strokeWidth={1.75} />}>
              Sign in
            </Button>
          </form>

          <div className="my-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-[color:var(--muted)]">
            <span className="h-px flex-1 bg-[color:var(--hairline)]" /> One-click demo accounts <span className="h-px flex-1 bg-[color:var(--hairline)]" />
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2">
            {DEMO.map((d) => (
              <button
                key={d.role}
                type="button"
                disabled={!!busy}
                onClick={() => {
                  setRole(d.role);
                  void signIn(d.email, PASSWORD_DEMO, d.role);
                }}
                className={cx('lift group flex items-start gap-3 rounded-2xl border border-[color:var(--hairline)] bg-[color:var(--surface)] p-3 text-left disabled:opacity-60')}
              >
                <IconTile icon={d.icon} tone={d.tone} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold">{d.label}</span>
                  <span className="block truncate text-xs text-[color:var(--muted)]">{busy === d.email ? 'Signing in…' : d.blurb}</span>
                </span>
              </button>
            ))}
          </div>
          <p className="mt-4 text-center text-xs text-[color:var(--muted)]">Demo password for every demo account: <code className="font-mono">{PASSWORD_DEMO}</code></p>
        </motion.div>
      </section>
      <span className="sr-only"><Fingerprint /><Sparkles /><ScrollText /></span>
    </div>
  );
}
