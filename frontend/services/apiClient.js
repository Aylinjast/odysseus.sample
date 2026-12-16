import { STORAGE_KEYS } from "@/utils/storageKeys";
import { readStorage, removeStorage, writeStorage } from "@/utils/storage";
import { toCamelCase, toSnakeCase } from "@/utils/caseTransform";
import { ApiError } from "./apiError";

export const USE_MOCK = process.env.NEXT_PUBLIC_USE_MOCK !== "false";
export const API_BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1";

export function getAuthToken() {
  return readStorage(STORAGE_KEYS.token, null);
}

export function setAuthToken(token) {
  writeStorage(STORAGE_KEYS.token, token);
}

export function clearAuthToken() {
  removeStorage(STORAGE_KEYS.token);
}

function parseErrorBody(status, body) {
  const detail = body?.detail;
  if (typeof detail === "string") return new ApiError(detail, detail, status);
  if (detail && typeof detail === "object" && !Array.isArray(detail)) {
    return new ApiError(detail.code || "request_failed", detail.message, status, detail);
  }
  if (Array.isArray(detail)) return new ApiError("validation_error", "Validation failed", status, detail);
  return new ApiError(status === 401 ? "unauthorized" : "request_failed", `HTTP ${status}`, status);
}

export async function request(path, { method = "GET", body, formData, query, auth = true, signal } = {}) {
  const url = new URL(`${API_BASE_URL}${path}`);
  if (query) {
    Object.entries(toSnakeCase(query)).forEach(([key, value]) => {
      if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
    });
  }

  const headers = { Accept: "application/json" };
  if (auth) {
    const token = getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
  }

  let payload;
  if (formData) {
    payload = formData;
  } else if (body !== undefined) {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(toSnakeCase(body));
  }

  let response;
  try {
    response = await fetch(url.toString(), { method, headers, body: payload, signal });
  } catch (error) {
    if (error?.name === "AbortError") throw error;
    throw new ApiError("network_error", "Network request failed", 0);
  }

  if (response.status === 204) return null;

  let json = null;
  try {
    json = await response.json();
  } catch {
    /* non-JSON body */
  }

  if (!response.ok) throw parseErrorBody(response.status, json);
  return toCamelCase(json);
}
