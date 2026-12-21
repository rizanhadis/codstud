import { notFound } from "next/navigation";
import { CheckoutForm } from "@/components/CheckoutForm";
import { PageTracker } from "@/components/PageTracker";
import { AnalyticsScripts } from "@/components/AnalyticsScripts";
import { getCheckoutPageData } from "@/lib/public-queries";

export const dynamic = "force-dynamic";

interface EmbedFormPageProps {
  params: Promise<{ checkoutSlug: string }>;
}

export default async function EmbedFormPage({ params }: EmbedFormPageProps) {
  const { checkoutSlug } = await params;
  const data = await getCheckoutPageData(checkoutSlug);
  if (!data) {
    notFound();
  }

  const { checkoutPage, product, fields, sessions, cohorts } = data;

  return (
    <div className="min-h-screen bg-transparent p-2 sm:p-3">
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
      <div className="mx-auto max-w-xl">
        <CheckoutForm
          product={product}
          checkoutPage={checkoutPage}
          fields={fields}
          sessions={sessions}
          cohorts={cohorts}
          isEmbedded
          formOnly
        />
      </div>
    </div>
  );
}
