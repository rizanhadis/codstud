import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dbQuery, dbQueryOne } from "@/lib/db";
import { checkRateLimit, getClientIp, hashIp } from "@/lib/security";

export const runtime = "nodejs";

const trackSchema = z.object({
  product_id: z.string().regex(/^\d+$/),
  checkout_page_id: z.string().regex(/^\d+$/).nullable().optional(),
  event_type: z.enum(["sales_page_view", "checkout_page_view"]),
  visitor_session_id: z.string().min(8).max(120),
  page_url: z.string().max(1000).nullable().optional(),
  referrer: z.string().max(1000).nullable().optional(),
  utm_source: z.string().max(150).nullable().optional(),
  utm_medium: z.string().max(150).nullable().optional(),
  utm_campaign: z.string().max(150).nullable().optional(),
  utm_content: z.string().max(150).nullable().optional(),
  utm_term: z.string().max(150).nullable().optional(),
});

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

/** Buang query string selain UTM agar URL yang disimpan tidak memuat data pribadi. */
function sanitizeUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const u = new URL(url);
    const keep = new URLSearchParams();
    u.searchParams.forEach((v, k) => {
      if (k.startsWith("utm_")) keep.set(k, v);
    });
    u.search = keep.toString();
    u.hash = "";
    return u.toString().slice(0, 1000);
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = trackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Payload tidak valid." }, { status: 400, headers: corsHeaders });
    }
    const d = parsed.data;

    const ipHash = hashIp(getClientIp(req.headers));
    if (!(await checkRateLimit(`track:${ipHash}`, 120, 60))) {
      return NextResponse.json({ error: "Terlalu banyak permintaan." }, { status: 429, headers: corsHeaders });
    }

    const product = await dbQueryOne<{ id: string }>(
      "SELECT id::text FROM public.products WHERE id = $1 AND is_active",
      [d.product_id]
    );
    if (!product) {
      return NextResponse.json({ error: "Produk tidak ditemukan." }, { status: 404, headers: corsHeaders });
    }

    let checkoutPageId: string | null = null;
    if (d.checkout_page_id) {
      const cp = await dbQueryOne<{ id: string }>(
        "SELECT id::text FROM public.checkout_pages WHERE id = $1 AND product_id = $2",
        [d.checkout_page_id, product.id]
      );
      checkoutPageId = cp?.id ?? null;
    }

    await dbQuery(
      `INSERT INTO public.page_views
         (product_id, checkout_page_id, event_type, visitor_session_id, page_url, referrer,
          utm_source, utm_medium, utm_campaign, utm_content, utm_term)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
      [
        product.id,
        checkoutPageId,
        d.event_type,
        d.visitor_session_id,
        sanitizeUrl(d.page_url),
        sanitizeUrl(d.referrer),
        d.utm_source || null,
        d.utm_medium || null,
        d.utm_campaign || null,
        d.utm_content || null,
        d.utm_term || null,
      ]
    );

    return NextResponse.json({ ok: true }, { status: 201, headers: corsHeaders });
  } catch (err) {
    console.error("POST /api/track error:", err);
    return NextResponse.json({ error: "Terjadi kesalahan server." }, { status: 500, headers: corsHeaders });
  }
}
