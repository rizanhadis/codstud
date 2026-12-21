const ID_MONTHS = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const ID_DAYS = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export function formatRupiah(rawAmount: number | string, showFreeLabel = false): string {
  const amount = Number(rawAmount) || 0;
  if (amount === 0 && showFreeLabel) {
    return "Gratis (Rp0)";
  }
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0,
  }).format(amount);
}

/**
 * Formats YYYY-MM-DD in Indonesian readable form without timezone shift.
 */
export function formatDateWIB(dateStr: string): string {
  const parts = dateStr.split("-").map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return dateStr;
  }
  const [year, month, day] = parts;
  const d = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  const dayName = ID_DAYS[d.getUTCDay()];
  const monthName = ID_MONTHS[month - 1];
  return `${dayName}, ${day} ${monthName} ${year}`;
}

export function formatTimeShort(timeStr: string): string {
  const [hh, mm] = timeStr.split(":");
  if (!hh || !mm) return timeStr;
  return `${hh}.${mm}`;
}

export function formatTimeWIB(startTime: string, endTime?: string | null): string {
  if (endTime) {
    return `${formatTimeShort(startTime)} – ${formatTimeShort(endTime)} WIB`;
  }
  return `${formatTimeShort(startTime)} WIB`;
}

export function formatDateTimeWIB(isoStr: string): string {
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return isoStr;
  return (
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(date) + " WIB"
  );
}

/**
 * Validates and normalizes Indonesian WhatsApp numbers (08..., 62..., +62...) into canonical 628...
 */
export function normalizeIndonesianPhone(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^[+\d\s()-]+$/.test(trimmed)) return null;

  const digits = trimmed.replace(/\D/g, "");
  let normalized = digits;

  if (digits.startsWith("08")) {
    normalized = "62" + digits.slice(1);
  } else if (digits.startsWith("8")) {
    normalized = "62" + digits;
  }

  // Sama dengan CHECK di database: 62 + 8 + 8..12 digit
  if (!/^628\d{8,12}$/.test(normalized)) {
    return null;
  }
  return normalized;
}

export function extractCityFromDomicile(domicile: string): string {
  const cleaned = domicile.trim();
  if (!cleaned) return "-";
  const segments = cleaned
    .split(/[,/\n-]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (segments.length >= 2) {
    return segments[segments.length - 1].slice(0, 60);
  }
  return segments[0].slice(0, 60);
}
