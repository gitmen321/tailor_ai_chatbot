import { getSupabase } from "../infrastructure/supabaseClient.ts";
import { AppError } from "../errors.ts";

export type Measurement = { label: string; value: number; unit: "cm" | "in" };
export type JobInput = {
  garmentName: string;
  measurements: Measurement[];
  fabricColor: string;
  styleNotes: string;
  requirements: string;
  priceInr: number | null;
  dueDate: string | null;
  status: "draft" | "in_progress" | "ready" | "delivered";
};

function cleanText(value: unknown, max: number, field: string, required = false): string {
  if (typeof value !== "string") throw new AppError(400, "invalid_client_record", `${field} must be text.`);
  const text = value.trim();
  if ((required && !text) || text.length > max || /[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/.test(text)) {
    throw new AppError(400, "invalid_client_record", `${field} is invalid.`);
  }
  return text;
}

export function validateJob(body: Record<string, unknown>): JobInput {
  const measurements = body.measurements ?? [];
  if (!Array.isArray(measurements) || measurements.length > 60) {
    throw new AppError(400, "invalid_client_record", "Measurements must be a list of at most 60 entries.");
  }
  const cleaned = measurements.map((item, index) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw new AppError(400, "invalid_client_record", `Measurement ${index + 1} is invalid.`);
    }
    const row = item as Record<string, unknown>;
    const value = Number(row.value);
    if (!Number.isFinite(value) || value <= 0 || value > 1000 || !["cm", "in"].includes(String(row.unit))) {
      throw new AppError(400, "invalid_client_record", `Measurement ${index + 1} needs a positive value and unit.`);
    }
    return { label: cleanText(row.label, 60, "Measurement name", true), value, unit: row.unit as "cm" | "in" };
  });
  const price = body.priceInr === null || body.priceInr === "" || body.priceInr === undefined ? null : Number(body.priceInr);
  if (price !== null && (!Number.isFinite(price) || price < 0 || price > 99999999.99)) {
    throw new AppError(400, "invalid_client_record", "Price must be a non-negative INR amount.");
  }
  const dueDate = body.dueDate === null || body.dueDate === "" || body.dueDate === undefined ? null : String(body.dueDate);
  const parsedDue = dueDate ? new Date(`${dueDate}T00:00:00Z`) : null;
  if (dueDate && (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || !parsedDue || Number.isNaN(parsedDue.getTime()) || parsedDue.toISOString().slice(0, 10) !== dueDate)) {
    throw new AppError(400, "invalid_client_record", "Due date must be a valid date.");
  }
  const status = body.status ?? "draft";
  if (!["draft", "in_progress", "ready", "delivered"].includes(String(status))) {
    throw new AppError(400, "invalid_client_record", "Job status is invalid.");
  }
  return {
    garmentName: cleanText(body.garmentName ?? "Stitching job", 120, "Garment name", true),
    measurements: cleaned,
    fabricColor: cleanText(body.fabricColor ?? "", 300, "Fabric and color"),
    styleNotes: cleanText(body.styleNotes ?? "", 2000, "Style notes"),
    requirements: cleanText(body.requirements ?? "", 4000, "Requirements"),
    priceInr: price,
    dueDate,
    status: status as JobInput["status"],
  };
}

function jobColumns(input: JobInput) {
  return {
    garment_name: input.garmentName,
    measurements: input.measurements,
    fabric_color: input.fabricColor,
    style_notes: input.styleNotes,
    requirements: input.requirements,
    price_inr: input.priceInr,
    due_date: input.dueDate,
    status: input.status,
    updated_at: new Date().toISOString(),
  };
}

function dbError(error: { message: string } | null) {
  if (error) throw new AppError(503, "client_store_unavailable", "Client records are unavailable. Please try again.");
}

export async function listClients(owner: string) {
  const { data, error } = await getSupabase().from("tailor_clients")
    .select("id,name,created_at,updated_at,tailor_jobs(id,garment_name,status,due_date,updated_at)")
    .eq("owner_auth_user_id", owner).order("updated_at", { ascending: false });
  dbError(error);
  return data ?? [];
}

export async function getClient(owner: string, id: string) {
  const { data, error } = await getSupabase().from("tailor_clients")
    .select("id,name,created_at,updated_at,tailor_jobs(*)")
    .eq("owner_auth_user_id", owner).eq("id", id).maybeSingle();
  dbError(error);
  if (!data) throw new AppError(404, "not_found", "Client not found.");
  return data;
}

export async function createClient(owner: string, name: unknown) {
  const cleanName = cleanText(name, 100, "Client name", true);
  const { data, error } = await getSupabase().from("tailor_clients")
    .insert({ owner_auth_user_id: owner, name: cleanName }).select("*").single();
  dbError(error);
  return data;
}

export async function updateClient(owner: string, id: string, name: unknown) {
  const cleanName = cleanText(name, 100, "Client name", true);
  const { data, error } = await getSupabase().from("tailor_clients")
    .update({ name: cleanName, updated_at: new Date().toISOString() })
    .eq("owner_auth_user_id", owner).eq("id", id).select("*").maybeSingle();
  dbError(error);
  if (!data) throw new AppError(404, "not_found", "Client not found.");
  return data;
}

export async function deleteClient(owner: string, id: string) {
  await getClient(owner, id);
  const { error } = await getSupabase().from("tailor_clients").delete()
    .eq("owner_auth_user_id", owner).eq("id", id);
  dbError(error);
}

export async function createJob(owner: string, clientId: string, body: Record<string, unknown> | JobInput) {
  await getClient(owner, clientId);
  const input = validateJob(body as Record<string, unknown>);
  const { data, error } = await getSupabase().from("tailor_jobs")
    .insert({ owner_auth_user_id: owner, client_id: clientId, ...jobColumns(input) })
    .select("*").single();
  dbError(error);
  return data;
}

export async function getJob(owner: string, id: string) {
  const { data, error } = await getSupabase().from("tailor_jobs").select("*")
    .eq("owner_auth_user_id", owner).eq("id", id).maybeSingle();
  dbError(error);
  if (!data) throw new AppError(404, "not_found", "Job not found.");
  return data;
}

export async function updateJob(owner: string, id: string, body: Record<string, unknown> | JobInput) {
  await getJob(owner, id);
  const input = validateJob(body as Record<string, unknown>);
  const { data, error } = await getSupabase().from("tailor_jobs")
    .update(jobColumns(input)).eq("owner_auth_user_id", owner).eq("id", id)
    .select("*").maybeSingle();
  dbError(error);
  if (!data) throw new AppError(404, "not_found", "Job not found.");
  return data;
}

export async function deleteJob(owner: string, id: string) {
  await getJob(owner, id);
  const { error } = await getSupabase().from("tailor_jobs").delete()
    .eq("owner_auth_user_id", owner).eq("id", id);
  dbError(error);
}
