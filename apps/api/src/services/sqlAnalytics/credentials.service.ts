import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

function getEncryptionKey(): Buffer {
  const secret = process.env.SQL_CREDENTIALS_KEY;
  if (!secret) throw new Error("SQL_CREDENTIALS_KEY is not configured");
  const raw = Buffer.from(secret, "base64");
  if (raw.length !== 32)
    throw new Error("SQL_CREDENTIALS_KEY must be a 32-byte base64 key");
  return raw;
}

export function encryptCredentials(value: Record<string, unknown>): string {
  const key = getEncryptionKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64");
}

export function decryptCredentials(value: string): Record<string, unknown> {
  const key = getEncryptionKey();
  const payload = Buffer.from(value, "base64");
  if (payload.length < 29) throw new Error("Invalid encrypted credentials");
  const iv = payload.subarray(0, 12);
  const tag = payload.subarray(12, 28);
  const encrypted = payload.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  const plain = Buffer.concat([
    decipher.update(encrypted),
    decipher.final(),
  ]).toString("utf8");
  return JSON.parse(plain) as Record<string, unknown>;
}
