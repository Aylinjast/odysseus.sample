import { USE_MOCK, request } from "./apiClient";
import * as notificationAdapter from "@/mocks/notificationAdapter";

export async function listNotifications() {
  if (USE_MOCK) return notificationAdapter.listNotifications();
  return request("/notifications");
}

export async function markAllNotificationsRead() {
  if (USE_MOCK) return notificationAdapter.markAllRead();
  return request("/notifications/read-all", { method: "POST" });
}
