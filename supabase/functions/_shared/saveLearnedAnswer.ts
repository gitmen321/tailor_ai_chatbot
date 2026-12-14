import { env } from "./env.ts";
import { getSupabase } from "./infrastructure/supabaseClient.ts";
import { embedText768 } from "./embedText768.ts";
import { machineKey } from "./machineIdentity.ts";
import { sha256 } from "./machineKnowledge.ts";

export async function saveLearnedAnswer({
  question,
  answer,
  machineModel: requestedMachineModel,
  machineBrand,
  sourceUrl,
}: {
  question: string;
  answer: string;
  machineModel?: string;
  machineBrand?: string;
  sourceUrl?: string;
}) {
  const machineModel = requestedMachineModel ?? env("MACHINE_MODEL");
  const brand = machineBrand ?? env("MACHINE_BRAND");
  if (!machineModel || !brand || !sourceUrl) throw new Error("Verified machine source required");

  // The original question may contain account or client details. Keep it out of
  // the shared vector; its digest is used only to avoid duplicate inserts.
  const content = `Machine: ${brand} ${machineModel}\n\nVerified guidance: ${answer}\nSource: ${sourceUrl}`;
  const embedding = await embedText768(content);
  const key = machineKey(brand, machineModel);
  const sourceHash = await sha256(sourceUrl);
  const questionHash = await sha256(question.trim().toLocaleLowerCase());

  const { error } = await getSupabase().from("machine_docs").insert({
    machine_model: machineModel,
    machine_brand: brand,
    machine_key: key,
    content,
    embedding,
    source: "learned",
    source_url: sourceUrl,
    source_hash: sourceHash,
    question_hash: questionHash,
  });

  if (error && error.code !== "23505") throw error;
}
