import { prisma } from '@/lib/db';
import { ApiError, handle } from '@/lib/http';
import { requireUser } from '@/lib/auth';
import { can } from '@/lib/constants';
import { renderReceiptPdf } from '@/lib/receipt-pdf';

/** Downloads the receipt as a PDF with an embedded verification QR code. */
export const GET = handle(async (req, ctx: { params: { id: string } }) => {
  const p = await requireUser(req);
  const r = await prisma.receipt.findUnique({ where: { id: ctx.params.id }, include: { user: true } });
  if (!r) throw new ApiError(404, 'NOT_FOUND', 'Receipt not found.');
  if (r.userId !== p.id && !can(p.role, 'receipts:read-all')) throw new ApiError(403, 'FORBIDDEN', 'Not allowed.');
  const purpose = await prisma.purpose.findUnique({ where: { id: r.purposeId } });
  const bytes = await renderReceiptPdf({
    id: r.id,
    subjectName: r.user.name,
    subjectEmail: r.user.email,
    purposeName: purpose?.name ?? 'Purpose',
    action: r.action,
    policyVersion: r.policyVersion,
    createdAt: r.createdAt,
    hash: r.hash,
    auditSeq: r.auditSeq,
  });
  return new Response(Buffer.from(bytes), {
    headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="${r.id}.pdf"` },
  });
});
