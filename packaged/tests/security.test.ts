import assert from "node:assert/strict";
import { test } from "node:test";
import { POST as previewPost } from "../src/app/api/preview/route";
import { hashDownloadToken, mintDownloadToken, tokensMatch } from "../src/lib/tokens";
import { jsonRequest, prepareTestEnv, SAMPLE_FEEDBACK } from "./helpers";

test("cross-site preview posts are rejected", async () => {
  prepareTestEnv();
  const response = await previewPost(
    jsonRequest(
      "http://127.0.0.1:43123/api/preview",
      { feedback: SAMPLE_FEEDBACK },
      { "sec-fetch-site": "cross-site" },
    ),
  );
  assert.equal(response.status, 403);
});

test("download tokens are compared in constant time", () => {
  const secret = "abc";
  const token = mintDownloadToken();
  const hash = hashDownloadToken(token, secret);
  assert.equal(tokensMatch(token, hash, secret), true);
  assert.equal(tokensMatch("other-token", hash, secret), false);
});
