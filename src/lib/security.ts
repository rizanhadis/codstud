import crypto from "crypto";
import { dbQueryOne } from "@/lib/db";

export function getAppSecret(): string {
  const secret = process.env.APP_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("APP_SECRET wajib diisi (minimal 32 karakter) di environment produksi.");
    }
    return "codstud-dev-only-secret-change-me-0000000000";
  }
  return secret;
}

export function hashIp(ip: string): string {
  return crypto.createHmac("sha256", getAppSecret()).update(ip).digest("hex");
}

export function hashReceiptToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function generateReceiptToken(): { raw: string; hash: string } {
  const raw = crypto.randomBytes(24).toString("hex");
  return { raw, hash: hashReceiptToken(raw) };
}

export function getClientIp(headers: Headers): string {
  const forwarded = headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return headers.get("x-real-ip") || "unknown";
}

/** Rate limit atomik di database (aman untuk serverless Vercel). */
export async function checkRateLimit(key: string, max: number, windowSeconds: number): Promise<boolean> {
  try {
    const row = await dbQueryOne<{ ok: boolean }>(
      "SELECT public.check_rate_limit($1, $2, $3) AS ok",
      [key, max, windowSeconds]
    );
    return Boolean(row?.ok);
  } catch (err) {
    console.error("Rate limit error:", err);
    return true; // jangan blokir pendaftaran bila tabel rate limit bermasalah
  }
}

export async function verifyTurnstileIfEnabled(token: string | undefined, ip: string): Promise<boolean> {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) return true;
  if (!token) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ secret, response: token, remoteip: ip }),
    });
    const json = (await res.json()) as { success?: boolean };
    return Boolean(json.success);
  } catch {
    return false;
  }
}
