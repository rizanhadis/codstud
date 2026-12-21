import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { dbQuery, dbQueryOne, getPool } from "@/lib/db";
import { normalizeIndonesianPhone } from "@/lib/format";

export const runtime = "nodejs";

const createProductSchema = z.object({
  name: z.string().min(2, "Nama produk wajib diisi.").max(255),
  slug: z
    .string()
    .min(2, "Slug wajib diisi.")
    .max(150)
    .regex(/^[a-z0-9][a-z0-9-]*$/, "Slug hanya boleh huruf kecil, angka, dan tanda hubung."),
  tagline: z.string().max(255).nullable().optional(),
  description: z.string().max(5000).nullable().optional(),
  image_url: z.string().url("URL gambar tidak valid.").nullable().optional().or(z.literal("")),
  price: z.coerce.number().min(0, "Harga tidak boleh negatif."),
  cogs: z.coerce.number().min(0).nullable().optional(),
  track_inventory: z.boolean().default(false),
  stock: z.coerce.number().int().min(0).nullable().optional(),
  whatsapp_admin: z.string().nullable().optional(),
  meta_pixel_id: z.string().max(50).nullable().optional(),
  ga_measurement_id: z.string().max(50).nullable().optional(),
  is_active: z.boolean().default(true),
  benefits: z.array(z.string().min(1).max(255)).optional(),
});

export async function GET() {
  const admin = await getAdminSession();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const products = await dbQuery(
    `SELECT
        p.id::text,
        p.name,
        p.slug,
        p.tagline,
        p.description,
        p.image_url,
        p.price,
        p.cogs,
        p.track_inventory,
        p.stock,
        COALESCE(cp.slug, p.slug) AS default_checkout_slug,
        p.form_url,
        p.whatsapp_admin,
        p.meta_pixel_id,
        p.ga_measurement_id,
        p.is_active,
        p.created_at,
        COALESCE(s.total_order, 0) AS total_order,
        COALESCE(s.total_paid, 0) AS total_paid,
        COALESCE(s.total_free_confirmed, 0) AS total_free_confirmed,
        COALESCE(s.paid_ratio_percent, 0) AS paid_ratio_percent,
        COALESCE(s.total_sold, 0) AS total_sold,
        COALESCE(s.gross_revenue, 0) AS gross_revenue,
        COALESCE(s.net_revenue, 0) AS net_revenue,
        (SELECT COUNT(*)::int FROM public.sessions ss WHERE ss.product_id = p.id AND ss.is_active) AS active_sessions_count,
        (SELECT COALESCE(SUM(GREATEST(0, ss.quota - ss.booked_count)), 0)::int FROM public.sessions ss WHERE ss.product_id = p.id AND ss.is_active) AS remaining_session_quota,
        COALESCE(
          (SELECT json_agg(pb.benefit ORDER BY pb.sort_order, pb.id)
             FROM public.product_benefits pb WHERE pb.product_id = p.id),
          '[]'::json
        ) AS benefits
      FROM public.products p
      LEFT JOIN public.product_sales_summary s ON s.id = p.id
      LEFT JOIN LATERAL (
        SELECT slug FROM public.checkout_pages
         WHERE product_id = p.id AND is_active
         ORDER BY is_default DESC, id ASC LIMIT 1
      ) cp ON true
      ORDER BY p.created_at DESC`
  );

  return NextResponse.json({ products });
}

export async function POST(req: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const parsed = createProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data produk tidak valid." },
      { status: 400 }
    );
  }

  const d = parsed.data;
  const waNorm = d.whatsapp_admin?.trim()
    ? normalizeIndonesianPhone(d.whatsapp_admin)
    : null;
  if (d.whatsapp_admin?.trim() && !waNorm) {
    return NextResponse.json(
      { error: "Nomor WhatsApp admin harus format Indonesia (08 / 62 / +62)." },
      { status: 400 }
    );
  }

  const existing = await dbQueryOne("SELECT id FROM public.products WHERE slug = $1", [d.slug]);
  if (existing) {
    return NextResponse.json({ error: "Slug produk sudah digunakan." }, { status: 409 });
  }

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const prodRes = await client.query<{ id: string }>(
      `INSERT INTO public.products
         (name, slug, tagline, description, image_url, price, cogs, track_inventory, stock,
          form_url, whatsapp_admin, meta_pixel_id, ga_measurement_id, is_active)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14)
       RETURNING id::text`,
      [
        d.name.trim(),
        d.slug.trim(),
        d.tagline?.trim() || null,
        d.description?.trim() || null,
        d.image_url?.trim() || null,
        d.price,
        d.cogs ?? null,
        d.track_inventory,
        d.track_inventory ? (d.stock ?? 0) : null,
        `/checkout/${d.slug.trim()}`,
        waNorm,
        d.meta_pixel_id?.trim() || null,
        d.ga_measurement_id?.trim() || null,
        d.is_active,
      ]
    );
    const productId = prodRes.rows[0].id;

    // Benefits
    const benefits = (d.benefits || []).map((b) => b.trim()).filter(Boolean);
    for (let i = 0; i < benefits.length; i++) {
      await client.query(
        "INSERT INTO public.product_benefits (product_id, benefit, sort_order) VALUES ($1, $2, $3)",
        [productId, benefits[i], i + 1]
      );
    }

    // Default checkout page
    await client.query(
      `INSERT INTO public.checkout_pages (product_id, slug, name, headline, subheadline, is_default, is_active)
       VALUES ($1, $2, $3, $4, $5, true, true)`,
      [
        productId,
        d.slug.trim(),
        `Checkout Utama ${d.name.trim()}`,
        `Formulir Pendaftaran ${d.name.trim()}`,
        "Lengkapi data orang tua dan anak, lalu pilih jadwal sesi (WIB).",
      ]
    );

    // Default starter fields so form works immediately
    await client.query(
      `INSERT INTO public.product_form_fields
         (product_id, field_key, label, field_type, placeholder, is_required, sort_order, options, maps_to)
       VALUES
         ($1, 'parent_name', 'Nama Orang Tua', 'text', 'Nama lengkap orang tua', true, 1, '[]'::jsonb, 'customer.name'),
         ($1, 'parent_whatsapp', 'Nomor WhatsApp Orang Tua', 'tel', '08xxxxxxxxxx', true, 2, '[]'::jsonb, 'customer.whatsapp'),
         ($1, 'parent_email', 'Email Orang Tua/Wali', 'email', 'nama@email.com', true, 3, '[]'::jsonb, 'customer.email'),
         ($1, 'child_name', 'Nama Anak', 'text', 'Nama lengkap anak', true, 4, '[]'::jsonb, 'participant.name'),
         ($1, 'domicile', 'Domisili Saat Ini', 'textarea', 'Kecamatan dan kota', true, 5, '[]'::jsonb, 'customer.address'),
         ($1, 'session_date', 'Pilih Tanggal Sesi', 'session_date', 'Pilih tanggal', true, 6, '[]'::jsonb, NULL),
         ($1, 'session_time', 'Pilih Waktu Sesi', 'session_time', 'Pilih waktu', true, 7, '[]'::jsonb, 'order.session_id')`,
      [productId]
    );

    await client.query("COMMIT");
    return NextResponse.json({ ok: true, id: productId }, { status: 201 });
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("Create product error:", err);
    return NextResponse.json({ error: "Gagal menambahkan produk." }, { status: 500 });
  } finally {
    client.release();
  }
}
