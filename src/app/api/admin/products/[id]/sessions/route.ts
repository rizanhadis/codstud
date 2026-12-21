import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdminSession } from "@/lib/admin-auth";
import { dbQuery, dbQueryOne } from "@/lib/db";

export const runtime = "nodejs";

const createSessionSchema = z.object({
  session_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal harus YYYY-MM-DD."),
  start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Format jam mulai tidak valid."),
  end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Format jam selesai tidak valid."),
  location: z.string().min(2, "Lokasi wajib diisi.").max(200),
  quota: z.coerce.number().int().min(1, "Kuota minimal 1."),
  is_active: z.boolean().default(true),
});

const patchSessionSchema = z.object({
  session_id: z.string().regex(/^\d+$/),
  session_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  start_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  end_time: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/).optional(),
  location: z.string().min(2).max(200).optional(),
  quota: z.coerce.number().int().min(0).optional(),
  is_active: z.boolean().optional(),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminSession();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: "ID tidak valid." }, { status: 400 });

  const sessions = await dbQuery(
    `SELECT id::text, product_id::text, session_date, start_time::text, end_time::text,
            location, quota, booked_count, is_active
       FROM public.sessions
      WHERE product_id = $1
      ORDER BY session_date DESC, start_time ASC`,
    [id]
  );
  return NextResponse.json({ sessions });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAdminSession();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const { id } = await context.params;
  if (!/^\d+$/.test(id)) return NextResponse.json({ error: "ID tidak valid." }, { status: 400 });

  const body = await req.json().catch(() => null);
  const parsed = createSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data sesi tidak valid." },
      { status: 400 }
    );
  }
  const d = parsed.data;
  if (d.end_time <= d.start_time) {
    return NextResponse.json({ error: "Jam selesai harus lebih besar dari jam mulai." }, { status: 400 });
  }

  try {
    const row = await dbQueryOne<{ id: string }>(
      `INSERT INTO public.sessions (product_id, session_date, start_time, end_time, location, quota, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id::text`,
      [id, d.session_date, d.start_time, d.end_time, d.location.trim(), d.quota, d.is_active]
    );
    return NextResponse.json({ ok: true, id: row?.id }, { status: 201 });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "";
    if (msg.includes("uq_sessions_slot")) {
      return NextResponse.json({ error: "Slot tanggal, jam, dan lokasi tersebut sudah ada." }, { status: 409 });
    }
    return NextResponse.json({ error: "Gagal menambahkan sesi." }, { status: 500 });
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
  const parsed = patchSessionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Data sesi tidak valid." },
      { status: 400 }
    );
  }
  const d = parsed.data;

  const existing = await dbQueryOne<{
    booked_count: number;
    start_time: string;
    end_time: string;
  }>(
    "SELECT booked_count, start_time::text, end_time::text FROM public.sessions WHERE id = $1 AND product_id = $2",
    [d.session_id, id]
  );
  if (!existing) return NextResponse.json({ error: "Sesi tidak ditemukan." }, { status: 404 });
  if (d.quota !== undefined && d.quota < existing.booked_count) {
    return NextResponse.json(
      { error: `Kuota tidak boleh lebih kecil dari peserta terdaftar (${existing.booked_count}).` },
      { status: 400 }
    );
  }
  const nextStart = d.start_time ?? existing.start_time;
  const nextEnd = d.end_time ?? existing.end_time;
  if (nextEnd <= nextStart) {
    return NextResponse.json(
      { error: "Jam selesai harus lebih besar dari jam mulai." },
      { status: 400 }
    );
  }

  const sets: string[] = [];
  const vals: unknown[] = [];
  const add = (col: string, val: unknown) => {
    vals.push(val);
    sets.push(`${col} = $${vals.length}`);
  };
  if (d.session_date !== undefined) add("session_date", d.session_date);
  if (d.start_time !== undefined) add("start_time", d.start_time);
  if (d.end_time !== undefined) add("end_time", d.end_time);
  if (d.location !== undefined) add("location", d.location.trim());
  if (d.quota !== undefined) add("quota", d.quota);
  if (d.is_active !== undefined) add("is_active", d.is_active);

  if (sets.length > 0) {
    vals.push(d.session_id, id);
    try {
      await dbQuery(
        `UPDATE public.sessions SET ${sets.join(", ")} WHERE id = $${vals.length - 1} AND product_id = $${vals.length}`,
        vals
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (msg.includes("uq_sessions_slot")) {
        return NextResponse.json(
          { error: "Slot tanggal, jam, dan lokasi tersebut sudah ada." },
          { status: 409 }
        );
      }
      return NextResponse.json({ error: "Gagal memperbarui sesi." }, { status: 500 });
    }
  }
  return NextResponse.json({ ok: true });
}
