import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { GET as downloadGet } from "../src/app/api/download/route";
import { POST as fulfillPost } from "../src/app/api/fulfill/route";
import { POST as previewPost } from "../src/app/api/preview/route";
import { POST as retryPost } from "../src/app/api/retry/route";
import { getOrder, markPendingPayment } from "../src/lib/db";
import { jsonRequest, prepareTestEnv, SAMPLE_FEEDBACK, SAMPLE_REPORT, stubAi, stubStripe } from "./helpers";

beforeEach(() => {
  prepareTestEnv();
});

async function paidOrder(sessionOverrides?: Record<string, unknown>) {
  const preview = await previewPost(
    jsonRequest("http://127.0.0.1:43123/api/preview", { feedback: SAMPLE_FEEDBACK }),
  );
  const { orderId } = await preview.json();
  const stripe = stubStripe({
    session: {
      id: "cs_test_paid",
      payment_status: "paid",
      amount_total: 700,
      currency: "usd",
      mode: "payment",
      metadata: { orderId },
      customer_details: { email: "buyer@example.com" },
      payment_intent: "pi_test_123",
      ...sessionOverrides,
    },
  });
  stripe.sessions.set("cs_test_paid", {
    id: "cs_test_paid",
    url: null,
    status: "complete",
    payment_status: "paid",
    amount_total: 700,
    currency: "usd",
    mode: "payment",
    metadata: { orderId },
    customer_details: { email: "buyer@example.com" },
    payment_intent: "pi_test_123",
    ...sessionOverrides,
  });
  await markPendingPayment(orderId, "cs_test_paid", `checkout_${orderId}`);
  return { orderId, stripe };
}

test("unpaid sessions never trigger AI generation", async () => {
  const ai = stubAi();
  const { orderId } = await paidOrder({ payment_status: "unpaid" });
  const response = await fulfillPost(
    jsonRequest("http://127.0.0.1:43123/api/fulfill", { sessionId: "cs_test_paid" }),
  );
  assert.equal(response.status, 402);
  assert.equal(ai.calls, 0);
  const order = await getOrder(orderId);
  assert.equal(order?.status, "pending_payment");
});

test("wrong amount or currency is rejected", async () => {
  stubAi();
  await paidOrder({ amount_total: 701 });
  const amount = await fulfillPost(
    jsonRequest("http://127.0.0.1:43123/api/fulfill", { sessionId: "cs_test_paid" }),
  );
  assert.equal(amount.status, 402);

  prepareTestEnv();
  await paidOrder({ currency: "eur" });
  const currency = await fulfillPost(
    jsonRequest("http://127.0.0.1:43123/api/fulfill", { sessionId: "cs_test_paid" }),
  );
  assert.equal(currency.status, 402);
});

test("paid session generates the report once and serves downloads", async () => {
  const ai = stubAi();
  const { orderId } = await paidOrder();
  const first = await fulfillPost(
    jsonRequest("http://127.0.0.1:43123/api/fulfill", { sessionId: "cs_test_paid" }),
  );
  const firstData = await first.json();
  assert.equal(first.status, 200);
  assert.equal(firstData.status, "delivered");
  assert.equal(firstData.report.title, SAMPLE_REPORT.title);
  assert.equal(ai.calls, 1);

  const second = await fulfillPost(
    jsonRequest("http://127.0.0.1:43123/api/fulfill", { sessionId: "cs_test_paid" }),
  );
  const secondData = await second.json();
  assert.equal(second.status, 200);
  assert.equal(ai.calls, 1);

  const pdf = await downloadGet(
    new Request(
      `http://127.0.0.1:43123/api/download?orderId=${orderId}&token=${encodeURIComponent(secondData.downloadToken)}&format=pdf`,
    ),
  );
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get("content-type"), "application/pdf");
  const pdfBytes = Buffer.from(await pdf.arrayBuffer());
  assert.equal(pdfBytes.subarray(0, 4).toString(), "%PDF");

  const md = await downloadGet(
    new Request(
      `http://127.0.0.1:43123/api/download?orderId=${orderId}&token=${encodeURIComponent(secondData.downloadToken)}&format=md`,
    ),
  );
  const markdown = await md.text();
  assert.equal(md.status, 200);
  assert.match(markdown, /Action checklist/);
  assert.match(markdown, /Draft client replies/);
});

test("failed generation can be retried without another payment", async () => {
  let attempts = 0;
  const ai = stubAi(async () => {
    attempts += 1;
    if (attempts === 1) throw new Error("provider down");
    return SAMPLE_REPORT;
  });
  await paidOrder();
  const failed = await fulfillPost(
    jsonRequest("http://127.0.0.1:43123/api/fulfill", { sessionId: "cs_test_paid" }),
  );
  const failedData = await failed.json();
  assert.equal(failedData.status, "failed");
  assert.equal(failedData.retryable, true);
  assert.equal(ai.calls, 1);

  const retried = await retryPost(
    jsonRequest("http://127.0.0.1:43123/api/retry", { sessionId: "cs_test_paid" }),
  );
  const retriedData = await retried.json();
  assert.equal(retried.status, 200);
  assert.equal(retriedData.status, "delivered");
  assert.equal(ai.calls, 2);
});

test("download requires a valid token", async () => {
  stubAi();
  const { orderId } = await paidOrder();
  await fulfillPost(jsonRequest("http://127.0.0.1:43123/api/fulfill", { sessionId: "cs_test_paid" }));
  const denied = await downloadGet(
    new Request(`http://127.0.0.1:43123/api/download?orderId=${orderId}&token=nope&format=pdf`),
  );
  assert.equal(denied.status, 403);
});
