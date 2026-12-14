import { env } from "./env.ts";
import { getSupabase } from "./infrastructure/supabaseClient.ts";
import { machineKey, machinePart } from "./machineIdentity.ts";
import { embedTexts768 } from "./embedText768.ts";
import { generateGeminiContent } from "./gemini.ts";

const BUCKET = "machine-guides";
const MAX_BYTES = 5 * 1024 * 1024;
type Profile = { machine_brand: string | null; machine_model: string | null };
type Job = { id: string; machine_key: string; machine_brand: string; machine_model: string;
  kind: "discovery" | "upload" | "url"; source_url: string | null;
  storage_path: string | null; source_hash: string | null; attempts: number };

export async function sha256(value: string | Uint8Array): Promise<string> {
  const bytes = typeof value === "string" ? new TextEncoder().encode(value) : value;
  const buffer = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buffer).set(bytes);
  return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256", buffer)),
    (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function queueMachineDiscovery(profile: Profile): Promise<void> {
  const brand = profile.machine_brand?.trim();
  const model = profile.machine_model?.trim();
  if (!brand || !model) return;
  const key = machineKey(brand, model);
  const db = getSupabase();
  const { data, error } = await db.from("machine_knowledge_jobs")
    .select("id,status").eq("machine_key", key).eq("kind", "discovery").maybeSingle();
  if (error) throw error;
  if (data) return;
  const inserted = await db.from("machine_knowledge_jobs").insert({
    machine_key: key, machine_brand: brand, machine_model: model, kind: "discovery",
  });
  if (inserted.error && inserted.error.code !== "23505") throw inserted.error;
}

export async function uploadMachineGuide(
  userId: string, profile: Profile, file: File,
): Promise<{ id: string; status: string }> {
  const brand = profile.machine_brand?.trim();
  const model = profile.machine_model?.trim();
  if (!brand || !model) throw new Error("Complete your machine profile first");
  const allowed = ["application/pdf", "text/plain", "text/markdown"];
  const mime = file.type.toLowerCase();
  if (!allowed.includes(mime) || file.size === 0 || file.size > MAX_BYTES) {
    throw new Error("Guide must be a PDF, Markdown, or text file up to 5 MB");
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (mime === "application/pdf" && new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") {
    throw new Error("Invalid PDF file");
  }
  const hash = await sha256(bytes);
  const db = getSupabase();
  const key = machineKey(brand, model);
  const { data: existing, error: findError } = await db.from("machine_knowledge_jobs")
    .select("id,status").eq("machine_key", key).eq("kind", "upload")
    .eq("source_hash", hash).eq("created_by", userId).maybeSingle();
  if (findError) throw findError;
  if (existing) return existing;
  const id = crypto.randomUUID();
  const extension = mime === "application/pdf" ? "pdf" : mime === "text/markdown" ? "md" : "txt";
  const storagePath = `${id}.${extension}`;
  const uploaded = await db.storage.from(BUCKET).upload(storagePath, bytes, {
    contentType: mime, upsert: false,
  });
  if (uploaded.error) throw uploaded.error;
  const { data, error } = await db.from("machine_knowledge_jobs").insert({
    id, machine_key: key, machine_brand: brand, machine_model: model,
    kind: "upload", storage_path: storagePath, source_hash: hash,
    created_by: userId,
  }).select("id,status").single();
  if (error) {
    await db.storage.from(BUCKET).remove([storagePath]);
    if (error.code === "23505") {
      const raced = await db.from("machine_knowledge_jobs").select("id,status")
        .eq("machine_key", key).eq("kind", "upload")
        .eq("source_hash", hash).eq("created_by", userId).single();
      if (!raced.error && raced.data) return raced.data;
    }
    throw error;
  }
  return data;
}

export async function getMachineGuideJob(userId: string, id: string) {
  const { data, error } = await getSupabase().from("machine_knowledge_jobs")
    .select("id,status,kind,attempts,last_error,created_at,updated_at")
    .eq("id", id).eq("created_by", userId).maybeSingle();
  if (error) throw error;
  return data;
}

export function officialUrl(value: string, brand: string): URL | null {
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || url.port || url.username || url.password) return null;
  const host = url.hostname.toLowerCase();
  if (host === "localhost" || host.endsWith(".local") || /^\d/.test(host) || host.includes(":")) return null;
  const brandSlug = machinePart(brand).replace(/\s/g, "");
  const labels = host.split(".");
  let trusted: Record<string, string[]> = {};
  try { trusted = JSON.parse(env("MACHINE_GUIDE_TRUSTED_HOSTS") ?? "{}"); }
  catch { return null; }
  const configured = trusted[machinePart(brand)];
  const approvedHost = (Array.isArray(configured) ? configured : []).some((domain) => {
    if (typeof domain !== "string") return false;
    const normalized = domain.toLowerCase().trim();
    return normalized.includes(".") && !normalized.startsWith(".") &&
      (host === normalized || host.endsWith(`.${normalized}`));
  });
  const countrySuffix = labels.length >= 3 && labels.at(-1)?.length === 2 &&
    ["co", "com", "org", "net", "ac", "gov"].includes(labels.at(-2)!);
  const registrableLabel = labels.at(countrySuffix ? -3 : -2);
  const manufacturerHost = brandSlug.length >= 3 && registrableLabel === brandSlug;
  if (!approvedHost && !manufacturerHost) return null;
  return url;
}

async function discover(job: Job) {
  const apiKey = env("TAVILY_API_KEY");
  if (!apiKey) throw new Error("TAVILY_API_KEY missing");
  const response = await fetch("https://api.tavily.com/search", {
    method: "POST", headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(8_000),
    body: JSON.stringify({ api_key: apiKey,
      query: `${job.machine_brand} ${job.machine_model} official sewing machine manual PDF support`,
      search_depth: "basic", max_results: 5, include_raw_content: false }),
  });
  if (!response.ok) throw new Error("Guide search unavailable");
  const payload = await response.json();
  const results = (payload.results ?? []) as Array<{ url?: string; title?: string }>;
  let queued = 0;
  for (const hit of results) {
    const url = officialUrl(hit.url ?? "", job.machine_brand);
    if (!url || !machinePart(hit.title ?? "").includes(machinePart(job.machine_model))) continue;
    const inserted = await getSupabase().from("machine_knowledge_jobs").insert({
      machine_key: job.machine_key, machine_brand: job.machine_brand,
      machine_model: job.machine_model, kind: "url", source_url: url.toString(),
    });
    if (!inserted.error || inserted.error.code === "23505") queued++;
    if (queued >= 3) break;
  }
  return queued;
}

function extractHtml(html: string): string {
  return html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/\s+/g, " ").trim();
}

