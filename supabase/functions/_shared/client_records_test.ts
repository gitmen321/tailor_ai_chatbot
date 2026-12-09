import { assertEquals } from "@std/assert";
import { AppError } from "./errors.ts";
import { validateJob } from "./application/clientService.ts";
import { createHandler } from "./router.ts";
import { handleClientChat } from "./application/clientChatService.ts";
import { runChatUseCase } from "./application/chatService.ts";

const validJob = { garmentName: "Blouse", measurements: [{ label: "Chest", value: 34, unit: "in" }], fabricColor: "Blue cotton", styleNotes: "", requirements: "", priceInr: 800, dueDate: "2026-12-20", status: "draft" };

Deno.test("job validation accepts flexible measurements and rejects invalid data", () => {
  assertEquals(validateJob(validJob).measurements[0].unit, "in");
  for (const body of [
    { ...validJob, measurements: [{ label: "Chest", value: 0, unit: "in" }] },
    { ...validJob, measurements: [{ label: "Chest", value: 34, unit: "mm" }] },
    { ...validJob, dueDate: "2026-02-31" },
    { ...validJob, priceInr: -1 },
  ]) {
    try { validateJob(body); throw new Error("Expected invalid record"); }
    catch (error) { assertEquals(error instanceof AppError, true); }
  }
});

Deno.test("client routes pass authenticated owner to record operations", async () => {
  const calls: string[] = [];
  const handler = createHandler({
    authenticate: async () => ({ kind: "account", userId: "account-one" }),
    enforceRateLimits: async () => {},
    clientRecords: {
      listClients: async (owner: string) => { calls.push(owner); return [{ id: "one", name: "Anu" }]; },
      getClient: async (owner: string) => { calls.push(owner); return { id: "one", name: "Anu", tailor_jobs: [] }; },
      createClient: async (owner: string) => { calls.push(owner); return { id: "one", name: "Anu" }; },
      updateClient: async (owner: string) => { calls.push(owner); return { id: "one", name: "Anu" }; },
      deleteClient: async (owner: string) => { calls.push(owner); },
      createJob: async (owner: string) => { calls.push(owner); return { id: "job-one" }; },
      getJob: async (owner: string) => { calls.push(owner); return { id: "job-one" }; },
      updateJob: async (owner: string) => { calls.push(owner); return { id: "job-one" }; },
      deleteJob: async (owner: string) => { calls.push(owner); },
    },
    logRequest: () => {},
  } as never);
  const base = "https://api.example.test/api";
  const request = (path: string, method = "GET", body?: unknown) => handler(new Request(base + path, { method, headers: body ? { "Content-Type": "application/json" } : {}, body: body ? JSON.stringify(body) : undefined }));
  assertEquals((await request("/clients")).status, 200);
  assertEquals((await request("/clients", "POST", { name: "Anu" })).status, 201);
  const id = "11111111-1111-4111-8111-111111111111";
  assertEquals((await request(`/clients/${id}`)).status, 200);
  assertEquals((await request(`/clients/${id}/jobs`, "POST", validJob)).status, 201);
  assertEquals((await request(`/jobs/${id}`, "PUT", validJob)).status, 200);
  assertEquals(calls, ["account-one", "account-one", "account-one", "account-one", "account-one"]);
});

