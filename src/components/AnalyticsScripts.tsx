import Script from "next/script";

interface AnalyticsScriptsProps {
  metaPixelId?: string | null;
  gaMeasurementId?: string | null;
}

export function AnalyticsScripts({ metaPixelId, gaMeasurementId }: AnalyticsScriptsProps) {
  const pixel = metaPixelId || process.env.NEXT_PUBLIC_META_PIXEL_ID;
  const ga = gaMeasurementId || process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID;

  return (
    <>
      {pixel ? (
        <Script id={`meta-pixel-${pixel}`} strategy="afterInteractive">
          {`
            !function(f,b,e,v,n,t,s)
            {if(f.fbq)return;n=f.fbq=function(){n.callMethod?
            n.callMethod.apply(n,arguments):n.queue.push(arguments)};
            if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
            n.queue=[];t=b.createElement(e);t.async=!0;
            t.src=v;s=b.getElementsByTagName(e)[0];
            s.parentNode.insertBefore(t,s)}(window, document,'script',
            'https://connect.facebook.net/en_US/fbevents.js');
            fbq('init', '${pixel.replace(/[^a-zA-Z0-9_-]/g, "")}');
            fbq('track', 'PageView');
          `}
        </Script>
      ) : null}

      {ga ? (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(ga)}`}
            strategy="afterInteractive"
          />
          <Script id={`ga4-${ga}`} strategy="afterInteractive">
            {`
              window.dataLayer = window.dataLayer || [];
              function gtag(){dataLayer.push(arguments);}
              gtag('js', new Date());
              gtag('config', '${ga.replace(/[^a-zA-Z0-9_-]/g, "")}', { anonymize_ip: true });
            `}
          </Script>
        </>
      ) : null}
    </>
  );
}
