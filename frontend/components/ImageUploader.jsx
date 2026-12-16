"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import * as uploadService from "@/services/uploadService";
import { validateImageFile } from "@/utils/image";
import { useToast } from "@/context/ToastContext";
import { getErrorMessageKey } from "@/utils/errors";
import Button from "./Button";

// Reusable image upload button wired to uploadService (FastAPI multipart in production, data URL in mock).
export default function ImageUploader({
  scope = "logo",
  hasImage = false,
  uploadLabel,
  removeLabel,
  onUploaded,
  onRemoved,
}) {
  const t = useTranslations();
  const { showToast } = useToast();
  const inputRef = useRef(null);
  const [uploading, setUploading] = useState(false);

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const validationKey = validateImageFile(file);
    if (validationKey) {
      showToast(t(validationKey), { type: "error" });
      return;
    }

    setUploading(true);
    try {
      const result = await uploadService.uploadImage(file, { scope });
      await onUploaded?.(result.url);
    } catch (err) {
      showToast(t(getErrorMessageKey(err)), { type: "error" });
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="inline-stack">
      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        onChange={handleFileChange}
      />
      <Button
        variant="secondary"
        size="sm"
        loading={uploading}
        onClick={() => inputRef.current?.click()}
      >
        {uploadLabel}
      </Button>
      {hasImage && onRemoved && (
        <Button variant="ghost" size="sm" disabled={uploading} onClick={onRemoved}>
          {removeLabel}
        </Button>
      )}
    </div>
  );
}
