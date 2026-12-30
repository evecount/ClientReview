import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createLiveAiClient } from "../src/lib/ai";
import { SAMPLE_REPORT } from "./helpers";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.AI_API_KEY;
});

test("live AI client posts one capped OpenAI-compatible request", async () => {
  process.env.AI_API_KEY = "test-key";
  process.env.AI_BASE_URL = "https://ai.example/v1";
  process.env.AI_MODEL = "demo-model";
  let calls = 0;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls += 1;
    assert.equal(String(input), "https://ai.example/v1/chat/completions");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, "demo-model");
    assert.equal(body.max_tokens, 3500);
    assert.equal(body.messages[1].content.length <= 22000, true);
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(SAMPLE_REPORT) } }] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;

  const report = await createLiveAiClient().generateReport({
    feedback: "x".repeat(25000),
    projectContext: "Clinic homepage",
  });
  assert.equal(calls, 1);
  assert.equal(report.themes[0].severity, "High");
});

test("live AI client fails closed without a key", async () => {
  await assert.rejects(() =>
    createLiveAiClient().generateReport({ feedback: "The hero headline feels generic and unclear.", projectContext: "" }),
  );
});
