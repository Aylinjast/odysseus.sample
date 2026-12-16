// Backend contract (FastAPI):
//   POST /auth/login       { email, password } -> { accessToken, user }
//   POST /auth/register    { name, email, password, preferences } -> { accessToken, user }
//   POST /auth/otp/request { phone } -> { sent: true, expiresIn }
//   POST /auth/otp/verify  { phone, code, preferences } -> { accessToken, user }
//   POST /auth/logout      -> 204
//   GET  /auth/me          -> user
import { USE_MOCK, clearAuthToken, getAuthToken, request, setAuthToken } from "./apiClient";
import { ApiError } from "./apiError";
import * as authAdapter from "@/mocks/authAdapter";
import { normalizeUser } from "@/models/user";

export async function signIn({ email, password }) {
  if (USE_MOCK) return normalizeUser(await authAdapter.signIn({ email, password }));
  const data = await request("/auth/login", { method: "POST", body: { email, password }, auth: false });
  setAuthToken(data.accessToken);
  return normalizeUser(data.user);
}

export async function signUp({ name, email, password, preferences }) {
  if (USE_MOCK) return normalizeUser(await authAdapter.signUp({ name, email, password, preferences }));
  const data = await request("/auth/register", {
    method: "POST",
    body: { name, email, password, preferences },
    auth: false,
  });
  setAuthToken(data.accessToken);
  return normalizeUser(data.user);
}

export async function requestOtp({ phone }) {
  if (USE_MOCK) return authAdapter.requestOtp({ phone });
  return request("/auth/otp/request", { method: "POST", body: { phone }, auth: false });
}

export async function verifyOtp({ phone, code, preferences }) {
  if (USE_MOCK) return normalizeUser(await authAdapter.verifyOtp({ phone, code, preferences }));
  const data = await request("/auth/otp/verify", {
    method: "POST",
    body: { phone, code, preferences },
    auth: false,
  });
  setAuthToken(data.accessToken);
  return normalizeUser(data.user);
}

export async function signOut() {
  if (USE_MOCK) return authAdapter.signOut();
  try {
    await request("/auth/logout", { method: "POST" });
  } finally {
    clearAuthToken();
  }
}

export async function getCurrentUser() {
  if (USE_MOCK) return normalizeUser(await authAdapter.getCurrentUser());
  if (!getAuthToken()) return null;
  try {
    return normalizeUser(await request("/auth/me"));
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      clearAuthToken();
      return null;
    }
    throw error;
  }
}
