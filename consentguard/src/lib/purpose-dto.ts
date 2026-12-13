import type { Purpose } from '@prisma/client';

/** Parses the JSON data-category column safely. */
export function parseCategories(raw: string): string[] {
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.map(String) : [];
  } catch {
    return [];
  }
}

export function toPurposeDto(p: Purpose) {
  return {
    id: p.id,
    code: p.code,
    name: p.name,
    description: p.description,
    whyNeeded: p.whyNeeded,
    dataCategories: parseCategories(p.dataCategories),
    retentionDays: p.retentionDays,
    consentValidityDays: p.consentValidityDays,
    mandatory: p.mandatory,
    active: p.active,
    icon: p.icon,
    tone: p.tone,
    position: p.position,
    updatedAt: p.updatedAt,
  };
}
