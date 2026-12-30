import { fulfillFromSessionId } from "@/lib/fulfill";
import { jsonError, readJson } from "@/lib/http";
import { appBaseUrl, assertSameOriginWrite } from "@/lib/origin";
import { clientKey, rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const blocked = assertSameOriginWrite(request);
  if (blocked) return blocked;
  if (!rateLimit(clientKey(request, "fulfill"), 30, 10 * 60_000)) {
    return Response.json({ error: "Too many requests." }, { status: 429 });
  }
  try {
    const body = await readJson(request);
    const sessionId = typeof body.sessionId === "string" ? body.sessionId : "";
    const result = await fulfillFromSessionId(sessionId, appBaseUrl(request));
    return Response.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
