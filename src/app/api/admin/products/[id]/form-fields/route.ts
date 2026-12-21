import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { dbQuery, dbQueryOne } from "@/lib/db";

export const runtime = "nodejs";

const fieldSchema = z.object({
  field_key: z
    .string()
    .min(2)
    .max(60)
    .regex(/^[a-z][a-z0-9_]*$/, "Key hanya boleh huruf kecil, angka, dan garis bawah."),
  label: z.string().min(2).max(255),
  field_type: z.enum([
    "text",
    "textarea",
    "tel",
    "email",
    "select",
    "radio",
    "checkbox",
    "session_date",
    "session_time",
    "cohort",
  ]),
  placeholder: z.string().max(255).nullable().optional(),
  helper_text: z.string().max(500).nullable().optional(),
  is_required: z.boolean().default(true),
  is_active: z.boolean().default(true),
  sort_order: z.coerce.number().int().min(0).default(99),
  options: z.array(z.string().min(1)).default([]),
});

const patchFieldSchema = fieldSchema.partial().extend({
  field_id: z.string().regex(/^\d+$/),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminSession();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) {
    return NextResponse.json({ error: "ID produk tidak valid." }, { status: 400 });
  }
  const fields = await dbQuery(
    `SELECT id::text, field_key, label, field_type, placeholder, helper_text,
            is_required, is_active, sort_order, options, options_source, maps_to
       FROM public.product_form_fields
      WHERE product_id = $1
      ORDER BY sort_order ASC, id ASC`,
    [id]
  );
  return NextResponse.json({ fields });
}

export async function POST(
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
  const parsed = fieldSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data field tidak valid." },
      { status: 400 }
    );
  }
  const d = parsed.data;
  try {
    const row = await dbQueryOne<{ id: string }>(
      `INSERT INTO public.product_form_fields
         (product_id, field_key, label, field_type, placeholder, helper_text, is_required, is_active, sort_order, options)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb)
       RETURNING id::text`,
      [
        id,
        d.field_key,
        d.label.trim(),
        d.field_type,
        d.placeholder?.trim() || null,
        d.helper_text?.trim() || null,
        d.is_required,
        d.is_active,
        d.sort_order,
        JSON.stringify(d.options),
      ]
    );
    return NextResponse.json({ ok: true, id: row?.id }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("uq_product_form_fields_key")) {
      return NextResponse.json({ error: "field_key sudah ada pada produk ini." }, { status: 409 });
    }
    return NextResponse.json({ error: "Gagal menambahkan field form." }, { status: 500 });
  }
}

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
  const parsed = patchFieldSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data pembaruan field tidak valid." },
      { status: 400 }
    );
  }
  const d = parsed.data;
  const sets: string[] = [];
  const vals: unknown[] = [];
  const add = (col: string, val: unknown, cast = "") => {
    vals.push(val);
    sets.push(`${col} = $${vals.length}${cast}`);
  };
  if (d.label !== undefined) add("label", d.label.trim());
  if (d.field_type !== undefined) add("field_type", d.field_type);
  if (d.placeholder !== undefined) add("placeholder", d.placeholder?.trim() || null);
  if (d.helper_text !== undefined) add("helper_text", d.helper_text?.trim() || null);
  if (d.is_required !== undefined) add("is_required", d.is_required);
  if (d.is_active !== undefined) add("is_active", d.is_active);
  if (d.sort_order !== undefined) add("sort_order", d.sort_order);
  if (d.options !== undefined) add("options", JSON.stringify(d.options), "::jsonb");

  if (sets.length > 0) {
    vals.push(d.field_id, id);
    await dbQuery(
      `UPDATE public.product_form_fields SET ${sets.join(", ")} WHERE id = $${vals.length - 1} AND product_id = $${vals.length}`,
      vals
    );
  }
  return NextResponse.json({ ok: true });
}