Deno.test("assistant reads saved job context and updates only the matching account", async () => {
  const jobs = [{ id: "job-one", garment_name: "Blouse", measurements: [{ label: "Chest", value: 34, unit: "in" }], fabric_color: "Blue", style_notes: "", requirements: "", price_inr: null, due_date: null, status: "draft" }];
  const owners: string[] = [];
  let intent: Record<string, unknown> = { action: "context", clientName: "Anu", garmentName: "Blouse", fields: {} };
  const deps = {
    generateGeminiContent: async () => JSON.stringify(intent),
    listClients: async (owner: string) => { owners.push(owner); return [{ id: "client-one", name: "Anu" }]; },
    getClient: async (owner: string) => { owners.push(owner); return { id: "client-one", name: "Anu", tailor_jobs: jobs }; },
    updateJob: async (owner: string, _id: string, body: Record<string, unknown>) => {
      owners.push(owner);
      assertEquals((body.measurements as Array<{ value: number }>)[0].value, 36);
      return { ...jobs[0], measurements: body.measurements };
    },
  } as never;
  const context = await handleClientChat("account-one", "How should I stitch Anu's blouse?", [], deps);
  assertEquals(context?.jobId, "job-one");
  assertEquals(context?.context?.includes("Chest: 34 in"), true);
  intent = { action: "save", clientName: "Anu", garmentName: "Blouse", fields: { measurements: [{ label: "Chest", value: 36, unit: "in" }] } };
  const saved = await handleClientChat("account-one", "Change Anu's blouse chest to 36 inches", [], deps);
  assertEquals(saved?.reply?.includes("Chest: 36 in"), true);
  assertEquals(owners, ["account-one", "account-one", "account-one", "account-one", "account-one"]);
});

Deno.test("general client questions list saved names in Malayalam", async () => {
  let modelCalls = 0;
  const deps = {
    listClients: async (owner: string) => {
      assertEquals(owner, "account-one");
      return [{ id: "client-one", name: "Zahira" }, { id: "client-two", name: "Anu" }];
    },
    generateGeminiContent: async () => { modelCalls++; return JSON.stringify({ action: "read", clientName: null }); },
  } as never;
  const first = await handleClientChat("account-one", "ende client details enthokkeyahnu?", [], deps);
  const second = await handleClientChat("account-one", "ulla clients ne paty parayoo", [], deps);
  const third = await handleClientChat("account-one", "Which client details can you show?", [], deps);
  for (const answer of [first, second, third]) {
    assertEquals(answer?.reply?.includes("Zahira, Anu"), true);
    assertEquals(answer?.reply?.includes("ഏത് ക്ലയന്റിന്റെ വിവരമാണ് വേണ്ടത്?"), true);
  }
  assertEquals(modelCalls, 1);
});

Deno.test("specific client details remain in Malayalam", async () => {
  const result = await handleClientChat("account-one", "Zahira's blouse details", [], {
    generateGeminiContent: async () => JSON.stringify({ action: "read", clientName: "Zahira", garmentName: "Blouse" }),
    listClients: async () => [{ id: "client-one", name: "Zahira" }],
    getClient: async () => ({ id: "client-one", name: "Zahira", tailor_jobs: [{ id: "job-one", garment_name: "Blouse", measurements: [{ label: "Chest", value: 34, unit: "in" }], fabric_color: "Blue", style_notes: "", requirements: "", price_inr: 800, due_date: null, status: "draft" }] }),
  } as never);
  assertEquals(result?.reply?.includes("അളവുകൾ: Chest: 34 in"), true);
  assertEquals(result?.reply?.includes("നിരക്ക്: ₹800"), true);
});

Deno.test("saved client context reaches the normal tailoring assistant", async () => {
  let receivedContext = "";
  const result = await runChatUseCase({
    saveMessage: async () => ({}),
    loadRecentHistory: async () => [{ role: "user", content: "How do I stitch Anu's blouse?" }],
    handleClientChat: async () => ({ context: "Anu: Blouse · Chest: 34 in", clientId: "client-one", jobId: "job-one" }),
    runAgent: async (input: { clientContext?: string }) => { receivedContext = input.clientContext ?? ""; return { reply: "Use the saved chest measurement.", videos: [] }; },
  } as never, { conversationId: "conversation-one", text: "How do I stitch Anu's blouse?", imageBase64: null, imageMimeType: null, ownerAuthUserId: "account-one" });
  assertEquals(receivedContext.includes("Chest: 34 in"), true);
  assertEquals(result.jobId, "job-one");
});
