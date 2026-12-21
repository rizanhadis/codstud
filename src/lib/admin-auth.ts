import crypto from "crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { dbQueryOne, isDatabaseConfigured } from "@/lib/db";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export interface AdminSessionUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
}

const COOKIE_NAME = "codstud_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24; // 24 jam

function getSigningSecret(): string {
  const secret = process.env.APP_SECRET;
  if (!secret || secret.length < 32) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("APP_SECRET wajib diisi minimal 32 karakter.");
    }
    return "codstud-dev-only-secret-change-me-0000000000";
  }
  return secret;
}

export function isSupabaseAuthEnabled(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
  return (
    Boolean(url && anon) &&
    !url.includes("your-project-ref") &&
    !anon.includes("your-supabase-anon-key")
  );
}

export function hashLocalPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export function verifyLocalPassword(password: string, stored: string | null): boolean {
  if (!stored || !stored.startsWith("scrypt$")) return false;
  const parts = stored.split("$");
  if (parts.length !== 3) return false;
  const [, salt, hexHash] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hexHash, "hex");
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signCookiePayload(payloadObj: { id: string; exp: number }): string {
  const payload = Buffer.from(JSON.stringify(payloadObj)).toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyCookiePayload(token: string): { id: string; exp: number } | null {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac("sha256", getSigningSecret())
    .update(payload)
    .digest("base64url");
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as {
      id?: string;
      exp?: number;
    };
    if (!parsed.id || !parsed.exp || parsed.exp < Date.now()) return null;
    return { id: parsed.id, exp: parsed.exp };
  } catch {
    return null;
  }
}

export async function setLocalAdminCookie(adminId: string): Promise<void> {
  const cookieStore = await cookies();
  const value = signCookiePayload({
    id: adminId,
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  });
  cookieStore.set(COOKIE_NAME, value, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

export async function clearLocalAdminCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getAdminSession(): Promise<AdminSessionUser | null> {
  if (!isDatabaseConfigured()) return null;

  // 1. Cek sesi Supabase Auth jika dikonfigurasi
  if (isSupabaseAuthEnabled()) {
    try {
      const supabase = await createServerSupabaseClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.id) {
        const admin = await dbQueryOne<AdminSessionUser>(
          "SELECT id::text, email, full_name, role FROM public.admin_users WHERE id = $1 AND is_active",
          [user.id]
        );
        if (admin) return admin;
      }
    } catch {
      // Lanjut cek cookie lokal
    }
  }

  // 2. Cek cookie sesi lokal yang ditandatangani HMAC
  const cookieStore = await cookies();
  const raw = cookieStore.get(COOKIE_NAME)?.value;
  if (!raw) return null;

  const verified = verifyCookiePayload(raw);
  if (!verified) return null;

  return dbQueryOne<AdminSessionUser>(
    "SELECT id::text, email, full_name, role FROM public.admin_users WHERE id = $1 AND is_active",
    [verified.id]
  );
}

export async function requireAdminPage(): Promise<AdminSessionUser> {
  const admin = await getAdminSession();
  if (!admin) {
    redirect("/admin/login");
  }
  return admin;
}
