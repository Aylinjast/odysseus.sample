import { createId } from "@/utils/id";
import { delay } from "./mockDb";

export async function sendMessage() {
  await delay(700);
  return {
    id: createId("msg"),
    role: "assistant",
    messageKey: "chatWidget.mockReply",
    createdAt: new Date().toISOString(),
  };
}
