"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Columns3,
  Download,
  Eye,
  FileSpreadsheet,
  Loader2,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Upload,
  X,
} from "lucide-react";
import {
  formatDateTimeWIB,
  formatDateWIB,
  formatRupiah,
  formatTimeWIB,
} from "@/lib/format";
import { createClient as createSupabaseBrowserClient } from "@/lib/supabase/client";

interface FollowUpItem {
  id: string;
  admin_name: string;
  channel: string;
  message: string | null;
  created_at: string;
}

interface PaymentItem {
  id: string;
  provider: string;
  method: string | null;
  status: string;
  amount: number;
  provider_ref: string | null;
  paid_at: string | null;
  created_at: string;
}

interface AdminOrderRow {
  id: string;
  order_number: string;
  product_id: string;
  product_name: string;
  product_slug: string;
  customer_name: string;
  customer_whatsapp: string;
  customer_email: string;
  customer_address: string | null;
  participant_name: string;
  participant_age: string | null;
  participant_school: string | null;
  city: string;
  order_status: "pending" | "confirmed" | "completed" | "cancelled";
  payment_status: "free" | "unpaid" | "pending" | "paid" | "failed" | "expired" | "refunded";
  is_free: boolean;
  gross_revenue: number;
  is_duplicate: boolean;
  attendance_status: string;
  source: string;
  utm_source: string | null;
  utm_medium: string | null;
  utm_campaign: string | null;
  form_answers: Record<string, unknown>;
  notes: string | null;
  created_at: string;
  session_id: string | null;
  session_date: string | null;
  start_time: string | null;
  end_time: string | null;
  session_location: string | null;
  cohort_name: string | null;
  learning_scheme_name: string | null;
  learning_method_name: string | null;
  consent_version: string | null;
  consent_agreed_at: string | null;
  payments: PaymentItem[];
  follow_up_count: number;
  last_follow_up_at: string | null;
  last_follow_up_by: string | null;
  follow_ups: FollowUpItem[];
}

interface SummaryData {
  totalOrders: number;
  totalPaidOrders: number;
  totalPaidRevenue: number;
  totalFreeConfirmed: number;
  paidRatioPercent: number;
  unpaidOrders: number;
}

interface SimpleProduct {
  id: string;
  name: string;
  slug: string;
  price: number;
}

interface SimpleSession {
  id: string;
  product_id: string;
  session_date: string;
  start_time: string;
  end_time: string;
  location: string;
  quota: number;
  booked_count: number;
}

type ColumnKey =
  | "id"
  | "name"
  | "city"
  | "status"
  | "payment_status"
  | "date"
  | "gross_revenue"
  | "follow_up"
  | "actions";

const ALL_COLUMNS: { key: ColumnKey; label: string }[] = [
  { key: "id", label: "ID" },
  { key: "name", label: "Nama" },
  { key: "city", label: "Kota" },
  { key: "status", label: "Status" },
  { key: "payment_status", label: "Status Pembayaran" },
  { key: "date", label: "Tanggal" },
  { key: "gross_revenue", label: "Gross Revenue" },
  { key: "follow_up", label: "Follow-Up" },
  { key: "actions", label: "Tindakan" },
];

