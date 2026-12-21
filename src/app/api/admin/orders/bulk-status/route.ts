import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { dbQuery } from "@/lib/db";

export const runtime = "nodejs";

const bulkStatusSchema = z.object({
  order_ids: z.array(z.string().regex(/^\d+$/)).min(1, "Pilih minimal 1 order."),
  order_status: z.enum(["pending", "confirmed", "completed", "cancelled"]),
});

export async function POST(req: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = bulkStatusSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Input tidak valid." },
      { status: 400 }
    );
  }

  const { order_ids, order_status } = parsed.data;
  const errors: { id: string; error: string }[] = [];
  let updated = 0;

  for (const id of order_ids) {
    try {
      await dbQuery("SELECT public.transition_order_status($1::bigint, $2)", [id, order_status]);
      updated += 1;
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Gagal mengubah status";
      errors.push({
        id,
        error: msg === "SESSION_FULL" ? "Kuota sesi penuh saat mengaktifkan kembali order." : msg,
      });
    }
  }

  return NextResponse.json({ ok: true, updated, errors });
}
