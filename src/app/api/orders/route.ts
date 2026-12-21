import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { dbQueryOne, DatabaseNotConfiguredError } from "@/lib/db";
import { extractCityFromDomicile, normalizeIndonesianPhone } from "@/lib/format";
import {
  checkRateLimit,
  generateReceiptToken,
  getClientIp,
  hashIp,
  verifyTurnstileIfEnabled,
} from "@/lib/security";
import {
  getActiveCohorts,
  getFormFields,
  getUpcomingSessions,
} from "@/lib/public-queries";
import type { ProductFormField } from "@/types/database";

export const runtime = "nodejs";

const idString = z.string().regex(/^\d+$/, "ID tidak valid.");

const orderRequestSchema = z.object({
  checkout_page_id: idString,
  answers: z.record(z.string(), z.union([z.string().max(2000), z.boolean(), z.null()])),
  consent_agreed: z.literal(true, {
    errorMap: () => ({
      message: "Persetujuan orang tua/wali atas pemrosesan data anak wajib dicentang.",
    }),
  }),
  is_embed: z.boolean().optional(),
  visitor_session_id: z.string().max(120).nullable().optional(),
  utm_source: z.string().max(150).nullable().optional(),
  utm_medium: z.string().max(150).nullable().optional(),
  utm_campaign: z.string().max(150).nullable().optional(),
  utm_content: z.string().max(150).nullable().optional(),
  utm_term: z.string().max(150).nullable().optional(),
  website_url: z.string().optional(), // honeypot
  form_loaded_at: z.number().optional(),
  turnstile_token: z.string().optional(),
});

const CONSENT_VERSION = "v1-uu-pdp-2026-12";
const CONSENT_TEXT =
  "Saya selaku orang tua/wali yang sah menyetujui pemrosesan data pribadi saya dan anak saya oleh CodStud " +
  "untuk pendaftaran, penjadwalan, pelaksanaan kelas, dan komunikasi terkait program sesuai " +
  "UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi dan Kebijakan Privasi CodStud.";

const DB_ERROR_MESSAGES: Record<string, { status: number; message: string; field?: string }> = {
  SESSION_FULL: { status: 409, message: "Maaf, kuota sesi yang dipilih sudah penuh. Silakan pilih jadwal lain.", field: "session_time" },
  SESSION_PAST: { status: 409, message: "Sesi yang dipilih sudah lewat. Silakan pilih jadwal lain.", field: "session_time" },
  SESSION_INACTIVE: { status: 409, message: "Sesi yang dipilih sudah tidak tersedia.", field: "session_time" },
  SESSION_NOT_FOUND: { status: 400, message: "Sesi yang dipilih tidak ditemukan.", field: "session_time" },
  SESSION_PRODUCT_MISMATCH: { status: 400, message: "Sesi tidak sesuai dengan program yang dipilih.", field: "session_time" },
  SESSION_REQUIRED: { status: 400, message: "Silakan pilih tanggal dan waktu sesi.", field: "session_time" },
  COHORT_FULL: { status: 409, message: "Kuota cohort yang dipilih sudah penuh.", field: "cohort" },
  COHORT_INACTIVE: { status: 409, message: "Cohort yang dipilih sudah tidak tersedia.", field: "cohort" },
  COHORT_NOT_FOUND: { status: 400, message: "Cohort tidak ditemukan.", field: "cohort" },
  COHORT_PRODUCT_MISMATCH: { status: 400, message: "Cohort tidak sesuai dengan program yang dipilih.", field: "cohort" },
  CHECKOUT_PAGE_PRODUCT_MISMATCH: { status: 400, message: "Halaman checkout tidak sesuai dengan program." },
  PRODUCT_INACTIVE: { status: 404, message: "Program ini sudah tidak menerima pendaftaran." },
  PRODUCT_NOT_FOUND: { status: 404, message: "Program tidak ditemukan." },
  OUT_OF_STOCK: { status: 409, message: "Maaf, kuota program ini sudah habis." },
  INVALID_CUSTOMER_WHATSAPP: { status: 400, message: "Nomor WhatsApp harus format Indonesia (08 / 62 / +62)." },
  INVALID_PARTICIPANT_WHATSAPP: { status: 400, message: "Nomor WhatsApp anak harus format Indonesia (08 / 62 / +62)." },
  INVALID_CUSTOMER_EMAIL: { status: 400, message: "Format email tidak valid." },
  CUSTOMER_NAME_REQUIRED: { status: 400, message: "Nama wajib diisi." },
  INVALID_LEARNING_SCHEME: { status: 400, message: "Skema belajar tidak valid." },
  INVALID_LEARNING_METHOD: { status: 400, message: "Metode belajar tidak valid." },
  INVALID_OCCUPATION: { status: 400, message: "Pilihan kesibukan tidak valid." },
  CONSENT_REQUIRED: { status: 400, message: "Persetujuan orang tua/wali wajib dicentang." },
};

function str(val: string | boolean | null | undefined): string {
  if (typeof val === "string") return val.trim();
  if (typeof val === "boolean") return val ? "Ya" : "Tidak";
  return "";
}

