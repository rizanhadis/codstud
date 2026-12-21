import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { dbQuery, dbQueryOne } from "@/lib/db";
import { formatDateWIB, formatTimeWIB, normalizeIndonesianPhone } from "@/lib/format";

export const runtime = "nodejs";

const followUpSchema = z.object({
  order_id: z.string().regex(/^\d+$/),
  custom_message: z.string().max(1500).optional(),
});

export async function POST(req: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = followUpSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "order_id tidak valid." }, { status: 400 });
  }

  const order = await dbQueryOne<{
    id: string;
    order_number: string;
    product_name: string;
    customer_name: string;
    customer_whatsapp: string;
    participant_name: string;
    session_date: string | null;
    start_time: string | null;
    end_time: string | null;
    location: string | null;
  }>(
    `SELECT o.id::text, o.order_number, p.name AS product_name,
            c.name AS customer_name, c.whatsapp AS customer_whatsapp,
            COALESCE(pt.name, c.name) AS participant_name,
            s.session_date, s.start_time::text, s.end_time::text, s.location
       FROM public.orders o
       JOIN public.products p ON p.id = o.product_id
       JOIN public.customers c ON c.id = o.customer_id
       LEFT JOIN public.participants pt ON pt.id = o.participant_id
       LEFT JOIN public.sessions s ON s.id = o.session_id
      WHERE o.id = $1`,
    [parsed.data.order_id]
  );

  if (!order) {
    return NextResponse.json({ error: "Order tidak ditemukan." }, { status: 404 });
  }

  const schedule = order.session_date
    ? `${formatDateWIB(order.session_date)}, ${formatTimeWIB(
        order.start_time || "",
        order.end_time
      )} di ${order.location || "CodStud"}`
    : "jadwal yang akan dikonfirmasi";

  const message =
    parsed.data.custom_message?.trim() ||
    `Halo Bapak/Ibu ${order.customer_name}, kami dari tim CodStud mengonfirmasi pendaftaran ${order.participant_name} untuk program ${order.product_name} (No. Order: ${order.order_number}).\n\nJadwal: ${schedule}.\n\nApakah ada yang ingin ditanyakan sebelum sesi dimulai? Terima kasih!`;

  await dbQuery(
    `INSERT INTO public.follow_ups (order_id, admin_user_id, admin_name, channel, message)
     VALUES ($1, $2, $3, 'whatsapp', $4)`,
    [order.id, admin.id, admin.full_name, message]
  );

  const phone = normalizeIndonesianPhone(order.customer_whatsapp) || order.customer_whatsapp;
  const waUrl = `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

  return NextResponse.json({ ok: true, waUrl, message });
}
