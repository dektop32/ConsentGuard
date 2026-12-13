import type { User } from '@prisma/client';

/** Public projection of a user. Never includes password hashes or lockout internals. */
export function toUserDto(u: Pick<User, 'id' | 'email' | 'name' | 'role' | 'status' | 'city' | 'phone' | 'language' | 'theme' | 'notifyEmail' | 'notifyInApp' | 'createdAt' | 'lastLoginAt' | 'erasedAt'>) {
  return {
    id: u.id,
    email: u.email,
    name: u.name,
    role: u.role,
    status: u.status,
    city: u.city,
    phone: u.phone,
    language: u.language,
    theme: u.theme,
    notifyEmail: u.notifyEmail,
    notifyInApp: u.notifyInApp,
    createdAt: u.createdAt,
    lastLoginAt: u.lastLoginAt,
    erasedAt: u.erasedAt,
    initials: initials(u.name),
  };
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}
