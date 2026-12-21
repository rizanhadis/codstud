"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CalendarDays,
  Check,
  Copy,
  ExternalLink,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  Power,
  X,
} from "lucide-react";
import { formatDateWIB, formatRupiah, formatTimeWIB } from "@/lib/format";

interface AdminProductRow {
  id: string;
  name: string;
  slug: string;
  tagline: string | null;
  description: string | null;
  image_url: string | null;
  price: number;
  cogs: number | null;
  track_inventory: boolean;
  stock: number | null;
  default_checkout_slug: string;
  form_url: string | null;
  whatsapp_admin: string | null;
  meta_pixel_id: string | null;
  ga_measurement_id: string | null;
  is_active: boolean;
  total_order: number;
  total_paid: number;
  total_free_confirmed: number;
  paid_ratio_percent: number;
  total_sold: number;
  active_sessions_count: number;
  remaining_session_quota: number;
  benefits: string[];
}

interface AdminSessionRow {
  id: string;
  session_date: string;
  start_time: string;
  end_time: string;
  location: string;
  quota: number;
  booked_count: number;
  is_active: boolean;
}

interface AdminFieldRow {
  id: string;
  field_key: string;
  label: string;
  field_type: string;
  placeholder: string | null;
  helper_text: string | null;
  is_required: boolean;
  is_active: boolean;
  sort_order: number;
  options: string[];
  maps_to: string | null;
}

