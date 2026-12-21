import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  UserCheck,
} from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { AnalyticsScripts } from "@/components/AnalyticsScripts";
import { SuccessEventTracker } from "@/components/SuccessEventTracker";
import { getPublicOrderReceipt } from "@/lib/public-queries";
import {
  formatDateWIB,
  formatRupiah,
  formatTimeWIB,
  normalizeIndonesianPhone,
} from "@/lib/format";

export const dynamic = "force-dynamic";

interface SuccessPageProps {
  params: Promise<{ orderNumber: string }>;
  searchParams: Promise<{ token?: string; embed?: string }>;
}

function getStatusBadge(orderStatus: string, paymentStatus: string, isFree: boolean) {
  if (isFree || paymentStatus === "paid") {
    return {
      label: isFree ? "Terkonfirmasi (Gratis)" : "Sudah Dibayar & Terkonfirmasi",
      className: "bg-emerald-50 text-emerald-700 border-emerald-200",
    };
  }
  if (orderStatus === "cancelled" || paymentStatus === "expired" || paymentStatus === "failed") {
    return {
      label: "Dibatalkan / Kedaluwarsa",
      className: "bg-rose-50 text-rose-700 border-rose-200",
    };
  }
  return {
    label: "Menunggu Pembayaran",
    className: "bg-amber-50 text-amber-800 border-amber-200",
  };
}

