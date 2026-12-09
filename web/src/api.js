import { resolveApiBase } from "./apiBase.js";
import { supabase } from "./lib/supabase.js";
const CHAT_UI_CLEARED_KEY = "tailor_chat_ui_cleared";

const CHAT_TIMEOUT_MS = 90000;
const TRANSCRIBE_TIMEOUT_MS = 60000;
const SPEAK_TIMEOUT_MS = 120000;

function apiBase() {
  const hostname =
    typeof window !== "undefined" ? window.location.hostname : "";
  return resolveApiBase(import.meta.env.VITE_SERVER_API_URL, hostname);
}

async function authHeaders() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error || !session?.access_token) throw new Error("Your session has expired. Please sign in again.");
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${session.access_token}`,
  };
}

async function throwApiError(response, fallback) {
  const payload = await response.json().catch(() => null);
  const code = payload?.error?.code;
  const friendlyMessages = {
    unauthorized: "Your session has expired. Please sign in again.",
    forbidden: "Your account does not have access to this action.",
    origin_not_allowed: "This website is not authorized to use the API.",
    rate_limit_exceeded: "Too many requests. Please wait a moment and try again.",
    rate_limiter_unavailable: "The service is temporarily busy. Please try again shortly.",
    ai_provider_timeout: "AI മറുപടി നൽകാൻ വൈകുന്നു. കുറച്ച് കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കൂ.",
    embedding_timeout: "AI സേവനം പ്രതികരിക്കാൻ വൈകുന്നു. കുറച്ച് കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കൂ.",
    ai_provider_rate_limited: "AI സേവനത്തിന്റെ പരിധി താൽക്കാലികമായി കഴിഞ്ഞു. കുറച്ച് കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കൂ.",
    embedding_rate_limited: "AI സേവനത്തിന്റെ പരിധി താൽക്കാലികമായി കഴിഞ്ഞു. കുറച്ച് കഴിഞ്ഞ് വീണ്ടും ശ്രമിക്കൂ.",
    internal_error: "Something went wrong while processing your request. Please try again.",
  };
  const error = new Error(
    friendlyMessages[code] || payload?.error?.message ||
      (typeof payload?.error === "string" ? payload.error : fallback),
  );
  error.httpStatus = response.status;
  error.code = code;
  throw error;
}

async function fetchWithTimeout(url, options, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  const externalSignal = options?.signal;

  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timeout);
      throw new DOMException("Aborted", "AbortError");
    }
    externalSignal.addEventListener("abort", () => controller.abort(), {
      once: true,
    });
  }

  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } catch (error) {
    if (timedOut) {
      const timeoutError = new Error("The request timed out. Please try again.");
      timeoutError.name = "TimeoutError";
      throw timeoutError;
    }
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

export function isChatUiCleared(userId) {
  return localStorage.getItem(`${CHAT_UI_CLEARED_KEY}:${userId}`) === "true";
}

export function setChatUiCleared(userId, cleared) {
  if (cleared) {
    localStorage.setItem(`${CHAT_UI_CLEARED_KEY}:${userId}`, "true");
  } else {
    localStorage.removeItem(`${CHAT_UI_CLEARED_KEY}:${userId}`);
  }
}

export async function checkServerHealth() {
  const res = await fetchWithTimeout(`${apiBase()}/api/health`, {}, 5000);
  if (!res.ok) throw new Error(`Health check failed (${res.status})`);
  return true;
}

export async function fetchProfile() {
  const res = await fetchWithTimeout(`${apiBase()}/api/profile`, { headers: await authHeaders() }, 15000);
  if (!res.ok) await throwApiError(res, `Profile request failed (${res.status})`);
  return res.json();
}

export async function saveProfile(profile) {
  const res = await fetchWithTimeout(`${apiBase()}/api/profile`, {
    method: "PUT",
    headers: await authHeaders(),
    body: JSON.stringify(profile),
  }, 15000);
  if (!res.ok) await throwApiError(res, `Profile save failed (${res.status})`);
  return res.json();
}

export async function fetchChatHistory({ signal } = {}) {
  const res = await fetchWithTimeout(`${apiBase()}/api/history`, { headers: await authHeaders(), signal }, 15000);
  if (!res.ok) await throwApiError(res, `History fetch failed (${res.status})`);

  return res.json();
}

async function clientRequest(path, method = "GET", body) {
  const res = await fetchWithTimeout(`${apiBase()}/api${path}`, {
    method,
    headers: await authHeaders(),
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  }, 15000);
  if (!res.ok) await throwApiError(res, `Client request failed (${res.status})`);
  return res.json();
}

export const listClients = () => clientRequest("/clients");
export const getClient = (id) => clientRequest(`/clients/${encodeURIComponent(id)}`);
export const createClient = (name) => clientRequest("/clients", "POST", { name });
export const updateClient = (id, name) => clientRequest(`/clients/${encodeURIComponent(id)}`, "PATCH", { name });
export const deleteClient = (id) => clientRequest(`/clients/${encodeURIComponent(id)}`, "DELETE");
export const createJob = (clientId, job) => clientRequest(`/clients/${encodeURIComponent(clientId)}/jobs`, "POST", job);
export const updateJob = (id, job) => clientRequest(`/jobs/${encodeURIComponent(id)}`, "PUT", job);
export const deleteJob = (id) => clientRequest(`/jobs/${encodeURIComponent(id)}`, "DELETE");

export async function sendChatMessage({ text, imageBase64, imageMimeType, confirmedManualModel, signal }) {
  const res = await fetchWithTimeout(
    `${apiBase()}/api/chat`,
    {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({
        text,
        imageBase64: imageBase64 || null,
        imageMimeType: imageMimeType || null,
        confirmedManualModel: confirmedManualModel || null,
      }),
      signal,
    },
    CHAT_TIMEOUT_MS
  );

  if (!res.ok) {
    await throwApiError(res, `Server error (${res.status})`);
  }

  return res.json();
}

export async function transcribeAudio({ audioBase64, mimeType, signal }) {
  const res = await fetchWithTimeout(
    `${apiBase()}/api/transcribe`,
    {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({
        audioBase64,
        mimeType: mimeType || "audio/webm",
      }),
      signal,
    },
    TRANSCRIBE_TIMEOUT_MS
  );

  if (!res.ok) {
    await throwApiError(res, `Transcription failed (${res.status})`);
  }

  const data = await res.json();
  if (!data.transcript?.trim()) {
    throw new Error("Empty transcript");
  }

  return data;
}

export async function fetchSpeechAudio({ text, signal }) {
  const res = await fetchWithTimeout(
    `${apiBase()}/api/speak`,
    {
      method: "POST",
      headers: await authHeaders(),
      body: JSON.stringify({ text }),
      signal,
    },
    SPEAK_TIMEOUT_MS
  );

  if (!res.ok) {
    await throwApiError(res, `Speech failed (${res.status})`);
  }

  return res.json();
}

/** Read a File as raw base64 (no data: prefix). */
export function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || "");
      const comma = result.indexOf(",");
      resolve(comma >= 0 ? result.slice(comma + 1) : result);
    };
    reader.onerror = () => reject(reader.error || new Error("Failed to read file"));
    reader.readAsDataURL(file);
  });
}
