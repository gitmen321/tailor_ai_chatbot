import type { runAgent as runAgentFunction } from "../agent.ts";
import type {
  loadRecentHistory as loadHistoryFunction,
  saveMessage as saveMessageFunction,
} from "../db.ts";
import { logRequest } from "../logger.ts";
import { handleClientChat } from "./clientChatService.ts";

type ChatProfile = {
  name: string | null;
  machine_brand: string | null;
  machine_model: string | null;
  preferred_language?: string | null;
};
type ChatDependencies = {
  saveMessage: typeof saveMessageFunction;
  loadRecentHistory: typeof loadHistoryFunction;
  runAgent: typeof runAgentFunction;
  handleClientChat?: typeof handleClientChat;
};

export async function runChatUseCase(
  deps: ChatDependencies,
  input: {
    conversationId: string;
    text: string;
    imageBase64: string | null;
    imageMimeType: string | null;
    requestId?: string;
    ownerAuthUserId?: string;
    userProfile?: ChatProfile;
    confirmedManualModel?: string;
  },
) {
  const {
    conversationId,
    text,
    imageBase64,
    imageMimeType,
    requestId,
    ownerAuthUserId,
    userProfile,
    confirmedManualModel,
  } = input;
  await deps.saveMessage(
    conversationId,
    "user",
    text,
    imageBase64 ? "image" : null,
  );
  const recentHistory = await deps.loadRecentHistory(conversationId, 20);
  let clientAction: Awaited<ReturnType<typeof handleClientChat>> = null;
  if (ownerAuthUserId && deps.handleClientChat) {
    try {
      clientAction = await deps.handleClientChat(ownerAuthUserId, text, recentHistory.slice(0, -1));
    } catch (error) {
      logRequest({ event: "client_chat_failed", requestId, errorType: error instanceof Error ? error.name : "unknown" });
      if (/client|measurement|order|measure|അളവ്|ക്ലയന്റ്|കസ്റ്റമർ/i.test(text)) {
        clientAction = { reply: "ഇപ്പോൾ ക്ലയന്റ് വിവരങ്ങൾ തുറക്കാനായില്ല. വീണ്ടും ശ്രമിക്കൂ. ഈ സന്ദേശത്തിലെ വിവരങ്ങൾ സേവ് ചെയ്തിട്ടില്ല." };
      }
    }
  }
  const { reply, videos, machineSuggestion } = (clientAction?.reply ? { ...clientAction, reply: clientAction.reply, videos: [] as unknown[], machineSuggestion: undefined } : await deps.runAgent({
    text,
    recentHistory,
    imageBase64,
    imageMimeType,
    requestId,
    ownerAuthUserId,
    userProfile,
    confirmedManualModel,
    clientContext: clientAction?.context,
  }));
  try {
    await deps.saveMessage(conversationId, "assistant", reply, null, {
      videos: videos ?? [],
      ...(machineSuggestion ? { machineSuggestion, question: text } : {}),
      ...(clientAction?.clientId ? { clientId: clientAction.clientId, jobId: clientAction.jobId } : {}),
    });
  } catch (error) {
    // The generated answer is still useful; persistence trouble must not turn it
    // into a failed chat response. Keep user content out of production logs.
    logRequest({
      event: "assistant_message_save_failed",
      requestId,
      errorType: error instanceof Error ? error.name : "unknown",
    });
  }
  return {
    reply,
    videos: videos ?? [],
    ...(machineSuggestion ? { machineSuggestion } : {}),
    ...(clientAction?.clientId ? { clientId: clientAction.clientId, jobId: clientAction.jobId } : {}),
  };
}
