"use client";

import { useEffect, useRef } from "react";
import {
  extractUtmFromSearch,
  getOrCreateVisitorSessionId,
  trackThirdPartyEvent,
} from "@/lib/tracking";

interface PageTrackerProps {
  productId: string;
  productName: string;
  productPrice: number;
  checkoutPageId?: string;
  eventType: "sales_page_view" | "checkout_page_view";
}

export function PageTracker({
  productId,
  productName,
  productPrice,
  checkoutPageId,
  eventType,
}: PageTrackerProps) {
  const sentRef = useRef(false);

  useEffect(() => {
    if (sentRef.current) return;
    sentRef.current = true;

    const visitorSessionId = getOrCreateVisitorSessionId();
    const utm = extractUtmFromSearch(window.location.search);

    fetch("/api/track", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        product_id: productId,
        checkout_page_id: checkoutPageId || null,
        event_type: eventType,
        visitor_session_id: visitorSessionId,
        page_url: window.location.href,
        referrer: document.referrer || null,
        ...utm,
      }),
      keepalive: true,
    }).catch(() => {
      // Non-blocking analytics
    });

    trackThirdPartyEvent(
      eventType === "sales_page_view" ? "ViewContent" : "InitiateCheckout",
      {
        contentName: productName,
        value: productPrice,
        currency: "IDR",
      }
    );
  }, [productId, productName, productPrice, checkoutPageId, eventType]);

  return null;
}
