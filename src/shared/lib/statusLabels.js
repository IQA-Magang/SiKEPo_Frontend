/**
 * Pemetaan terpusat untuk menerjemahkan kode status mentah dari backend
 * ke label bahasa Indonesia yang ramah dibaca pada badge, tabel, filter,
 * detail, dan dokumen cetak.
 */

export const LOAN_STATUS_LABELS = {
  MENUNGGU_MANAGER_PEMINJAM: "Menunggu Persetujuan Manajer Peminjam",
  MENUNGGU_PENGELOLA: "Menunggu Pemeriksaan Pengelola",
  MENUNGGU_MANAGER_LAB: "Menunggu Persetujuan Manager Lab",
  DISETUJUI: "Disetujui, Menunggu Serah Terima",
  MENUNGGU_SERAH_TERIMA: "Disetujui, Menunggu Serah Terima",
  SEDANG_DIPINJAM: "Sedang Dipinjam",
  MENUNGGU_PERSETUJUAN_KEMBALI: "Menunggu Persetujuan Pengembalian",
  DIKEMBALIKAN: "Dikembalikan",
  DITOLAK: "Ditolak",
  DIBATALKAN_TS: "Dibatalkan",
  KADALUARSA: "Kadaluarsa",
};

export const APPROVAL_STAGE_STATUS_LABELS = {
  pending: "Menunggu",
  approved: "Disetujui",
  rejected: "Ditolak",
  skipped: "Dilewati",
};

export const EXTENSION_STATUS_LABELS = {
  menunggu: "Menunggu Keputusan",
  disetujui: "Disetujui",
  ditolak: "Ditolak",
  dibatalkan: "Dibatalkan",
};

export const RETURN_FOLLOW_UP_LABELS = {
  SIAP_DIPINJAM: "Siap Dipinjam (Aktif)",
  PERLU_VERIFIKASI: "Perlu Verifikasi Ulang (Karantina)",
  DO_NOT_USE: "Do Not Use (Masuk Peninjauan)",
};

export const CHECKLIST_ITEM_STATUS_LABELS = {
  S: "Sesuai",
  TS: "Tidak Sesuai",
  "N/A": "Tidak Berlaku",
};

export function formatRawStatusFallback(status) {
  const raw = String(status ?? "").trim();
  if (!raw || raw === "-" || raw === "—") return raw || "-";
  return raw
    .replace(/_/g, " ")
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

export function getLoanStatusLabel(status) {
  const raw = String(status ?? "").trim();
  if (!raw) return "-";
  const upper = raw.toUpperCase();
  if (LOAN_STATUS_LABELS[upper]) return LOAN_STATUS_LABELS[upper];
  return formatRawStatusFallback(raw);
}

export function getApprovalStatusLabel(status) {
  const raw = String(status ?? "").trim();
  if (!raw) return "-";
  const lower = raw.toLowerCase();
  if (APPROVAL_STAGE_STATUS_LABELS[lower]) return APPROVAL_STAGE_STATUS_LABELS[lower];
  return formatRawStatusFallback(raw);
}

export function getExtensionStatusLabel(status) {
  const raw = String(status ?? "").trim();
  if (!raw) return "-";
  const lower = raw.toLowerCase();
  if (EXTENSION_STATUS_LABELS[lower]) return EXTENSION_STATUS_LABELS[lower];
  return formatRawStatusFallback(raw);
}

export function getReturnFollowUpLabel(status) {
  const raw = String(status ?? "").trim();
  if (!raw) return "-";
  const upper = raw.toUpperCase();
  if (RETURN_FOLLOW_UP_LABELS[upper]) return RETURN_FOLLOW_UP_LABELS[upper];
  return formatRawStatusFallback(raw);
}

export function getChecklistStatusLabel(status) {
  const raw = String(status ?? "").trim();
  if (!raw) return "-";
  const upper = raw.toUpperCase();
  if (CHECKLIST_ITEM_STATUS_LABELS[upper]) return CHECKLIST_ITEM_STATUS_LABELS[upper];
  return formatRawStatusFallback(raw);
}
