"use client";

import { useCallback, useEffect, useState } from "react";
import { CalendarDays, CheckCircle2, Loader2, MapPin, Users, XCircle } from "lucide-react";
import { formatDateTimeWIB, formatDateWIB, formatTimeWIB } from "@/lib/format";

interface SessionSummary {
  id: string;
  product_id: string;
  product_name: string;
  session_date: string;
  start_time: string;
  end_time: string;
  location: string;
  quota: number;
  booked_count: number;
  is_active: boolean;
}

interface AttendeeRow {
  order_id: string;
  order_number: string;
  order_status: string;
  payment_status: string;
  attendance_status: "registered" | "present" | "absent";
  attendance_marked_at: string | null;
  marked_by_name: string | null;
  participant_name: string;
  age_label: string | null;
  school_name: string | null;
  parent_name: string;
  parent_whatsapp: string;
  parent_email: string;
}

export function AttendanceManager() {
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>("");
  const [attendees, setAttendees] = useState<AttendeeRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const loadData = useCallback(async (sessionId?: string) => {
    setLoading(true);
    try {
      const qs = sessionId ? `?session_id=${sessionId}` : "";
      const res = await fetch(`/api/admin/attendance${qs}`);
      const json = await res.json();
      if (res.ok) {
        setSessions(json.sessions || []);
        setActiveSessionId(json.activeSessionId || "");
        setAttendees(json.attendees || []);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const currentSession = sessions.find((s) => s.id === activeSessionId) || null;
  const remainingQuota = currentSession
    ? Math.max(0, currentSession.quota - currentSession.booked_count)
    : 0;
  const presentCount = attendees.filter((a) => a.attendance_status === "present").length;
  const absentCount = attendees.filter((a) => a.attendance_status === "absent").length;

  const markAttendance = async (
    orderId: string,
    status: "present" | "absent" | "registered"
  ) => {
    setUpdatingId(orderId);
    try {
      const res = await fetch("/api/admin/attendance", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ order_id: orderId, attendance_status: status }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        alert(json.error || "Gagal memperbarui kehadiran.");
        return;
      }
      await loadData(activeSessionId);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold text-white">Peserta per Sesi &amp; Daftar Hadir</h1>
        <p className="mt-1 text-sm text-slate-400">
          Pantau sisa kuota tiap jadwal sesi (WIB) dan tandai kehadiran peserta.
        </p>
      </div>

      {/* Session Picker */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
        <label className="block text-xs font-semibold uppercase tracking-wider text-slate-400">
          Pilih Jadwal Sesi
        </label>
        <select
          value={activeSessionId}
          onChange={(e) => {
            setActiveSessionId(e.target.value);
            loadData(e.target.value);
          }}
          className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white focus:border-blue-500 focus:outline-none"
        >
          {sessions.length === 0 ? (
            <option value="">Belum ada jadwal sesi</option>
          ) : (
            sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.product_name} — {formatDateWIB(s.session_date)} (
                {formatTimeWIB(s.start_time, s.end_time)}) • {s.location} [{s.booked_count}/
                {s.quota}]
              </option>
            ))
          )}
        </select>

        {currentSession ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <p className="text-[11px] text-slate-400">Jadwal &amp; Lokasi</p>
              <p className="mt-1 flex items-center gap-1.5 text-xs font-semibold text-white">
                <CalendarDays className="h-3.5 w-3.5 text-blue-400" />
                {formatDateWIB(currentSession.session_date)}
              </p>
              <p className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-400">
                <MapPin className="h-3.5 w-3.5" />
                {currentSession.location}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <p className="text-[11px] text-slate-400">Terdaftar / Kuota</p>
              <p className="mt-1 flex items-center gap-1.5 text-2xl font-extrabold text-white">
                <Users className="h-5 w-5 text-blue-400" />
                {currentSession.booked_count} / {currentSession.quota}
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <p className="text-[11px] text-slate-400">Sisa Kuota</p>
              <p
                className={`mt-1 text-2xl font-extrabold ${
                  remainingQuota === 0 ? "text-rose-400" : "text-blue-400"
                }`}
              >
                {remainingQuota} kursi
              </p>
            </div>
            <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5">
              <p className="text-[11px] text-slate-400">Rekap Kehadiran</p>
              <p className="mt-1 text-sm font-bold text-emerald-400">Hadir: {presentCount}</p>
              <p className="text-xs font-semibold text-rose-400">Tidak Hadir: {absentCount}</p>
            </div>
          </div>
        ) : null}
      </div>

      {/* Attendee Table */}
      <div className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[850px] text-left text-xs">
            <thead className="border-b border-slate-800 bg-slate-950/60 font-semibold uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3.5">ID Order</th>
                <th className="px-4 py-3.5">Peserta (Anak)</th>
                <th className="px-4 py-3.5">Orang Tua &amp; WA</th>
                <th className="px-4 py-3.5">Status Kehadiran</th>
                <th className="px-4 py-3.5 text-right">Tandai Kehadiran</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                    <Loader2 className="mx-auto h-5 w-5 animate-spin text-blue-500" />
                  </td>
                </tr>
              ) : attendees.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-slate-400">
                    Belum ada peserta terdaftar pada sesi ini.
                  </td>
                </tr>
              ) : (
                attendees.map((a) => (
                  <tr key={a.order_id} className="hover:bg-slate-800/40">
                    <td className="px-4 py-3.5 font-mono font-bold text-white">
                      {a.order_number}
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="font-semibold text-white">{a.participant_name}</p>
                      <p className="text-[11px] text-slate-400">
                        {a.age_label || "-"} &bull; {a.school_name || "-"}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-slate-200">{a.parent_name}</p>
                      <p className="text-[11px] text-slate-400">{a.parent_whatsapp}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          a.attendance_status === "present"
                            ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-300"
                            : a.attendance_status === "absent"
                              ? "border-rose-500/30 bg-rose-500/15 text-rose-300"
                              : "border-slate-700 bg-slate-800 text-slate-300"
                        }`}
                      >
                        {a.attendance_status === "present"
                          ? "Hadir"
                          : a.attendance_status === "absent"
                            ? "Tidak Hadir"
                            : "Terdaftar"}
                      </span>
                      {a.attendance_marked_at ? (
                        <p className="mt-1 text-[10px] text-slate-500">
                          {formatDateTimeWIB(a.attendance_marked_at)}
                          {a.marked_by_name ? ` • ${a.marked_by_name}` : ""}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={updatingId === a.order_id}
                          onClick={() => markAttendance(a.order_id, "present")}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                            a.attendance_status === "present"
                              ? "bg-emerald-600 text-white"
                              : "border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20"
                          }`}
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Hadir
                        </button>
                        <button
                          type="button"
                          disabled={updatingId === a.order_id}
                          onClick={() => markAttendance(a.order_id, "absent")}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold ${
                            a.attendance_status === "absent"
                              ? "bg-rose-600 text-white"
                              : "border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                          }`}
                        >
                          <XCircle className="h-3.5 w-3.5" />
                          Tidak Hadir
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
    </div>
  );
}
