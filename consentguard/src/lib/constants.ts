// Shared constants: roles, statuses and the RBAC permission matrix.
// Keeping these in one place means the API, the UI navigation and the tests
// all agree on what each role may do.

export const ROLES = ['ADMIN', 'OFFICER', 'AUDITOR', 'USER'] as const;
export type Role = (typeof ROLES)[number];

/** API-key principals (other services). They can only call the consent check API. */
export const SERVICE_ROLE = 'SERVICE' as const;

export const CONSENT_STATUSES = ['GRANTED', 'WITHDRAWN', 'PENDING'] as const;
export type ConsentStatus = (typeof CONSENT_STATUSES)[number];

export const LANGUAGES = ['en', 'hi', 'kn'] as const;
export type Language = (typeof LANGUAGES)[number];

export const TONES = ['indigo', 'teal', 'amber', 'rose', 'violet'] as const;

/**
 * Permission matrix. Each key is a capability; the value lists roles allowed.
 * Route handlers call `can(role, capability)` so RBAC is declared once.
 */
export const PERMISSIONS = {
  'users:read': ['ADMIN', 'OFFICER'],
  'users:write': ['ADMIN', 'OFFICER'],
  'users:erase': ['ADMIN'],
  'purposes:read': ['ADMIN', 'OFFICER', 'AUDITOR'],
  'purposes:write': ['ADMIN', 'OFFICER'],
  'policies:read': ['ADMIN', 'OFFICER', 'AUDITOR'],
  'policies:write': ['ADMIN', 'OFFICER'],
  'audit:read': ['ADMIN', 'AUDITOR'],
  'audit:verify': ['ADMIN', 'AUDITOR'],
  'analytics:read': ['ADMIN', 'OFFICER'],
  'receipts:read-all': ['ADMIN', 'OFFICER', 'AUDITOR'],
  'developer:manage': ['ADMIN'],
  'webhooks:manage': ['ADMIN'],
  'consent:self': ['ADMIN', 'OFFICER', 'AUDITOR', 'USER'],
  'consent:check': ['ADMIN', 'OFFICER', 'AUDITOR', 'USER', SERVICE_ROLE],
} as const satisfies Record<string, readonly string[]>;

export type Capability = keyof typeof PERMISSIONS;

export function can(role: string | undefined | null, capability: Capability): boolean {
  if (!role) return false;
  return (PERMISSIONS[capability] as readonly string[]).includes(role);
}

export const ROLE_LABELS: Record<string, string> = {
  ADMIN: 'Admin / Compliance Officer',
  OFFICER: 'Compliance Officer',
  AUDITOR: 'Auditor',
  USER: 'Data Principal',
  SERVICE: 'Service',
};

/** Webhook event names that the platform emits. */
export const WEBHOOK_EVENTS = [
  'consent.granted',
  'consent.withdrawn',
  'policy.published',
  'user.erased',
  'consent.expiring',
] as const;

export const DEMO_PASSWORD = 'Demo@1234';

export const DEMO_ACCOUNTS = [
  { role: 'ADMIN', email: 'admin@consentguard.in', name: 'Ananya Iyer' },
  { role: 'OFFICER', email: 'officer@consentguard.in', name: 'Rohan Mehta' },
  { role: 'AUDITOR', email: 'auditor@consentguard.in', name: 'Kavya Rao' },
  { role: 'USER', email: 'user@consentguard.in', name: 'Arjun Sharma' },
] as const;
