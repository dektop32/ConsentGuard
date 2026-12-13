import { handle } from '@/lib/http';
import { requireCapability } from '@/lib/auth';
import { overview, byPurpose, funnel } from '@/lib/analytics';
import { renderComplianceReport } from '@/lib/report-pdf';

/** Exportable compliance report (PDF) built from the same numbers shown on the Insights page. */
export const GET = handle(async (req) => {
  await requireCapability(req, 'analytics:read');
  const [ov, purposes, f] = await Promise.all([overview(), byPurpose(), funnel(30)]);
  const bytes = await renderComplianceReport({
    generatedAt: new Date(),
    policyVersion: ov.policyVersion,
    users: ov.users,
    consentRate: ov.consentRate,
    withdrawalsThisWeek: ov.withdrawalsThisWeek,
    chainValid: ov.auditChain.valid,
    chainChecked: ov.auditChain.checked,
    purposes: purposes.map((p) => ({ name: p.name, granted: p.granted, withdrawn: p.withdrawn, pending: p.pending, rate: p.rate })),
    funnel: f.steps.map((s) => ({ label: s.label, value: s.value, rate: s.rate })),
  });
  return new Response(Buffer.from(bytes), {
    headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="compliance-report-${new Date().toISOString().slice(0, 10)}.pdf"` },
  });
});
