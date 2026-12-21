import Link from "next/link";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  ShieldCheck,
  Users,
} from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { PageTracker } from "@/components/PageTracker";
import { AnalyticsScripts } from "@/components/AnalyticsScripts";
import { getSalesPageData } from "@/lib/public-queries";
import { formatDateWIB, formatRupiah, formatTimeWIB } from "@/lib/format";

export const dynamic = "force-dynamic";

interface SalesPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

function buildQuerySuffix(searchParams: Record<string, string | string[] | undefined>): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(searchParams)) {
    if (typeof v === "string" && v) qs.set(k, v);
  }
  const str = qs.toString();
  return str ? `?${str}` : "";
}

export default async function ProductSalesPage({ params, searchParams }: SalesPageProps) {
  const { slug } = await params;
  const resolvedSearch = await searchParams;

  const data = await getSalesPageData(slug);
  if (!data) {
    notFound();
  }

  const { product, benefits, sessions, cohorts, defaultCheckout } = data;
  const querySuffix = buildQuerySuffix(resolvedSearch);
  const checkoutHref = defaultCheckout
    ? `/checkout/${defaultCheckout.slug}${querySuffix}`
    : null;

  const totalAvailableSeats = sessions.reduce(
    (sum, s) => sum + Math.max(0, s.quota - s.booked_count),
    0
  );

  const canRegister =
    Boolean(checkoutHref) &&
    (sessions.length > 0
      ? totalAvailableSeats > 0
      : cohorts.length > 0
        ? cohorts.some((c) => c.quota === null || c.booked_count < c.quota)
        : true);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <AnalyticsScripts
        metaPixelId={product.meta_pixel_id}
        gaMeasurementId={product.ga_measurement_id}
      />
      <PageTracker
        productId={product.id}
        productName={product.name}
        productPrice={product.price}
        checkoutPageId={defaultCheckout?.id}
        eventType="sales_page_view"
      />

      <PublicHeader />

      <main className="flex-1">
        {/* Hero & Poster */}
        <section className="border-b border-blue-100 bg-white">
          <div className="mx-auto grid max-w-5xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-12">
            <div className="lg:col-span-6">
              {product.image_url ? (
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-sm">
                  <img
                    src={product.image_url}
                    alt={`Poster ${product.name}`}
                    className="h-auto w-full object-cover"
                  />
                </div>
              ) : (
                <div className="flex aspect-[4/3] w-full flex-col justify-between rounded-2xl bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800 p-7 text-white shadow-lg shadow-blue-600/15">
                  <div className="flex items-center justify-between">
                    <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
                      CodStud Program
                    </span>
                    <span className="rounded-full bg-blue-500/40 px-3 py-1 text-xs font-semibold">
                      Zona Waktu WIB
                    </span>
                  </div>
                  <div>
                    <p className="text-sm font-medium text-blue-100">Kelas Coding &amp; AI</p>
                    <h2 className="mt-1 text-2xl font-extrabold leading-tight sm:text-3xl">
                      {product.name}
                    </h2>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-blue-100">
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-4 w-4" />
                      {sessions.length > 0
                        ? totalAvailableSeats > 0
                          ? `${totalAvailableSeats} kursi tersedia`
                          : "Semua sesi penuh"
                        : "Pendaftaran dibuka"}
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="lg:col-span-6">
              <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">
                {product.price === 0 ? "Program Gratis (Rp0)" : "Program Kelas CodStud"}
              </div>

              <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl lg:text-4xl">
                {product.name}
              </h1>

              {product.tagline ? (
                <p className="mt-3 text-base font-medium text-slate-600">
                  {product.tagline}
                </p>
              ) : null}

              <div className="mt-5 flex flex-wrap items-baseline gap-3">
                <span className="text-3xl font-extrabold text-blue-600">
                  {formatRupiah(product.price, true)}
                </span>
                {product.price === 0 ? (
                  <span className="text-xs font-medium text-slate-500">
                    Tanpa biaya pendaftaran &bull; Kuota terbatas
                  </span>
                ) : null}
              </div>

              {product.description ? (
                <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-slate-600 sm:text-base">
                  {product.description}
                </p>
              ) : null}

              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                {canRegister && checkoutHref ? (
                  <Link
                    href={checkoutHref}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-base font-bold text-white shadow-md shadow-blue-600/20 transition-colors hover:bg-blue-700 sm:w-auto"
                  >
                    Daftar Sekarang
                    <ArrowRight className="h-5 w-5" />
                  </Link>
                ) : (
                  <button
                    type="button"
                    disabled
                    className="inline-flex w-full cursor-not-allowed items-center justify-center rounded-xl bg-slate-200 px-6 py-3.5 text-base font-bold text-slate-500 sm:w-auto"
                  >
                    {!checkoutHref ? "Formulir Belum Tersedia" : "Semua Sesi Penuh"}
                  </button>
                )}
                {sessions.length > 0 ? (
                  <a
                    href="#jadwal"
                    className="inline-flex w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-5 py-3.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 sm:w-auto"
                  >
                    Lihat Jadwal Sesi
                  </a>
                ) : null}
              </div>

              <p className="mt-4 flex items-center gap-1.5 text-xs text-slate-500">
                <ShieldCheck className="h-4 w-4 shrink-0 text-blue-600" />
                Data anak dilindungi sesuai UU Pelindungan Data Pribadi (UU PDP).
              </p>
            </div>
          </div>
        </section>

        {/* Benefits & Schedules */}
        <section className="mx-auto grid max-w-5xl gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12">
          {/* Benefit List */}
          <div className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <h2 className="text-lg font-bold text-slate-900">
                Yang Kamu Dapatkan
              </h2>
              {benefits.length === 0 ? (
                <p className="mt-3 text-sm text-slate-500">
                  Detail benefit program sedang disiapkan.
                </p>
              ) : (
                <ul className="mt-4 space-y-3">
                  {benefits.map((benefit, idx) => (
                    <li key={idx} className="flex items-start gap-3 text-sm text-slate-700">
                      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-blue-600" />
                      <span>{benefit}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Schedule Cards */}
          <div id="jadwal" className="lg:col-span-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-bold text-slate-900">Jadwal Sesi (WIB)</h2>
                <span className="text-xs font-medium text-blue-600">
                  Update kuota real-time
                </span>
              </div>

              {sessions.length > 0 ? (
                <div className="mt-4 space-y-3">
                  {sessions.map((s) => {
                    const remaining = Math.max(0, s.quota - s.booked_count);
                    const isFull = remaining === 0;
                    return (
                      <div
                        key={s.id}
                        className={`rounded-xl border p-4 ${
                          isFull
                            ? "border-slate-200 bg-slate-50 opacity-75"
                            : "border-blue-100 bg-blue-50/40"
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                            <CalendarDays className="h-4 w-4 text-blue-600" />
                            <span>{formatDateWIB(s.session_date)}</span>
                          </div>
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                              isFull
                                ? "bg-rose-100 text-rose-700"
                                : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {isFull ? "Penuh" : `Sisa ${remaining} kursi`}
                          </span>
                        </div>
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3.5 w-3.5 text-slate-400" />
                            {formatTimeWIB(s.start_time, s.end_time)}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5 text-slate-400" />
                            {s.location}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : cohorts.length > 0 ? (
                <div className="mt-4 space-y-3">
                  {cohorts.map((c) => {
                    const remaining = c.quota !== null ? Math.max(0, c.quota - c.booked_count) : null;
                    const isFull = remaining === 0;
                    return (
                      <div
                        key={c.id}
                        className="rounded-xl border border-blue-100 bg-blue-50/40 p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-slate-900">{c.name}</span>
                          {remaining !== null ? (
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                isFull
                                  ? "bg-rose-100 text-rose-700"
                                  : "bg-blue-100 text-blue-700"
                              }`}
                            >
                              {isFull ? "Penuh" : `Sisa ${remaining} kursi`}
                            </span>
                          ) : null}
                        </div>
                        {c.start_date ? (
                          <p className="mt-1 text-xs text-slate-600">
                            Mulai: {formatDateWIB(c.start_date)}
                            {c.end_date ? ` – ${formatDateWIB(c.end_date)}` : ""}
                          </p>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : (
                <p className="mt-4 text-sm text-slate-500">
                  Jadwal fleksibel / akan dikonfirmasi admin setelah pendaftaran.
                </p>
              )}

              {canRegister && checkoutHref ? (
                <div className="mt-5">
                  <Link
                    href={checkoutHref}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-blue-700"
                  >
                    Daftar Sekarang
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              ) : null}
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