const ORDER_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  pending: { label: "Menunggu", cls: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  confirmed: { label: "Terkonfirmasi", cls: "bg-blue-500/15 text-blue-300 border-blue-500/30" },
  completed: { label: "Selesai", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  cancelled: { label: "Dibatalkan", cls: "bg-rose-500/15 text-rose-300 border-rose-500/30" },
};

const PAYMENT_STATUS_LABELS: Record<string, { label: string; cls: string }> = {
  free: { label: "Gratis (Rp0)", cls: "bg-sky-500/15 text-sky-300 border-sky-500/30" },
  paid: { label: "Sudah Dibayar", cls: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30" },
  unpaid: { label: "Belum Dibayar", cls: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  pending: { label: "Menunggu Bayar", cls: "bg-amber-500/15 text-amber-300 border-amber-500/30" },
  failed: { label: "Gagal", cls: "bg-rose-500/15 text-rose-300 border-rose-500/30" },
  expired: { label: "Kedaluwarsa", cls: "bg-slate-700 text-slate-300 border-slate-600" },
  refunded: { label: "Refund", cls: "bg-purple-500/15 text-purple-300 border-purple-500/30" },
};

export function OrdersManager() {
  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [summary, setSummary] = useState<SummaryData>({
    totalOrders: 0,
    totalPaidOrders: 0,
    totalPaidRevenue: 0,
    totalFreeConfirmed: 0,
    paidRatioPercent: 0,
    unpaidOrders: 0,
  });
  const [products, setProducts] = useState<SimpleProduct[]>([]);
  const [sessions, setSessions] = useState<SimpleSession[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters
  const [search, setSearch] = useState("");
  const [productId, setProductId] = useState("");
  const [orderStatus, setOrderStatus] = useState("");
  const [paymentStatus, setPaymentStatus] = useState("");
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  // Columns chooser
  const [columnsOpen, setColumnsOpen] = useState(false);
  const [visibleCols, setVisibleCols] = useState<Record<ColumnKey, boolean>>({
    id: true,
    name: true,
    city: true,
    status: true,
    payment_status: true,
    date: true,
    gross_revenue: true,
    follow_up: true,
    actions: true,
  });

  // Bulk select
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkStatus, setBulkStatus] = useState<"confirmed" | "completed" | "pending" | "cancelled">("confirmed");
  const [applyingBulk, setApplyingBulk] = useState(false);

  // Modals
  const [detailOrder, setDetailOrder] = useState<AdminOrderRow | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [bulkCsvOpen, setBulkCsvOpen] = useState(false);
  const [manualForm, setManualForm] = useState({
    product_id: "",
    session_id: "",
    parent_name: "",
    parent_whatsapp: "",
    parent_email: "",
    child_name: "",
    child_age: "",
    school_name: "",
    domicile: "",
    manual_payment_status: "unpaid" as "unpaid" | "paid",
    notes: "",
  });
  const [submittingManual, setSubmittingManual] = useState(false);

  const [csvText, setCsvText] = useState("");
  const [importingCsv, setImportingCsv] = useState(false);
  const [importResult, setImportResult] = useState<{
    createdCount: number;
    totalRows: number;
    failedRows: { row: number; error: string }[];
  } | null>(null);

  const buildQueryParams = useCallback(() => {
    const qs = new URLSearchParams();
    if (search.trim()) qs.set("q", search.trim());
    if (productId) qs.set("product_id", productId);
    if (orderStatus) qs.set("order_status", orderStatus);
    if (paymentStatus) qs.set("payment_status", paymentStatus);
    if (duplicatesOnly) qs.set("duplicates_only", "1");
    if (fromDate) qs.set("from", fromDate);
    if (toDate) qs.set("to", toDate);
    return qs.toString();
  }, [search, productId, orderStatus, paymentStatus, duplicatesOnly, fromDate, toDate]);

  const loadOrders = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      setError(null);
      try {
        const qs = buildQueryParams();
        const res = await fetch(`/api/admin/orders${qs ? `?${qs}` : ""}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || "Gagal memuat order.");
        setOrders(json.orders || []);
        setSummary(json.summary);
        setProducts(json.products || []);
        setSessions(json.sessions || []);
        if (json.products?.length > 0) {
          setManualForm((prev) =>
            prev.product_id ? prev : { ...prev, product_id: json.products[0].id }
          );
        }
      } catch (e) {
        setError(e instanceof Error ? e.message : "Gagal memuat order.");
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [buildQueryParams]
  );

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  // Realtime: Supabase Realtime subscription jika dikonfigurasi + auto-refresh 10 detik
  useEffect(() => {
    const interval = setInterval(() => {
      loadOrders(true);
    }, 10000);

    let cleanupSupabase: (() => void) | undefined;
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
    const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
    if (url && anon && !url.includes("your-project-ref")) {
      try {
        const supabase = createSupabaseBrowserClient();
        const channel = supabase
          .channel("codstud-admin-orders")
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "orders" },
            () => loadOrders(true)
          )
          .on(
            "postgres_changes",
            { event: "*", schema: "public", table: "follow_ups" },
            () => loadOrders(true)
          )
          .subscribe();
        cleanupSupabase = () => {
          supabase.removeChannel(channel);
        };
      } catch {
        // Fallback ke polling 10 detik
      }
    }

    return () => {
      clearInterval(interval);
      cleanupSupabase?.();
    };
  }, [loadOrders]);

  const manualSessions = useMemo(
    () => sessions.filter((s) => s.product_id === manualForm.product_id),
    [sessions, manualForm.product_id]
  );

  const toggleSelectAll = () => {
    if (selectedIds.length === orders.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(orders.map((o) => o.id));
    }
  };

  const toggleSelectOne = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleBulkMarkAs = async () => {
    if (selectedIds.length === 0) return;
    setApplyingBulk(true);
    try {
      const res = await fetch("/api/admin/orders/bulk-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_ids: selectedIds, order_status: bulkStatus }),
      });
      const json = await res.json();
      if (!res.ok) {
        alert(json.error || "Gagal mengubah status massal.");
        return;
      }
      if (json.errors?.length > 0) {
        alert(
          `${json.updated} order diperbarui, ${json.errors.length} gagal: ${json.errors[0].error}`
        );
      }
      setSelectedIds([]);
      await loadOrders(true);
    } finally {
      setApplyingBulk(false);
    }
  };

  const handleFollowUp = async (order: AdminOrderRow) => {
    const res = await fetch("/api/admin/orders/follow-up", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ order_id: order.id }),
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json.error || "Gagal mencatat follow-up.");
      return;
    }
    window.open(json.waUrl, "_blank", "noopener,noreferrer");
    await loadOrders(true);
  };

  const handleSubmitManual = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingManual(true);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...manualForm,
          session_id: manualForm.session_id || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        alert(json.error || "Gagal membuat order manual.");
        return;
      }
      setManualOpen(false);
      setManualForm((prev) => ({
        ...prev,
        parent_name: "",
        parent_whatsapp: "",
        parent_email: "",
        child_name: "",
        child_age: "",
        school_name: "",
        domicile: "",
        notes: "",
      }));
      await loadOrders(true);
    } finally {
      setSubmittingManual(false);
    }
  };

  const handleImportCsv = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!csvText.trim()) return;
    setImportingCsv(true);
    setImportResult(null);
    try {
      const res = await fetch("/api/admin/orders/bulk-import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ csv: csvText }),
      });
      const json = await res.json();
      if (!res.ok) {
        alert(json.error || "Gagal import CSV.");
        return;
      }
      setImportResult(json);
      await loadOrders(true);
    } finally {
      setImportingCsv(false);
    }
  };

  const downloadCsvTemplate = () => {
    const sample =
      "product_slug,session_id,parent_name,parent_whatsapp,parent_email,child_name,child_age,school_name,domicile,payment_status\n" +
      "ai-day,,Budi Santoso,081234567890,budi@contoh.id,Alya Santoso,10 tahun,SD Nusantara,\"Gading Serpong, Tangerang\",unpaid\n";
    const blob = new Blob([sample], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "template-bulk-order-codstud.csv";
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportUrl = (fmt: "csv" | "xlsx") => {
    const qs = buildQueryParams();
    return `/api/admin/orders/export?format=${fmt}${qs ? `&${qs}` : ""}`;
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl font-extrabold text-white">Manajemen Order</h1>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
              Live
            </span>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Pantau pendaftaran masuk secara realtime, lakukan follow-up WhatsApp, dan kelola status order.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => loadOrders()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Muat Ulang
          </button>
          <button
            type="button"
            onClick={() => setManualOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-blue-500"
          >
            <Plus className="h-4 w-4" />
            Input Order
          </button>
          <button
            type="button"
            onClick={() => {
              setImportResult(null);
              setBulkCsvOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <Upload className="h-3.5 w-3.5 text-blue-400" />
            Input Bulk (CSV)
          </button>
          <a
            href={exportUrl("csv")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
          >
            <Download className="h-3.5 w-3.5" />
            CSV
          </a>
          <a
            href={exportUrl("xlsx")}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/20"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            XLSX
          </a>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Total Order
          </p>
          <p className="mt-2 text-3xl font-extrabold text-white">{summary.totalOrders}</p>
          <p className="mt-1 text-xs text-slate-400">
            Gratis terkonfirmasi: <strong className="text-sky-400">{summary.totalFreeConfirmed}</strong>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Total Bayar
          </p>
          <p className="mt-2 text-3xl font-extrabold text-emerald-400">
            {summary.totalPaidOrders}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Revenue: <strong className="text-white">{formatRupiah(summary.totalPaidRevenue)}</strong>
          </p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Rasio Bayar
          </p>
          <p className="mt-2 text-3xl font-extrabold text-blue-400">
            {summary.paidRatioPercent}%
          </p>
          <p className="mt-1 text-xs text-slate-400">Dari order berbayar (terpisah dari Rp0)</p>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Order Belum Dibayar
          </p>
          <p className="mt-2 text-3xl font-extrabold text-amber-400">{summary.unpaidOrders}</p>
          <p className="mt-1 text-xs text-slate-400">Menunggu pelunasan</p>
        </div>
      </div>

      {/* Filters & Column Chooser */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
        <div className="grid gap-3 md:grid-cols-6">
          <div className="relative md:col-span-2">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ID, nama anak/orang tua, WA, kota..."
              className="w-full rounded-xl border border-slate-700 bg-slate-950 py-2 pl-9 pr-3 text-xs text-white placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
            />
          </div>

          <select
            value={productId}
            onChange={(e) => setProductId(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          >
            <option value="">Semua Produk</option>
            {products.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>

          <select
            value={orderStatus}
            onChange={(e) => setOrderStatus(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          >
            <option value="">Semua Status Order</option>
            <option value="pending">Menunggu</option>
            <option value="confirmed">Terkonfirmasi</option>
            <option value="completed">Selesai</option>
            <option value="cancelled">Dibatalkan</option>
          </select>

          <select
            value={paymentStatus}
            onChange={(e) => setPaymentStatus(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-white"
          >
            <option value="">Semua Status Bayar</option>
            <option value="free">Gratis (Rp0)</option>
            <option value="unpaid">Belum Dibayar</option>
            <option value="pending">Menunggu Bayar</option>
            <option value="paid">Sudah Dibayar</option>
            <option value="expired">Kedaluwarsa</option>
            <option value="failed">Gagal</option>
          </select>

          <div className="relative flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setColumnsOpen((o) => !o)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800"
            >
              <Columns3 className="h-3.5 w-3.5 text-blue-400" />
              Kolom
            </button>
            {columnsOpen ? (
              <div className="absolute right-0 top-11 z-20 w-48 rounded-xl border border-slate-700 bg-slate-900 p-3 shadow-xl">
                <p className="mb-2 text-[11px] font-bold uppercase text-slate-400">
                  Tampilkan Kolom
                </p>
                <div className="space-y-1.5">
                  {ALL_COLUMNS.map((c) => (
                    <label
                      key={c.key}
                      className="flex cursor-pointer items-center gap-2 text-xs text-slate-200"
                    >
                      <input
                        type="checkbox"
                        checked={visibleCols[c.key]}
                        onChange={(e) =>
                          setVisibleCols((prev) => ({ ...prev, [c.key]: e.target.checked }))
                        }
                      />
                      {c.label}
                    </label>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-3">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <label className="flex items-center gap-1.5 text-slate-300">
              <span>Dari:</span>
              <input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
              />
            </label>
            <label className="flex items-center gap-1.5 text-slate-300">
              <span>Sampai:</span>
              <input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
              />
            </label>
            <label className="flex cursor-pointer items-center gap-1.5 text-amber-300">
              <input
                type="checkbox"
                checked={duplicatesOnly}
                onChange={(e) => setDuplicatesOnly(e.target.checked)}
              />
              Hanya Order Duplikat
            </label>
          </div>

          {selectedIds.length > 0 ? (
            <div className="flex items-center gap-2 rounded-xl border border-blue-500/40 bg-blue-500/10 px-3 py-1.5">
              <span className="text-xs font-semibold text-blue-300">
                {selectedIds.length} dipilih
              </span>
              <select
                value={bulkStatus}
                onChange={(e) =>
                  setBulkStatus(
                    e.target.value as "confirmed" | "completed" | "pending" | "cancelled"
                  )
                }
                className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
              >
                <option value="confirmed">Mark As: Terkonfirmasi</option>
                <option value="completed">Mark As: Selesai</option>
                <option value="pending">Mark As: Menunggu</option>
                <option value="cancelled">Mark As: Dibatalkan (Lepas Kuota)</option>
              </select>
              <button
                type="button"
                disabled={applyingBulk}
                onClick={handleBulkMarkAs}
                className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-bold text-white hover:bg-blue-500 disabled:opacity-60"
              >
                {applyingBulk ? "Memproses..." : "Terapkan"}
              </button>
            </div>
          ) : null}
        </div>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      ) : null}

      {/* Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-950/60 font-semibold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="w-10 px-4 py-3.5">
                  <input
                    type="checkbox"
                    checked={orders.length > 0 && selectedIds.length === orders.length}
                    onChange={toggleSelectAll}
                  />
                </th>
                {visibleCols.id ? <th className="px-4 py-3.5">ID</th> : null}
                {visibleCols.name ? <th className="px-4 py-3.5">Nama</th> : null}
                {visibleCols.city ? <th className="px-4 py-3.5">Kota</th> : null}
                {visibleCols.status ? <th className="px-4 py-3.5">Status</th> : null}
                {visibleCols.payment_status ? (
                  <th className="px-4 py-3.5">Status Pembayaran</th>
                ) : null}
                {visibleCols.date ? <th className="px-4 py-3.5">Tanggal (WIB)</th> : null}
                {visibleCols.gross_revenue ? (
                  <th className="px-4 py-3.5 text-right">Gross Revenue</th>
                ) : null}
                {visibleCols.follow_up ? <th className="px-4 py-3.5">Follow-Up</th> : null}
                {visibleCols.actions ? <th className="px-4 py-3.5 text-right">Tindakan</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-blue-500" />
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                    Belum ada order sesuai filter ini.
                  </td>
                </tr>
              ) : (
                orders.map((o) => {
                  const st = ORDER_STATUS_LABELS[o.order_status] || {
                    label: o.order_status,
                    cls: "bg-slate-800 text-slate-300 border-slate-700",
                  };
                  const pst = PAYMENT_STATUS_LABELS[o.payment_status] || {
                    label: o.payment_status,
                    cls: "bg-slate-800 text-slate-300 border-slate-700",
                  };
                  return (
                    <tr key={o.id} className="hover:bg-slate-800/40">
                      <td className="px-4 py-3.5">
                        <input
                          type="checkbox"
                          checked={selectedIds.includes(o.id)}
                          onChange={() => toggleSelectOne(o.id)}
                        />
                      </td>
                      {visibleCols.id ? (
                        <td className="px-4 py-3.5">
                          <p className="font-mono font-bold text-white">{o.order_number}</p>
                          <p className="mt-0.5 truncate max-w-[160px] text-[11px] text-slate-400">
                            {o.product_name}
                          </p>
                          {o.is_duplicate ? (
                            <span className="mt-1 inline-flex items-center gap-1 rounded-full border border-amber-500/40 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold text-amber-300">
                              <AlertTriangle className="h-3 w-3" />
                              Duplikat
                            </span>
                          ) : null}
                        </td>
                      ) : null}
                      {visibleCols.name ? (
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-white">{o.participant_name}</p>
                          <p className="text-[11px] text-slate-400">
                            Ortu: {o.customer_name} &bull; {o.customer_whatsapp}
                          </p>
                        </td>
                      ) : null}
                      {visibleCols.city ? (
                        <td className="px-4 py-3.5 text-slate-300">{o.city}</td>
                      ) : null}
                      {visibleCols.status ? (
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${st.cls}`}
                          >
                            {st.label}
                          </span>
                        </td>
                      ) : null}
                      {visibleCols.payment_status ? (
                        <td className="px-4 py-3.5">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${pst.cls}`}
                          >
                            {pst.label}
                          </span>
                        </td>
                      ) : null}
                      {visibleCols.date ? (
                        <td className="px-4 py-3.5 text-slate-300">
                          <div>{formatDateTimeWIB(o.created_at)}</div>
                          {o.session_date ? (
                            <div className="text-[11px] text-blue-400">
                              Sesi: {formatDateWIB(o.session_date)}
                            </div>
                          ) : null}
                        </td>
                      ) : null}
                      {visibleCols.gross_revenue ? (
                        <td className="px-4 py-3.5 text-right font-bold text-white">
                          {formatRupiah(o.gross_revenue)}
                        </td>
                      ) : null}
                      {visibleCols.follow_up ? (
                        <td className="px-4 py-3.5">
                          <button
                            type="button"
                            onClick={() => handleFollowUp(o)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            Follow-Up WA
                          </button>
                          {o.follow_up_count > 0 ? (
                            <p className="mt-1 text-[10px] text-slate-400">
                              {o.follow_up_count}x &bull; {o.last_follow_up_by}
                            </p>
                          ) : (
                            <p className="mt-1 text-[10px] text-slate-500">Belum di-follow-up</p>
                          )}
                        </td>
                      ) : null}
                      {visibleCols.actions ? (
                        <td className="px-4 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setDetailOrder(o)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-700"
                          >
                            <Eye className="h-3.5 w-3.5 text-blue-400" />
                            Detail
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Detail Order */}
      {detailOrder ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h2 className="font-mono text-lg font-bold text-white">
                  {detailOrder.order_number}
                </h2>
                <p className="text-xs text-slate-400">{detailOrder.product_name}</p>
              </div>
              <button
                type="button"
                onClick={() => setDetailOrder(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-5 text-xs">
              <div className="grid gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:grid-cols-2">
                <div>
                  <p className="text-slate-400">Orang Tua / Wali</p>
                  <p className="mt-0.5 font-semibold text-white">{detailOrder.customer_name}</p>
                  <p className="text-slate-300">{detailOrder.customer_whatsapp}</p>
                  <p className="text-slate-400">{detailOrder.customer_email}</p>
                </div>
                <div>
                  <p className="text-slate-400">Peserta (Anak)</p>
                  <p className="mt-0.5 font-semibold text-white">{detailOrder.participant_name}</p>
                  <p className="text-slate-300">
                    Usia: {detailOrder.participant_age || "-"} &bull; Sekolah:{" "}
                    {detailOrder.participant_school || "-"}
                  </p>
                  <p className="text-slate-400">Domisili: {detailOrder.customer_address || "-"}</p>
                </div>
              </div>

              {detailOrder.session_date ? (
                <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3.5 text-blue-200">
                  <strong>Jadwal Sesi:</strong> {formatDateWIB(detailOrder.session_date)} &bull;{" "}
                  {formatTimeWIB(detailOrder.start_time || "", detailOrder.end_time)} &bull;{" "}
                  {detailOrder.session_location}
                </div>
              ) : null}

              {detailOrder.cohort_name ||
              detailOrder.learning_scheme_name ||
              detailOrder.learning_method_name ? (
                <div className="flex flex-wrap gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-3.5 text-slate-300">
                  {detailOrder.cohort_name ? (
                    <span>
                      <strong>Cohort:</strong> {detailOrder.cohort_name}
                    </span>
                  ) : null}
                  {detailOrder.learning_scheme_name ? (
                    <span>
                      <strong>Skema:</strong> {detailOrder.learning_scheme_name}
                    </span>
                  ) : null}
                  {detailOrder.learning_method_name ? (
                    <span>
                      <strong>Metode:</strong> {detailOrder.learning_method_name}
                    </span>
                  ) : null}
                </div>
              ) : null}

              <div>
                <h3 className="mb-2 font-bold uppercase tracking-wider text-slate-400">
                  Riwayat Pembayaran ({detailOrder.payments?.length || 0})
                </h3>
                {!detailOrder.payments || detailOrder.payments.length === 0 ? (
                  <p className="text-slate-500">Belum ada catatan pembayaran.</p>
                ) : (
                  <div className="space-y-2">
                    {detailOrder.payments.map((py) => (
                      <div
                        key={py.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-950/60 p-3"
                      >
                        <div>
                          <p className="font-semibold text-white">
                            {py.provider.toUpperCase()}
                            {py.method ? ` (${py.method})` : ""} &bull;{" "}
                            <span className="text-blue-400">{py.status}</span>
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {py.provider_ref ? `Ref: ${py.provider_ref} • ` : ""}
                            {py.paid_at
                              ? `Dibayar: ${formatDateTimeWIB(py.paid_at)}`
                              : `Dibuat: ${formatDateTimeWIB(py.created_at)}`}
                          </p>
                        </div>
                        <span className="font-bold text-white">
                          {formatRupiah(py.amount, true)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {detailOrder.consent_agreed_at ? (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-emerald-200">
                  <strong>Persetujuan UU PDP:</strong> Disetujui orang tua/wali (
                  {detailOrder.consent_version || "v1"}) pada{" "}
                  {formatDateTimeWIB(detailOrder.consent_agreed_at)}.
                </div>
              ) : null}

              <div>
                <h3 className="mb-2 font-bold uppercase tracking-wider text-slate-400">
                  Jawaban Formulir (JSONB)
                </h3>
                <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950/60 p-4">
                  {Object.entries(detailOrder.form_answers || {}).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-4 border-b border-slate-800/60 pb-1.5 last:border-0 last:pb-0">
                      <span className="text-slate-400">{k}</span>
                      <span className="text-right font-medium text-white">{String(v ?? "-")}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <h3 className="mb-2 font-bold uppercase tracking-wider text-slate-400">
                  Riwayat Follow-Up ({detailOrder.follow_ups.length})
                </h3>
                {detailOrder.follow_ups.length === 0 ? (
                  <p className="text-slate-500">Belum ada catatan follow-up.</p>
                ) : (
                  <div className="space-y-2">
                    {detailOrder.follow_ups.map((f) => (
                      <div
                        key={f.id}
                        className="rounded-xl border border-slate-800 bg-slate-950/60 p-3"
                      >
                        <div className="flex justify-between text-[11px] text-slate-400">
                          <strong className="text-emerald-300">{f.admin_name}</strong>
                          <span>{formatDateTimeWIB(f.created_at)}</span>
                        </div>
                        {f.message ? (
                          <p className="mt-1 whitespace-pre-line text-slate-300">{f.message}</p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Modal Input Order Manual */}
      {manualOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <h2 className="text-lg font-bold text-white">Input Order Manual</h2>
              <button
                type="button"
                onClick={() => setManualOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSubmitManual} className="mt-4 space-y-3 text-xs">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-300">Produk *</label>
                  <select
                    required
                    value={manualForm.product_id}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, product_id: e.target.value, session_id: "" })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatRupiah(p.price, true)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-slate-300">Sesi (WIB)</label>
                  <select
                    value={manualForm.session_id}
                    onChange={(e) => setManualForm({ ...manualForm, session_id: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value="">Tanpa sesi / Pilih sesi</option>
                    {manualSessions.map((s) => (
                      <option key={s.id} value={s.id} disabled={s.booked_count >= s.quota}>
                        {formatDateWIB(s.session_date)} {formatTimeWIB(s.start_time, s.end_time)}{" "}
                        (Sisa {Math.max(0, s.quota - s.booked_count)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-300">Nama Orang Tua *</label>
                  <input
                    required
                    value={manualForm.parent_name}
                    onChange={(e) => setManualForm({ ...manualForm, parent_name: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300">WhatsApp Orang Tua *</label>
                  <input
                    required
                    placeholder="08xxxxxxxxxx"
                    value={manualForm.parent_whatsapp}
                    onChange={(e) =>
                      setManualForm({ ...manualForm, parent_whatsapp: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-300">Email Orang Tua *</label>
                  <input
                    type="email"
                    required
                    value={manualForm.parent_email}
                    onChange={(e) => setManualForm({ ...manualForm, parent_email: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300">Nama Anak *</label>
                  <input
                    required
                    value={manualForm.child_name}
                    onChange={(e) => setManualForm({ ...manualForm, child_name: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-300">Usia Anak</label>
                  <input
                    value={manualForm.child_age}
                    onChange={(e) => setManualForm({ ...manualForm, child_age: e.target.value })}
                    placeholder="mis. 10 tahun"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300">Nama Sekolah</label>
                  <input
                    value={manualForm.school_name}
                    onChange={(e) => setManualForm({ ...manualForm, school_name: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block font-semibold text-slate-300">Domisili</label>
                  <input
                    value={manualForm.domicile}
                    onChange={(e) => setManualForm({ ...manualForm, domicile: e.target.value })}
                    placeholder="Gading Serpong, Tangerang"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-300">Status Pembayaran (jika berbayar)</label>
                  <select
                    value={manualForm.manual_payment_status}
                    onChange={(e) =>
                      setManualForm({
                        ...manualForm,
                        manual_payment_status: e.target.value as "unpaid" | "paid",
                      })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-white"
                  >
                    <option value="unpaid">Belum Dibayar</option>
                    <option value="paid">Sudah Dibayar (Manual)</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() => setManualOpen(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 font-semibold text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingManual}
                  className="rounded-xl bg-blue-600 px-5 py-2 font-bold text-white hover:bg-blue-500 disabled:opacity-60"
                >
                  {submittingManual ? "Menyimpan..." : "Simpan Order"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal Input Bulk CSV */}
      {bulkCsvOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <h2 className="text-lg font-bold text-white">Input Bulk Order (CSV)</h2>
              <button
                type="button"
                onClick={() => setBulkCsvOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleImportCsv} className="mt-4 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <p className="text-slate-400">
                  Tempel isi CSV atau unggah file `.csv` sesuai format kolom template.
                </p>
                <button
                  type="button"
                  onClick={downloadCsvTemplate}
                  className="font-semibold text-blue-400 hover:underline"
                >
                  Unduh Template CSV
                </button>
              </div>

              <input
                type="file"
                accept=".csv,text/csv"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (file) setCsvText(await file.text());
                }}
                className="block w-full rounded-xl border border-slate-700 bg-slate-950 p-2 text-slate-300"
              />

              <textarea
                rows={7}
                value={csvText}
                onChange={(e) => setCsvText(e.target.value)}
                placeholder="product_slug,session_id,parent_name,parent_whatsapp,parent_email,child_name,child_age,school_name,domicile,payment_status"
                className="w-full rounded-xl border border-slate-700 bg-slate-950 p-3 font-mono text-xs text-white"
              />

              {importResult ? (
                <div className="rounded-xl border border-slate-700 bg-slate-950 p-3">
                  <p className="font-semibold text-emerald-400">
                    Berhasil import {importResult.createdCount} dari {importResult.totalRows} baris.
                  </p>
                  {importResult.failedRows.length > 0 ? (
                    <ul className="mt-2 list-disc pl-5 text-rose-300">
                      {importResult.failedRows.map((f) => (
                        <li key={f.row}>
                          Baris {f.row}: {f.error}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              ) : null}

              <div className="flex justify-end gap-2 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() => setBulkCsvOpen(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 font-semibold text-slate-300"
                >
                  Tutup
                </button>
                <button
                  type="submit"
                  disabled={importingCsv}
                  className="rounded-xl bg-blue-600 px-5 py-2 font-bold text-white hover:bg-blue-500 disabled:opacity-60"
                >
                  {importingCsv ? "Mengimpor..." : "Proses Import"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
