"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Script from "next/script";
import {
  AlertCircle,
  CalendarDays,
  CheckCircle2,
  Clock,
  Loader2,
  Lock,
  ShieldCheck,
} from "lucide-react";
import {
  formatDateWIB,
  formatRupiah,
  formatTimeWIB,
  normalizeIndonesianPhone,
} from "@/lib/format";
import { extractUtmFromSearch, getOrCreateVisitorSessionId } from "@/lib/tracking";
import type {
  CheckoutPage,
  ProductCohort,
  ProductFormField,
  ProductSession,
  PublicProduct,
} from "@/types/database";

interface CheckoutFormProps {
  product: PublicProduct;
  checkoutPage: CheckoutPage;
  fields: ProductFormField[];
  sessions: ProductSession[];
  cohorts?: ProductCohort[];
  isEmbedded?: boolean;
  formOnly?: boolean;
}

declare global {
  interface Window {
    onCodStudTurnstileSuccess?: (token: string) => void;
  }
}

export function CheckoutForm({
  product,
  checkoutPage,
  fields,
  sessions,
  cohorts = [],
  isEmbedded = false,
  formOnly = false,
}: CheckoutFormProps) {
  const router = useRouter();
  const containerRef = useRef<HTMLDivElement>(null);
  const loadedAtRef = useRef<number>(Date.now());

  const [answers, setAnswers] = useState<Record<string, string | boolean>>({});
  const [selectedDate, setSelectedDate] = useState<string>("");
  const [selectedSessionId, setSelectedSessionId] = useState<string>("");
  const [selectedCohortId, setSelectedCohortId] = useState<string>("");
  const [consentAgreed, setConsentAgreed] = useState(false);
  const [honeypot, setHoneypot] = useState("");
  const [turnstileToken, setTurnstileToken] = useState<string>("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const turnstileSiteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

  const dateGroups = useMemo(() => {
    const map = new Map<string, ProductSession[]>();
    for (const s of sessions) {
      const list = map.get(s.session_date) || [];
      list.push(s);
      map.set(s.session_date, list);
    }
    return Array.from(map.entries()).map(([date, items]) => {
      const remaining = items.reduce(
        (acc, item) => acc + Math.max(0, item.quota - item.booked_count),
        0
      );
      return { date, items, remaining };
    });
  }, [sessions]);

  const timesForSelectedDate = useMemo(() => {
    if (!selectedDate) return [];
    return sessions.filter((s) => s.session_date === selectedDate);
  }, [sessions, selectedDate]);

  const selectedSession = useMemo(
    () => sessions.find((s) => s.id === selectedSessionId) || null,
    [sessions, selectedSessionId]
  );

  // Notify parent iframe height when embedded
  useEffect(() => {
    if (!isEmbedded || typeof window === "undefined") return;
    const sendHeight = () => {
      const h = containerRef.current?.scrollHeight || document.body.scrollHeight;
      window.parent?.postMessage({ type: "codstud:resize", height: h }, "*");
    };
    sendHeight();
    const observer = new ResizeObserver(sendHeight);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [
    isEmbedded,
    answers,
    selectedDate,
    selectedSessionId,
    selectedCohortId,
    fieldErrors,
    submitError,
  ]);

  useEffect(() => {
    if (!turnstileSiteKey) return;
    window.onCodStudTurnstileSuccess = (token: string) => {
      setTurnstileToken(token);
    };
    return () => {
      delete window.onCodStudTurnstileSuccess;
    };
  }, [turnstileSiteKey]);

  const clearError = (key: string) => {
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleFieldChange = (key: string, value: string | boolean) => {
    setAnswers((prev) => ({ ...prev, [key]: value }));
    clearError(key);
  };

  const handleDateChange = (fieldKey: string, dateVal: string) => {
    setSelectedDate(dateVal);
    setSelectedSessionId("");
    clearError(fieldKey);
    clearError("session_time");
  };

  const handleSessionChange = (fieldKey: string, sessionId: string) => {
    setSelectedSessionId(sessionId);
    clearError(fieldKey);
  };

  const handleCohortChange = (fieldKey: string, cohortId: string) => {
    setSelectedCohortId(cohortId);
    clearError(fieldKey);
  };

  const validateClient = (): boolean => {
    const errors: Record<string, string> = {};

    for (const field of fields) {
      if (field.field_type === "session_date") {
        if (sessions.length > 0 && field.is_required && !selectedDate) {
          errors[field.field_key] = `${field.label} wajib dipilih.`;
        }
        continue;
      }
      if (field.field_type === "session_time") {
        if (sessions.length > 0 && field.is_required && !selectedSessionId) {
          errors[field.field_key] = `${field.label} wajib dipilih.`;
        }
        continue;
      }
      if (field.field_type === "cohort") {
        if (cohorts.length > 0 && field.is_required && !selectedCohortId) {
          errors[field.field_key] = `${field.label} wajib dipilih.`;
        }
        continue;
      }

      const raw = answers[field.field_key];
      const str = typeof raw === "string" ? raw.trim() : "";
      const optionsAvailable = field.resolved_options.length > 0;
      const required =
        field.is_required &&
        (!(field.field_type === "select" || field.field_type === "radio") || optionsAvailable);

      if (required) {
        if (field.field_type === "checkbox") {
          if (raw !== true) errors[field.field_key] = `${field.label} wajib dicentang.`;
          continue;
        }
        if (!str) {
          errors[field.field_key] = `${field.label} wajib diisi.`;
          continue;
        }
      }

      if (str) {
        if (field.field_type === "email") {
          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(str)) {
            errors[field.field_key] = "Format email tidak valid.";
          }
        } else if (field.field_type === "tel") {
          if (!normalizeIndonesianPhone(str)) {
            errors[field.field_key] =
              "Gunakan nomor WhatsApp Indonesia yang valid (08..., 62..., atau +62...).";
          }
        }
      }
    }

    if (sessions.length > 0 && !selectedSessionId) {
      errors.session_time = "Silakan pilih jadwal sesi yang tersedia.";
    }
    if (selectedSession && selectedSession.booked_count >= selectedSession.quota) {
      errors.session_time = "Kuota sesi ini sudah penuh. Silakan pilih jadwal lain.";
    }
    if (!consentAgreed) {
      errors.consent =
        "Anda wajib menyetujui pemrosesan data anak sesuai UU Pelindungan Data Pribadi.";
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setSubmitError(Object.values(errors)[0]);
      return false;
    }
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    if (!validateClient()) return;

    setIsSubmitting(true);
    try {
      const visitorSessionId = getOrCreateVisitorSessionId();
      const utm = extractUtmFromSearch(window.location.search);

      const finalAnswers: Record<string, string | boolean> = { ...answers };
      for (const f of fields) {
        if (f.field_type === "session_date" && selectedDate) {
          finalAnswers[f.field_key] = selectedDate;
        } else if (f.field_type === "session_time" && selectedSessionId) {
          finalAnswers[f.field_key] = selectedSessionId;
        } else if (f.field_type === "cohort" && selectedCohortId) {
          finalAnswers[f.field_key] = selectedCohortId;
        }
      }

      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          checkout_page_id: checkoutPage.id,
          answers: finalAnswers,
          consent_agreed: consentAgreed,
          is_embed: isEmbedded,
          visitor_session_id: visitorSessionId,
          ...utm,
          website_url: honeypot,
          form_loaded_at: loadedAtRef.current,
          turnstile_token: turnstileToken || undefined,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        if (json.fieldErrors) {
          setFieldErrors(json.fieldErrors);
        }
        setSubmitError(json.error || "Pendaftaran gagal diproses. Silakan coba lagi.");
        return;
      }

      router.push(json.redirectUrl);
    } catch {
      setSubmitError("Koneksi bermasalah. Pastikan internet stabil lalu coba lagi.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const baseInputClass =
    "mt-1.5 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400";

  return (
    <div ref={containerRef} className="w-full">
      {turnstileSiteKey ? (
        <Script
          src="https://challenges.cloudflare.com/turnstile/v0/api.js"
          strategy="afterInteractive"
        />
      ) : null}

      <form
        onSubmit={handleSubmit}
        noValidate
        className={`rounded-2xl border border-slate-200 bg-white shadow-sm ${
          formOnly ? "p-4 sm:p-6" : "p-5 sm:p-7"
        }`}
      >
        {!formOnly ? (
          <div className="mb-6 border-b border-slate-100 pb-4">
            <h1 className="text-xl font-extrabold text-slate-900 sm:text-2xl">
              {checkoutPage.headline || `Pendaftaran ${product.name}`}
            </h1>
            {checkoutPage.subheadline ? (
              <p className="mt-1.5 text-sm text-slate-600">{checkoutPage.subheadline}</p>
            ) : null}
          </div>
        ) : null}

        {submitError ? (
          <div
            role="alert"
            className="mb-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{submitError}</span>
          </div>
        ) : null}

        {/* Honeypot anti-spam */}
        <div className="sr-only" aria-hidden="true">
          <label htmlFor="website_url">Website</label>
          <input
            id="website_url"
            name="website_url"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={honeypot}
            onChange={(e) => setHoneypot(e.target.value)}
          />
        </div>

        <div className="space-y-4">
          {fields.map((field, index) => {
            const errorMsg = fieldErrors[field.field_key];
            const inputId = `field-${field.field_key}`;

            if (field.field_type === "session_date") {
              return (
                <div key={field.id}>
                  <label
                    htmlFor={inputId}
                    className="block text-sm font-semibold text-slate-800"
                  >
                    {index + 1}. {field.label}
                    {field.is_required ? <span className="ml-1 text-rose-600">*</span> : null}
                  </label>
                  <select
                    id={inputId}
                    value={selectedDate}
                    onChange={(e) => handleDateChange(field.field_key, e.target.value)}
                    className={`${baseInputClass} ${errorMsg ? "border-rose-500" : ""}`}
                    required={field.is_required}
                  >
                    <option value="">
                      {dateGroups.length === 0
                        ? "Belum ada tanggal tersedia"
                        : field.placeholder || "Pilih tanggal (WIB)"}
                    </option>
                    {dateGroups.map((g) => (
                      <option key={g.date} value={g.date} disabled={g.remaining === 0}>
                        {formatDateWIB(g.date)} —{" "}
                        {g.remaining === 0 ? "Penuh" : `Sisa ${g.remaining} kursi`}
                      </option>
                    ))}
                  </select>
                  {field.helper_text ? (
                    <p className="mt-1 text-xs text-slate-500">{field.helper_text}</p>
                  ) : null}
                  {errorMsg ? (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errorMsg}</p>
                  ) : null}
                </div>
              );
            }

            if (field.field_type === "session_time") {
              return (
                <div key={field.id}>
                  <label
                    htmlFor={inputId}
                    className="block text-sm font-semibold text-slate-800"
                  >
                    {index + 1}. {field.label}
                    {field.is_required ? <span className="ml-1 text-rose-600">*</span> : null}
                  </label>
                  <select
                    id={inputId}
                    value={selectedSessionId}
                    onChange={(e) => handleSessionChange(field.field_key, e.target.value)}
                    disabled={!selectedDate}
                    className={`${baseInputClass} ${errorMsg ? "border-rose-500" : ""}`}
                    required={field.is_required}
                  >
                    <option value="">
                      {!selectedDate
                        ? "Pilih tanggal terlebih dahulu"
                        : field.placeholder || "Pilih waktu sesi (WIB)"}
                    </option>
                    {timesForSelectedDate.map((s) => {
                      const remaining = Math.max(0, s.quota - s.booked_count);
                      const isFull = remaining === 0;
                      return (
                        <option key={s.id} value={s.id} disabled={isFull}>
                          {formatTimeWIB(s.start_time, s.end_time)} &bull; {s.location} (
                          {isFull ? "Penuh" : `Sisa ${remaining} kursi`})
                        </option>
                      );
                    })}
                  </select>
                  {selectedSession ? (
                    <div className="mt-2 flex flex-wrap items-center gap-3 rounded-lg bg-blue-50 px-3 py-2 text-xs text-blue-800">
                      <span className="inline-flex items-center gap-1 font-medium">
                        <CalendarDays className="h-3.5 w-3.5" />
                        {formatDateWIB(selectedSession.session_date)}
                      </span>
                      <span className="inline-flex items-center gap-1 font-medium">
                        <Clock className="h-3.5 w-3.5" />
                        {formatTimeWIB(selectedSession.start_time, selectedSession.end_time)}
                      </span>
                    </div>
                  ) : field.helper_text ? (
                    <p className="mt-1 text-xs text-slate-500">{field.helper_text}</p>
                  ) : null}
                  {errorMsg ? (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errorMsg}</p>
                  ) : null}
                </div>
              );
            }

            if (field.field_type === "cohort") {
              return (
                <div key={field.id}>
                  <label
                    htmlFor={inputId}
                    className="block text-sm font-semibold text-slate-800"
                  >
                    {index + 1}. {field.label}
                    {field.is_required && cohorts.length > 0 ? (
                      <span className="ml-1 text-rose-600">*</span>
                    ) : null}
                  </label>
                  <select
                    id={inputId}
                    value={selectedCohortId}
                    onChange={(e) => handleCohortChange(field.field_key, e.target.value)}
                    disabled={cohorts.length === 0}
                    className={`${baseInputClass} ${errorMsg ? "border-rose-500" : ""}`}
                  >
                    <option value="">
                      {cohorts.length === 0
                        ? "Belum ada cohort aktif"
                        : field.placeholder || "Pilih cohort"}
                    </option>
                    {cohorts.map((c) => {
                      const remaining =
                        c.quota !== null ? Math.max(0, c.quota - c.booked_count) : null;
                      const isFull = remaining === 0;
                      return (
                        <option key={c.id} value={c.id} disabled={isFull}>
                          {c.name}
                          {remaining !== null
                            ? isFull
                              ? " (Penuh)"
                              : ` (Sisa ${remaining} kursi)`
                            : ""}
                        </option>
                      );
                    })}
                  </select>
                  {errorMsg ? (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errorMsg}</p>
                  ) : null}
                </div>
              );
            }

            if (field.field_type === "textarea") {
              return (
                <div key={field.id}>
                  <label
                    htmlFor={inputId}
                    className="block text-sm font-semibold text-slate-800"
                  >
                    {index + 1}. {field.label}
                    {field.is_required ? <span className="ml-1 text-rose-600">*</span> : null}
                  </label>
                  <textarea
                    id={inputId}
                    rows={3}
                    value={(answers[field.field_key] as string) || ""}
                    onChange={(e) => handleFieldChange(field.field_key, e.target.value)}
                    placeholder={field.placeholder || ""}
                    className={`${baseInputClass} ${errorMsg ? "border-rose-500" : ""}`}
                    required={field.is_required}
                  />
                  {field.helper_text ? (
                    <p className="mt-1 text-xs text-slate-500">{field.helper_text}</p>
                  ) : null}
                  {errorMsg ? (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errorMsg}</p>
                  ) : null}
                </div>
              );
            }

            if (field.field_type === "select") {
              const opts = field.resolved_options;
              return (
                <div key={field.id}>
                  <label
                    htmlFor={inputId}
                    className="block text-sm font-semibold text-slate-800"
                  >
                    {index + 1}. {field.label}
                    {field.is_required && opts.length > 0 ? (
                      <span className="ml-1 text-rose-600">*</span>
                    ) : null}
                  </label>
                  <select
                    id={inputId}
                    value={(answers[field.field_key] as string) || ""}
                    onChange={(e) => handleFieldChange(field.field_key, e.target.value)}
                    disabled={opts.length === 0}
                    className={`${baseInputClass} ${errorMsg ? "border-rose-500" : ""}`}
                    required={field.is_required && opts.length > 0}
                  >
                    <option value="">
                      {opts.length === 0
                        ? "Belum ada pilihan diatur admin"
                        : field.placeholder || "Pilih salah satu"}
                    </option>
                    {opts.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                  {field.helper_text ? (
                    <p className="mt-1 text-xs text-slate-500">{field.helper_text}</p>
                  ) : null}
                  {errorMsg ? (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errorMsg}</p>
                  ) : null}
                </div>
              );
            }

            if (field.field_type === "radio") {
              return (
                <div key={field.id}>
                  <span className="block text-sm font-semibold text-slate-800">
                    {index + 1}. {field.label}
                    {field.is_required ? <span className="ml-1 text-rose-600">*</span> : null}
                  </span>
                  <div className="mt-2 space-y-2">
                    {field.resolved_options.map((opt) => (
                      <label
                        key={opt.value}
                        className="flex cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-700 hover:bg-slate-50"
                      >
                        <input
                          type="radio"
                          name={field.field_key}
                          value={opt.value}
                          checked={answers[field.field_key] === opt.value}
                          onChange={(e) => handleFieldChange(field.field_key, e.target.value)}
                          className="h-4 w-4 text-blue-600 focus:ring-blue-600"
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                  {errorMsg ? (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errorMsg}</p>
                  ) : null}
                </div>
              );
            }

            if (field.field_type === "checkbox") {
              return (
                <div key={field.id}>
                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 p-3.5 text-sm text-slate-700">
                    <input
                      type="checkbox"
                      checked={Boolean(answers[field.field_key])}
                      onChange={(e) => handleFieldChange(field.field_key, e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
                    />
                    <span>
                      {index + 1}. {field.label}
                      {field.is_required ? <span className="ml-1 text-rose-600">*</span> : null}
                    </span>
                  </label>
                  {errorMsg ? (
                    <p className="mt-1 text-xs font-medium text-rose-600">{errorMsg}</p>
                  ) : null}
                </div>
              );
            }

            // Default: text, tel, email
            return (
              <div key={field.id}>
                <label
                  htmlFor={inputId}
                  className="block text-sm font-semibold text-slate-800"
                >
                  {index + 1}. {field.label}
                  {field.is_required ? <span className="ml-1 text-rose-600">*</span> : null}
                </label>
                <input
                  id={inputId}
                  type={field.field_type}
                  inputMode={
                    field.field_type === "tel"
                      ? "tel"
                      : field.field_type === "email"
                        ? "email"
                        : "text"
                  }
                  value={(answers[field.field_key] as string) || ""}
                  onChange={(e) => handleFieldChange(field.field_key, e.target.value)}
                  placeholder={field.placeholder || ""}
                  className={`${baseInputClass} ${errorMsg ? "border-rose-500" : ""}`}
                  required={field.is_required}
                />
                {field.helper_text ? (
                  <p className="mt-1 text-xs text-slate-500">{field.helper_text}</p>
                ) : null}
                {errorMsg ? (
                  <p className="mt-1 text-xs font-medium text-rose-600">{errorMsg}</p>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* UU PDP Parental Consent */}
        <div className="mt-6 rounded-xl border border-blue-200 bg-blue-50/70 p-4">
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={consentAgreed}
              onChange={(e) => {
                setConsentAgreed(e.target.checked);
                clearError("consent");
              }}
              className="mt-1 h-4 w-4 rounded border-blue-300 text-blue-600 focus:ring-blue-600"
              required
            />
            <span className="text-xs leading-relaxed text-slate-700 sm:text-sm">
              Saya selaku <strong>orang tua/wali yang sah</strong> menyetujui pemrosesan data pribadi saya dan anak saya untuk keperluan pendaftaran, penjadwalan, dan pelaksanaan kelas CodStud sesuai{" "}
              <Link
                href="/kebijakan-privasi"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-blue-700 underline hover:text-blue-800"
              >
                Kebijakan Privasi (UU Pelindungan Data Pribadi)
              </Link>
              . <span className="text-rose-600">*</span>
            </span>
          </label>
          {fieldErrors.consent ? (
            <p className="mt-1.5 text-xs font-medium text-rose-600">{fieldErrors.consent}</p>
          ) : null}
        </div>

        {turnstileSiteKey ? (
          <div className="mt-4">
            <div
              className="cf-turnstile"
              data-sitekey={turnstileSiteKey}
              data-callback="onCodStudTurnstileSuccess"
            />
          </div>
        ) : null}

        <div className="mt-6 border-t border-slate-100 pt-5">
          <div className="mb-4 flex items-center justify-between text-sm">
            <span className="text-slate-600">Total Biaya Program</span>
            <span className="text-lg font-extrabold text-blue-600">
              {formatRupiah(product.price, true)}
            </span>
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-base font-bold text-white shadow-md shadow-blue-600/20 transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-blue-400"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-5 w-5 animate-spin" />
                Memproses Pendaftaran...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-5 w-5" />
                {product.price === 0 ? "Konfirmasi Pendaftaran Gratis" : "Lanjut ke Pembayaran"}
              </>
            )}
          </button>

          <p className="mt-3 flex items-center justify-center gap-1.5 text-center text-xs text-slate-500">
            <Lock className="h-3.5 w-3.5 text-slate-400" />
            <span>
              Koneksi terenkripsi &bull; <ShieldCheck className="inline h-3.5 w-3.5 text-blue-600" />{" "}
              Perlindungan Data Anak UU PDP
            </span>
          </p>
        </div>
      </form>
    </div>
  );
}
