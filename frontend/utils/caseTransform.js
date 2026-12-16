// The UI uses camelCase; FastAPI/Pydantic typically uses snake_case.
// apiClient converts automatically so components never care.

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype;

const camelToSnake = (key) => key.replace(/[A-Z]/g, (letter) => `_${letter.toLowerCase()}`);
const snakeToCamel = (key) => key.replace(/_([a-z0-9])/g, (_, char) => char.toUpperCase());

function transformKeys(value, transformKey) {
  if (Array.isArray(value)) return value.map((item) => transformKeys(item, transformKey));
  if (!isPlainObject(value)) return value;
  return Object.fromEntries(
    Object.entries(value).map(([key, inner]) => [transformKey(key), transformKeys(inner, transformKey)])
  );
}

export const toSnakeCase = (value) => transformKeys(value, camelToSnake);
export const toCamelCase = (value) => transformKeys(value, snakeToCamel);
