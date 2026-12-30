import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { getSecret, setSecret } from "./db";

const SECRET_NAME = "DOWNLOAD_TOKEN_SECRET";

export async function downloadTokenSecret(): Promise<string> {
  const fromEnv = process.env.DOWNLOAD_TOKEN_SECRET?.trim();
  if (fromEnv) return fromEnv;
  const existing = await getSecret(SECRET_NAME);
  if (existing) return existing;
  const generated = randomBytes(32).toString("hex");
  await setSecret(SECRET_NAME, generated);
  return (await getSecret(SECRET_NAME)) ?? generated;
}

export function hashDownloadToken(token: string, secret: string): string {
  return createHmac("sha256", secret).update(token).digest("hex");
}

export function mintDownloadToken(): string {
  return randomBytes(24).toString("base64url");
}

export function tokensMatch(token: string, expectedHash: string, secret: string): boolean {
  const actual = Buffer.from(hashDownloadToken(token, secret), "hex");
  const expected = Buffer.from(expectedHash, "hex");
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export function randomLetters(length = 8): string {
  const alphabet = "abcdefghijklmnopqrstuvwxyz";
  const bytes = randomBytes(length);
  return Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
}

export function newOrderId(): string {
  return `ord_${randomBytes(12).toString("hex")}`;
}
