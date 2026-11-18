export interface ChatContext {
  task?: string;
  datasetId?: string;
  datasetName?: string;
  organizationId?: string;
}

export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface ChatResponse {
  success: boolean;
  reply: string;
  suggestions: string[];
}

const ML_API_URL = import.meta.env.VITE_ML_API_URL ?? "http://127.0.0.1:8000";

export async function sendChatMessage(
  message: string,
  history: ChatMessage[],
  context?: ChatContext,
): Promise<ChatResponse> {
  const response = await fetch(`${ML_API_URL.replace(/\/+$/, "")}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message,
      history,
      context: context
        ? {
            task: context.task,
            dataset_id: context.datasetId,
            dataset_name: context.datasetName,
            organization_id: context.organizationId,
          }
        : null,
    }),
  });

  const payload: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const detail =
      payload && typeof payload === "object" && "detail" in payload
        ? String(payload.detail)
        : "Unable to reach the AI assistant.";
    throw new Error(detail);
  }

  if (!payload || typeof payload !== "object" || !("reply" in payload)) {
    throw new Error("The AI assistant returned an unexpected response.");
  }

  return payload as ChatResponse;
}
