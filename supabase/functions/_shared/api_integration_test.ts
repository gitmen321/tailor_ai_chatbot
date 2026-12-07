// deno-lint-ignore-file require-await
import { assertEquals, assertStringIncludes } from "@std/assert";
import { AppError } from "./errors.ts";
import { createHandler } from "./router.ts";

Deno.test("HTTP API endpoints, authentication, and manual approval flow", async () => {
  const profiles = new Map([
    ["account-1", {
      id: "db-1",
      name: "Asha",
      machine_brand: "Usha",
      machine_model: "Quick Stitch Master",
      preferred_language: "ml",
    }],
    ["account-2", {
      id: "db-2",
      name: "Bina",
      machine_brand: "Singer",
      machine_model: "HD 4323",
      preferred_language: "ml",
    }],
  ]);
  const handler = createHandler({
    authenticate: async (req: Request) => {
      const token = req.headers.get("Authorization");
      if (token === "Bearer account-1") {
        return { kind: "account", userId: "account-1" };
      }
      if (token === "Bearer account-2") {
        return { kind: "account", userId: "account-2" };
      }
      throw new AppError(401, "unauthorized", "Sign in to continue.");
    },
    enforceRateLimits: async () => {},
    getProfile: async (id: string) => profiles.get(id),
    updateProfile: async (
      id: string,
      input: { name: string; machineBrand: string; machineModel: string },
    ) => {
      const updated = {
        ...profiles.get(id)!,
        name: input.name,
        machine_brand: input.machineBrand,
        machine_model: input.machineModel,
      };
      profiles.set(id, updated);
      return updated;
    },
    getAccountConversationId: async (id: string) => ({
      user: profiles.get(id),
      conversationId: `conversation-${id}`,
    }),
    getHistory: async (
      id: string,
    ) => [{ id: `message-${id}`, role: "assistant", content: "Welcome" }],
    runChat: async (
      input: { userProfile?: { name?: string }; confirmedManualModel?: string },
    ) =>
      input.confirmedManualModel
        ? {
          reply:
            `${input.userProfile?.name}, the manual says to check the needle.`,
          videos: [],
        }
        : {
          reply: `${input.userProfile?.name}, is this your machine?`,
          videos: [],
          machineSuggestion: "usha-quick-stitch",
        },
    transcribeMalayalamAudio: async () => "വോയ്സ് ടെസ്റ്റ്",
    synthesizeMalayalamSpeech: async () => ({ audioBase64: "YQ==" }),
    logRequest: () => {},
  } as never);

  let resolvePort!: (port: number) => void;
  const portReady = new Promise<number>((resolve) => {
    resolvePort = resolve;
  });
  const server = Deno.serve({
    hostname: "127.0.0.1",
    port: 0,
    onListen: ({ port }) => resolvePort(port),
  }, handler);
  const port = await portReady;
  const call = (
    path: string,
    method = "GET",
    body?: unknown,
    account = "account-1",
  ) =>
    fetch(`http://127.0.0.1:${port}/api${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${account}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  try {
    const health = await call("/health");
    assertEquals(health.status, 200);
    assertEquals((await health.json()).ok, true);
    assertEquals(Boolean(health.headers.get("X-Request-ID")), true);

    assertEquals(
      (await call("/profile", "GET", undefined, "invalid")).status,
      401,
    );
    const profile = await (await call("/profile")).json();
    assertEquals(profile.profile.name, "Asha");
    assertEquals(
      (await (await call("/profile", "GET", undefined, "account-2")).json())
        .profile.name,
      "Bina",
    );
    assertEquals(
      (await call("/profile", "PUT", {
        name: "",
        machineBrand: "Usha",
        machineModel: "Quick Stitch",
      })).status,
      400,
    );
    assertEquals(
      (await call("/profile", "PUT", {
        name: "Asha",
        machineBrand: "Usha",
        machineModel: "Quick Stitch Master",
      })).status,
      200,
    );

    const history = await (await call("/history")).json();
    assertEquals(history.messages[0].id, "message-account-1");
    const suggestion =
      await (await call("/chat", "POST", { text: "Needle breaks" })).json();
    assertEquals(suggestion.machineSuggestion, "usha-quick-stitch");
    assertStringIncludes(suggestion.reply, "Asha");
    const approved = await (await call("/chat", "POST", {
      text: "Needle breaks",
      confirmedManualModel: "usha-quick-stitch",
    })).json();
    assertStringIncludes(approved.reply, "manual says");

    const transcription = await (await call("/transcribe", "POST", {
      audioBase64: "YQ==",
      mimeType: "audio/webm",
    })).json();
    assertEquals(transcription.transcript, "വോയ്സ് ടെസ്റ്റ്");
    const speech = await (await call("/speak", "POST", { text: "നമസ്കാരം" }))
      .json();
    assertEquals(speech.audioBase64, "YQ==");
    assertEquals((await call("/missing")).status, 404);
    assertEquals((await call("/chat", "OPTIONS")).status, 200);
  } finally {
    await server.shutdown();
  }
});
