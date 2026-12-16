export class ApiError extends Error {
  constructor(code, message, status = 400, details = null) {
    super(message || code);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
    this.details = details;
  }
}
