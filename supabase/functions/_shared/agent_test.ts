// deno-lint-ignore-file require-await
import { assertEquals, assertStringIncludes } from "@std/assert";
import { runAgent } from "./agent.ts";
import { suggestManualModel } from "./machineMatch.ts";
import { machineKey } from "./machineIdentity.ts";
import { verifyReusableAnswer } from "./verifiedLearning.ts";
import { officialUrl } from "./machineKnowledge.ts";

const profile = {
  name: "Asha",
  machine_brand: "Usha",
  machine_model: "Quick Stitch Master",
  preferred_language: "ml",
};

Deno.test("machine identity shares exact normalized brand and model only", () => {
  assertEquals(machineKey(" Usha ", "Quick-Stitch  Master"), machineKey("usha", "quick stitch master"));
  assertEquals(machineKey("Singer", "HD 4323") === machineKey("Juki", "HD 4323"), false);
  assertEquals(machineKey("Usha", "Quick Stitch") === machineKey("Usha", "Quick Stitch Master"), false);
});

Deno.test("unsupported web snippets cannot become shared machine knowledge", async () => {
  const verified = await verifyReusableAnswer({
    question: "My needle broke", answer: "Replace it", brand: "Usha",
    model: "Quick Stitch", hits: [{ title: "General sewing tips",
      url: "https://example.com/tips", snippet: "Needles can break on some machines." }],
  });
  assertEquals(verified, null);
});

Deno.test("guide discovery rejects lookalike and local URLs", () => {
  assertEquals(officialUrl("https://support.singer.com/manual", "Singer")?.hostname, "support.singer.com");
  assertEquals(officialUrl("https://singer.evil.com/manual", "Singer"), null);
  assertEquals(officialUrl("https://127.0.0.1/manual", "Singer"), null);
  assertEquals(officialUrl("http://singer.com/manual", "Singer"), null);
});

Deno.test("manual matching suggests the current catalog alias but rejects another brand", () => {
  assertEquals(
    suggestManualModel("Usha", "Quick Stitch Master", ["usha-quick-stitch"]),
    "usha-quick-stitch",
  );
  assertEquals(
    suggestManualModel("Ush", "Quick Stich Master", ["usha-quick-stitch"]),
    "usha-quick-stitch",
  );
  assertEquals(
    suggestManualModel("Singer", "Quick Stitch Master", ["usha-quick-stitch"]),
    null,
  );
  assertEquals(
    suggestManualModel("Juki", "TL-2010Q", ["usha-quick-stitch"]),
    null,
  );
});

Deno.test("a greeting uses the profile name without paid RAG or model calls", async () => {
  const result = await runAgent({
    text: "hi",
    recentHistory: [],
    userProfile: profile,
    ownerAuthUserId: "account-1",
    dependencies: {
      listKnownManualModels: () => {
        throw new Error("catalog should not run");
      },
      embedText768: () => {
        throw new Error("embedding should not run");
      },
    } as never,
  });
  assertStringIncludes(result.reply, "Asha");
});

Deno.test("a similar manual is offered for approval before its content is used", async () => {
  const result = await runAgent({
    text: "Needle is breaking",
    recentHistory: [],
    userProfile: profile,
    ownerAuthUserId: "account-1",
    dependencies: {
      listKnownManualModels: async () => ["usha-quick-stitch"],
      embedText768: () => {
        throw new Error("approval must come before embedding");
      },
    } as never,
  });
  assertEquals(result.machineSuggestion, "usha-quick-stitch");
  assertStringIncludes(result.reply, "Asha");
});

Deno.test("approval retrieves the suggested manual and grounds the personal reply", async () => {
  let searchedModel = "";
  let prompt = "";
  const result = await runAgent({
    text: "Needle is breaking",
    recentHistory: [],
    userProfile: profile,
    ownerAuthUserId: "account-1",
    confirmedManualModel: "usha-quick-stitch",
    dependencies: {
      listKnownManualModels: async () => ["usha-quick-stitch"],
      embedText768: async () => [0],
      searchMachineDocs: async (_embedding: number[], model: string) => {
        searchedModel = model;
        return [{ content: "Use the correct needle size.", similarity: 0.9 }];
      },
      searchWeb: async () => [],
      searchYoutube: async () => [],
      generateGeminiContent: async (
        { systemPrompt, userParts }: {
          systemPrompt: string;
          userParts: Array<{ text: string }>;
        },
      ) => {
        prompt = `${systemPrompt}\n${userParts[0].text}`;
        return "Check the needle size.";
      },
    } as never,
  });
  assertEquals(searchedModel, "usha-quick-stitch");
  assertStringIncludes(prompt, "Use the correct needle size.");
  assertStringIncludes(prompt, "Asha");
  assertStringIncludes(result.reply, "Asha, Check the needle size.");
  assertEquals(result.machineSuggestion, undefined);
});

Deno.test("garment advice is not blocked by an unrelated machine suggestion", async () => {
  const result = await runAgent({
    text: "How do I cut a blouse?",
    recentHistory: [],
    userProfile: profile,
    ownerAuthUserId: "account-1",
    dependencies: {
      listKnownManualModels: async () => ["usha-quick-stitch"],
      embedText768: async () => [0],
      searchMachineDocs: async () => [],
      searchWeb: async () => [],
      searchYoutube: async () => [],
      generateGeminiContent: async () => "Asha, start with measurements.",
    } as never,
  });
  assertEquals(result.machineSuggestion, undefined);
  assertStringIncludes(result.reply, "Asha");
});

Deno.test("weak shared knowledge still searches and exact brand reaches retrieval", async () => {
  let searchedBrand = "";
  let webSearches = 0;
  const result = await runAgent({
    text: "Machine is malfunctioning", recentHistory: [], userProfile: profile,
    ownerAuthUserId: "account-2",
    dependencies: {
      listKnownManualModels: async () => [],
      embedText768: async () => [0],
      searchMachineDocs: async (_embedding: number[], _model: string, _count: number,
        _owner: string, brand: string) => {
        searchedBrand = brand;
        return [{ content: "Possibly a needle size issue", similarity: 0.3 }];
      },
      searchWeb: async () => { webSearches++; return []; },
      searchYoutube: async () => [],
      generateGeminiContent: async () => "Check the needle.",
    } as never,
  });
  assertEquals(searchedBrand, "Usha");
  assertEquals(webSearches, 1);
  assertEquals(result.usedWebSearch, true);
});
