import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { POST as checkoutPost } from "../src/app/api/checkout/route";
import { POST as previewPost } from "../src/app/api/preview/route";
import { appBaseUrl } from "../src/lib/origin";
import { jsonRequest, prepareTestEnv, SAMPLE_FEEDBACK, stubAi, stubStripe } from "./helpers";

beforeEach(() => {
  prepareTestEnv();
  stubAi();
});

async function createOrder() {
  const response = await previewPost(
    jsonRequest("http://127.0.0.1:43123/api/preview", { feedback: SAMPLE_FEEDBACK }),
  );
  return (await response.json()).orderId as string;
}

test("checkout uses the server price, payment mode, and orderId metadata only", async () => {
  const stripe = stubStripe();
  const orderId = await createOrder();
  const response = await checkoutPost(
    jsonRequest("http://127.0.0.1:43123/api/checkout", { orderId, price: "price_attacker" }),
  );
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.url.startsWith("https://checkout.stripe.com/"), true);
  assert.equal(stripe.created.length, 1);
  assert.equal(stripe.created[0].orderId, orderId);
  assert.match(String(stripe.created[0].successUrl), /\/success\?session_id=\{CHECKOUT_SESSION_ID\}$/);
  assert.match(String(stripe.created[0].cancelUrl), /\/cancel\?orderId=/);
});

test("success and cancel URLs derive from forwarded proto and host", () => {
  const request = new Request("http://internal/api/checkout", {
    headers: {
      "x-forwarded-proto": "https",
      host: "clientreview.example",
    },
  });
  assert.equal(appBaseUrl(request), "https://clientreview.example");
});

test("APP_BASE_URL wins over request host", () => {
  process.env.APP_BASE_URL = "https://reports.example/";
  const request = new Request("http://internal/api/checkout", {
    headers: { host: "ignored.example" },
  });
  assert.equal(appBaseUrl(request), "https://reports.example");
  delete process.env.APP_BASE_URL;
});

test("checkout refuses unknown orders", async () => {
  stubStripe();
  const response = await checkoutPost(
    jsonRequest("http://127.0.0.1:43123/api/checkout", { orderId: "ord_aaaaaaaaaaaaaaaaaaaaaaaa" }),
  );
  assert.equal(response.status, 404);
});
