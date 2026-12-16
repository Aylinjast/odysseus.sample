import { ApiError } from "@/services/apiError";
import { PREFERENCE_KEYS, PROFILE_FIELDS } from "@/models/user";
import { delay, mutateDb, requireSessionUserId, toPublicUser } from "./mockDb";

function findUser(db, userId) {
  const user = db.users.find((item) => item.id === userId);
  if (!user) throw new ApiError("unauthorized", "Unknown session", 401);
  return user;
}

export async function updateProfile(patch) {
  await delay();
  const userId = requireSessionUserId();
  return mutateDb((db) => {
    const user = findUser(db, userId);
    PROFILE_FIELDS.forEach((field) => {
      if (field in patch) user[field] = patch[field];
    });
    return toPublicUser(user);
  });
}

export async function updatePreferences(patch) {
  await delay(40);
  const userId = requireSessionUserId();
  return mutateDb((db) => {
    const user = findUser(db, userId);
    user.preferences = { ...(user.preferences ?? {}) };
    PREFERENCE_KEYS.forEach((key) => {
      if (key in patch) user.preferences[key] = patch[key];
    });
    return toPublicUser(user);
  });
}
