import { ApiError } from "@/services/apiError";
import { readImageAsDataUrl, validateImageFile } from "@/utils/image";
import { delay } from "./mockDb";

export async function uploadImage(file, { scope = "avatar" } = {}) {
  await delay(150);
  const errorKey = validateImageFile(file);
  if (errorKey) {
    throw new ApiError("invalid_image", errorKey, 422);
  }
  const maxDimension = scope === "logo" ? 320 : 256;
  const url = await readImageAsDataUrl(file, { maxDimension });
  return { url };
}
