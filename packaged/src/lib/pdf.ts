import PDFDocument from "pdfkit";
import type { ActionReport } from "./report";
import { PRODUCT_NAME, REFUND_COPY } from "./config";

function collect(doc: PDFKit.PDFDocument): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    doc.on("data", (chunk) => chunks.push(chunk as Buffer));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
}

export async function renderPdf(
  report: ActionReport,
  meta: { orderId: string; generatedAt: string },
): Promise<Buffer> {
  const doc = new PDFDocument({ size: "LETTER", margin: 54 });
  const done = collect(doc);

  doc.fillColor("#455CA1").font("Times-Bold").fontSize(11).text(PRODUCT_NAME.toUpperCase());
  doc.moveDown(0.3);
  doc.fillColor("#1c2744").font("Times-Bold").fontSize(22).text(report.title, { width: 500 });
  doc.moveDown(0.3);
  doc.fillColor("#5b6785").font("Times-Roman").fontSize(10).text(`Action Report · ${meta.orderId} · ${meta.generatedAt}`);
  doc.moveDown(1);

  section(doc, "Overview");
  body(doc, report.overview);

  section(doc, "Themes");
  for (const theme of report.themes) {
    doc.fillColor("#455CA1").font("Times-Bold").fontSize(13).text(`${theme.name}  ·  ${theme.severity}`);
    doc.moveDown(0.2);
    body(doc, theme.summary);
    for (const item of theme.evidence) {
      doc.fillColor("#1c2744").font("Times-Roman").fontSize(11).text(`•  ${item}`, { indent: 12 });
    }
    doc.moveDown(0.6);
  }

  section(doc, "Action checklist");
  for (const action of report.actions) {
    doc.fillColor("#1c2744").font("Times-Bold").fontSize(11).text(`[ ]  ${action.priority}  —  ${action.item}`);
    doc.fillColor("#5b6785").font("Times-Roman").fontSize(10).text(`Owner: ${action.ownerRole}`);
    doc.fillColor("#1c2744").font("Times-Roman").fontSize(11).text(action.rationale);
    doc.moveDown(0.5);
  }

  section(doc, "Draft client replies");
  for (const reply of report.draftReplies) {
    doc.fillColor("#455CA1").font("Times-Bold").fontSize(12).text(reply.subject);
    doc.fillColor("#5b6785").font("Times-Italic").fontSize(10).text(`Addresses: ${reply.addressesTheme}`);
    doc.moveDown(0.2);
    body(doc, reply.body);
  }

  doc.moveDown(1);
  doc.fillColor("#5b6785").font("Times-Roman").fontSize(9).text(REFUND_COPY, { width: 500 });
  doc.end();
  return done;
}

function section(doc: PDFKit.PDFDocument, title: string) {
  doc.moveDown(0.4);
  doc.fillColor("#455CA1").font("Times-Bold").fontSize(15).text(title);
  doc.moveDown(0.4);
}

function body(doc: PDFKit.PDFDocument, text: string) {
  doc.fillColor("#1c2744").font("Times-Roman").fontSize(11).text(text, { width: 500, lineGap: 2 });
  doc.moveDown(0.6);
}
