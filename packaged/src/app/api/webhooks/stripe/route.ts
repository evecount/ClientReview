import { rememberEvent } from "@/lib/db";
import { fulfillPaidSession, revokeByPaymentIntent, revokeRefundedOrder } from "@/lib/fulfill";
import { getStripeGateway } from "@/lib/stripe";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secret) {
    return Response.json({ error: "Webhook secret is not configured." }, { status: 503 });
  }
  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return Response.json({ error: "Missing Stripe signature." }, { status: 400 });
  }

  const payload = await request.text();
  let event;
  try {
    event = getStripeGateway().constructEvent(payload, signature, secret);
  } catch {
    return Response.json({ error: "Invalid Stripe signature." }, { status: 400 });
  }

  try {
    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      const sessionId = (event.data.object as { id?: string }).id;
      if (!sessionId) return Response.json({ error: "Missing session id." }, { status: 400 });
      const session = await getStripeGateway().retrieveCheckoutSession(sessionId);
      if (session.payment_status === "paid") {
        await fulfillPaidSession(session);
      }
    }

    if (event.type === "charge.refunded") {
      const charge = event.data.object as {
        payment_intent?: string | { id: string } | null;
        metadata?: { orderId?: string };
      };
      const paymentIntent =
        typeof charge.payment_intent === "string"
          ? charge.payment_intent
          : charge.payment_intent?.id;
      if (charge.metadata?.orderId) await revokeRefundedOrder(charge.metadata.orderId);
      else if (paymentIntent) await revokeByPaymentIntent(paymentIntent);
    }

    await rememberEvent(event.id);
    return Response.json({ received: true });
  } catch {
    return Response.json({ error: "Webhook processing failed." }, { status: 500 });
  }
}
