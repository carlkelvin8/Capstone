import { AppError } from "@/shared/errors/app-error";

export interface KeysetCursor {
  sortValue: string;
  id: string;
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export function encodeKeysetCursor(cursor: KeysetCursor): string {
  return Buffer.from(`${cursor.sortValue}\n${cursor.id}`, "utf8").toString("base64url");
}

export function decodeKeysetCursor(raw: string | undefined): KeysetCursor | null {
  if (!raw) return null;
  if (raw.length > 256 || !/^[a-zA-Z0-9_-]+$/.test(raw)) {
    throw new AppError("VALIDATION_ERROR", "The page cursor is invalid. Restart from the first page.");
  }

  try {
    const decoded = Buffer.from(raw, "base64url").toString("utf8");
    const separator = decoded.lastIndexOf("\n");
    const cursor = { sortValue: decoded.slice(0, separator), id: decoded.slice(separator + 1) };
    if (separator < 1 || !UUID_PATTERN.test(cursor.id) || encodeKeysetCursor(cursor) !== raw) {
      throw new Error("Invalid cursor payload");
    }
    return cursor;
  } catch {
    throw new AppError("VALIDATION_ERROR", "The page cursor is invalid. Restart from the first page.");
  }
}