export function ProductsManager() {
  const [products, setProducts] = useState<AdminProductRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Product modal
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<AdminProductRow | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [formState, setFormState] = useState({
    name: "",
    slug: "",
    tagline: "",
    description: "",
    image_url: "",
    price: "0",
    cogs: "",
    track_inventory: false,
    stock: "",
    whatsapp_admin: "087776059620",
    meta_pixel_id: "",
    ga_measurement_id: "",
    benefitsText: "",
    is_active: true,
  });

  // Sessions modal
  const [sessionProduct, setSessionProduct] = useState<AdminProductRow | null>(null);
  const [sessions, setSessions] = useState<AdminSessionRow[]>([]);
  const [loadingSessions, setLoadingSessions] = useState(false);
  const [newSession, setNewSession] = useState({
    session_date: "",
    start_time: "09:00",
    end_time: "11:00",
    location: "Kodiokids Gading Serpong",
    quota: "15",
  });

  // Form fields modal
  const [fieldProduct, setFieldProduct] = useState<AdminProductRow | null>(null);
  const [fields, setFields] = useState<AdminFieldRow[]>([]);
  const [loadingFields, setLoadingFields] = useState(false);
  const [editingFieldId, setEditingFieldId] = useState<string | null>(null);
  const [editFieldDraft, setEditFieldDraft] = useState({
    label: "",
    is_required: true,
    is_active: true,
    sort_order: "1",
    optionsText: "",
  });
  const [newField, setNewField] = useState({
    field_key: "",
    label: "",
    field_type: "text",
    is_required: false,
    sort_order: "20",
    optionsText: "",
  });

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/products");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memuat produk.");
      setProducts(json.products || []);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal memuat produk.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  const openCreateModal = () => {
    setEditingProduct(null);
    setFormState({
      name: "",
      slug: "",
      tagline: "",
      description: "",
      image_url: "",
      price: "0",
      cogs: "",
      track_inventory: false,
      stock: "",
      whatsapp_admin: "087776059620",
      meta_pixel_id: "",
      ga_measurement_id: "",
      benefitsText: "",
      is_active: true,
    });
    setProductModalOpen(true);
  };

  const openEditModal = (p: AdminProductRow) => {
    setEditingProduct(p);
    setFormState({
      name: p.name,
      slug: p.slug,
      tagline: p.tagline || "",
      description: p.description || "",
      image_url: p.image_url || "",
      price: String(p.price),
      cogs: p.cogs !== null ? String(p.cogs) : "",
      track_inventory: p.track_inventory,
      stock: p.stock !== null ? String(p.stock) : "",
      whatsapp_admin: p.whatsapp_admin || "",
      meta_pixel_id: p.meta_pixel_id || "",
      ga_measurement_id: p.ga_measurement_id || "",
      benefitsText: (p.benefits || []).join("\n"),
      is_active: p.is_active,
    });
    setProductModalOpen(true);
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProduct(true);
    setError(null);
    try {
      const payload = {
        name: formState.name,
        slug: formState.slug,
        tagline: formState.tagline || null,
        description: formState.description || null,
        image_url: formState.image_url || null,
        price: Number(formState.price || 0),
        cogs: formState.cogs.trim() ? Number(formState.cogs) : null,
        track_inventory: formState.track_inventory,
        stock: formState.track_inventory ? Number(formState.stock || 0) : null,
        whatsapp_admin: formState.whatsapp_admin || null,
        meta_pixel_id: formState.meta_pixel_id || null,
        ga_measurement_id: formState.ga_measurement_id || null,
        is_active: formState.is_active,
        benefits: formState.benefitsText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      };

      const res = await fetch(
        editingProduct ? `/api/admin/products/${editingProduct.id}` : "/api/admin/products",
        {
          method: editingProduct ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menyimpan produk.");
      setProductModalOpen(false);
      await loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menyimpan produk.");
    } finally {
      setSavingProduct(false);
    }
  };

  const handleToggleProduct = async (p: AdminProductRow) => {
    const res = await fetch(`/api/admin/products/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ is_active: !p.is_active }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      alert(json.error || "Gagal mengubah status produk.");
      return;
    }
    await loadProducts();
  };

  const copyFormLink = (p: AdminProductRow) => {
    const url = `${window.location.origin}/checkout/${p.default_checkout_slug}`;
    navigator.clipboard.writeText(url);
    setCopiedId(p.id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Sessions
  const openSessionsModal = async (p: AdminProductRow) => {
    setSessionProduct(p);
    setLoadingSessions(true);
    const res = await fetch(`/api/admin/products/${p.id}/sessions`);
    const json = await res.json();
    setSessions(json.sessions || []);
    setLoadingSessions(false);
  };

  const handleAddSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionProduct) return;
    const res = await fetch(`/api/admin/products/${sessionProduct.id}/sessions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...newSession,
        quota: Number(newSession.quota),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json.error || "Gagal menambah sesi.");
      return;
    }
    setNewSession((prev) => ({ ...prev, session_date: "" }));
    await openSessionsModal(sessionProduct);
    await loadProducts();
  };

  const handleUpdateSessionQuota = async (s: AdminSessionRow, delta: number) => {
    if (!sessionProduct) return;
    const nextQuota = Math.max(s.booked_count, s.quota + delta);
    const res = await fetch(`/api/admin/products/${sessionProduct.id}/sessions`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: s.id, quota: nextQuota }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      alert(json.error || "Gagal memperbarui kuota sesi.");
      return;
    }
    await openSessionsModal(sessionProduct);
    await loadProducts();
  };

  const handleToggleSessionActive = async (s: AdminSessionRow) => {
    if (!sessionProduct) return;
    const res = await fetch(`/api/admin/products/${sessionProduct.id}/sessions`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ session_id: s.id, is_active: !s.is_active }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      alert(json.error || "Gagal mengubah status sesi.");
      return;
    }
    await openSessionsModal(sessionProduct);
    await loadProducts();
  };

  // Form Fields
  const openFieldsModal = async (p: AdminProductRow) => {
    setFieldProduct(p);
    setEditingFieldId(null);
    setLoadingFields(true);
    const res = await fetch(`/api/admin/products/${p.id}/form-fields`);
    const json = await res.json();
    setFields(json.fields || []);
    setLoadingFields(false);
  };

  const startEditField = (f: AdminFieldRow) => {
    setEditingFieldId(f.id);
    setEditFieldDraft({
      label: f.label,
      is_required: f.is_required,
      is_active: f.is_active,
      sort_order: String(f.sort_order),
      optionsText: Array.isArray(f.options) ? f.options.join("\n") : "",
    });
  };

  const handleSaveField = async (fieldId: string) => {
    if (!fieldProduct) return;
    const res = await fetch(`/api/admin/products/${fieldProduct.id}/form-fields`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        field_id: fieldId,
        label: editFieldDraft.label,
        is_required: editFieldDraft.is_required,
        is_active: editFieldDraft.is_active,
        sort_order: Number(editFieldDraft.sort_order),
        options: editFieldDraft.optionsText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    });
    if (!res.ok) {
      const json = await res.json().catch(() => ({}));
      alert(json.error || "Gagal menyimpan perubahan field.");
      return;
    }
    setEditingFieldId(null);
    await openFieldsModal(fieldProduct);
  };

  const handleAddField = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fieldProduct) return;
    const res = await fetch(`/api/admin/products/${fieldProduct.id}/form-fields`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        field_key: newField.field_key.trim(),
        label: newField.label.trim(),
        field_type: newField.field_type,
        is_required: newField.is_required,
        sort_order: Number(newField.sort_order),
        options: newField.optionsText
          .split("\n")
          .map((s) => s.trim())
          .filter(Boolean),
      }),
    });
    const json = await res.json();
    if (!res.ok) {
      alert(json.error || "Gagal menambah field.");
      return;
    }
    setNewField({
      field_key: "",
      label: "",
      field_type: "text",
      is_required: false,
      sort_order: "20",
      optionsText: "",
    });
    await openFieldsModal(fieldProduct);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-white">Manajemen Produk</h1>
          <p className="mt-1 text-sm text-slate-400">
            Atur kelas, harga, HPP, jadwal sesi &amp; kuota, serta pilihan field formulir pendaftaran.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-bold text-white shadow-sm hover:bg-blue-500"
        >
          <Plus className="h-4 w-4" />
          Tambah Produk
        </button>
      </div>

      {error ? (
        <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-300">
          {error}
        </div>
      ) : null}

      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-left text-sm">
            <thead className="border-b border-slate-800 bg-slate-950/60 text-xs font-semibold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3.5">Produk</th>
                <th className="px-4 py-3.5">Harga</th>
                <th className="px-4 py-3.5">HPP</th>
                <th className="px-4 py-3.5">Inventaris / Kuota</th>
                <th className="px-4 py-3.5">Link Form</th>
                <th className="px-4 py-3.5 text-right">Order</th>
                <th className="px-4 py-3.5 text-right">Sudah Dibayar</th>
                <th className="px-4 py-3.5 text-right">Rasio Bayar</th>
                <th className="px-4 py-3.5 text-right">Jumlah Terjual</th>
                <th className="px-4 py-3.5 text-right">Tindakan</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-blue-500" />
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-slate-400">
                    Belum ada produk.
                  </td>
                </tr>
              ) : (
                products.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.name}
                            className="h-11 w-11 shrink-0 rounded-lg object-cover border border-slate-700"
                          />
                        ) : (
                          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-blue-600/20 text-xs font-bold text-blue-400 border border-blue-500/30">
                            CS
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <p className="truncate font-semibold text-white">{p.name}</p>
                            {!p.is_active ? (
                              <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[10px] font-semibold text-slate-400">
                                Nonaktif
                              </span>
                            ) : null}
                          </div>
                          <a
                            href={`/${p.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-xs text-blue-400 hover:underline"
                          >
                            /{p.slug}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-white">
                      {formatRupiah(p.price, true)}
                    </td>
                    <td className="px-4 py-3.5 text-slate-300">
                      {p.cogs !== null ? formatRupiah(p.cogs) : "-"}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-300">
                      {p.active_sessions_count > 0 ? (
                        <span>
                          {p.active_sessions_count} sesi &bull; sisa{" "}
                          <strong className="text-blue-400">{p.remaining_session_quota}</strong>
                        </span>
                      ) : p.track_inventory ? (
                        <span>Stok: {p.stock ?? 0}</span>
                      ) : (
                        "-"
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-1.5">
                        <a
                          href={`/checkout/${p.default_checkout_slug}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="rounded-lg border border-blue-500/30 bg-blue-500/10 px-2.5 py-1 text-xs font-semibold text-blue-400 hover:bg-blue-500/20"
                        >
                          Buka
                        </a>
                        <button
                          type="button"
                          onClick={() => copyFormLink(p)}
                          className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
                          title="Salin link form"
                        >
                          {copiedId === p.id ? (
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-white">
                      {p.total_order}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="font-semibold text-emerald-400">{p.total_paid}</div>
                      {p.total_free_confirmed > 0 ? (
                        <div className="text-[11px] text-slate-400">
                          +{p.total_free_confirmed} gratis
                        </div>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 text-right text-slate-200">
                      {Number(p.paid_ratio_percent).toFixed(1)}%
                    </td>
                    <td className="px-4 py-3.5 text-right font-semibold text-white">
                      {p.total_sold}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openSessionsModal(p)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                          title="Atur Jadwal Sesi & Kuota"
                        >
                          <CalendarDays className="h-3.5 w-3.5 text-blue-400" />
                          Sesi
                        </button>
                        <button
                          type="button"
                          onClick={() => openFieldsModal(p)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                          title="Atur Field & Opsi Form"
                        >
                          <ListChecks className="h-3.5 w-3.5 text-blue-400" />
                          Form
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(p)}
                          className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-300 hover:bg-slate-700"
                          title="Ubah Produk"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleProduct(p)}
                          className={`rounded-lg border p-1.5 ${
                            p.is_active
                              ? "border-amber-500/30 bg-amber-500/10 text-amber-300 hover:bg-amber-500/20"
                              : "border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                          }`}
                          title={p.is_active ? "Nonaktifkan Produk" : "Aktifkan Produk"}
                        >
                          <Power className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Modal Tambah / Edit Produk */}
      {productModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <h2 className="text-lg font-bold text-white">
                {editingProduct ? "Ubah Produk" : "Tambah Produk Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setProductModalOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveProduct} className="mt-4 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300">Nama Produk *</label>
                  <input
                    required
                    value={formState.name}
                    onChange={(e) => setFormState({ ...formState, name: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300">Slug URL *</label>
                  <input
                    required
                    value={formState.slug}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ""),
                      })
                    }
                    placeholder="mis. ai-day-batch-2"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300">Harga (Rp) *</label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={formState.price}
                    onChange={(e) => setFormState({ ...formState, price: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300">HPP / COGS (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    value={formState.cogs}
                    onChange={(e) => setFormState({ ...formState, cogs: e.target.value })}
                    placeholder="Kosongkan jika -"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300">WA Admin</label>
                  <input
                    value={formState.whatsapp_admin}
                    onChange={(e) => setFormState({ ...formState, whatsapp_admin: e.target.value })}
                    placeholder="087776059620"
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">URL Poster / Gambar</label>
                <input
                  value={formState.image_url}
                  onChange={(e) => setFormState({ ...formState, image_url: e.target.value })}
                  placeholder="https://..."
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">Tagline Singkat</label>
                <input
                  value={formState.tagline}
                  onChange={(e) => setFormState({ ...formState, tagline: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">Deskripsi</label>
                <textarea
                  rows={3}
                  value={formState.description}
                  onChange={(e) => setFormState({ ...formState, description: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300">
                  Daftar Benefit (1 baris per poin)
                </label>
                <textarea
                  rows={4}
                  value={formState.benefitsText}
                  onChange={(e) => setFormState({ ...formState, benefitsText: e.target.value })}
                  placeholder={"Praktik langsung membuat project AI\nDidampingi mentor berpengalaman"}
                  className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-300">Meta Pixel ID (opsional)</label>
                  <input
                    value={formState.meta_pixel_id}
                    onChange={(e) => setFormState({ ...formState, meta_pixel_id: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300">GA4 Measurement ID (opsional)</label>
                  <input
                    value={formState.ga_measurement_id}
                    onChange={(e) => setFormState({ ...formState, ga_measurement_id: e.target.value })}
                    className="mt-1 w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                <label className="flex items-center gap-2 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    checked={formState.track_inventory}
                    onChange={(e) =>
                      setFormState({ ...formState, track_inventory: e.target.checked })
                    }
                    className="rounded border-slate-600 bg-slate-950 text-blue-600"
                  />
                  Lacak Inventaris Stok
                </label>
                {formState.track_inventory ? (
                  <input
                    type="number"
                    min="0"
                    value={formState.stock}
                    onChange={(e) => setFormState({ ...formState, stock: e.target.value })}
                    placeholder="Jumlah stok"
                    className="w-32 rounded-xl border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm text-white"
                  />
                ) : null}
                <label className="flex items-center gap-2 text-sm text-slate-300">
                  <input
                    type="checkbox"
                    checked={formState.is_active}
                    onChange={(e) => setFormState({ ...formState, is_active: e.target.checked })}
                    className="rounded border-slate-600 bg-slate-950 text-blue-600"
                  />
                  Produk Aktif
                </label>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-800 pt-4">
                <button
                  type="button"
                  onClick={() => setProductModalOpen(false)}
                  className="rounded-xl border border-slate-700 px-4 py-2 text-sm font-semibold text-slate-300 hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingProduct}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2 text-sm font-bold text-white hover:bg-blue-500 disabled:opacity-60"
                >
                  {savingProduct ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  Simpan Produk
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal Kelola Sesi & Kuota */}
      {sessionProduct ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-bold text-white">Jadwal Sesi &amp; Kuota (WIB)</h2>
                <p className="text-xs text-slate-400">{sessionProduct.name}</p>
              </div>
              <button
                type="button"
                onClick={() => setSessionProduct(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleAddSession}
              className="mt-4 grid gap-3 rounded-xl border border-slate-800 bg-slate-950/60 p-4 sm:grid-cols-6"
            >
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-400">Tanggal</label>
                <input
                  type="date"
                  required
                  value={newSession.session_date}
                  onChange={(e) => setNewSession({ ...newSession, session_date: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400">Mulai (WIB)</label>
                <input
                  type="time"
                  required
                  value={newSession.start_time}
                  onChange={(e) => setNewSession({ ...newSession, start_time: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400">Selesai (WIB)</label>
                <input
                  type="time"
                  required
                  value={newSession.end_time}
                  onChange={(e) => setNewSession({ ...newSession, end_time: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-400">Kuota</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={newSession.quota}
                  onChange={(e) => setNewSession({ ...newSession, quota: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-blue-500"
                >
                  + Tambah
                </button>
              </div>
              <div className="sm:col-span-6">
                <label className="block text-[11px] font-semibold text-slate-400">Lokasi</label>
                <input
                  required
                  value={newSession.location}
                  onChange={(e) => setNewSession({ ...newSession, location: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1.5 text-xs text-white"
                />
              </div>
            </form>

            <div className="mt-4 space-y-2">
              {loadingSessions ? (
                <p className="py-6 text-center text-sm text-slate-400">Memuat sesi...</p>
              ) : sessions.length === 0 ? (
                <p className="py-6 text-center text-sm text-slate-400">Belum ada sesi.</p>
              ) : (
                sessions.map((s) => {
                  const remaining = Math.max(0, s.quota - s.booked_count);
                  return (
                    <div
                      key={s.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-3"
                    >
                      <div>
                        <p className="text-sm font-bold text-white">
                          {formatDateWIB(s.session_date)} &bull;{" "}
                          <span className="text-blue-400">
                            {formatTimeWIB(s.start_time, s.end_time)}
                          </span>
                        </p>
                        <p className="text-xs text-slate-400">
                          {s.location} &bull; Terdaftar: {s.booked_count}/{s.quota} (Sisa{" "}
                          {remaining})
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateSessionQuota(s, -1)}
                          className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700"
                        >
                          -1 Kuota
                        </button>
                        <button
                          type="button"
                          onClick={() => handleUpdateSessionQuota(s, 1)}
                          className="rounded-lg border border-slate-700 bg-slate-800 px-2 py-1 text-xs font-bold text-slate-200 hover:bg-slate-700"
                        >
                          +1 Kuota
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleSessionActive(s)}
                          className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                            s.is_active
                              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                              : "bg-slate-800 text-slate-400 border border-slate-700"
                          }`}
                        >
                          {s.is_active ? "Aktif" : "Nonaktif"}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      ) : null}

      {/* Modal Kelola Field & Opsi Form */}
      {fieldProduct ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-6">
            <div className="flex items-center justify-between border-b border-slate-800 pb-4">
              <div>
                <h2 className="text-lg font-bold text-white">Konfigurasi Field &amp; Pilihan Form</h2>
                <p className="text-xs text-slate-400">
                  {fieldProduct.name} — Ubah label, urutan, atau daftar pilihan dropdown (seperti Usia Anak).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFieldProduct(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-800"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-2">
              {loadingFields ? (
                <p className="py-6 text-center text-sm text-slate-400">Memuat field form...</p>
              ) : (
                fields.map((f) => (
                  <div
                    key={f.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/60 p-3.5"
                  >
                    {editingFieldId === f.id ? (
                      <div className="space-y-3">
                        <div className="grid gap-3 sm:grid-cols-4">
                          <div className="sm:col-span-3">
                            <label className="block text-[11px] text-slate-400">Label Field</label>
                            <input
                              value={editFieldDraft.label}
                              onChange={(e) =>
                                setEditFieldDraft({ ...editFieldDraft, label: e.target.value })
                              }
                              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-400">Urutan</label>
                            <input
                              type="number"
                              value={editFieldDraft.sort_order}
                              onChange={(e) =>
                                setEditFieldDraft({
                                  ...editFieldDraft,
                                  sort_order: e.target.value,
                                })
                              }
                              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                            />
                          </div>
                        </div>
                        {f.field_type === "select" || f.field_type === "radio" ? (
                          <div>
                            <label className="block text-[11px] text-slate-400">
                              Pilihan Dropdown (1 baris per opsi)
                            </label>
                            <textarea
                              rows={4}
                              value={editFieldDraft.optionsText}
                              onChange={(e) =>
                                setEditFieldDraft({
                                  ...editFieldDraft,
                                  optionsText: e.target.value,
                                })
                              }
                              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-white"
                            />
                          </div>
                        ) : null}
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <div className="flex items-center gap-4 text-xs text-slate-300">
                            <label className="flex items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={editFieldDraft.is_required}
                                onChange={(e) =>
                                  setEditFieldDraft({
                                    ...editFieldDraft,
                                    is_required: e.target.checked,
                                  })
                                }
                              />
                              Wajib diisi
                            </label>
                            <label className="flex items-center gap-1.5">
                              <input
                                type="checkbox"
                                checked={editFieldDraft.is_active}
                                onChange={(e) =>
                                  setEditFieldDraft({
                                    ...editFieldDraft,
                                    is_active: e.target.checked,
                                  })
                                }
                              />
                              Aktif
                            </label>
                          </div>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingFieldId(null)}
                              className="rounded-lg border border-slate-700 px-3 py-1 text-xs text-slate-300"
                            >
                              Batal
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveField(f.id)}
                              className="rounded-lg bg-blue-600 px-3 py-1 text-xs font-bold text-white"
                            >
                              Simpan
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-white">
                            #{f.sort_order} {f.label}{" "}
                            {f.is_required ? <span className="text-rose-400">*</span> : null}
                          </p>
                          <p className="text-xs text-slate-400">
                            Key: <code className="text-blue-400">{f.field_key}</code> &bull; Tipe:{" "}
                            {f.field_type}
                            {Array.isArray(f.options) && f.options.length > 0
                              ? ` • ${f.options.length} opsi`
                              : ""}
                            {!f.is_active ? " • NONAKTIF" : ""}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => startEditField(f)}
                          className="rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
                        >
                          Ubah
                        </button>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>

            {/* Tambah Field Custom Baru */}
            <form
              onSubmit={handleAddField}
              className="mt-5 space-y-3 rounded-xl border border-slate-800 bg-slate-950/80 p-4"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-blue-400">
                Tambah Field Baru
              </p>
              <div className="grid gap-3 sm:grid-cols-4">
                <input
                  required
                  placeholder="field_key (mis. asal_info)"
                  value={newField.field_key}
                  onChange={(e) =>
                    setNewField({
                      ...newField,
                      field_key: e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""),
                    })
                  }
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                />
                <input
                  required
                  placeholder="Label pertanyaan"
                  value={newField.label}
                  onChange={(e) => setNewField({ ...newField, label: e.target.value })}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white sm:col-span-2"
                />
                <select
                  value={newField.field_type}
                  onChange={(e) => setNewField({ ...newField, field_type: e.target.value })}
                  className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                >
                  <option value="text">Text</option>
                  <option value="textarea">Textarea</option>
                  <option value="select">Dropdown</option>
                  <option value="radio">Radio</option>
                  <option value="checkbox">Checkbox</option>
                </select>
              </div>
              {newField.field_type === "select" || newField.field_type === "radio" ? (
                <textarea
                  rows={3}
                  placeholder="Pilihan opsi (1 baris per pilihan)"
                  value={newField.optionsText}
                  onChange={(e) => setNewField({ ...newField, optionsText: e.target.value })}
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs text-white"
                />
              ) : null}
              <div className="flex items-center justify-between">
                <label className="flex items-center gap-2 text-xs text-slate-300">
                  <input
                    type="checkbox"
                    checked={newField.is_required}
                    onChange={(e) => setNewField({ ...newField, is_required: e.target.checked })}
                  />
                  Wajib diisi
                </label>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-600 px-4 py-1.5 text-xs font-bold text-white hover:bg-blue-500"
                >
                  + Tambah Field
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
