// Pure, zero-I/O AI Education helpers: quotas, cost estimation, PII redaction, prompts & validation.
import { createHash } from "node:crypto";

export type AiFeature = "tutor" | "exam_generator" | "lecture_summary";

export const AI_DAILY_QUOTAS: Record<AiFeature, number> = {
  tutor: 25,
  exam_generator: 10,
  lecture_summary: 15,
};

/** Rough economical cost per 1M tokens (USD) for tracking & alerting. */
export const AI_MODEL_RATES_USD: Record<string, { input: number; output: number }> = {
  "gpt-4o-mini": { input: 0.15, output: 0.6 },
  "gemini-2.0-flash": { input: 0.1, output: 0.4 },
};

export function checkDailyAiQuota(feature: AiFeature, usedToday: number): boolean {
  const limit = AI_DAILY_QUOTAS[feature];
  return Number.isFinite(usedToday) && usedToday >= 0 && usedToday < limit;
}

export function estimateAiCostUsd(
  model: string,
  promptTokens: number,
  completionTokens: number,
): number {
  const rate = AI_MODEL_RATES_USD[model] ?? { input: 0.15, output: 0.6 };
  const inputCost = (Math.max(0, promptTokens) / 1_000_000) * rate.input;
  const outputCost = (Math.max(0, completionTokens) / 1_000_000) * rate.output;
  return Number((inputCost + outputCost).toFixed(6));
}

export function buildAiCacheKey(tenantId: string, feature: AiFeature, payload: string): string {
  return createHash("sha256")
    .update(`${tenantId}:${feature}:${payload.trim().toLowerCase()}`)
    .digest("hex");
}

/**
 * Redacts emails and Egyptian/international phone numbers before sending text to external AI APIs.
 */
export function redactPiiForAi(text: string): string {
  return (text ?? "")
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email-redacted]")
    .replace(/(?:\+?\d[\d\s-]{8,}\d)/g, "[phone-redacted]");
}

/**
 * Selects the most relevant authorized lesson snippets for lightweight RAG (no paid vector DB required).
 */
export function selectRelevantContext(
  lessons: Array<{ title: string; content: string }>,
  question: string,
  maxChars = 4000,
): string {
  const tokens = question
    .toLowerCase()
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const scored = lessons
    .map((l) => {
      const hay = `${l.title} ${l.content}`.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (hay.includes(tok)) score += 1;
      }
      return { lesson: l, score };
    })
    .sort((a, b) => b.score - a.score);

  let out = "";
  for (const { lesson } of scored) {
    const chunk = `### ${lesson.title}\n${redactPiiForAi(lesson.content)}\n\n`;
    if (out.length + chunk.length > maxChars) {
      if (!out) out = chunk.slice(0, maxChars);
      break;
    }
    out += chunk;
  }
  return out.trim();
}

export type AiDraftQuestion = {
  question_type: "mcq" | "true_false" | "essay";
  question_text: string;
  options: string[];
  correct_option: number | null;
  points: number;
  status: "draft";
};

export function validateAiExamRequest(input: {
  topic: string;
  difficulty: string;
  count: number;
  types: string[];
}):
  | {
      ok: true;
      topic: string;
      difficulty: "easy" | "medium" | "hard";
      count: number;
      types: Array<"mcq" | "true_false" | "essay">;
    }
  | { ok: false; error: string } {
  const topic = redactPiiForAi((input.topic ?? "").trim());
  if (topic.length < 3) return { ok: false, error: "اكتب موضوع الامتحان (3 أحرف على الأقل)" };
  if (topic.length > 500) return { ok: false, error: "الموضوع طويل جدًا" };

  const difficulty = ["easy", "medium", "hard"].includes(input.difficulty)
    ? (input.difficulty as "easy" | "medium" | "hard")
    : "medium";
  const count = Math.max(1, Math.min(20, Math.floor(Number(input.count) || 5)));
  const allowedTypes = new Set(["mcq", "true_false", "essay"]);
  const types = Array.from(
    new Set(
      (input.types ?? []).filter((t): t is "mcq" | "true_false" | "essay" => allowedTypes.has(t)),
    ),
  );
  if (types.length === 0) return { ok: false, error: "اختر نوع سؤال واحد على الأقل" };

  return { ok: true, topic, difficulty, count, types };
}
