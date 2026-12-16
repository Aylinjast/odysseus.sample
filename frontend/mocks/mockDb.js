import { ApiError } from "@/services/apiError";
import { readStorage, writeStorage } from "@/utils/storage";
import { STORAGE_KEYS } from "@/utils/storageKeys";
import { DEFAULT_PREFERENCES } from "@/models/user";
import { MOCK_LATENCY_MS } from "./config";

const EMPTY_DB = {
  users: [],
  organizations: [],
  memberships: [],
  departments: [],
  teams: [],
  columns: [],
  projects: [],
  tasks: [],
  comments: [],
  chatChannels: [],
  chatMessages: [],
  notifications: [],
};

export const delay = (ms = MOCK_LATENCY_MS) => new Promise((resolve) => setTimeout(resolve, ms));

export function readDb() {
  return { ...EMPTY_DB, ...readStorage(STORAGE_KEYS.mockDb, {}) };
}

export function mutateDb(fn) {
  const db = readDb();
  const result = fn(db);
  if (!writeStorage(STORAGE_KEYS.mockDb, db)) {
    throw new ApiError("storage_full", "Browser storage is full", 507);
  }
  return result;
}

export function toPublicUser(record) {
  const { password, ...rest } = record;
  return { ...rest, preferences: { ...DEFAULT_PREFERENCES, ...(record.preferences ?? {}) } };
}

export function getSessionUserId() {
  return readStorage(STORAGE_KEYS.session, null)?.userId ?? null;
}

export function requireSessionUserId() {
  const userId = getSessionUserId();
  if (!userId) throw new ApiError("unauthorized", "Not signed in", 401);
  return userId;
}
