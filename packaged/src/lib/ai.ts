import {
  MAX_AI_INPUT_CHARS,
  MAX_AI_OUTPUT_TOKENS,
  aiBaseUrl,
  aiModel,
} from "./config";
import { coerceReport, type ActionReport } from "./report";

export class AiError extends Error {
  constructor(message: string) {
    super(message);
  }
}

export type AiClient = {
  generateReport: (input: { feedback: string; projectContext: string }) => Promise<ActionReport>;
};

const SYSTEM_PROMPT = `You are an agency operations editor. Turn messy client feedback into a polished action report.
Return ONLY JSON with this shape:
{
  "title": string,
  "overview": string,
  "themes": [{"name": string, "severity": "High"|"Medium"|"Low", "summary": string, "evidence": string[]}],
  "actions": [{"item": string, "priority": "High"|"Medium"|"Low", "ownerRole": string, "rationale": string}],
  "draftReplies": [{"subject": string, "body": string, "addressesTheme": string}]
}
Rules:
- Group related comments into themes.
- Rate severity High, Medium, or Low.
- Write a concrete checklist with suggested owner roles such as Designer, Copywriter, Project lead, Developer.
- Draft polite, ready-to-send client replies.
- Do not invent client names. If names appear, refer to "the client".
- Keep the tone calm, specific, and agency-ready.`;

function clipInput(feedback: string, projectContext: string): string {
  const combined = [
    projectContext ? `Project context:\n${projectContext}` : "",
    `Client feedback:\n${feedback}`,
  ]
    .filter(Boolean)
    .join("\n\n");
  return combined.slice(0, MAX_AI_INPUT_CHARS);
}

function extractJson(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) return JSON.parse(trimmed.slice(start, end + 1));
    throw new AiError("The AI response was not valid JSON.");
  }
}

export function createLiveAiClient(fetchImpl: typeof fetch = fetch): AiClient {
  return {
    async generateReport({ feedback, projectContext }) {
      const apiKey = process.env.AI_API_KEY?.trim();
      if (!apiKey) throw new AiError("AI_API_KEY is not configured.");

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45_000);
      try {
        const response = await fetchImpl(`${aiBaseUrl()}/chat/completions`, {
          method: "POST",
          headers: {
            authorization: `Bearer ${apiKey}`,
            "content-type": "application/json",
          },
          body: JSON.stringify({
            model: aiModel(),
            temperature: 0.3,
            max_tokens: MAX_AI_OUTPUT_TOKENS,
            response_format: { type: "json_object" },
            messages: [
              { role: "system", content: SYSTEM_PROMPT },
              { role: "user", content: clipInput(feedback, projectContext) },
            ],
          }),
          signal: controller.signal,
        });
        if (!response.ok) {
          throw new AiError(`AI provider returned ${response.status}.`);
        }
        const payload = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = payload.choices?.[0]?.message?.content;
        if (!content) throw new AiError("The AI provider returned an empty report.");
        return coerceReport(extractJson(content));
      } catch (error) {
        if (error instanceof AiError) throw error;
        throw new AiError("The action report could not be generated.");
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

let override: AiClient | null = null;

export function setAiClientForTests(client: AiClient | null): void {
  override = client;
}

export function getAiClient(): AiClient {
  return override ?? createLiveAiClient();
}
