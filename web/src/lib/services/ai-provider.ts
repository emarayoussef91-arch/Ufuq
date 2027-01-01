// Interchangeable server-only AI Provider layer.
// Never exposes API keys to the browser; uses economical default models.

export type AiCompletionResult =
  | {
      ok: true;
      text: string;
      provider: string;
      model: string;
      promptTokens: number;
      completionTokens: number;
    }
  | { ok: false; reason: "not_configured" | "provider_error"; error: string };

export function getAiConfig(): {
  provider: string;
  model: string;
  apiKey: string | null;
  baseUrl: string;
} {
  const provider = (process.env.AI_PROVIDER ?? "openai").toLowerCase();
  if (provider === "gemini") {
    return {
      provider: "gemini",
      model: process.env.AI_MODEL ?? "gemini-2.0-flash",
      apiKey: process.env.GEMINI_API_KEY ?? process.env.AI_API_KEY ?? null,
      baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai/chat/completions",
    };
  }
  return {
    provider: "openai",
    model: process.env.AI_MODEL ?? "gpt-4o-mini",
    apiKey: process.env.OPENAI_API_KEY ?? process.env.AI_API_KEY ?? null,
    baseUrl: process.env.AI_BASE_URL ?? "https://api.openai.com/v1/chat/completions",
  };
}

export function isAiConfigured(): boolean {
  return Boolean(getAiConfig().apiKey);
}

export async function generateAiCompletion(input: {
  systemPrompt: string;
  userPrompt: string;
  maxTokens?: number;
  jsonMode?: boolean;
}): Promise<AiCompletionResult> {
  const cfg = getAiConfig();
  if (!cfg.apiKey) {
    return {
      ok: false,
      reason: "not_configured",
      error:
        "ميزة الذكاء الاصطناعي غير مفعلة حاليًا — أضف OPENAI_API_KEY أو GEMINI_API_KEY في إعدادات السيرفر.",
    };
  }

  try {
    const res = await fetch(cfg.baseUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cfg.apiKey}`,
      },
      body: JSON.stringify({
        model: cfg.model,
        temperature: 0.3,
        max_tokens: input.maxTokens ?? 800,
        ...(input.jsonMode ? { response_format: { type: "json_object" } } : {}),
        messages: [
          { role: "system", content: input.systemPrompt },
          { role: "user", content: input.userPrompt },
        ],
      }),
      signal: AbortSignal.timeout(25000),
    });

    if (!res.ok) {
      return {
        ok: false,
        reason: "provider_error",
        error: "تعذر الاتصال بمزود الذكاء الاصطناعي حاليًا، حاول لاحقًا.",
      };
    }

    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const text = data.choices?.[0]?.message?.content?.trim() ?? "";
    if (!text) {
      return { ok: false, reason: "provider_error", error: "لم يتم استلام رد صالح من النموذج." };
    }
    return {
      ok: true,
      text,
      provider: cfg.provider,
      model: cfg.model,
      promptTokens: Number(data.usage?.prompt_tokens ?? 0),
      completionTokens: Number(data.usage?.completion_tokens ?? 0),
    };
  } catch {
    return {
      ok: false,
      reason: "provider_error",
      error: "انتهت مهلة الاتصال بمزود الذكاء الاصطناعي، حاول مرة أخرى.",
    };
  }
}
