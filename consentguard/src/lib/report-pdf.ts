import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';

export interface ReportData {
  generatedAt: Date;
  policyVersion: number;
  users: number;
  consentRate: number;
  withdrawalsThisWeek: number;
  chainValid: boolean;
  chainChecked: number;
  purposes: { name: string; granted: number; withdrawn: number; pending: number; rate: number }[];
  funnel: { label: string; value: number; rate: number }[];
}

/** Compliance report PDF for the Insights page: KPIs, per-purpose table, funnel and audit status. */
export async function renderComplianceReport(d: ReportData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595, 842]);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const indigo = rgb(0.31, 0.27, 0.9);
  const teal = rgb(0.08, 0.72, 0.65);
  const ink = rgb(0.09, 0.1, 0.16);
  const muted = rgb(0.42, 0.45, 0.52);

  page.drawRectangle({ x: 0, y: 762, width: 595, height: 80, color: indigo });
  page.drawRectangle({ x: 0, y: 756, width: 595, height: 6, color: teal });
  page.drawText('Compliance Report', { x: 40, y: 800, size: 22, font: bold, color: rgb(1, 1, 1) });
  page.drawText(`DPDP Act 2023 · Generated ${d.generatedAt.toISOString().slice(0, 16).replace('T', ' ')} UTC`, { x: 40, y: 776, size: 10, font, color: rgb(0.85, 0.87, 1) });

  const kpis: [string, string][] = [
    ['Active principals', String(d.users)],
    ['Consent rate', `${d.consentRate}%`],
    ['Withdrawals (7d)', String(d.withdrawalsThisWeek)],
    ['Policy version', `v${d.policyVersion}`],
  ];
  kpis.forEach(([label, value], i) => {
    const x = 40 + i * 134;
    page.drawRectangle({ x, y: 660, width: 122, height: 74, color: rgb(0.96, 0.97, 1), borderColor: rgb(0.85, 0.87, 0.95), borderWidth: 1 });
    page.drawText(label.toUpperCase(), { x: x + 10, y: 712, size: 7, font: bold, color: muted });
    page.drawText(value, { x: x + 10, y: 682, size: 18, font: bold, color: ink });
  });

  let y = 620;
  page.drawText('Consent by purpose', { x: 40, y, size: 13, font: bold, color: ink });
  y -= 22;
  const cols = [40, 250, 330, 410, 490];
  ['Purpose', 'Granted', 'Withdrawn', 'Pending', 'Rate'].forEach((h, i) => page.drawText(h, { x: cols[i], y, size: 9, font: bold, color: muted }));
  y -= 16;
  for (const p of d.purposes) {
    page.drawText(p.name.slice(0, 36), { x: cols[0], y, size: 10, font, color: ink });
    [p.granted, p.withdrawn, p.pending].forEach((v, i) => page.drawText(String(v), { x: cols[i + 1], y, size: 10, font, color: ink }));
    page.drawText(`${p.rate}%`, { x: cols[4], y, size: 10, font, color: ink });
    y -= 18;
  }

  y -= 20;
  page.drawText('Opt-in funnel', { x: 40, y, size: 13, font: bold, color: ink });
  y -= 22;
  for (const s of d.funnel) {
    page.drawText(s.label, { x: 40, y, size: 10, font, color: ink });
    page.drawText(`${s.value}  (${s.rate}%)`, { x: 330, y, size: 10, font: bold, color: ink });
    y -= 18;
  }

  y -= 20;
  page.drawText('Audit trail integrity', { x: 40, y, size: 13, font: bold, color: ink });
  y -= 20;
  page.drawText(
    d.chainValid
      ? `Hash chain VALID across ${d.chainChecked} entries. No tampering detected.`
      : `Hash chain BROKEN. Investigate before relying on this report.`,
    { x: 40, y, size: 10, font, color: d.chainValid ? teal : rgb(0.8, 0.1, 0.2) },
  );

  page.drawText('This report is generated from the append-only audit trail. Figures are computed at the time shown above.', { x: 40, y: 60, size: 8, font, color: muted });
  page.drawText('Grievance Officer: grievance@consentguard.in', { x: 40, y: 46, size: 8, font, color: muted });
  return pdf.save();
}
