import { AppError } from "@/shared/errors/app-error";

export const ALLOWED_EDUCATIONAL_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
]);

export const MAX_EDUCATIONAL_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

export interface UploadMetadataInput {
  name: string;
  type: string;
  size: number;
}

export function validateEducationalUpload(file: UploadMetadataInput): {
  safeExtension: string;
} {
  if (!ALLOWED_EDUCATIONAL_MIME_TYPES.has(file.type)) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Unsupported file type. Allowed formats: PNG, JPEG, WEBP, and PDF."
    );
  }

  if (file.size <= 0 || file.size > MAX_EDUCATIONAL_UPLOAD_BYTES) {
    throw new AppError(
      "VALIDATION_ERROR",
      "File size must be greater than 0 bytes and at most 5 MB."
    );
  }

  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const allowedExts = new Set(["png", "jpg", "jpeg", "webp", "pdf"]);
  if (!allowedExts.has(ext)) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Invalid file extension for educational upload."
    );
  }

  return { safeExtension: ext };
}

export function assertMagicBytesMatchMime(
  bytes: Uint8Array,
  mimeType: string
): void {
  if (bytes.length < 4) {
    throw new AppError(
      "VALIDATION_ERROR",
      "Uploaded file is empty or corrupted."
    );
  }

  if (mimeType === "image/png") {
    const isPng =
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47;
    if (!isPng) {
      throw new AppError(
        "VALIDATION_ERROR",
        "File contents do not match a valid PNG signature."
      );
    }
    return;
  }

  if (mimeType === "image/jpeg") {
    const isJpeg =
      bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
    if (!isJpeg) {
      throw new AppError(
        "VALIDATION_ERROR",
        "File contents do not match a valid JPEG signature."
      );
    }
    return;
  }

  if (mimeType === "image/webp") {
    const isRiff =
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46;
    const isWebp =
      bytes.length >= 12 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50;
    if (!isRiff || !isWebp) {
      throw new AppError(
        "VALIDATION_ERROR",
        "File contents do not match a valid WEBP signature."
      );
    }
    return;
  }

  if (mimeType === "application/pdf") {
    const isPdf =
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46;
    if (!isPdf) {
      throw new AppError(
        "VALIDATION_ERROR",
        "File contents do not match a valid PDF signature."
      );
    }
  }
}
