import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { dbQuery } from "@/lib/db";

export const runtime = "nodejs";

export async function GET(req: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const sessionId = req.nextUrl.searchParams.get("session_id");

  const sessions = await dbQuery<{
    id: string;
    product_id: string;
    product_name: string;
    session_date: string;
    start_time: string;
    end_time: string;
    location: string;
    quota: number;
    booked_count: number;
    is_active: boolean;
  }>(
    `SELECT s.id::text, s.product_id::text, p.name AS product_name,
            s.session_date, s.start_time::text, s.end_time::text,
            s.location, s.quota, s.booked_count, s.is_active
       FROM public.sessions s
       JOIN public.products p ON p.id = s.product_id
      ORDER BY s.session_date DESC, s.start_time ASC`
  );

  const activeSessionId =
    sessionId && /^\d+$/.test(sessionId) ? sessionId : sessions[0]?.id || null;

  const attendees = activeSessionId
    ? await dbQuery(
        `SELECT
            o.id::text AS order_id,
            o.order_number,
            o.order_status,
            o.payment_status,
            o.attendance_status,
            o.attendance_marked_at,
            a.full_name AS marked_by_name,
            COALESCE(pt.name, c.name) AS participant_name,
            pt.age_label,
            pt.school_name,
            c.name AS parent_name,
            c.whatsapp AS parent_whatsapp,
            c.email AS parent_email
          FROM public.orders o
          JOIN public.customers c ON c.id = o.customer_id
          LEFT JOIN public.participants pt ON pt.id = o.participant_id
          LEFT JOIN public.admin_users a ON a.id = o.attendance_marked_by
         WHERE o.session_id = $1 AND o.order_status <> 'cancelled'
         ORDER BY o.created_at ASC`,
        [activeSessionId]
      )
    : [];

  return NextResponse.json({ sessions, activeSessionId, attendees });
}

const markSchema = z.object({
  order_id: z.string().regex(/^\d+$/),
  attendance_status: z.enum(["registered", "present", "absent"]),
});

export async function PATCH(req: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = markSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Input kehadiran tidak valid." }, { status: 400 });
  }

  await dbQuery(
    `UPDATE public.orders
        SET attendance_status = $1,
            attendance_marked_at = CASE WHEN $1 = 'registered' THEN NULL ELSE now() END,
            attendance_marked_by = CASE WHEN $1 = 'registered' THEN NULL ELSE $2::uuid END
      WHERE id = $3`,
    [parsed.data.attendance_status, admin.id, parsed.data.order_id]
  );

  return NextResponse.json({ ok: true });
}
