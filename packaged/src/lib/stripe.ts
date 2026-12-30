import Stripe from "stripe";
import { PRICE_CENTS, PRICE_CURRENCY, stripePriceId } from "./config";
import { randomLetters } from "./tokens";

export type CheckoutSessionLike = {
  id: string;
  url: string | null;
  status: string | null;
  payment_status: string | null;
  amount_total: number | null;
  currency: string | null;
  mode: string | null;
  customer_email?: string | null;
  customer_details?: { email?: string | null } | null;
  metadata?: Record<string, string> | null;
  payment_intent?: string | { id: string } | null;
};

export type StripeGateway = {
  createCheckoutSession: (input: {
    orderId: string;
    successUrl: string;
    cancelUrl: string;
    idempotencyKey: string;
  }) => Promise<CheckoutSessionLike>;
  retrieveCheckoutSession: (id: string) => Promise<CheckoutSessionLike>;
  constructEvent: (payload: string, signature: string, secret: string) => Stripe.Event;
};

function liveStripe(): Stripe {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) throw new Error("STRIPE_SECRET_KEY is not configured.");
  return new Stripe(key, { apiVersion: "2026-12-16.endive" as Stripe.LatestApiVersion });
}

export function createLiveStripeGateway(): StripeGateway {
  return {
    async createCheckoutSession({ orderId, successUrl, cancelUrl, idempotencyKey }) {
      const stripe = liveStripe();
      const session = await stripe.checkout.sessions.create(
        {
          mode: "payment",
          line_items: [{ price: stripePriceId(), quantity: 1 }],
          success_url: successUrl,
          cancel_url: cancelUrl,
          metadata: { orderId },
          integration_identifier: `hosted_web_${randomLetters(8)}`,
        } as Stripe.Checkout.SessionCreateParams,
        { idempotencyKey },
      );
      return session as unknown as CheckoutSessionLike;
    },
    async retrieveCheckoutSession(id: string) {
      const stripe = liveStripe();
      const session = await stripe.checkout.sessions.retrieve(id);
      return session as unknown as CheckoutSessionLike;
    },
    constructEvent(payload, signature, secret) {
      return liveStripe().webhooks.constructEvent(payload, signature, secret);
    },
  };
}

let override: StripeGateway | null = null;

export function setStripeGatewayForTests(gateway: StripeGateway | null): void {
  override = gateway;
}

export function getStripeGateway(): StripeGateway {
  return override ?? createLiveStripeGateway();
}

export function sessionEmail(session: CheckoutSessionLike): string | null {
  return session.customer_details?.email || session.customer_email || null;
}

export function paymentIntentId(session: CheckoutSessionLike): string | null {
  if (!session.payment_intent) return null;
  return typeof session.payment_intent === "string"
    ? session.payment_intent
    : session.payment_intent.id;
}

export function assertPaidSession(session: CheckoutSessionLike, orderId: string): void {
  if (session.metadata?.orderId !== orderId) {
    throw Object.assign(new Error("Checkout session does not match this order."), { status: 409 });
  }
  if (session.mode && session.mode !== "payment") {
    throw Object.assign(new Error("Checkout session is not a one-time payment."), { status: 402 });
  }
  if (session.payment_status !== "paid") {
    throw Object.assign(new Error("Payment is not complete yet."), { status: 402 });
  }
  if (session.amount_total !== PRICE_CENTS || session.currency !== PRICE_CURRENCY) {
    throw Object.assign(new Error("Payment amount did not match the listed price."), { status: 402 });
  }
}
