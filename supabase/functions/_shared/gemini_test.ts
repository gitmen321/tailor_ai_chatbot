import { assertEquals, assertRejects } from "@std/assert";
import { AppError } from "./errors.ts";
import { generateGeminiContent } from "./gemini.ts";

Deno.test("Gemini reports provider access failures without retrying or exposing the key", async () => {
  const previous = Deno.env.get("GOOGLE_API_KEY");
  Deno.env.set("GOOGLE_API_KEY", "test-key");
  let calls = 0;
  try {
    const error = await assertRejects(() =>
      generateGeminiContent({
        model: "test-model",
        requestId: "test-request",
        userParts: [{ text: "hello" }],
        fetcher: ((_url, options) => {
          calls++;
          assertEquals(String(_url).includes("test-key"), false);
          assertEquals(new Headers(options?.headers).get("x-goog-api-key"), "test-key");
          return Promise.resolve(
            Response.json({ error: { status: "PERMISSION_DENIED" } }, { status: 403 }),
          );
        }) as typeof fetch,
      })
    );
    assertEquals(error instanceof AppError && error.code, "ai_provider_access_denied");
    assertEquals(calls, 1);
  } finally {
    if (previous === undefined) Deno.env.delete("GOOGLE_API_KEY");
    else Deno.env.set("GOOGLE_API_KEY", previous);
  }
});

Deno.test("Gemini retries one transient provider failure", async () => {
  const previous = Deno.env.get("GOOGLE_API_KEY");
  Deno.env.set("GOOGLE_API_KEY", "test-key");
  let calls = 0;
  try {
    const reply = await generateGeminiContent({
      model: "test-model",
      userParts: [{ text: "hello" }],
      fetcher: (() => {
        calls++;
        return Promise.resolve(calls === 1
          ? Response.json({ error: { status: "UNAVAILABLE" } }, { status: 503 })
          : Response.json({ candidates: [{ content: { parts: [{ text: "hello" }] } }] }));
      }) as typeof fetch,
    });
    assertEquals(reply, "hello");
    assertEquals(calls, 2);
  } finally {
    if (previous === undefined) Deno.env.delete("GOOGLE_API_KEY");
    else Deno.env.set("GOOGLE_API_KEY", previous);
  }
});
