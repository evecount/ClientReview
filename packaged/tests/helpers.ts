import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { resetDbForTests } from "../src/lib/db";
import { setAiClientForTests, type AiClient } from "../src/lib/ai";
import { setStripeGatewayForTests, type CheckoutSessionLike, type StripeGateway } from "../src/lib/stripe";
import { resetRateLimits } from "../src/lib/rate-limit";
import type { ActionReport } from "../src/lib/report";

export const SAMPLE_FEEDBACK = `From: client@examplecorp.com
Subject: Homepage revision notes

The hero headline feels generic. Can we make the offer clearer in the first screen?

Please tighten the services section. There are too many cards and the pricing is hard to find.

On the mobile layout, the contact button is hidden until I scroll. That needs to change before launch.`;

export const SAMPLE_REPORT: ActionReport = {
  title: "Homepage revision action report",
  overview: "The client wants a clearer offer, simpler services, and a visible mobile contact path.",
  themes: [
    {
      name: "Homepage clarity",
      severity: "High",
      summary: "The first screen does not state the offer clearly enough.",
      evidence: ["The hero headline feels generic."],
    },
  ],
  actions: [
    {
      item: "Rewrite the hero headline around the primary offer.",
      priority: "High",
      ownerRole: "Copywriter",
      rationale: "The client asked for a clearer first screen.",
    },
  ],
  draftReplies: [
    {
      subject: "Homepage revisions in progress",
      body: "Thank you for the notes. We will clarify the hero offer, simplify the services section, and keep the contact button visible on mobile.",
      addressesTheme: "Homepage clarity",
    },
  ],
};

export function prepareTestEnv(): string {
  const dir = mkdtempSync(join(tmpdir(), "clientreview-"));
  process.env.CLIENTREVIEW_SQLITE_PATH = join(dir, "test.db");
  process.env.DOWNLOAD_TOKEN_SECRET = "test-download-secret";
  process.env.STRIPE_PRICE_ID = "price_1UsHKuJX7P4FcFtYNiOuDmev";
  delete process.env.DATABASE_URL;
  delete process.env.TURSO_DATABASE_URL;
  delete process.env.CURSOR_APP_ID;
  delete process.env.AI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.AI_BASE_URL;
  delete process.env.AI_MODEL;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.RESEND_API_KEY;
  resetDbForTests();
  resetRateLimits();
  return dir;
}

export function stubAi(impl?: AiClient["generateReport"]): { calls: number } {
  const state = { calls: 0 };
  setAiClientForTests({
    async generateReport(input) {
      state.calls += 1;
      if (impl) return impl(input);
      return SAMPLE_REPORT;
    },
  });
  return state;
}

export function stubStripe(options?: {
  session?: Partial<CheckoutSessionLike>;
  createUrl?: string;
}): { created: Array<Record<string, unknown>>; sessions: Map<string, CheckoutSessionLike> } {
  const created: Array<Record<string, unknown>> = [];
  const sessions = new Map<string, CheckoutSessionLike>();
  const gateway: StripeGateway = {
    async createCheckoutSession(input) {
      created.push(input);
      const session: CheckoutSessionLike = {
        id: "cs_test_123",
        url: options?.createUrl ?? "https://checkout.stripe.com/c/pay/cs_test_123",
        status: "open",
        payment_status: "unpaid",
        amount_total: 700,
        currency: "usd",
        mode: "payment",
        metadata: { orderId: input.orderId },
        ...options?.session,
      };
      sessions.set(session.id, session);
      return session;
    },
    async retrieveCheckoutSession(id) {
      const session = sessions.get(id);
      if (!session) {
        return {
          id,
          url: null,
          status: "complete",
          payment_status: "paid",
          amount_total: 700,
          currency: "usd",
          mode: "payment",
          metadata: { orderId: "missing" },
          ...options?.session,
        };
      }
      return { ...session, ...options?.session };
    },
    constructEvent(payload, signature, secret) {
      if (signature !== "valid" || secret !== "whsec_test") {
        throw new Error("bad signature");
      }
      return JSON.parse(payload);
    },
  };
  setStripeGatewayForTests(gateway);
  return { created, sessions };
}

export function jsonRequest(url: string, body: unknown, headers?: Record<string, string>): Request {
  return new Request(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "sec-fetch-site": "same-origin",
      host: "127.0.0.1:43123",
      ...headers,
    },
    body: JSON.stringify(body),
  });
}
