import { delay, mutateDb, readDb, requireSessionUserId } from "./mockDb";

export async function listNotifications() {
  await delay(60);
  const userId = requireSessionUserId();
  return readDb()
    .notifications.filter((item) => item.userId === userId)
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

export async function markAllRead() {
  await delay(40);
  const userId = requireSessionUserId();
  return mutateDb((db) => {
    db.notifications.forEach((item) => {
      if (item.userId === userId) item.read = true;
    });
    return null;
  });
}
