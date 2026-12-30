import { getOrder, markPendingPayment } from "@/lib/db";
import { jsonError, readJson } from "@/lib/http";
import { appBaseUrl, assertSameOriginWrite } from "@/lib/origin";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { getStripeGateway } from "@/lib/stripe";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = assertSameOriginWrite(request);
  if (blocked) return blocked;
  if (!rateLimit(clientKey(request, "checkout"), 10, 10 * 60_000)) {
    return Response.json({ error: "Too many checkout attempts. Please wait a few minutes." }, { status: 429 });
  }

  try {
    const body = await readJson(request);
    const orderId = typeof body.orderId === "string" ? body.orderId : "";
    if (!/^ord_[a-f0-9]{24}$/.test(orderId)) {
      return Response.json({ error: "Unknown order." }, { status: 400 });
    }
    const order = await getOrder(orderId);
    if (!order) return Response.json({ error: "Unknown order." }, { status: 404 });
    if (order.status === "refunded") {
      return Response.json({ error: "This order was refunded." }, { status: 410 });
    }
    if (order.status === "delivered" || order.status === "paid" || order.status === "failed" || order.status === "generating") {
      return Response.json({ error: "This order is already paid." }, { status: 409 });
    }

    const base = appBaseUrl(request);
    const idempotencyKey = order.checkoutIdempotencyKey || `checkout_${order.id}`;
    const stripe = getStripeGateway();

    if (order.stripeSessionId) {
      const existing = await stripe.retrieveCheckoutSession(order.stripeSessionId);
      if (existing.url && existing.status === "open") {
        return Response.json({ url: existing.url, sessionId: existing.id });
      }
    }

    const session = await stripe.createCheckoutSession({
      orderId: order.id,
      successUrl: `${base}/success?session_id={CHECKOUT_SESSION_ID}`,
      cancelUrl: `${base}/cancel?orderId=${encodeURIComponent(order.id)}`,
      idempotencyKey,
    });
    if (!session.url) {
      return Response.json({ error: "Stripe did not return a checkout URL." }, { status: 502 });
    }
    await markPendingPayment(order.id, session.id, idempotencyKey);
    return Response.json({ url: session.url, sessionId: session.id });
  } catch (error) {
    if (error instanceof Error && error.message.includes("STRIPE_SECRET_KEY")) {
      return Response.json({ error: "Checkout is not configured yet." }, { status: 503 });
    }
    return jsonError(error);
  }
}
