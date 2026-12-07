import { env, requireEnv } from "./env.ts";
import { AppError } from "./errors.ts";
import { logRequest } from "./logger.ts";

const DEFAULT_MODEL = "gemini-3.5-flash";

function getModel(override?: string): string {
  return override ?? env("GEMINI_CHAT_MODEL") ?? DEFAULT_MODEL;
}

function extractText(data: {
  candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
}): string {
  return (
    data.candidates?.[0]?.content?.parts
      ?.map((p) => p.text)
      .filter(Boolean)
      .join("")
      .trim() ?? ""
  );
}

export async function generateGeminiContent({
  model,
  systemPrompt,
  userParts,
  maxOutputTokens = 8192,
  requestId,
  fetcher = fetch,
}: {
  model?: string;
  systemPrompt?: string;
  userParts: Array<{
    text?: string;
    inlineData?: { mimeType: string; data: string };
  }>;
  maxOutputTokens?: number;
  requestId?: string;
  fetcher?: typeof fetch;
}): Promise<string> {
  const apiKey = requireEnv("GOOGLE_API_KEY");
  const modelName = getModel(model);

  const body: Record<string, unknown> = {
    contents: [{ parts: userParts }],
    generationConfig: {
      temperature: 0,
      maxOutputTokens,
    },
  };

  if (systemPrompt) {
    body.systemInstruction = { parts: [{ text: systemPrompt }] };
  }

  for (let attempt = 1; attempt <= 2; attempt++) {
    let response: Response;
    try {
      response = await fetcher(
        `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": apiKey,
          },
          signal: AbortSignal.timeout(35_000),
          body: JSON.stringify(body),
        },
      );
    } catch (error) {
      logRequest({
        event: "ai_provider_transport_failed",
        requestId,
        model: modelName,
        errorType: error instanceof Error ? error.name : "unknown",
      });
      throw new AppError(
        503,
        error instanceof Error && error.name === "TimeoutError"
          ? "ai_provider_timeout"
          : "ai_provider_unavailable",
        "The AI service did not respond in time. Please try again.",
      );
    }

    const data = await response.json().catch(() => ({})) as {
      error?: { status?: string };
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };

    if (!response.ok) {
      logRequest({
        event: "ai_provider_rejected",
        requestId,
        model: modelName,
        providerHttpStatus: response.status,
        providerStatus: data.error?.status ?? "unknown",
        attempt,
      });
      if (response.status >= 500 && attempt === 1) {
        await new Promise((resolve) => setTimeout(resolve, 700));
        continue;
      }
      const code = response.status === 429
        ? "ai_provider_rate_limited"
        : response.status === 401 || response.status === 403
        ? "ai_provider_access_denied"
        : response.status === 402
        ? "ai_provider_billing_required"
        : response.status === 404
        ? "ai_provider_model_unavailable"
        : response.status === 400
        ? "ai_provider_invalid_request"
        : "ai_provider_unavailable";
      throw new AppError(
        response.status === 400 ? 502 : 503,
        code,
        response.status === 429
          ? "The AI service is busy. Please try again shortly."
          : "The AI service could not complete the request. Please try again shortly.",
      );
    }

    const text = extractText(data);
    if (!text) {
      throw new AppError(
        502,
        "ai_empty_response",
        "The AI service returned an empty response.",
      );
    }
    return text;
  }
  throw new AppError(503, "ai_provider_unavailable", "The AI service is unavailable.");
}
