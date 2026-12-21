import { NextResponse } from "next/server";
import { clearLocalAdminCookie, isSupabaseAuthEnabled } from "@/lib/admin-auth";
import { createServerSupabaseClient } from "@/lib/supabase/server";

export const runtime = "nodejs";

export async function POST() {
  if (isSupabaseAuthEnabled()) {
    try {
      const supabase = await createServerSupabaseClient();
      await supabase.auth.signOut();
    } catch {
      // Abaikan jika sesi supabase sudah kosong
    }
  }
  await clearLocalAdminCookie();
  return NextResponse.json({ ok: true });
}
