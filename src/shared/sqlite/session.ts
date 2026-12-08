export const LOCAL_SESSION_COOKIE = "questlearn_local_session";

export interface LocalSessionPayload {
  userId: string;
  email: string;
  role: "admin" | "teacher" | "student";
  isActive: boolean;
  exp: number;
}

function getSecret(): string {
  const configured = process.env.LOCAL_AUTH_SECRET?.trim();
  if (configured) {
    if (process.env.NODE_ENV === "production" && configured.length < 32) {
      throw new Error(
        "LOCAL_AUTH_SECRET must be at least 32 characters in production."
      );
    }
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      "LOCAL_AUTH_SECRET is required when running in SQLite mode in production."
    );
  }
  return "questlearn-local-sqlite-session-secret-dev-only";
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] ?? 0);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(input: string): Uint8Array | null {
  try {
    const padded =
      input.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (input.length % 4)) % 4);
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

async function importHmacKey(): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    "raw",
    enc.encode(getSecret()),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function signLocalSessionToken(
  payload: Omit<LocalSessionPayload, "exp">,
  ttlSeconds = 60 * 60 * 24 * 7
): Promise<string> {
  const fullPayload: LocalSessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = toBase64Url(
    new TextEncoder().encode(JSON.stringify(fullPayload))
  );
  const key = await importHmacKey();
  const sigBuffer = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(encoded)
  );
  const sig = toBase64Url(new Uint8Array(sigBuffer));
  return `${encoded}.${sig}`;
}

export async function verifyLocalSessionToken(
  token: string | undefined | null
): Promise<LocalSessionPayload | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;

  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;

  const sigBytes = fromBase64Url(sig);
  if (!sigBytes) return null;

  try {
    const key = await importHmacKey();
    const valid = await crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes.buffer as ArrayBuffer,
      new TextEncoder().encode(encoded)
    );
    if (!valid) return null;

    const payloadBytes = fromBase64Url(encoded);
    if (!payloadBytes) return null;

    const decoded = JSON.parse(
      new TextDecoder().decode(payloadBytes)
    ) as LocalSessionPayload;

    if (
      !decoded.userId ||
      !decoded.email ||
      !decoded.role ||
      typeof decoded.exp !== "number" ||
      decoded.exp < Math.floor(Date.now() / 1000)
    ) {
      return null;
    }

    return decoded;
  } catch {
    return null;
  }
}