function safeDecodeOrderNumber(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

export default async function OrderSuccessPage({
  params,
  searchParams,
}: SuccessPageProps) {
  const { orderNumber } = await params;
  const { token = "", embed } = await searchParams;
  const isEmbedded = embed === "1" || embed === "true";

  const receipt = await getPublicOrderReceipt(safeDecodeOrderNumber(orderNumber), token);

  if (!receipt) {
    return (
      <div className="flex min-h-screen flex-col bg-slate-50">
        {!isEmbedded ? <PublicHeader /> : null}
        <main className="flex flex-1 items-center justify-center px-4 py-12">
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-7 text-center shadow-sm">
            <AlertTriangle className="mx-auto h-11 w-11 text-amber-500" />
            <h1 className="mt-3 text-lg font-bold text-slate-900">
              Data Order Tidak Dapat Diakses
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              Tautan ringkasan order tidak valid atau token akses tidak cocok. Untuk melindungi privasi peserta, detail pendaftaran hanya dapat dibuka melalui tautan resmi setelah pendaftaran.
            </p>
            <Link
              href="/"
              className="mt-6 inline-flex items-center justify-center rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Kembali ke Beranda CodStud
            </Link>
          </div>
        </main>
        {!isEmbedded ? <PublicFooter /> : null}
      </div>
    );
  }

  const badge = getStatusBadge(
    receipt.order_status,
    receipt.payment_status,
    receipt.is_free
  );

  const scheduleSummary = receipt.session_date
    ? `${formatDateWIB(receipt.session_date)} (${formatTimeWIB(
        receipt.start_time || "",
        receipt.end_time
      )}) di ${receipt.location || "Lokasi CodStud"}`
    : receipt.cohort_name
      ? `Cohort: ${receipt.cohort_name}`
      : "Menunggu konfirmasi jadwal admin";

  const adminWa =
    normalizeIndonesianPhone(
      receipt.whatsapp_admin ||
        process.env.WHATSAPP_ADMIN_NOTIFY_NUMBER ||
        "6287776059620"
    ) || "6287776059620";

  const waMessage = encodeURIComponent(
    `Halo Admin CodStud, saya ${receipt.customer_name} sudah mendaftarkan ${receipt.participant_name} untuk ${receipt.product_name}.\n\nNomor Order: ${receipt.order_number}\nJadwal: ${scheduleSummary}\n\nMohon info lanjutannya. Terima kasih!`
  );
  const waHref = `https://wa.me/${adminWa}?text=${waMessage}`;

  return (
    <div className={`flex min-h-screen flex-col ${isEmbedded ? "bg-transparent" : "bg-slate-50"}`}>
      <AnalyticsScripts
        metaPixelId={receipt.meta_pixel_id}
        gaMeasurementId={receipt.ga_measurement_id}
      />
      <SuccessEventTracker
        productName={receipt.product_name}
        grossRevenue={receipt.total_amount}
        isFreeOrder={receipt.is_free}
        paymentStatus={receipt.payment_status}
      />

      {!isEmbedded ? <PublicHeader /> : null}

      <main className="flex-1 px-4 py-8 sm:py-12">
        <div className="mx-auto max-w-xl">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="flex flex-col items-center text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
                <CheckCircle2 className="h-8 w-8" />
              </div>
              <span
                className={`mt-4 inline-flex rounded-full border px-3 py-1 text-xs font-semibold ${badge.className}`}
              >
                {badge.label}
              </span>
              <h1 className="mt-3 text-2xl font-extrabold text-slate-900">
                Pendaftaran Berhasil Dicatat!
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Simpan nomor order Anda di bawah ini sebagai bukti pendaftaran.
              </p>

              <div className="mt-4 w-full rounded-xl border border-blue-100 bg-blue-50/70 px-4 py-3">
                <p className="text-xs font-medium uppercase tracking-wider text-blue-700">
                  Nomor Order
                </p>
                <p className="mt-0.5 font-mono text-xl font-extrabold text-blue-900">
                  {receipt.order_number}
                </p>
              </div>
            </div>

            {/* Ringkasan Jadwal & Peserta */}
            <div className="mt-6 space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm">
              <div className="flex items-start justify-between gap-3">
                <span className="text-slate-500">Program</span>
                <span className="text-right font-semibold text-slate-900">
                  {receipt.product_name}
                </span>
              </div>
              <div className="flex items-start justify-between gap-3">
                <span className="inline-flex items-center gap-1.5 text-slate-500">
                  <UserCheck className="h-4 w-4 text-blue-600" />
                  Peserta / Orang Tua
                </span>
                <span className="text-right font-semibold text-slate-900">
                  {receipt.participant_name}
                  {receipt.participant_name !== receipt.customer_name
                    ? ` (${receipt.customer_name})`
                    : ""}
                </span>
              </div>
              <div className="flex items-start justify-between gap-3">
                <span className="text-slate-500">Biaya</span>
                <span className="text-right font-bold text-blue-600">
                  {formatRupiah(receipt.total_amount, true)}
                </span>
              </div>

              {receipt.session_date ? (
                <>
                  <hr className="border-slate-200" />
                  <div className="flex items-start gap-2.5 text-slate-700">
                    <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                    <div>
                      <p className="font-semibold text-slate-900">
                        {formatDateWIB(receipt.session_date)}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-600">
                        <Clock className="h-3.5 w-3.5" />
                        {formatTimeWIB(receipt.start_time || "", receipt.end_time)}
                      </p>
                      {receipt.location ? (
                        <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-600">
                          <MapPin className="h-3.5 w-3.5" />
                          {receipt.location}
                        </p>
                      ) : null}
                    </div>
                  </div>
                </>
              ) : receipt.cohort_name ? (
                <>
                  <hr className="border-slate-200" />
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-slate-500">Cohort</span>
                    <span className="font-semibold text-slate-900">{receipt.cohort_name}</span>
                  </div>
                </>
              ) : null}
            </div>

            {!receipt.is_free && receipt.payment_status !== "paid" ? (
              <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-xs text-amber-900">
                Order berbayar ini berstatus <strong>Menunggu Pembayaran</strong>. Pembayaran Midtrans Snap akan terhubung penuh pada Tahap 5, atau hubungi admin via WhatsApp untuk bantuan pembayaran.
              </div>
            ) : null}

            <div className="mt-6 flex flex-col gap-3">
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-bold text-white shadow-sm transition-colors hover:bg-blue-700"
              >
                <MessageCircle className="h-5 w-5" />
                Chat WhatsApp Admin CodStud
              </a>

              {!isEmbedded && receipt.product_slug ? (
                <Link
                  href={`/${receipt.product_slug}`}
                  className="inline-flex w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Kembali ke Halaman Program
                </Link>
              ) : null}
            </div>
          </div>
        </div>
      </main>

      {!isEmbedded ? <PublicFooter /> : null}
    </div>
  );
}
