import { getAiClient } from "./ai";
import {
  claimGeneration,
  getOrder,
  getOrderByPaymentIntent,
  getOrderBySession,
  markGenerationFailed,
  markPaid,
  markRefunded,
  rotateDownloadToken,
  saveDelivery,
  type OrderRecord,
} from "./db";
import { sendDeliveryEmail } from "./email";
import { renderMarkdown } from "./markdown";
import { renderPdf } from "./pdf";
import {
  assertPaidSession,
  getStripeGateway,
  paymentIntentId,
  sessionEmail,
  type CheckoutSessionLike,
} from "./stripe";
import { downloadTokenSecret, hashDownloadToken, mintDownloadToken } from "./tokens";

export type DeliveryPayload = {
  orderId: string;
  status: OrderRecord["status"];
  downloadToken?: string;
  report?: unknown;
  error?: string;
  retryable?: boolean;
};

async function generateOnce(order: OrderRecord, downloadUrlBase?: string): Promise<DeliveryPayload> {
  if (order.status === "refunded") {
    return { orderId: order.id, status: "refunded", error: "This order was refunded." };
  }
  if (order.status === "delivered" && order.reportJson) {
    const token = mintDownloadToken();
    const secret = await downloadTokenSecret();
    await rotateDownloadToken(order.id, hashDownloadToken(token, secret));
    return {
      orderId: order.id,
      status: "delivered",
      downloadToken: token,
      report: JSON.parse(order.reportJson),
    };
  }

  const claimed = await claimGeneration(order.id);
  const latest = (await getOrder(order.id)) ?? order;
  if (!claimed) {
    if (latest.status === "delivered" && latest.reportJson) {
      const token = mintDownloadToken();
      const secret = await downloadTokenSecret();
      await rotateDownloadToken(latest.id, hashDownloadToken(token, secret));
      return {
        orderId: latest.id,
        status: "delivered",
        downloadToken: token,
        report: JSON.parse(latest.reportJson),
      };
    }
    if (latest.status === "generating") {
      return { orderId: latest.id, status: "generating" };
    }
    if (latest.status === "failed") {
      return {
        orderId: latest.id,
        status: "failed",
        error: latest.generationError || "Report generation failed.",
        retryable: true,
      };
    }
    return { orderId: latest.id, status: latest.status };
  }

  try {
    const report = await getAiClient().generateReport({
      feedback: latest.feedback,
      projectContext: latest.projectContext,
    });
    const generatedAt = new Date().toISOString();
    const markdown = renderMarkdown(report, { orderId: latest.id, generatedAt });
    const pdf = await renderPdf(report, { orderId: latest.id, generatedAt });
    const token = mintDownloadToken();
    const secret = await downloadTokenSecret();
    await saveDelivery({
      id: latest.id,
      reportJson: JSON.stringify(report),
      markdown,
      pdfBase64: pdf.toString("base64"),
      downloadTokenHash: hashDownloadToken(token, secret),
    });
    if (latest.customerEmail && downloadUrlBase) {
      await sendDeliveryEmail({
        to: latest.customerEmail,
        orderId: latest.id,
        downloadUrl: `${downloadUrlBase}/success?session_id=${latest.stripeSessionId ?? ""}`,
      });
    }
    return {
      orderId: latest.id,
      status: "delivered",
      downloadToken: token,
      report,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : "Report generation failed.";
    await markGenerationFailed(latest.id, message);
    return {
      orderId: latest.id,
      status: "failed",
      error: "Payment succeeded, but the report could not be generated. You can retry without paying again.",
      retryable: true,
    };
  }
}

export async function fulfillPaidSession(
  session: CheckoutSessionLike,
  downloadUrlBase?: string,
): Promise<DeliveryPayload> {
  const orderId = session.metadata?.orderId;
  if (!orderId) {
    throw Object.assign(new Error("Checkout session is missing an order id."), { status: 400 });
  }
  const order = (await getOrder(orderId)) ?? (await getOrderBySession(session.id));
  if (!order) {
    throw Object.assign(new Error("Order not found."), { status: 404 });
  }
  if (order.stripeSessionId && order.stripeSessionId !== session.id) {
    throw Object.assign(new Error("Checkout session does not match this order."), { status: 409 });
  }
  assertPaidSession(session, order.id);
  const paid = await markPaid(order.id, sessionEmail(session), paymentIntentId(session));
  if (!paid) throw Object.assign(new Error("Order not found."), { status: 404 });
  return generateOnce(paid, downloadUrlBase);
}

export async function fulfillFromSessionId(
  sessionId: string,
  downloadUrlBase?: string,
): Promise<DeliveryPayload> {
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
    throw Object.assign(new Error("Invalid checkout session."), { status: 400 });
  }
  const session = await getStripeGateway().retrieveCheckoutSession(sessionId);
  return fulfillPaidSession(session, downloadUrlBase);
}

export async function retryGeneration(sessionId: string, downloadUrlBase?: string): Promise<DeliveryPayload> {
  return fulfillFromSessionId(sessionId, downloadUrlBase);
}

export async function revokeRefundedOrder(orderId: string): Promise<void> {
  await markRefunded(orderId);
}

export async function revokeByPaymentIntent(paymentIntent: string): Promise<void> {
  const order = await getOrderByPaymentIntent(paymentIntent);
  if (order) await markRefunded(order.id);
}
