export const PRODUCT_NAME = "ClientReview";
export const PRICE_CENTS = 700;
export const PRICE_CURRENCY = "usd";
export const DEFAULT_STRIPE_PRICE_ID = "price_1UsHKuJX7P4FcFtYNiOuDmev";
export const DEFAULT_AI_BASE_URL = "https://api.openai.com/v1";
export const DEFAULT_AI_MODEL = "gpt-4o-mini";
export const DEFAULT_GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";
export const DEFAULT_GEMINI_MODEL = "gemini-2.5-flash";

export const MAX_FEEDBACK_CHARS = 20_000;
export const MIN_FEEDBACK_CHARS = 24;
export const MAX_CONTEXT_CHARS = 2_000;
export const MAX_COMMENTS = 80;
export const MAX_AI_INPUT_CHARS = 22_000;
export const MAX_AI_OUTPUT_TOKENS = 3_500;
export const MAX_THEME_COUNT = 8;
export const MAX_ACTION_COUNT = 12;
export const MAX_REPLY_COUNT = 6;
export const MAX_FIELD_CHARS = 1_200;

export const REFUND_COPY =
  "Digital downloads are non-refundable once delivered, except in cases of technical error or duplicate charge—email gwen@evecount.com and we'll make it right.";

export const CONFIDENTIALITY_REMINDER =
  "Feedback text is processed by an AI provider to generate your report—please remove client names or sensitive personal details first.";

export function stripePriceId(): string {
  return process.env.STRIPE_PRICE_ID?.trim() || DEFAULT_STRIPE_PRICE_ID;
}

export function geminiApiKey(): string {
  return process.env.GEMINI_API_KEY?.trim() ?? "";
}

export function fallbackAiApiKey(): string {
  return process.env.AI_API_KEY?.trim() ?? "";
}

export function aiApiKey(): string {
  return geminiApiKey() || fallbackAiApiKey();
}

export function usingGemini(): boolean {
  return geminiApiKey() !== "";
}

export function aiBaseUrl(): string {
  const configured = process.env.AI_BASE_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  return (usingGemini() ? DEFAULT_GEMINI_BASE_URL : DEFAULT_AI_BASE_URL).replace(/\/$/, "");
}

export function aiModel(): string {
  const configured = process.env.AI_MODEL?.trim();
  if (configured) return configured;
  return usingGemini() ? DEFAULT_GEMINI_MODEL : DEFAULT_AI_MODEL;
}

export function isPublishedHost(): boolean {
  return (process.env.CURSOR_APP_ID?.trim() ?? "") !== "";
}
