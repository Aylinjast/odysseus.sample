import { USE_MOCK, request } from "./apiClient";
import * as aiAdapter from "@/mocks/aiAdapter";

export async function sendMessage({ message, history, locale, workspaceId }) {
  if (USE_MOCK) return aiAdapter.sendMessage({ message, history, locale, workspaceId });
  return request("/ai/chat", { method: "POST", body: { message, history, locale, workspaceId } });
}
