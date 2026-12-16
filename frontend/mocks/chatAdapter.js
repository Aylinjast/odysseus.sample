import { ApiError } from "@/services/apiError";
import { PERSONAL_WORKSPACE_ID } from "@/models/constants";
import { createId } from "@/utils/id";
import { getDisplayName } from "@/utils/profile";
import { delay, mutateDb, readDb, requireSessionUserId } from "./mockDb";

// Lists workspace channels and ensures a default channel exists.
export async function listChannels({ workspaceId = PERSONAL_WORKSPACE_ID }) {
  await delay();
  const userId = requireSessionUserId();
  return mutateDb((db) => {
    let channels = db.chatChannels.filter((c) =>
      workspaceId === PERSONAL_WORKSPACE_ID
        ? c.workspaceId === PERSONAL_WORKSPACE_ID && c.createdBy === userId
        : c.workspaceId === workspaceId
    );
    if (channels.length === 0) {
      const def = {
        id: createId("chn"),
        workspaceId,
        createdBy: userId,
        name: workspaceId === PERSONAL_WORKSPACE_ID ? "یادداشت‌های شخصی" : "عمومی",
        description:
          workspaceId === PERSONAL_WORKSPACE_ID
            ? "فضای ثبت یادداشت‌ها و گفتگوهای سریع شخصی"
            : "کانال گفتگوی عمومی اعضای سازمان",
        teamId: null,
        isDefault: true,
        createdAt: new Date().toISOString(),
      };
      db.chatChannels.push(def);
      channels = [def];
    }
    return channels.map((c) => ({
      ...c,
      messageCount: db.chatMessages.filter((m) => m.channelId === c.id).length,
    }));
  });
}

// Creates a new chat channel.
export async function createChannel({ workspaceId = PERSONAL_WORKSPACE_ID, name, description = "" }) {
  await delay();
  const userId = requireSessionUserId();
  if (!String(name ?? "").trim()) throw new ApiError("validation_error", "Channel name required", 422);
  return mutateDb((db) => {
    const channel = {
      id: createId("chn"),
      workspaceId,
      createdBy: userId,
      name: name.trim(),
      description: String(description ?? "").trim(),
      teamId: null,
      isDefault: false,
      createdAt: new Date().toISOString(),
    };
    db.chatChannels.push(channel);
    return { ...channel, messageCount: 0 };
  });
}

// Deletes a non-default chat channel and its messages.
export async function deleteChannel(channelId) {
  await delay();
  requireSessionUserId();
  return mutateDb((db) => {
    db.chatChannels = db.chatChannels.filter((c) => c.id !== channelId || c.isDefault);
    db.chatMessages = db.chatMessages.filter((m) => m.channelId !== channelId);
    return null;
  });
}

// Lists chronological messages inside a channel.
export async function listMessages(channelId) {
  await delay();
  requireSessionUserId();
  const db = readDb();
  return db.chatMessages
    .filter((m) => m.channelId === channelId)
    .map((m) => {
      const u = db.users.find((item) => item.id === m.authorId);
      return {
        ...m,
        authorName: getDisplayName(u) || u?.email || m.authorId,
        authorAvatar: u?.avatarUrl ?? null,
      };
    });
}

// Posts a new message to a channel.
export async function postMessage({ channelId, body }) {
  await delay();
  const userId = requireSessionUserId();
  if (!String(body ?? "").trim()) throw new ApiError("validation_error", "Message body required", 422);
  return mutateDb((db) => {
    const u = db.users.find((item) => item.id === userId);
    const msg = {
      id: createId("cmsg"),
      channelId,
      authorId: userId,
      body: body.trim(),
      createdAt: new Date().toISOString(),
    };
    db.chatMessages.push(msg);
    return {
      ...msg,
      authorName: getDisplayName(u) || u?.email || userId,
      authorAvatar: u?.avatarUrl ?? null,
    };
  });
}
