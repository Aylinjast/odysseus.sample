import { USE_MOCK, request } from "./apiClient";
import * as profileAdapter from "@/mocks/profileAdapter";
import { normalizeUser } from "@/models/user";

export async function updateProfile(patch) {
  if (USE_MOCK) return normalizeUser(await profileAdapter.updateProfile(patch));
  return normalizeUser(await request("/users/me", { method: "PATCH", body: patch }));
}

export async function updatePreferences(patch) {
  if (USE_MOCK) return normalizeUser(await profileAdapter.updatePreferences(patch));
  return normalizeUser(await request("/users/me/preferences", { method: "PATCH", body: patch }));
}
