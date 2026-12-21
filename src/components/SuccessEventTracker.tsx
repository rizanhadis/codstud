"use client";

import { useEffect, useRef } from "react";
import { trackThirdPartyEvent } from "@/lib/tracking";

interface SuccessEventTrackerProps {
  productName: string;
  grossRevenue: number;
  isFreeOrder: boolean;
  paymentStatus: string;
}

export function SuccessEventTracker({
  productName,
  grossRevenue,
  isFreeOrder,
  paymentStatus,
}: SuccessEventTrackerProps) {
  const firedRef = useRef(false);

  useEffect(() => {
    if (firedRef.current) return;
    firedRef.current = true;

    if (isFreeOrder) {
      trackThirdPartyEvent("Lead", {
        contentName: productName,
        value: 0,
        currency: "IDR",
      });
    } else if (paymentStatus === "paid") {
      trackThirdPartyEvent("Purchase", {
        contentName: productName,
        value: grossRevenue,
        currency: "IDR",
      });
    }
  }, [productName, grossRevenue, isFreeOrder, paymentStatus]);

  return null;
}
