import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { getPool } from "@/lib/db";
import { normalizeIndonesianPhone } from "@/lib/format";

export const runtime = "nodejs";

const updateProductSchema = z.object({
  name: z.string().min(2).max(255).optional(),
  slug: z
    .string()
    .min(2)
    .max(150)
    .regex(/^[a-z0-9][a-z0-9-]*$/, "Slug tidak valid.")
    .optional(),
  tagline: z.string().max(255).nullable().optional(),
  description: z.string().max(5000).nullable().optional(),
  image_url: z.string().url("URL gambar tidak valid.").nullable().optional().or(z.literal("")),
  price: z.coerce.number().min(0).optional(),
  cogs: z.coerce.number().min(0).nullable().optional(),
  track_inventory: z.boolean().optional(),
  stock: z.coerce.number().int().min(0).nullable().optional(),
  whatsapp_admin: z.string().nullable().optional(),
  meta_pixel_id: z.string().max(50).nullable().optional(),
  ga_measurement_id: z.string().max(50).nullable().optional(),
  is_active: z.boolean().optional(),
  benefits: z.array(z.string().min(1).max(255)).optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminSession();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ error: "ID produk tidak valid." }, { status: 400 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateProductSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data pembaruan tidak valid." },
      { status: 400 }
    );
  }
  const d = parsed.data;

  let waNorm: string | null | undefined = undefined;
  if (d.whatsapp_admin !== undefined) {
    if (!d.whatsapp_admin || !d.whatsapp_admin.trim()) {
      waNorm = null;
    } else {
      waNorm = normalizeIndonesianPhone(d.whatsapp_admin);
      if (!waNorm) {
        return NextResponse.json(
          { error: "Nomor WhatsApp admin harus format Indonesia (08 / 62 / +62)." },
          { status: 400 }
        );
      }
    }
  }

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");

    const sets: string[] = [];
    const values: unknown[] = [];
    const add = (col: string, val: unknown) => {
      values.push(val);
      sets.push(`${col} = $${values.length}`);
    };

    if (d.name !== undefined) add("name", d.name.trim());
    if (d.slug !== undefined) add("slug", d.slug.trim());
    if (d.tagline !== undefined) add("tagline", d.tagline?.trim() || null);
    if (d.description !== undefined) add("description", d.description?.trim() || null);
    if (d.image_url !== undefined) add("image_url", d.image_url?.trim() || null);
    if (d.price !== undefined) add("price", d.price);
    if (d.cogs !== undefined) add("cogs", d.cogs);
    if (d.track_inventory !== undefined) add("track_inventory", d.track_inventory);
    if (d.stock !== undefined) add("stock", d.stock);
    if (waNorm !== undefined) add("whatsapp_admin", waNorm);
    if (d.meta_pixel_id !== undefined) add("meta_pixel_id", d.meta_pixel_id?.trim() || null);
    if (d.ga_measurement_id !== undefined) add("ga_measurement_id", d.ga_measurement_id?.trim() || null);
    if (d.is_active !== undefined) add("is_active", d.is_active);

    if (sets.length > 0) {
      values.push(id);
      await client.query(
        `UPDATE public.products SET ${sets.join(", ")} WHERE id = $${values.length}`,
        values
      );
    }

    if (d.benefits !== undefined) {
      await client.query("DELETE FROM public.product_benefits WHERE product_id = $1", [id]);
      const cleaned = d.benefits.map((b) => b.trim()).filter(Boolean);
      for (let i = 0; i < cleaned.length; i++) {
        await client.query(
          "INSERT INTO public.product_benefits (product_id, benefit, sort_order) VALUES ($1, $2, $3)",
          [id, cleaned[i], i + 1]
        );
      }
    }

    await client.query("COMMIT");
    return NextResponse.json({ ok: true });
  } catch (err) {
    await client.query("ROLLBACK");
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("products_slug_key")) {
      return NextResponse.json({ error: "Slug sudah dipakai produk lain." }, { status: 409 });
    }
    console.error("Update product error:", err);
    return NextResponse.json({ error: "Gagal memperbarui produk." }, { status: 500 });
  } finally {
    client.release();
  }
}
