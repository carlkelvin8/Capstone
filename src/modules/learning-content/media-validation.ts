import { AppError } from "@/shared/errors/app-error";

export const MEDIA_TYPES: Record<string, string> = {
  pdf: "application/pdf", png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg",
  webp: "image/webp", gif: "image/gif",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  mp4: "video/mp4", webm: "video/webm", mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg",
  txt: "text/plain",
};
export const MEDIA_ACCEPT = Object.keys(MEDIA_TYPES).map(ext => `.${ext}`).join(",");
export const MAX_MEDIA_BYTES = 100 * 1024 * 1024;

export function validateLessonMedia(file: {name: string; type: string; size: number}, bytes: Uint8Array) {
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const mime = MEDIA_TYPES[ext];
  if (!mime || (file.type && file.type !== mime && file.type !== "application/octet-stream")) {
    throw new AppError("VALIDATION_ERROR", "Unsupported file type or file extension does not match its type.");
  }
  const max = mime.startsWith("video/") ? MAX_MEDIA_BYTES : 25 * 1024 * 1024;
  if (file.size < 1 || file.size > max || bytes.byteLength !== file.size) {
    throw new AppError("VALIDATION_ERROR", `Files must be nonempty and at most ${max / 1024 / 1024} MB.`);
  }
  const head = new TextDecoder("latin1").decode(bytes.subarray(0, 16));
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end));
  const officeParts: Record<string, string> = { docx: "word/document.xml", pptx: "ppt/presentation.xml", xlsx: "xl/workbook.xml" };
  let valid = false;
  if (ext === "pdf") valid = head.startsWith("%PDF-");
  if (ext === "png") valid = bytes[0] === 137 && ascii(1, 4) === "PNG" && bytes[4] === 13 && bytes[5] === 10 && bytes[6] === 26 && bytes[7] === 10;
  if (ext === "jpg" || ext === "jpeg") valid = bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (ext === "webp") valid = head.startsWith("RIFF") && ascii(8, 12) === "WEBP";
  if (ext === "gif") valid = /^GIF8[79]a/.test(head);
  if (officeParts[ext]) {
    // Check ZIP central-directory names without extracting or expanding the archive.
    const names: string[] = [];
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    for (let i = 0; i + 46 <= bytes.length; i++) {
      if (view.getUint32(i, true) !== 0x02014b50) continue;
      const length = view.getUint16(i + 28, true);
      if (i + 46 + length <= bytes.length) names.push(new TextDecoder().decode(bytes.subarray(i + 46, i + 46 + length)));
    }
    valid = head.startsWith("PK") && names.includes("[Content_Types].xml") && names.includes(officeParts[ext]!) && !names.some(n => /vbaProject\.bin$/i.test(n));
  }
  if (ext === "mp4") valid = ascii(4, 8) === "ftyp";
  if (ext === "webm") valid = bytes[0] === 0x1a && bytes[1] === 0x45 && bytes[2] === 0xdf && bytes[3] === 0xa3;
  if (ext === "mp3") valid = head.startsWith("ID3") || (bytes[0] === 255 && ((bytes[1] ?? 0) & 0xe0) === 0xe0);
  if (ext === "wav") valid = head.startsWith("RIFF") && ascii(8, 12) === "WAVE";
  if (ext === "ogg") valid = head.startsWith("OggS");
  if (ext === "txt") {
    try { new TextDecoder("utf-8", { fatal: true }).decode(bytes); valid = !bytes.includes(0); } catch { valid = false; }
  }
  if (!valid) throw new AppError("VALIDATION_ERROR", "File contents do not match the selected format, or the file is corrupted.");
  return { ext, mime };
}

export function isLessonResourceUrl(value: string) {
  if (/^\/api\/learning-assets\/[0-9a-f-]{36}\/[0-9a-f-]{36}-[a-zA-Z0-9._-]+$/.test(value)) return true;
  try { return ["http:", "https:"].includes(new URL(value).protocol); } catch { return false; }
}
