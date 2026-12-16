// Client-side image validation + downscaling for avatars.
// NOTE: a browser preview/data URL is NOT server storage. Phase 2 routes real uploads
// through services/uploadService.js (FastAPI multipart).

export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function validateImageFile(file, { maxBytes = AVATAR_MAX_BYTES, types = IMAGE_TYPES } = {}) {
  if (!file || !types.includes(file.type) || file.size > maxBytes) return "profile.avatarInvalid";
  return null;
}

export function readImageAsDataUrl(file, { maxDimension = 256, quality = 0.85 } = {}) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(reader.error);
    reader.onload = () => {
      const image = new Image();
      image.onerror = () => reject(new Error("Invalid image"));
      image.onload = () => {
        const scale = Math.min(1, maxDimension / Math.max(image.width, image.height));
        const width = Math.max(1, Math.round(image.width * scale));
        const height = Math.max(1, Math.round(image.height * scale));
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        canvas.getContext("2d").drawImage(image, 0, 0, width, height);
        const outputType = file.type === "image/png" ? "image/png" : "image/jpeg";
        resolve(canvas.toDataURL(outputType, quality));
      };
      image.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
