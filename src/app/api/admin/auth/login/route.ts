import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dbQueryOne } from "@/lib/db";
import {
  isSupabaseAuthEnabled,
  setLocalAdminCookie,
  verifyLocalPassword,
} from "@/lib/admin-auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp, hashIp } from "@/lib/security";

export const runtime = "nodejs";

const loginSchema = z.object({
  email: z.string().email("Format email tidak valid."),
  password: z.string().min(6, "Kata sandi minimal 6 karakter."),
});

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Email atau kata sandi tidak valid." },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const { password } = parsed.data;

    const ipHash = hashIp(getClientIp(req.headers));
    if (!(await checkRateLimit(`admin_login:${ipHash}`, 15, 300))) {
      return NextResponse.json(
        { error: "Terlalu banyak percobaan login. Silakan coba lagi dalam 5 menit." },
        { status: 429 }
      );
    }

    // Mode 1: Supabase Auth jika dikonfigurasi
    if (isSupabaseAuthEnabled()) {
      const supabase = await createServerSupabaseClient();
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error || !data.user) {
        return NextResponse.json({ error: "Email atau kata sandi salah." }, { status: 401 });
      }
      const admin = await dbQueryOne<{ id: string; email: string; full_name: string; role: string }>(
        "SELECT id::text, email, full_name, role FROM public.admin_users WHERE id = $1 AND is_active",
        [data.user.id]
      );
      if (!admin) {
        await supabase.auth.signOut();
        return NextResponse.json(
          { error: "Akun ini tidak memiliki akses Dashboard Admin aktif." },
          { status: 403 }
        );
      }
      return NextResponse.json({ ok: true, admin });
    }

    // Mode 2: PostgreSQL lokal (verifikasi scrypt terhadap auth.users + public.admin_users)
    const row = await dbQueryOne<{
      id: string;
      email: string;
      full_name: string;
      role: string;
      encrypted_password: string | null;
    }>(
      `SELECT a.id::text, a.email, a.full_name, a.role, u.encrypted_password
         FROM public.admin_users a
         JOIN auth.users u ON u.id = a.id
        WHERE lower(a.email) = $1 AND a.is_active`,
      [email]
    );

    if (!row || !verifyLocalPassword(password, row.encrypted_password)) {
      return NextResponse.json({ error: "Email atau kata sandi salah." }, { status: 401 });
    }

    await setLocalAdminCookie(row.id);
    return NextResponse.json({
      ok: true,
      admin: { id: row.id, email: row.email, full_name: row.full_name, role: row.role },
    });
  } catch (err) {
    console.error("Admin login error:", err);
    return NextResponse.json({ error: "Terjadi kesalahan saat login." }, { status: 500 });
  }
}
