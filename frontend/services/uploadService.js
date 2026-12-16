// Image upload gateway. In mock mode downscales to a browser data URL;
// in FastAPI mode sends multipart/form-data to POST /uploads/images.
import { USE_MOCK, request } from "./apiClient";
import * as uploadAdapter from "@/mocks/uploadAdapter";

export async function uploadImage(file, { scope = "avatar" } = {}) {
  if (USE_MOCK) return uploadAdapter.uploadImage(file, { scope });
  const formData = new FormData();
  formData.append("file", file);
  formData.append("scope", scope);
  return request("/uploads/images", { method: "POST", formData });
}
