import Link from "next/link";
import { ArrowRight, CalendarDays, Sparkles } from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { getActivePublicProducts } from "@/lib/public-queries";
import { formatRupiah } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const products = await getActivePublicProducts();

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <PublicHeader />

      <main className="flex-1">
        <section className="border-b border-blue-100 bg-gradient-to-b from-blue-50/90 to-white">
          <div className="mx-auto max-w-5xl px-4 py-12 sm:px-6 sm:py-16">
            <div className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white px-3 py-1 text-xs font-semibold text-blue-700 shadow-xs">
              <Sparkles className="h-3.5 w-3.5" />
              Pendidikan Coding &amp; AI Anak Indonesia
            </div>
            <h1 className="mt-4 max-w-2xl text-3xl font-extrabold tracking-tight text-slate-900 sm:text-4xl">
              Bangun Logika, Kreativitas, dan Kepercayaan Diri Anak di Era AI
            </h1>
            <p className="mt-3 max-w-2xl text-base text-slate-600 sm:text-lg">
              Pilih program kelas atau workshop CodStud yang tersedia di bawah ini untuk melihat detail materi, jadwal WIB, dan mendaftarkan anak Anda.
            </p>
          </div>
        </section>

        <section className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-slate-900">Program Tersedia</h2>
            <span className="text-sm text-slate-500">{products.length} program aktif</span>
          </div>

          {products.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <CalendarDays className="mx-auto h-10 w-10 text-blue-600" />
              <h3 className="mt-3 text-base font-semibold text-slate-900">
                Belum ada program aktif di database
              </h3>
              <p className="mt-1 text-sm text-slate-600">
                Pastikan migrasi dan seed Supabase telah dijalankan atau tambahkan produk aktif melalui Dashboard Admin.
              </p>
            </div>
          ) : (
            <div className="mt-6 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {products.map((product) => (
                <article
                  key={product.id}
                  className="flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs transition-shadow hover:shadow-md"
                >
                  {product.image_url ? (
                    <img
                      src={product.image_url}
                      alt={product.name}
                      className="h-44 w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-44 w-full flex-col justify-between bg-gradient-to-br from-blue-600 to-blue-800 p-5 text-white">
                      <span className="w-fit rounded-full bg-white/15 px-2.5 py-0.5 text-xs font-semibold backdrop-blur">
                        CodStud Class
                      </span>
                      <p className="text-lg font-bold leading-snug">{product.name}</p>
                    </div>
                  )}

                  <div className="flex flex-1 flex-col p-5">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                          product.price === 0
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-blue-50 text-blue-700 border border-blue-200"
                        }`}
                      >
                        {formatRupiah(product.price, true)}
                      </span>
                    </div>
                    <h3 className="mt-3 text-lg font-bold text-slate-900">{product.name}</h3>
                    {product.tagline ? (
                      <p className="mt-1.5 line-clamp-2 text-sm text-slate-600">
                        {product.tagline}
                      </p>
                    ) : null}

                    <div className="mt-auto pt-5">
                      <Link
                        href={`/${product.slug}`}
                        className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-blue-700"
                      >
                        Lihat Detail &amp; Daftar
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
