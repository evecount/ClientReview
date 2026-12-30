import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { POST as previewPost } from "../src/app/api/preview/route";
import { POST as stripeWebhook } from "../src/app/api/webhooks/stripe/route";
import { POST as resendWebhook } from "../src/app/api/webhooks/resend/route";
import { getOrder, markPendingPayment } from "../src/lib/db";
import { jsonRequest, prepareTestEnv, SAMPLE_FEEDBACK, stubAi, stubStripe } from "./helpers";

beforeEach(() => {
  prepareTestEnv();
});

test("stripe webhook is unavailable when the secret is unset", async () => {
  const response = await stripeWebhook(
    new Request("http://127.0.0.1:43123/api/webhooks/stripe", { method: "POST", body: "{}" }),
  );
  assert.equal(response.status, 503);
});

test("stripe webhook rejects a bad signature", async () => {
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
  stubStripe();
  const response = await stripeWebhook(
    new Request("http://127.0.0.1:43123/api/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": "invalid" },
      body: JSON.stringify({ id: "evt_1", type: "checkout.session.completed", data: { object: { id: "cs_test_paid" } } }),
    }),
  );
  assert.equal(response.status, 400);
});

test("paid webhook fulfills once and refunds revoke downloads", async () => {
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_test";
  const ai = stubAi();
  const preview = await previewPost(
    jsonRequest("http://127.0.0.1:43123/api/preview", { feedback: SAMPLE_FEEDBACK }),
  );
  const { orderId } = await preview.json();
  const stripe = stubStripe();
  stripe.sessions.set("cs_test_paid", {
    id: "cs_test_paid",
    url: null,
    status: "complete",
    payment_status: "paid",
    amount_total: 700,
    currency: "usd",
    mode: "payment",
    metadata: { orderId },
    payment_intent: "pi_test_123",
  });
  await markPendingPayment(orderId, "cs_test_paid", `checkout_${orderId}`);

  const event = {
    id: "evt_paid_1",
    type: "checkout.session.completed",
    data: { object: { id: "cs_test_paid" } },
  };
  const first = await stripeWebhook(
    new Request("http://127.0.0.1:43123/api/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": "valid" },
      body: JSON.stringify(event),
    }),
  );
  assert.equal(first.status, 200);
  assert.equal(ai.calls, 1);
  assert.equal((await getOrder(orderId))?.status, "delivered");

  const duplicate = await stripeWebhook(
    new Request("http://127.0.0.1:43123/api/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": "valid" },
      body: JSON.stringify(event),
    }),
  );
  assert.equal(duplicate.status, 200);
  assert.equal(ai.calls, 1);

  const refund = await stripeWebhook(
    new Request("http://127.0.0.1:43123/api/webhooks/stripe", {
      method: "POST",
      headers: { "stripe-signature": "valid" },
      body: JSON.stringify({
        id: "evt_refund_1",
        type: "charge.refunded",
        data: { object: { payment_intent: "pi_test_123" } },
      }),
    }),
  );
  assert.equal(refund.status, 200);
  assert.equal((await getOrder(orderId))?.status, "refunded");
});

test("resend webhook requires a valid HMAC when the secret is set", async () => {
  process.env.RESEND_WEBHOOK_SECRET = "whsec_resend_test";
  const denied = await resendWebhook(
    new Request("http://127.0.0.1:43123/api/webhooks/resend", {
      method: "POST",
      body: "{}",
    }),
  );
  assert.equal(denied.status, 400);
});
