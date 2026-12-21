"use client";

const VISITOR_SESSION_KEY = "codstud_visitor_session_id";

export function getOrCreateVisitorSessionId(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem(VISITOR_SESSION_KEY);
    if (existing && existing.length >= 12) {
      return existing;
    }
    const randomId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
    window.localStorage.setItem(VISITOR_SESSION_KEY, randomId);
    return randomId;
  } catch {
    return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
  }
}

export interface UtmParams {
  utm_source?: string;
  utm_medium?: string;
  utm_campaign?: string;
  utm_content?: string;
  utm_term?: string;
}

export function extractUtmFromSearch(search: string): UtmParams {
  const params = new URLSearchParams(search);
  const utm: UtmParams = {};
  const keys: (keyof UtmParams)[] = [
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
    "utm_term",
  ];
  for (const key of keys) {
    const val = params.get(key)?.trim();
    if (val) utm[key] = val;
  }
  return utm;
}

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    gtag?: (...args: unknown[]) => void;
  }
}

export function trackThirdPartyEvent(
  eventName: "ViewContent" | "InitiateCheckout" | "Lead" | "Purchase",
  params?: { contentName?: string; value?: number; currency?: string }
) {
  if (typeof window === "undefined") return;
  const safePayload = {
    content_name: params?.contentName,
    value: params?.value ?? 0,
    currency: params?.currency || "IDR",
  };
  try {
    if (typeof window.fbq === "function") {
      window.fbq("track", eventName, safePayload);
    }
    if (typeof window.gtag === "function") {
      const gaMap: Record<typeof eventName, string> = {
        ViewContent: "view_item",
        InitiateCheckout: "begin_checkout",
        Lead: "generate_lead",
        Purchase: "purchase",
      };
      window.gtag("event", gaMap[eventName], {
        currency: safePayload.currency,
        value: safePayload.value,
        item_name: safePayload.content_name,
      });
    }
  } catch {
    // Ignore third-party script blocking
  }
}
