import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { createLiveAiClient } from "../src/lib/ai";
import { SAMPLE_REPORT } from "./helpers";

const originalFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = originalFetch;
  delete process.env.AI_API_KEY;
  delete process.env.GEMINI_API_KEY;
  delete process.env.AI_BASE_URL;
  delete process.env.AI_MODEL;
});

function stubChatResponse(assertRequest: (url: string, init?: RequestInit) => void) {
  let calls = 0;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    calls += 1;
    assertRequest(String(input), init);
    return new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(SAMPLE_REPORT) } }] }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  }) as typeof fetch;
  return () => calls;
}

test("GEMINI_API_KEY posts one capped request to Gemini's OpenAI-compatible endpoint", async () => {
  process.env.GEMINI_API_KEY = "gemini-test-key";
  const calls = stubChatResponse((url, init) => {
    assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    assert.equal((init?.headers as Record<string, string>).authorization, "Bearer gemini-test-key");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, "gemini-2.5-flash");
    assert.equal(body.max_tokens, 3500);
    assert.equal(body.messages[1].content.length <= 22000, true);
  });

  const report = await createLiveAiClient().generateReport({
    feedback: "x".repeat(25000),
    projectContext: "Clinic homepage",
  });
  assert.equal(calls(), 1);
  assert.equal(report.themes[0].severity, "High");
});

test("GEMINI_API_KEY takes precedence over AI_API_KEY", async () => {
  process.env.GEMINI_API_KEY = "gemini-test-key";
  process.env.AI_API_KEY = "openai-test-key";
  const calls = stubChatResponse((url, init) => {
    assert.equal(url, "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions");
    assert.equal((init?.headers as Record<string, string>).authorization, "Bearer gemini-test-key");
    assert.equal(JSON.parse(String(init?.body)).model, "gemini-2.5-flash");
  });

  await createLiveAiClient().generateReport({
    feedback: "The hero headline feels generic and unclear.",
    projectContext: "",
  });
  assert.equal(calls(), 1);
});

test("AI_API_KEY remains a fallback OpenAI-compatible path", async () => {
  process.env.AI_API_KEY = "test-key";
  process.env.AI_BASE_URL = "https://ai.example/v1";
  process.env.AI_MODEL = "demo-model";
  const calls = stubChatResponse((url, init) => {
    assert.equal(url, "https://ai.example/v1/chat/completions");
    assert.equal((init?.headers as Record<string, string>).authorization, "Bearer test-key");
    const body = JSON.parse(String(init?.body));
    assert.equal(body.model, "demo-model");
    assert.equal(body.max_tokens, 3500);
  });

  const report = await createLiveAiClient().generateReport({
    feedback: "x".repeat(25000),
    projectContext: "Clinic homepage",
  });
  assert.equal(calls(), 1);
  assert.equal(report.themes[0].severity, "High");
});

test("live AI client fails closed without a key", async () => {
  await assert.rejects(() =>
    createLiveAiClient().generateReport({ feedback: "The hero headline feels generic and unclear.", projectContext: "" }),
  );
});
