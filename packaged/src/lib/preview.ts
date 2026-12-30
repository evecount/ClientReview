import {
  MAX_COMMENTS,
  MAX_CONTEXT_CHARS,
  MAX_FEEDBACK_CHARS,
  MIN_FEEDBACK_CHARS,
} from "./config";

const STOPWORDS = new Set([
  "a","an","the","and","or","but","if","then","so","to","of","in","on","for","with","at","by","from","as","is","are","was","were","be","been","being","it","this","that","these","those","i","we","you","they","he","she","them","our","your","their","my","me","us","not","no","yes","do","does","did","can","could","should","would","will","just","about","into","over","after","before","than","too","very","also","any","all","each","few","more","most","other","some","such","only","own","same","up","out","off","again","further","once","here","there","when","where","why","how","what","which","who","whom","because","while","during","through","both","between","under","above","below","please","thanks","thank","hi","hello","regards","best",
]);

export type FeedbackPreview = {
  commentCount: number;
  characterCount: number;
  questionCount: number;
  averageCommentLength: number;
  detectedSources: string[];
  keyTerms: string[];
  structure: {
    bullets: number;
    numbered: number;
    emailLike: number;
    chatLike: number;
  };
  comments: string[];
};

export class InputError extends Error {
  status = 400;
  constructor(message: string) {
    super(message);
  }
}

export function normalizeFeedback(raw: unknown): string {
  if (typeof raw !== "string") throw new InputError("Paste the client feedback as text.");
  const text = raw.replace(/\r\n/g, "\n").trim();
  if (text.length < MIN_FEEDBACK_CHARS) {
    throw new InputError("Paste a bit more feedback so the preview can find distinct comments.");
  }
  if (text.length > MAX_FEEDBACK_CHARS) {
    throw new InputError(`Feedback is limited to ${MAX_FEEDBACK_CHARS.toLocaleString()} characters.`);
  }
  return text;
}

export function normalizeContext(raw: unknown): string {
  if (raw == null || raw === "") return "";
  if (typeof raw !== "string") throw new InputError("Project context must be text.");
  const text = raw.replace(/\r\n/g, "\n").trim();
  if (text.length > MAX_CONTEXT_CHARS) {
    throw new InputError(`Project context is limited to ${MAX_CONTEXT_CHARS.toLocaleString()} characters.`);
  }
  return text;
}

export function splitComments(feedback: string): string[] {
  const blocks = feedback
    .split(/\n{2,}|(?=^From:\s)|(?=^On .+ wrote:)|(?=^\[?\d{1,2}:\d{2})/gim)
    .map((block) => block.trim())
    .filter(Boolean);

  const comments: string[] = [];
  for (const block of blocks) {
    const lines = block.split("\n").map((line) => line.trim()).filter(Boolean);
    const bulletLines = lines.filter((line) => /^([-*•]|\d+[.)])\s+/.test(line));
    if (bulletLines.length >= 2 && bulletLines.length === lines.length) {
      for (const line of bulletLines) comments.push(line.replace(/^([-*•]|\d+[.)])\s+/, "").trim());
    } else {
      comments.push(block);
    }
  }

  const unique = comments.map((c) => c.replace(/\s+/g, " ").trim()).filter((c) => c.length > 0);
  return unique.slice(0, MAX_COMMENTS);
}

function detectSources(feedback: string): string[] {
  const sources: string[] = [];
  if (/^From:\s|wrote:|Subject:/im.test(feedback)) sources.push("email");
  if (/\bslack\b|#[a-z0-9-_]{2,}/i.test(feedback)) sources.push("slack");
  if (/\bwhatsapp\b|\[?\d{1,2}:\d{2}(?:\s?[AP]M)?\]?/i.test(feedback)) sources.push("whatsapp");
  if (/\b(call notes?|meeting notes?|zoom|transcript)\b/i.test(feedback)) sources.push("call notes");
  if (sources.length === 0) sources.push("pasted notes");
  return sources;
}

function extractKeyTerms(text: string, limit = 8): string[] {
  const counts = new Map<string, number>();
  for (const raw of text.toLowerCase().match(/[a-z][a-z'-]{2,}/g) ?? []) {
    const word = raw.replace(/^'+|'+$/g, "");
    if (STOPWORDS.has(word) || word.length < 4) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, limit)
    .map(([word]) => word);
}

export function buildPreview(feedback: string, projectContext = ""): FeedbackPreview {
  const comments = splitComments(feedback);
  const combined = `${feedback}\n${projectContext}`;
  const questionCount = (feedback.match(/\?/g) ?? []).length;
  const averageCommentLength =
    comments.length === 0
      ? 0
      : Math.round(comments.reduce((sum, comment) => sum + comment.length, 0) / comments.length);

  return {
    commentCount: comments.length,
    characterCount: feedback.length,
    questionCount,
    averageCommentLength,
    detectedSources: detectSources(feedback),
    keyTerms: extractKeyTerms(combined),
    structure: {
      bullets: (feedback.match(/^\s*[-*•]\s+/gm) ?? []).length,
      numbered: (feedback.match(/^\s*\d+[.)]\s+/gm) ?? []).length,
      emailLike: (feedback.match(/^From:\s|^Subject:\s|wrote:/gim) ?? []).length,
      chatLike: (feedback.match(/\[?\d{1,2}:\d{2}/g) ?? []).length,
    },
    comments: comments.slice(0, 6),
  };
}