async function extractDocument(bytes: Uint8Array, mime: string): Promise<string> {
  if (mime === "application/pdf") {
    let base64 = "";
    for (let index = 0; index < bytes.length; index += 12288) {
      base64 += btoa(String.fromCharCode(...bytes.slice(index, index + 12288)));
    }
    return await generateGeminiContent({
      systemPrompt: "Extract the machine guide as plain text. Preserve headings, model numbers, procedures and warnings. Do not add information. If text is unreadable, return UNREADABLE.",
      userParts: [{ inlineData: { mimeType: "application/pdf", data: base64 } }],
      maxOutputTokens: 32768,
    });
  }
  const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  return mime === "text/html" ? extractHtml(decoded) : decoded;
}

async function readLimited(response: Response): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Guide response has no body");
  const pieces: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > MAX_BYTES) {
      await reader.cancel();
      throw new Error("Guide exceeds 5 MB");
    }
    pieces.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const piece of pieces) { bytes.set(piece, offset); offset += piece.byteLength; }
  return bytes;
}

function chunks(text: string): string[] {
  const clean = text.replace(/\r/g, "").replace(/[ \t]+/g, " ").trim().slice(0, 40000);
  const result: string[] = [];
  for (let start = 0; start < clean.length && result.length < 24; start += 1600) {
    const chunk = clean.slice(start, start + 1800).trim();
    if (chunk.length >= 80) result.push(chunk);
  }
  return result;
}

async function ingest(job: Job) {
  let bytes: Uint8Array;
  let mime: string;
  if (job.kind === "upload") {
    const downloaded = await getSupabase().storage.from(BUCKET).download(job.storage_path!);
    if (downloaded.error || !downloaded.data) throw downloaded.error ?? new Error("Guide unavailable");
    bytes = new Uint8Array(await downloaded.data.arrayBuffer());
    mime = job.storage_path?.endsWith(".pdf") ? "application/pdf"
      : job.storage_path?.endsWith(".md") ? "text/markdown" : "text/plain";
  } else {
    const url = officialUrl(job.source_url!, job.machine_brand);
    if (!url) throw new Error("Unapproved guide URL");
    const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(12_000) });
    if (!response.ok || Number(response.headers.get("content-length") ?? 0) > MAX_BYTES) throw new Error("Guide download failed");
    mime = response.headers.get("content-type")?.split(";")[0].toLowerCase() ?? "";
    if (!["application/pdf", "text/html", "text/plain", "text/markdown"].includes(mime)) throw new Error("Unsupported guide format");
    bytes = await readLimited(response);
  }
  if (!bytes.length || bytes.length > MAX_BYTES) throw new Error("Guide size invalid");
  const text = await extractDocument(bytes, mime);
  const identity = machinePart(text);
  if (text === "UNREADABLE" || !identity.includes(machinePart(job.machine_brand)) ||
      !identity.includes(machinePart(job.machine_model))) throw new Error("Guide does not confirm the saved machine");
  const parts = chunks(text);
  if (!parts.length) throw new Error("Guide has too little readable text");
  const vectors = await embedTexts768(parts);
  for (const [index, content] of parts.entries()) {
    const hash = await sha256(`${job.machine_key}|${job.source_url ?? job.source_hash}|${content}`);
    const inserted = await getSupabase().from("machine_docs").insert({
      machine_brand: job.machine_brand, machine_model: job.machine_model,
      machine_key: job.machine_key, content, embedding: vectors[index], source: "manual",
      source_url: job.source_url, source_hash: hash, source_job_id: job.id,
    });
    if (inserted.error && inserted.error.code !== "23505") throw inserted.error;
  }
  return parts.length;
}

export async function processOneKnowledgeJob(): Promise<boolean> {
  const db = getSupabase();
  const { data, error } = await db.rpc("claim_machine_knowledge_job");
  if (error) throw error;
  const job = (data?.[0] ?? null) as Job | null;
  if (!job) return false;
  try {
    if (job.kind === "discovery") await discover(job);
    else await ingest(job);
    const updated = await db.from("machine_knowledge_jobs").update({
      status: "complete", lease_until: null, last_error: null,
      updated_at: new Date().toISOString(),
    }).eq("id", job.id);
    if (updated.error) throw updated.error;
  } catch (cause) {
    const retry = job.attempts < 3;
    await db.from("machine_knowledge_jobs").update({
      status: retry ? "pending" : "failed", lease_until: null,
      next_attempt_at: new Date(Date.now() + Math.min(60_000 * 2 ** job.attempts, 3_600_000)).toISOString(),
      last_error: cause instanceof Error ? cause.message.slice(0, 180) : "Unknown error",
      updated_at: new Date().toISOString(),
    }).eq("id", job.id);
  }
  return true;
}
