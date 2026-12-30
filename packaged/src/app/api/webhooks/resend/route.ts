import { verifyResendSignature } from "@/lib/email";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const payload = await request.text();
  const ok = verifyResendSignature({
    payload,
    id: request.headers.get("svix-id"),
    timestamp: request.headers.get("svix-timestamp"),
    signature: request.headers.get("svix-signature"),
  });
  if (!ok) {
    return Response.json({ error: "Invalid Resend signature." }, { status: 400 });
  }
  return Response.json({ received: true });
}
