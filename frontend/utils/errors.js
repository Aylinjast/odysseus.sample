import { ApiError } from "@/services/apiError";

const ERROR_MESSAGE_KEYS = {
  invalid_credentials: "auth.invalidCredentials",
  email_taken: "auth.emailTaken",
  invalid_invite_code: "workspace.joinModal.invalidCode",
  invalid_otp: "auth.invalidOtp",
  invalid_phone: "auth.invalidPhone",
};

// Maps an error thrown by a service to a translation key.
export function getErrorMessageKey(error) {
  if (error instanceof ApiError && ERROR_MESSAGE_KEYS[error.code]) {
    return ERROR_MESSAGE_KEYS[error.code];
  }
  return "common.errorGeneric";
}
