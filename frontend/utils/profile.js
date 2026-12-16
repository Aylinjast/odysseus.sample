// Pure helpers over the single profile data source (AuthContext.user).

export function getDisplayName(user) {
  if (!user) return "";
  const fullName = [user.firstName, user.lastName].filter(Boolean).join(" ").trim();
  return (user.displayName || fullName || "").trim();
}

export function getInitials(name) {
  const words = String(name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1) return Array.from(words[0])[0].toUpperCase();
  return (Array.from(words[0])[0] + Array.from(words[words.length - 1])[0]).toUpperCase();
}

const COMPLETION_FIELDS = ["firstName", "lastName", "jobTitle", "phone", "bio", "avatarUrl"];

export function getProfileCompletion(user) {
  const total = COMPLETION_FIELDS.length;
  const filled = COMPLETION_FIELDS.filter((field) => Boolean(String(user?.[field] ?? "").trim())).length;
  return { filled, total, fraction: filled / total, isComplete: filled === total };
}
