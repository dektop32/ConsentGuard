import { z } from 'zod';
import { LANGUAGES, ROLES, TONES } from './constants';

/** Reusable Zod schemas for route validation. Keep them strict: unknown fields are rejected. */

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address.')
  .max(254);

export const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .max(128)
  .regex(/[A-Za-z]/, 'Include at least one letter.')
  .regex(/[0-9]/, 'Include at least one number.');

export const idSchema = z.string().min(1).max(64);

export const pagingSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  q: z.string().trim().max(120).optional(),
  sort: z.string().max(40).optional(),
  dir: z.enum(['asc', 'desc']).default('asc'),
});

export const roleSchema = z.enum(ROLES);
export const languageSchema = z.enum(LANGUAGES);
export const toneSchema = z.enum(TONES);
export const nameSchema = z.string().trim().min(2, 'Name is too short.').max(80);
export const cityString = z.string().trim().max(60);
export const phoneSchema = z
  .string()
  .trim()
  .regex(/^(\+91[\s-]?)?[6-9]\d{9}$|^$/, 'Enter a valid Indian mobile number.');
