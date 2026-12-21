import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getAdminSession } from "@/lib/admin-auth";
import { dbQuery, dbQueryOne } from "@/lib/db";
import { extractCityFromDomicile, normalizeIndonesianPhone } from "@/lib/format";
import { generateReceiptToken } from "@/lib/security";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const body = await req.json().catch(() => null);
  const csvText = typeof body?.csv === "string" ? body.csv.trim() : "";
  if (!csvText) {
    return NextResponse.json({ error: "Konten CSV kosong." }, { status: 400 });
  }

  const wb = XLSX.read(csvText, { type: "string" });
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: "" });

  if (rows.length === 0) {
    return NextResponse.json({ error: "Tidak ada baris data pada CSV." }, { status: 400 });
  }

  const products = await dbQuery<{ id: string; slug: string }>(
    "SELECT id::text, slug FROM public.products"
  );
  const productBySlug = new Map(products.map((p) => [p.slug.toLowerCase(), p.id]));

  let createdCount = 0;
  const failedRows: { row: number; error: string }[] = [];

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const rowNum = i + 2;
    try {
      const slug = String(r.product_slug || "ai-day").trim().toLowerCase();
      const productId = productBySlug.get(slug);
      if (!productId) throw new Error(`product_slug "${slug}" tidak ditemukan.`);

      const parentName = String(r.parent_name || "").trim();
      const parentWa = normalizeIndonesianPhone(String(r.parent_whatsapp || ""));
      const parentEmail = String(r.parent_email || "").trim().toLowerCase();
      const childName = String(r.child_name || "").trim();
      const domicile = String(r.domicile || "").trim();
      const sessionIdRaw = String(r.session_id || "").trim();
      const paymentStatusRaw = String(r.payment_status || "unpaid").trim().toLowerCase();

      if (!parentName) throw new Error("parent_name wajib diisi.");
      if (!parentWa) throw new Error("parent_whatsapp tidak valid (08/62/+62).");
      if (!parentEmail || !parentEmail.includes("@")) throw new Error("parent_email tidak valid.");
      if (!childName) throw new Error("child_name wajib diisi.");

      const { hash } = generateReceiptToken();
      const payload = {
        product_id: productId,
        session_id: /^\d+$/.test(sessionIdRaw) ? sessionIdRaw : null,
        source: "bulk_import",
        manual_payment_status: paymentStatusRaw === "paid" ? "paid" : "unpaid",
        created_by: admin.id,
        receipt_token_hash: hash,
        customer: {
          name: parentName,
          whatsapp: parentWa,
          email: parentEmail,
          address: domicile || null,
          city: domicile ? extractCityFromDomicile(domicile) : null,
        },
        participant: {
          name: childName,
          age_label: String(r.child_age || "").trim() || null,
          school_name: String(r.school_name || "").trim() || null,
        },
        form_answers: r,
      };

      await dbQueryOne("SELECT public.create_registration_order($1::jsonb)", [
        JSON.stringify(payload),
      ]);
      createdCount += 1;
    } catch (err) {
      failedRows.push({
        row: rowNum,
        error: err instanceof Error ? err.message : "Gagal import baris.",
      });
    }
  }

  return NextResponse.json({
    ok: true,
    totalRows: rows.length,
    createdCount,
    failedRows,
  });
}
