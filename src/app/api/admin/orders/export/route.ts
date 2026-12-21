import { NextRequest, NextResponse } from "next/server";
import * as XLSX from "xlsx";
import { getAdminSession } from "@/lib/admin-auth";
import { dbQuery } from "@/lib/db";
import { formatDateTimeWIB, formatDateWIB, formatTimeWIB } from "@/lib/format";
import { buildOrderWhereClause } from "@/lib/admin-orders";

export const runtime = "nodejs";

function sanitizeSpreadsheetCell(val: string): string {
  if (val === "-") return val;
  if (/^[=+\-@\t\r]/.test(val)) {
    return `'${val}`;
  }
  return val;
}

export async function GET(req: NextRequest) {
  const admin = await getAdminSession();
  if (!admin) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const format = req.nextUrl.searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const { whereSql, params } = buildOrderWhereClause(req.nextUrl.searchParams);

  const rows = await dbQuery<{
    order_number: string;
    product_name: string;
    participant_name: string;
    customer_name: string;
    customer_whatsapp: string;
    customer_email: string;
    city: string;
    order_status: string;
    payment_status: string;
    is_free: boolean;
    gross_revenue: number;
    is_duplicate: boolean;
    attendance_status: string;
    session_date: string | null;
    start_time: string | null;
    end_time: string | null;
    session_location: string | null;
    created_at: string;
  }>(
    `SELECT
        o.order_number,
        p.name AS product_name,
        COALESCE(pt.name, c.name) AS participant_name,
        c.name AS customer_name,
        c.whatsapp AS customer_whatsapp,
        c.email AS customer_email,
        COALESCE(o.city, c.city, '-') AS city,
        o.order_status,
        o.payment_status,
        o.is_free,
        o.total_amount AS gross_revenue,
        o.is_duplicate,
        o.attendance_status,
        s.session_date,
        s.start_time::text,
        s.end_time::text,
        s.location AS session_location,
        o.created_at
      FROM public.orders o
      JOIN public.products p ON p.id = o.product_id
      JOIN public.customers c ON c.id = o.customer_id
      LEFT JOIN public.participants pt ON pt.id = o.participant_id
      LEFT JOIN public.sessions s ON s.id = o.session_id
      ${whereSql}
      ORDER BY o.created_at DESC`,
    params
  );

  const exportRows = rows.map((r) => ({
    "ID Order": r.order_number,
    Produk: sanitizeSpreadsheetCell(r.product_name),
    "Nama Anak": sanitizeSpreadsheetCell(r.participant_name),
    "Nama Orang Tua": sanitizeSpreadsheetCell(r.customer_name),
    "WhatsApp Orang Tua": sanitizeSpreadsheetCell(r.customer_whatsapp),
    Email: sanitizeSpreadsheetCell(r.customer_email),
    Kota: sanitizeSpreadsheetCell(r.city),
    "Status Order": r.order_status,
    "Status Pembayaran": r.payment_status,
    Gratis: r.is_free ? "Ya" : "Tidak",
    "Gross Revenue (Rp)": Number(r.gross_revenue),
    Duplikat: r.is_duplicate ? "Ya" : "Tidak",
    Kehadiran: r.attendance_status,
    "Jadwal Sesi (WIB)": r.session_date
      ? sanitizeSpreadsheetCell(
          `${formatDateWIB(r.session_date)} ${formatTimeWIB(r.start_time || "", r.end_time)} - ${r.session_location || ""}`
        )
      : "-",
    "Tanggal Order (WIB)": formatDateTimeWIB(r.created_at),
  }));

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(exportRows);
  XLSX.utils.book_append_sheet(wb, ws, "Orders");

  const stamp = new Date().toISOString().slice(0, 10);

  if (format === "csv") {
    const csv = XLSX.utils.sheet_to_csv(ws);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="codstud-orders-${stamp}.csv"`,
      },
    });
  }

  const buffer = XLSX.write(wb, { type: "buffer", bookType: "xlsx" }) as Buffer;
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="codstud-orders-${stamp}.xlsx"`,
    },
  });
}
