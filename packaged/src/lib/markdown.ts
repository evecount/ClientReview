import type { ActionReport } from "./report";
import { PRODUCT_NAME, REFUND_COPY } from "./config";

export function renderMarkdown(report: ActionReport, meta: { orderId: string; generatedAt: string }): string {
  const lines: string[] = [
    `# ${report.title}`,
    "",
    `${PRODUCT_NAME} Action Report`,
    `Order ${meta.orderId} · ${meta.generatedAt}`,
    "",
    "## Overview",
    "",
    report.overview,
    "",
    "## Themes",
    "",
  ];

  for (const theme of report.themes) {
    lines.push(`### ${theme.name} · ${theme.severity}`);
    lines.push("");
    lines.push(theme.summary);
    if (theme.evidence.length) {
      lines.push("");
      for (const item of theme.evidence) lines.push(`- ${item}`);
    }
    lines.push("");
  }

  lines.push("## Action checklist");
  lines.push("");
  for (const action of report.actions) {
    lines.push(`- [ ] **${action.priority}** — ${action.item}`);
    lines.push(`  - Owner: ${action.ownerRole}`);
    lines.push(`  - Why: ${action.rationale}`);
  }

  lines.push("");
  lines.push("## Draft client replies");
  lines.push("");
  for (const reply of report.draftReplies) {
    lines.push(`### ${reply.subject}`);
    lines.push("");
    lines.push(`Addresses: ${reply.addressesTheme}`);
    lines.push("");
    lines.push(reply.body);
    lines.push("");
  }

  lines.push("---");
  lines.push("");
  lines.push(REFUND_COPY);
  lines.push("");
  return lines.join("\n");
}
