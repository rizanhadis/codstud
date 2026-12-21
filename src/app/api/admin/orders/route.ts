import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { dbQuery, dbQueryOne } from "@/lib/db";
import { extractCityFromDomicile, normalizeIndonesianPhone } from "@/lib/format";
import { generateReceiptToken } from "@/lib/security";

export const runtime = "nodejs";

export function buildOrderWhereClause(searchParams: URLSearchParams) {
  const conditions: string[] = [];
  const params: unknown[] = [];

  const q = searchParams.get("q")?.trim();
  if (q) {
    params.push(`%${q}%`);
    const idx = params.length;
    conditions.push(
      `(o.order_number ILIKE $${idx} OR c.name ILIKE $${idx} OR c.whatsapp ILIKE $${idx} OR c.email ILIKE $${idx} OR COALESCE(pt.name,'') ILIKE $${idx} OR COALESCE(o.city,'') ILIKE $${idx})`
    );
  }

  const productId = searchParams.get("product_id");
  if (productId && /^\d+$/.test(productId)) {
    params.push(productId);
    conditions.push(`o.product_id = $${params.length}`);
  }

  const orderStatus = searchParams.get("order_status");
  if (orderStatus && ["pending", "confirmed", "completed", "cancelled"].includes(orderStatus)) {
    params.push(orderStatus);
    conditions.push(`o.order_status = $${params.length}`);
  }

  const paymentStatus = searchParams.get("payment_status");
  if (
    paymentStatus &&
    ["free", "unpaid", "pending", "paid", "failed", "expired", "refunded"].includes(paymentStatus)
  ) {
    params.push(paymentStatus);
    conditions.push(`o.payment_status = $${params.length}`);
  }

  if (searchParams.get("duplicates_only") === "1") {
    conditions.push("o.is_duplicate = true");
  }

  const from = searchParams.get("from");
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
    params.push(from);
    conditions.push(`(o.created_at AT TIME ZONE 'Asia/Jakarta')::date >= $${params.length}::date`);
  }

  const to = searchParams.get("to");
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    params.push(to);
    conditions.push(`(o.created_at AT TIME ZONE 'Asia/Jakarta')::date <= $${params.length}::date`);
  }

  const whereSql = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  return { whereSql, params };
}

export async function GET(req: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { whereSql, params } = buildOrderWhereClause(req.nextUrl.searchParams);

  const [orders, summaryRow, products, sessions] = await Promise.all([
    dbQuery(
      `SELECT
          o.id::text,
          o.order_number,
          o.product_id::text,
          p.name AS product_name,
          p.slug AS product_slug,
          c.name AS customer_name,
          c.whatsapp AS customer_whatsapp,
          c.email AS customer_email,
          c.address AS customer_address,
          COALESCE(pt.name, c.name) AS participant_name,
          pt.age_label AS participant_age,
          pt.school_name AS participant_school,
          COALESCE(o.city, c.city, '-') AS city,
          o.order_status,
          o.payment_status,
          o.is_free,
          o.total_amount AS gross_revenue,
          o.is_duplicate,
          o.attendance_status,
          o.source,
          o.utm_source,
          o.utm_medium,
          o.utm_campaign,
          o.form_answers,
          o.notes,
          o.created_at,
          s.id::text AS session_id,
          s.session_date,
          s.start_time::text,
          s.end_time::text,
          s.location AS session_location,
          co.name AS cohort_name,
          ls.name AS learning_scheme_name,
          lm.name AS learning_method_name,
          cr.consent_version,
          cr.agreed_at AS consent_agreed_at,
          COALESCE(
            (SELECT json_agg(json_build_object(
              'id', py.id::text,
              'provider', py.provider,
              'method', py.method,
              'status', py.status,
              'amount', py.amount,
              'provider_ref', py.provider_ref,
              'paid_at', py.paid_at,
              'created_at', py.created_at
            ) ORDER BY py.created_at DESC)
             FROM public.payments py WHERE py.order_id = o.id),
            '[]'::json
          ) AS payments,
          COALESCE(fu.follow_up_count, 0) AS follow_up_count,
          fu.last_follow_up_at,
          fu.last_follow_up_by,
          COALESCE(
            (SELECT json_agg(json_build_object(
              'id', f2.id::text,
              'admin_name', f2.admin_name,
              'channel', f2.channel,
              'message', f2.message,
              'created_at', f2.created_at
            ) ORDER BY f2.created_at DESC)
             FROM public.follow_ups f2 WHERE f2.order_id = o.id),
            '[]'::json
          ) AS follow_ups
        FROM public.orders o
        JOIN public.products p ON p.id = o.product_id
        JOIN public.customers c ON c.id = o.customer_id
        LEFT JOIN public.participants pt ON pt.id = o.participant_id
        LEFT JOIN public.sessions s ON s.id = o.session_id
        LEFT JOIN public.cohorts co ON co.id = o.cohort_id
        LEFT JOIN public.learning_schemes ls ON ls.id = o.learning_scheme_id
        LEFT JOIN public.learning_methods lm ON lm.id = o.learning_method_id
        LEFT JOIN LATERAL (
          SELECT consent_version, agreed_at
          FROM public.consent_records
          WHERE order_id = o.id
          ORDER BY agreed_at DESC
          LIMIT 1
        ) cr ON true
        LEFT JOIN LATERAL (
          SELECT
            COUNT(*)::int AS follow_up_count,
            MAX(created_at) AS last_follow_up_at,
            (ARRAY_AGG(admin_name ORDER BY created_at DESC))[1] AS last_follow_up_by
          FROM public.follow_ups
          WHERE order_id = o.id
        ) fu ON true
        ${whereSql}
        ORDER BY o.created_at DESC
        LIMIT 300`,
      params
    ),
    dbQueryOne<{
      total_orders: number;
      total_paid_orders: number;
      total_paid_revenue: number;
      total_free_confirmed: number;
      paid_eligible_orders: number;
      unpaid_orders: number;
    }>(
      `SELECT
          COUNT(*)::int AS total_orders,
          COUNT(*) FILTER (WHERE o.payment_status = 'paid')::int AS total_paid_orders,
          COALESCE(SUM(o.total_amount) FILTER (WHERE o.payment_status = 'paid'), 0) AS total_paid_revenue,
          COUNT(*) FILTER (WHERE o.is_free AND o.order_status <> 'cancelled')::int AS total_free_confirmed,
          COUNT(*) FILTER (WHERE NOT o.is_free AND o.order_status <> 'cancelled')::int AS paid_eligible_orders,
          COUNT(*) FILTER (WHERE o.payment_status IN ('unpaid', 'pending') AND o.order_status <> 'cancelled')::int AS unpaid_orders
        FROM public.orders o
        JOIN public.customers c ON c.id = o.customer_id
        LEFT JOIN public.participants pt ON pt.id = o.participant_id
        ${whereSql}`,
      params
    ),
    dbQuery(
      "SELECT id::text, name, slug, price FROM public.products ORDER BY created_at DESC"
    ),
    dbQuery(
      `SELECT id::text, product_id::text, session_date, start_time::text, end_time::text,
              location, quota, booked_count, is_active
         FROM public.sessions
        WHERE is_active
        ORDER BY session_date ASC, start_time ASC`
    ),
  ]);

  const s = summaryRow || {
    total_orders: 0,
    total_paid_orders: 0,
    total_paid_revenue: 0,
    total_free_confirmed: 0,
    paid_eligible_orders: 0,
    unpaid_orders: 0,
  };
  const paidRatioPercent =
    s.paid_eligible_orders > 0
      ? Number(((s.total_paid_orders / s.paid_eligible_orders) * 100).toFixed(1))
      : 0;

  return NextResponse.json({
    summary: {
      totalOrders: s.total_orders,
      totalPaidOrders: s.total_paid_orders,
      totalPaidRevenue: Number(s.total_paid_revenue),
      totalFreeConfirmed: s.total_free_confirmed,
      paidRatioPercent,
      unpaidOrders: s.unpaid_orders,
    },
    orders,
    products,
    sessions,
  });
}

