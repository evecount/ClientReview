import { createHmac, timingSafeEqual } from "node:crypto";

export async function sendDeliveryEmail(input: {
  to: string;
  orderId: string;
  downloadUrl: string;
}): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return;
  const from = process.env.RESEND_FROM_EMAIL?.trim() || "ClientReview <reports@evecount.com>";
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      authorization: `Bearer ${apiKey}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      from,
      to: [input.to],
      subject: "Your ClientReview action report is ready",
      text: `Your ClientReview action report for order ${input.orderId} is ready.\n\nOpen this page to download the PDF and Markdown files:\n${input.downloadUrl}\n`,
    }),
  });
  if (!response.ok) {
    console.error("resend_delivery_failed", response.status);
  }
}

export function verifyResendSignature(input: {
  payload: string;
  id: string | null;
  timestamp: string | null;
  signature: string | null;
}): boolean {
  const secret = process.env.RESEND_WEBHOOK_SECRET?.trim();
  if (!secret) return false;
  if (!input.id || !input.timestamp || !input.signature) return false;
  const ageMs = Math.abs(Date.now() - Number(input.timestamp) * 1000);
  if (!Number.isFinite(ageMs) || ageMs > 5 * 60_000) return false;
  const signed = `${input.id}.${input.timestamp}.${input.payload}`;
  const expected = createHmac("sha256", secret.startsWith("whsec_") ? Buffer.from(secret.slice(6), "base64") : secret)
    .update(signed)
    .digest("base64");
  const candidates = input.signature.split(" ").map((part) => part.replace(/^v1,/, ""));
  return candidates.some((candidate) => {
    const a = Buffer.from(candidate);
    const b = Buffer.from(expected);
    return a.length === b.length && timingSafeEqual(a, b);
  });
}
