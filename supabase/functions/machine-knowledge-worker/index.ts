import { env } from "../_shared/env.ts";
import { processOneKnowledgeJob } from "../_shared/machineKnowledge.ts";

Deno.serve(async (req) => {
  const secret = env("MACHINE_KNOWLEDGE_WORKER_SECRET");
  if (req.method !== "POST" || !secret || req.headers.get("x-worker-secret") !== secret) {
    return new Response("Forbidden", { status: 403 });
  }
  try {
    let processed = 0;
    for (; processed < 2; processed++) {
      if (!await processOneKnowledgeJob()) break;
    }
    return Response.json({ processed });
  } catch (error) {
    console.error(JSON.stringify({ event: "machine_knowledge_worker_failed",
      errorType: error instanceof Error ? error.name : "unknown" }));
    return Response.json({ error: "Worker failed" }, { status: 500 });
  }
});
