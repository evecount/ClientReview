import { getOrder } from "@/lib/db";
import { downloadTokenSecret, tokensMatch } from "@/lib/tokens";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const orderId = url.searchParams.get("orderId") ?? "";
  const token = url.searchParams.get("token") ?? "";
  const format = url.searchParams.get("format") ?? "pdf";
  if (!/^ord_[a-f0-9]{24}$/.test(orderId) || !token) {
    return Response.json({ error: "Download link is invalid." }, { status: 400 });
  }
  const order = await getOrder(orderId);
  if (!order) return Response.json({ error: "Order not found." }, { status: 404 });
  if (order.status === "refunded") {
    return Response.json({ error: "This order was refunded." }, { status: 410 });
  }
  if (order.status !== "delivered" || !order.downloadTokenHash) {
    return Response.json({ error: "The report is not ready yet." }, { status: 409 });
  }
  const secret = await downloadTokenSecret();
  if (!tokensMatch(token, order.downloadTokenHash, secret)) {
    return Response.json({ error: "Download token is invalid." }, { status: 403 });
  }

  if (format === "md" || format === "markdown") {
    return new Response(order.markdown ?? "", {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": `attachment; filename="clientreview-${order.id}.md"`,
        "cache-control": "private, no-store",
      },
    });
  }

  const pdf = Buffer.from(order.pdfBase64 ?? "", "base64");
  return new Response(pdf, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="clientreview-${order.id}.pdf"`,
      "cache-control": "private, no-store",
    },
  });
}
