import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { PublicHeader } from "@/components/PublicHeader";
import { PublicFooter } from "@/components/PublicFooter";
import { CheckoutForm } from "@/components/CheckoutForm";
import { PageTracker } from "@/components/PageTracker";
import { AnalyticsScripts } from "@/components/AnalyticsScripts";
import { getCheckoutPageData } from "@/lib/public-queries";
import { formatRupiah } from "@/lib/format";

export const dynamic = "force-dynamic";

interface CheckoutPageProps {
  params: Promise<{ checkoutSlug: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}

export default async function CheckoutPageRoute({
  params,
  searchParams,
}: CheckoutPageProps) {
  const { checkoutSlug } = await params;
  const resolvedSearch = await searchParams;
  const isEmbedded = resolvedSearch.embed === "1" || resolvedSearch.embed === "true";

  const data = await getCheckoutPageData(checkoutSlug);
  if (!data) {
    notFound();
  }

  const { checkoutPage, product, fields, sessions, cohorts } = data;

  return (
    <div className={`min-h-screen flex flex-col ${isEmbedded ? "bg-transparent" : "bg-slate-50"}`}>
      <AnalyticsScripts
        metaPixelId={product.meta_pixel_id}
        gaMeasurementId={product.ga_measurement_id}
      />
      <PageTracker
        productId={product.id}
        productName={product.name}
        productPrice={product.price}
        checkoutPageId={checkoutPage.id}
        eventType="checkout_page_view"
      />

      {!isEmbedded ? <PublicHeader /> : null}

      <main className={`flex-1 ${isEmbedded ? "p-2 sm:p-4" : "py-6 sm:py-10"}`}>
        <div className="mx-auto max-w-2xl px-4 sm:px-6">
          {!isEmbedded ? (
            <div className="mb-4 flex items-center justify-between">
              <Link
                href={`/${product.slug}`}
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700"
              >
                <ArrowLeft className="h-4 w-4" />
                Kembali ke Detail Program
              </Link>
            </div>
          ) : null}

          {/* Ringkasan Kelas Mobile-First */}
          <div className="mb-5 flex items-center gap-4 rounded-2xl border border-blue-100 bg-white p-4 shadow-xs">
            {product.image_url ? (
              <img
                src={product.image_url}
                alt={product.name}
                className="h-16 w-16 shrink-0 rounded-xl object-cover"
              />
            ) : (
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-xs font-extrabold text-white">
                CodStud
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold text-slate-900 sm:text-base">
                {product.name}
              </p>
              <p className="mt-0.5 text-sm font-extrabold text-blue-600">
                {formatRupiah(product.price, true)}
              </p>
            </div>
          </div>

          <CheckoutForm
            product={product}
            checkoutPage={checkoutPage}
            fields={fields}
            sessions={sessions}
            cohorts={cohorts}
            isEmbedded={isEmbedded}
          />
        </div>
      </main>

      {!isEmbedded ? <PublicFooter /> : null}
    </div>
  );
}
