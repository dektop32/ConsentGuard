import { prisma } from './db';
import { canonicalJson, computeHash, GENESIS_HASH, verifyChain, type ChainEntry } from './audit-chain';

export interface AppendInput {
  action: string;
  actorId?: string;
  actorRole?: string;
  subjectId?: string;
  purposeId?: string;
  summary: string;
  payload?: Record<string, unknown>;
  createdAt?: Date; // only used by the seeder to back-date history
}

/**
 * Appends one entry to the audit log. Entries are never updated or deleted.
 * The sequence number is unique, so two concurrent writers cannot both claim
 * the same position: the loser gets a unique-constraint error and retries.
 */
export async function appendAudit(input: AppendInput): Promise<{ seq: number; hash: string }> {
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      return await prisma.$transaction(async (tx) => {
        const last = await tx.auditLog.findFirst({ orderBy: { seq: 'desc' }, select: { seq: true, hash: true } });
        const seq = (last?.seq ?? 0) + 1;
        const prevHash = last?.hash ?? GENESIS_HASH;
        const createdAt = input.createdAt ?? new Date();
        const row = {
          seq,
          action: input.action,
          actorId: input.actorId ?? 'system',
          actorRole: input.actorRole ?? 'SYSTEM',
          subjectId: input.subjectId ?? '',
          purposeId: input.purposeId ?? '',
          summary: input.summary,
          payload: canonicalJson(input.payload ?? {}),
          createdAt,
        };
        const hash = computeHash(row, prevHash);
        await tx.auditLog.create({ data: { ...row, prevHash, hash } });
        return { seq, hash };
      });
    } catch (err) {
      const code = (err as { code?: string }).code;
      if (code !== 'P2002' || attempt === 4) throw err; // retry only on sequence collisions
    }
  }
  throw new Error('unreachable');
}

/** Loads the whole chain and returns the first broken entry (or valid=true). */
export async function verifyAuditChain() {
  const rows = await prisma.auditLog.findMany({ orderBy: { seq: 'asc' } });
  const entries: ChainEntry[] = rows.map((r) => ({
    seq: r.seq,
    action: r.action,
    actorId: r.actorId,
    actorRole: r.actorRole,
    subjectId: r.subjectId,
    purposeId: r.purposeId,
    summary: r.summary,
    payload: r.payload,
    createdAt: r.createdAt,
    prevHash: r.prevHash,
    hash: r.hash,
  }));
  return verifyChain(entries);
}