const manualOrderSchema = z.object({
  product_id: z.string().regex(/^\d+$/),
  session_id: z.string().regex(/^\d+$/).nullable().optional(),
  parent_name: z.string().min(2, "Nama orang tua wajib diisi."),
  parent_whatsapp: z.string().min(9, "Nomor WhatsApp wajib diisi."),
  parent_email: z.string().email("Email tidak valid."),
  child_name: z.string().min(2, "Nama anak wajib diisi."),
  child_age: z.string().optional(),
  school_name: z.string().optional(),
  domicile: z.string().optional(),
  manual_payment_status: z.enum(["unpaid", "paid"]).default("unpaid"),
  notes: z.string().max(1000).optional(),
});

export async function POST(req: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = manualOrderSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data order manual tidak valid." },
      { status: 400 }
    );
  }
  const d = parsed.data;
  const waNorm = normalizeIndonesianPhone(d.parent_whatsapp);
  if (!waNorm) {
    return NextResponse.json(
      { error: "Nomor WhatsApp harus format Indonesia (08 / 62 / +62)." },
      { status: 400 }
    );
  }

  const { hash } = generateReceiptToken();
  const payload = {
    product_id: d.product_id,
    session_id: d.session_id || null,
    source: "manual",
    manual_payment_status: d.manual_payment_status,
    created_by: admin.id,
    notes: d.notes || null,
    receipt_token_hash: hash,
    customer: {
      name: d.parent_name.trim(),
      whatsapp: waNorm,
      email: d.parent_email.trim().toLowerCase(),
      address: d.domicile?.trim() || null,
      city: d.domicile ? extractCityFromDomicile(d.domicile) : null,
    },
    participant: {
      name: d.child_name.trim(),
      age_label: d.child_age?.trim() || null,
      school_name: d.school_name?.trim() || null,
    },
    form_answers: {
      "Input Oleh": `${admin.full_name} (Manual)`,
      "Nama Orang Tua": d.parent_name.trim(),
      "Nama Anak": d.child_name.trim(),
      ...(d.child_age ? { "Usia Anak": d.child_age } : {}),
      ...(d.school_name ? { "Nama Sekolah": d.school_name } : {}),
      ...(d.domicile ? { Domisili: d.domicile } : {}),
    },
  };

  try {
    const row = await dbQueryOne<{ r: Record<string, unknown> }>(
      "SELECT public.create_registration_order($1::jsonb) AS r",
      [JSON.stringify(payload)]
    );
    return NextResponse.json({ ok: true, order: row?.r }, { status: 201 });
  } catch (err) {
    const code = err instanceof Error ? err.message : "";
    if (code === "SESSION_FULL") {
      return NextResponse.json({ error: "Kuota sesi sudah penuh." }, { status: 409 });
    }
    if (code === "SESSION_PRODUCT_MISMATCH") {
      return NextResponse.json({ error: "Sesi tidak sesuai dengan produk." }, { status: 400 });
    }
    console.error("Manual order error:", err);
    return NextResponse.json({ error: code || "Gagal membuat order manual." }, { status: 400 });
  }
}
