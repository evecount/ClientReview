import { z } from "zod";
import {
  MAX_ACTION_COUNT,
  MAX_FIELD_CHARS,
  MAX_REPLY_COUNT,
  MAX_THEME_COUNT,
} from "./config";

const severity = z.enum(["High", "Medium", "Low"]);

export const ActionReportSchema = z.object({
  title: z.string().min(1).max(160),
  overview: z.string().min(1).max(MAX_FIELD_CHARS),
  themes: z
    .array(
      z.object({
        name: z.string().min(1).max(120),
        severity,
        summary: z.string().min(1).max(MAX_FIELD_CHARS),
        evidence: z.array(z.string().min(1).max(280)).max(4),
      }),
    )
    .min(1)
    .max(MAX_THEME_COUNT),
  actions: z
    .array(
      z.object({
        item: z.string().min(1).max(280),
        priority: severity,
        ownerRole: z.string().min(1).max(80),
        rationale: z.string().min(1).max(400),
      }),
    )
    .min(1)
    .max(MAX_ACTION_COUNT),
  draftReplies: z
    .array(
      z.object({
        subject: z.string().min(1).max(140),
        body: z.string().min(1).max(MAX_FIELD_CHARS),
        addressesTheme: z.string().min(1).max(120),
      }),
    )
    .min(1)
    .max(MAX_REPLY_COUNT),
});

export type ActionReport = z.infer<typeof ActionReportSchema>;

function clip(value: unknown, max: number): string {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function asSeverity(value: unknown): "High" | "Medium" | "Low" {
  const text = String(value ?? "").toLowerCase();
  if (text.startsWith("h")) return "High";
  if (text.startsWith("l")) return "Low";
  return "Medium";
}

export function coerceReport(raw: unknown): ActionReport {
  const input = (raw ?? {}) as Record<string, unknown>;
  const themes = Array.isArray(input.themes) ? input.themes : [];
  const actions = Array.isArray(input.actions) ? input.actions : [];
  const replies = Array.isArray(input.draftReplies) ? input.draftReplies : [];

  const coerced = {
    title: clip(input.title || "Client Feedback Action Report", 160),
    overview: clip(input.overview || "The client feedback was grouped into themes and next steps.", MAX_FIELD_CHARS),
    themes: themes.slice(0, MAX_THEME_COUNT).map((theme) => {
      const row = (theme ?? {}) as Record<string, unknown>;
      const evidence = Array.isArray(row.evidence) ? row.evidence : [];
      return {
        name: clip(row.name || "General feedback", 120),
        severity: asSeverity(row.severity),
        summary: clip(row.summary || "The client raised this topic more than once.", MAX_FIELD_CHARS),
        evidence: evidence.slice(0, 4).map((item) => clip(item, 280)).filter(Boolean),
      };
    }),
    actions: actions.slice(0, MAX_ACTION_COUNT).map((action) => {
      const row = (action ?? {}) as Record<string, unknown>;
      return {
        item: clip(row.item || "Review the related comments with the project team.", 280),
        priority: asSeverity(row.priority),
        ownerRole: clip(row.ownerRole || "Project lead", 80),
        rationale: clip(row.rationale || "This keeps the next revision aligned with the client.", 400),
      };
    }),
    draftReplies: replies.slice(0, MAX_REPLY_COUNT).map((reply) => {
      const row = (reply ?? {}) as Record<string, unknown>;
      return {
        subject: clip(row.subject || "Following up on your feedback", 140),
        body: clip(
          row.body ||
            "Thank you for the detailed notes. We have grouped the comments and will confirm the next revision shortly.",
          MAX_FIELD_CHARS,
        ),
        addressesTheme: clip(row.addressesTheme || "General feedback", 120),
      };
    }),
  };

  if (coerced.themes.length === 0) {
    coerced.themes.push({
      name: "General feedback",
      severity: "Medium",
      summary: "The pasted comments need a coordinated response.",
      evidence: [],
    });
  }
  if (coerced.actions.length === 0) {
    coerced.actions.push({
      item: "Review the grouped themes and confirm owners for the next revision.",
      priority: "High",
      ownerRole: "Project lead",
      rationale: "A single owner keeps the client reply and the production work aligned.",
    });
  }
  if (coerced.draftReplies.length === 0) {
    coerced.draftReplies.push({
      subject: "Thank you for the feedback",
      body: "Thank you for taking the time to share these notes. We have reviewed them and will follow up with a clear revision plan.",
      addressesTheme: "General feedback",
    });
  }

  return ActionReportSchema.parse(coerced);
}