function setPath(target: Record<string, Record<string, string>>, path: string, value: string) {
  const [group, key] = path.split(".");
  target[group] = target[group] || {};
  target[group][key] = value;
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json().catch(() => null);
    const parsed = orderRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Data pendaftaran tidak valid." },
        { status: 400 }
      );
    }
    const input = parsed.data;

    // 1. Anti-spam: honeypot, waktu pengisian minimal, Turnstile (opsional), rate limit
    if (input.website_url?.trim()) {
      return NextResponse.json({ error: "Permintaan ditolak." }, { status: 400 });
    }
    if (typeof input.form_loaded_at === "number") {
      const elapsed = Date.now() - input.form_loaded_at;
      if (elapsed >= 0 && elapsed < 3000) {
        return NextResponse.json(
          { error: "Pengisian form terlalu cepat. Periksa kembali data Anda lalu kirim ulang." },
          { status: 400 }
        );
      }
    }
    const ip = getClientIp(req.headers);
    const ipHash = hashIp(ip);
    if (!(await verifyTurnstileIfEnabled(input.turnstile_token, ip))) {
      return NextResponse.json({ error: "Verifikasi anti-spam gagal. Muat ulang halaman." }, { status: 400 });
    }
    if (!(await checkRateLimit(`order:${ipHash}`, 5, 60))) {
      return NextResponse.json(
        { error: "Terlalu banyak percobaan pendaftaran. Silakan tunggu 1 menit." },
        { status: 429 }
      );
    }

    // 2. Produk ditentukan dari checkout page (bukan dari input klien)
    const checkout = await dbQueryOne<{ id: string; product_id: string }>(
      `SELECT cp.id::text, cp.product_id::text
         FROM public.checkout_pages cp
         JOIN public.products p ON p.id = cp.product_id
        WHERE cp.id = $1 AND cp.is_active AND p.is_active`,
      [input.checkout_page_id]
    );
    if (!checkout) {
      return NextResponse.json({ error: "Halaman pendaftaran tidak ditemukan atau sudah ditutup." }, { status: 404 });
    }

    const [fields, sessions, cohorts] = await Promise.all([
      getFormFields(checkout.product_id),
      getUpcomingSessions(checkout.product_id),
      getActiveCohorts(checkout.product_id),
    ]);

    // 3. Validasi server berdasarkan konfigurasi field di database
    const fieldErrors: Record<string, string> = {};
    const mapped: Record<string, Record<string, string>> = {};
    const readableAnswers: Record<string, string> = {};
    let sessionId: string | null = null;
    let cohortId: string | null = null;

    const hasSessions = sessions.length > 0;
    const hasCohorts = cohorts.length > 0;

    for (const field of fields as ProductFormField[]) {
      const raw = input.answers[field.field_key];
      const value = str(raw);

      if (field.field_type === "session_date") {
        if (hasSessions && field.is_required && !value) fieldErrors[field.field_key] = `${field.label} wajib dipilih.`;
        if (value) readableAnswers[field.label] = value;
        continue;
      }

      if (field.field_type === "session_time") {
        if (!hasSessions) continue;
        if (!value) {
          if (field.is_required) fieldErrors[field.field_key] = `${field.label} wajib dipilih.`;
          continue;
        }
        const session = sessions.find((s) => s.id === value);
        if (!session) {
          fieldErrors[field.field_key] = "Sesi tidak tersedia untuk program ini.";
          continue;
        }
        if (session.booked_count >= session.quota) {
          fieldErrors[field.field_key] = "Kuota sesi ini sudah penuh. Silakan pilih jadwal lain.";
          continue;
        }
        sessionId = session.id;
        readableAnswers[field.label] =
          `${session.session_date} ${session.start_time.slice(0, 5)}-${session.end_time.slice(0, 5)} WIB, ${session.location}`;
        continue;
      }

      if (field.field_type === "cohort") {
        if (!hasCohorts) continue;
        if (!value) {
          if (field.is_required) fieldErrors[field.field_key] = `${field.label} wajib dipilih.`;
          continue;
        }
        const cohort = cohorts.find((c) => c.id === value);
        if (!cohort) {
          fieldErrors[field.field_key] = "Cohort tidak tersedia untuk program ini.";
          continue;
        }
        if (cohort.quota !== null && cohort.booked_count >= cohort.quota) {
          fieldErrors[field.field_key] = "Kuota cohort ini sudah penuh.";
          continue;
        }
        cohortId = cohort.id;
        readableAnswers[field.label] = cohort.name;
        continue;
      }

      // Dropdown dari tabel lookup tanpa pilihan aktif tidak diwajibkan
      const optionsAvailable = field.resolved_options.length > 0;
      const required =
        field.is_required && (!(field.field_type === "select" || field.field_type === "radio") || optionsAvailable);

      if (field.field_type === "checkbox") {
        if (required && raw !== true) fieldErrors[field.field_key] = `${field.label} wajib dicentang.`;
        readableAnswers[field.label] = raw === true ? "Ya" : "Tidak";
        continue;
      }

      if (!value) {
        if (required) fieldErrors[field.field_key] = `${field.label} wajib diisi.`;
        continue;
      }

      let storedValue = value;
      let readable = value;

      if (field.field_type === "email") {
        if (!z.string().email().safeParse(value).success) {
          fieldErrors[field.field_key] = "Format email tidak valid.";
          continue;
        }
        storedValue = value.toLowerCase();
      } else if (field.field_type === "tel") {
        const normalized = normalizeIndonesianPhone(value);
        if (!normalized) {
          fieldErrors[field.field_key] = "Gunakan nomor WhatsApp Indonesia yang valid (08..., 62..., atau +62...).";
          continue;
        }
        storedValue = normalized;
        readable = normalized;
      } else if (field.field_type === "select" || field.field_type === "radio") {
        const option = field.resolved_options.find((o) => o.value === value);
        if (!option) {
          fieldErrors[field.field_key] = `Pilihan "${field.label}" tidak valid.`;
          continue;
        }
        readable = option.label;
      }

      readableAnswers[field.label] = readable;
      if (field.maps_to) setPath(mapped, field.maps_to, storedValue);
    }

    if (hasSessions && !sessionId && !fieldErrors.session_time) {
      fieldErrors.session_time = "Silakan pilih tanggal dan waktu sesi yang tersedia.";
    }
    if (!mapped.customer?.name) fieldErrors.__customer_name = "Konfigurasi form belum memiliki field nama (customer.name).";
    if (!mapped.customer?.whatsapp) fieldErrors.__customer_whatsapp = "Nomor WhatsApp wajib diisi.";
    if (!mapped.customer?.email) fieldErrors.__customer_email = "Email wajib diisi.";

    if (Object.keys(fieldErrors).length > 0) {
      return NextResponse.json(
        { error: Object.values(fieldErrors)[0], fieldErrors },
        { status: 400 }
      );
    }

    // 4. Simpan dalam satu transaksi database (customer -> participant -> order -> payment -> consent)
    const { raw: receiptToken, hash: receiptTokenHash } = generateReceiptToken();
    const customer = mapped.customer || {};
    const participant = mapped.participant || null;
    const orderMap = mapped.order || {};

    const payload = {
      product_id: checkout.product_id,
      checkout_page_id: checkout.id,
      session_id: sessionId,
      cohort_id: cohortId,
      learning_scheme_id: orderMap.learning_scheme_id || null,
      learning_method_id: orderMap.learning_method_id || null,
      source: input.is_embed ? "embed" : "checkout",
      customer: {
        name: customer.name,
        whatsapp: customer.whatsapp,
        email: customer.email,
        address: customer.address || null,
        occupation_id: customer.occupation_id || null,
        city: customer.address ? extractCityFromDomicile(customer.address) : null,
      },
      participant: participant?.name ? participant : null,
      form_answers: readableAnswers,
      consent: {
        version: CONSENT_VERSION,
        text: CONSENT_TEXT,
        ip_hash: ipHash,
        user_agent: (req.headers.get("user-agent") || "").slice(0, 300),
      },
      tracking: {
        visitor_session_id: input.visitor_session_id || null,
        utm_source: input.utm_source || null,
        utm_medium: input.utm_medium || null,
        utm_campaign: input.utm_campaign || null,
        utm_content: input.utm_content || null,
        utm_term: input.utm_term || null,
      },
      receipt_token_hash: receiptTokenHash,
    };

    let result: {
      order_id: number;
      order_number: string;
      order_status: string;
      payment_status: string;
      is_free: boolean;
      total_amount: number;
    };
    try {
      const row = await dbQueryOne<{ r: typeof result }>(
        "SELECT public.create_registration_order($1::jsonb) AS r",
        [JSON.stringify(payload)]
      );
      if (!row) throw new Error("EMPTY_RESULT");
      result = row.r;
    } catch (err) {
      const code = err instanceof Error ? err.message : "";
      const known = DB_ERROR_MESSAGES[code];
      if (known) {
        return NextResponse.json(
          { error: known.message, fieldErrors: known.field ? { [known.field]: known.message } : undefined },
          { status: known.status }
        );
      }
      throw err;
    }

    const successPath = `/sukses/${encodeURIComponent(result.order_number)}?token=${receiptToken}`;
    return NextResponse.json(
      {
        ok: true,
        orderNumber: result.order_number,
        orderStatus: result.order_status,
        paymentStatus: result.payment_status,
        isFree: result.is_free,
        totalAmount: Number(result.total_amount),
        redirectUrl: input.is_embed ? `${successPath}&embed=1` : successPath,
      },
      { status: 201 }
    );
  } catch (err) {
    if (err instanceof DatabaseNotConfiguredError) {
      return NextResponse.json({ error: "Database belum dikonfigurasi (DATABASE_URL)." }, { status: 503 });
    }
    console.error("POST /api/orders error:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan saat menyimpan pendaftaran. Silakan coba lagi." },
      { status: 500 }
    );
  }
}
