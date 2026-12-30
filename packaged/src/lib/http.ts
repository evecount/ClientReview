export function jsonError(error: unknown): Response {
  const status = typeof error === "object" && error && "status" in error ? Number((error as { status: number }).status) : 500;
  const message = error instanceof Error ? error.message : "Something went wrong.";
  const safeStatus = Number.isFinite(status) && status >= 400 && status < 600 ? status : 500;
  return Response.json({ error: safeStatus === 500 ? "Something went wrong." : message }, { status: safeStatus });
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  const text = await request.text();
  if (text.length > 30_000) {
    throw Object.assign(new Error("Request body is too large."), { status: 413 });
  }
  if (!text) return {};
  try {
    const parsed = JSON.parse(text) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("invalid");
    }
    return parsed as Record<string, unknown>;
  } catch {
    throw Object.assign(new Error("Send a JSON object."), { status: 400 });
  }
}
