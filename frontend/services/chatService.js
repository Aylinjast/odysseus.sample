// Backend contract (FastAPI):
//   GET    /chats/channels?workspace_id=...        -> channel[]
//   POST   /chats/channels                         -> channel
//   DELETE /chats/channels/:channelId              -> 204
//   GET    /chats/channels/:channelId/messages     -> message[]
//   POST   /chats/channels/:channelId/messages     -> message
import { USE_MOCK, request } from "./apiClient";
import * as chatAdapter from "@/mocks/chatAdapter";

// Fetches all chat channels in the active workspace.
export async function listChannels({ workspaceId }) {
  if (USE_MOCK) return chatAdapter.listChannels({ workspaceId });
  const data = await request("/chats/channels", { query: { workspaceId } });
  return Array.isArray(data) ? data : [];
}

// Creates a new discussion channel.
export async function createChannel({ workspaceId, name, description = "" }) {
  if (USE_MOCK) return chatAdapter.createChannel({ workspaceId, name, description });
  return request("/chats/channels", { method: "POST", body: { workspaceId, name, description } });
}

// Deletes a custom channel and its messages.
export async function deleteChannel(channelId) {
  if (USE_MOCK) return chatAdapter.deleteChannel(channelId);
  return request(`/chats/channels/${encodeURIComponent(channelId)}`, { method: "DELETE" });
}

// Lists messages inside the selected channel.
export async function listMessages(channelId, { signal } = {}) {
  if (USE_MOCK) return chatAdapter.listMessages(channelId);
  const data = await request(`/chats/channels/${encodeURIComponent(channelId)}/messages`, { signal });
  return Array.isArray(data) ? data : [];
}

// Posts a message to the selected channel.
export async function postMessage({ channelId, body }) {
  if (USE_MOCK) return chatAdapter.postMessage({ channelId, body });
  return request(`/chats/channels/${encodeURIComponent(channelId)}/messages`, {
    method: "POST",
    body: { body },
  });
}
