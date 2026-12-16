import { ApiError } from "@/services/apiError";
import { createId } from "@/utils/id";
import { removeStorage, writeStorage } from "@/utils/storage";
import { STORAGE_KEYS } from "@/utils/storageKeys";
import { DEFAULT_PREFERENCES } from "@/models/user";
import { extractIranPhoneDigits, isValidIranMobile } from "@/utils/phone";
import { normalizeDigits } from "@/utils/validation";
import { delay, getSessionUserId, mutateDb, readDb, toPublicUser } from "./mockDb";

const DEMO_OTP_CODE = "123456";
const normalizeEmail = (email) => String(email ?? "").trim().toLowerCase();

function startSession(userId) {
  writeStorage(STORAGE_KEYS.session, { userId });
}

export async function signUp({ name, email, password, preferences }) {
  await delay();
  return mutateDb((db) => {
    const normalizedEmail = normalizeEmail(email);
    if (db.users.some((user) => user.email === normalizedEmail)) {
      throw new ApiError("email_taken", "Email already registered", 409);
    }

    const fullName = String(name ?? "").trim();
    const [firstName = "", ...rest] = fullName.split(/\s+/);
    const record = {
      id: createId("usr"),
      email: normalizedEmail,
      password,
      firstName,
      lastName: rest.join(" "),
      displayName: fullName,
      phone: "",
      jobTitle: "",
      bio: "",
      avatarUrl: null,
      onboardingCompleted: false,
      preferences: { ...DEFAULT_PREFERENCES, ...(preferences ?? {}) },
      createdAt: new Date().toISOString(),
    };
    db.users.push(record);
    startSession(record.id);
    return toPublicUser(record);
  });
}

export async function signIn({ email, password }) {
  await delay();
  const user = readDb().users.find((item) => item.email === normalizeEmail(email));
  if (!user || user.password !== password) {
    throw new ApiError("invalid_credentials", "Incorrect email or password", 401);
  }
  startSession(user.id);
  return toPublicUser(user);
}

export async function requestOtp({ phone }) {
  await delay();
  const normalized = extractIranPhoneDigits(phone);
  if (!isValidIranMobile(normalized)) {
    throw new ApiError("invalid_phone", "Invalid Iranian mobile number", 422);
  }
  return { sent: true, expiresIn: 120 };
}

export async function verifyOtp({ phone, code, preferences }) {
  await delay();
  const normalizedPhone = extractIranPhoneDigits(phone);
  if (!isValidIranMobile(normalizedPhone)) {
    throw new ApiError("invalid_phone", "Invalid Iranian mobile number", 422);
  }
  if (normalizeDigits(code).trim() !== DEMO_OTP_CODE) {
    throw new ApiError("invalid_otp", "Invalid verification code", 401);
  }

  return mutateDb((db) => {
    let user = db.users.find((item) => item.phone === normalizedPhone);
    if (!user) {
      user = {
        id: createId("usr"),
        email: "",
        password: "",
        firstName: "",
        lastName: "",
        displayName: "",
        phone: normalizedPhone,
        jobTitle: "",
        bio: "",
        avatarUrl: null,
        onboardingCompleted: false,
        preferences: { ...DEFAULT_PREFERENCES, ...(preferences ?? {}) },
        createdAt: new Date().toISOString(),
      };
      db.users.push(user);
    }
    startSession(user.id);
    return toPublicUser(user);
  });
}

export async function signOut() {
  await delay(40);
  removeStorage(STORAGE_KEYS.session);
  return null;
}

export async function getCurrentUser() {
  const userId = getSessionUserId();
  if (!userId) return null;
  const user = readDb().users.find((item) => item.id === userId);
  return user ? toPublicUser(user) : null;
}
