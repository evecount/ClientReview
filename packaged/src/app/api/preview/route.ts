import { insertOrder } from "@/lib/db";
import { jsonError, readJson } from "@/lib/http";
import { assertSameOriginWrite } from "@/lib/origin";
import { buildPreview, InputError, normalizeContext, normalizeFeedback } from "@/lib/preview";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { newOrderId } from "@/lib/tokens";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = assertSameOriginWrite(request);
  if (blocked) return blocked;
  if (!rateLimit(clientKey(request, "preview"), 20, 10 * 60_000)) {
    return Response.json({ error: "Too many previews. Please wait a few minutes." }, { status: 429 });
  }

  try {
    const body = await readJson(request);
    const feedback = normalizeFeedback(body.feedback);
    const projectContext = normalizeContext(body.projectContext);
    const preview = buildPreview(feedback, projectContext);
    const orderId = newOrderId();
    await insertOrder({
      id: orderId,
      feedback,
      projectContext,
      previewJson: JSON.stringify(preview),
    });
    return Response.json({ orderId, preview, paid: false, aiUsed: false });
  } catch (error) {
    if (error instanceof InputError) {
      return Response.json({ error: error.message }, { status: error.status });
    }
    return jsonError(error);
  }
}
