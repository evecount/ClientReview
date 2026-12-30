import assert from "node:assert/strict";
import { beforeEach, test } from "node:test";
import { POST as previewPost } from "../src/app/api/preview/route";
import { buildPreview, splitComments } from "../src/lib/preview";
import { jsonRequest, prepareTestEnv, SAMPLE_FEEDBACK, stubAi } from "./helpers";

beforeEach(() => {
  prepareTestEnv();
});

test("preview splits comments and extracts key terms without AI", async () => {
  const ai = stubAi();
  const preview = buildPreview(SAMPLE_FEEDBACK, "Homepage redesign");
  assert.equal(preview.commentCount >= 3, true);
  assert.equal(preview.detectedSources.includes("email"), true);
  assert.equal(preview.keyTerms.length > 0, true);
  assert.equal(ai.calls, 0);
});

test("preview route stores an unpaid order and never calls AI", async () => {
  const ai = stubAi();
  const response = await previewPost(
    jsonRequest("http://127.0.0.1:43123/api/preview", {
      feedback: SAMPLE_FEEDBACK,
      projectContext: "Clinic homepage, round 2",
    }),
  );
  const data = await response.json();
  assert.equal(response.status, 200);
  assert.equal(data.aiUsed, false);
  assert.equal(data.paid, false);
  assert.match(data.orderId, /^ord_[a-f0-9]{24}$/);
  assert.equal(data.preview.commentCount >= 3, true);
  assert.equal(ai.calls, 0);
});

test("preview rejects short and oversized input", async () => {
  const short = await previewPost(
    jsonRequest("http://127.0.0.1:43123/api/preview", { feedback: "too short" }),
  );
  assert.equal(short.status, 400);

  const huge = await previewPost(
    jsonRequest("http://127.0.0.1:43123/api/preview", { feedback: "a".repeat(20001) }),
  );
  assert.equal(huge.status, 400);
});

test("splitComments caps the number of extracted comments", () => {
  const feedback = Array.from({ length: 120 }, (_, i) => `Comment number ${i} about the layout and spacing.`).join("\n\n");
  assert.equal(splitComments(feedback).length, 80);
});
