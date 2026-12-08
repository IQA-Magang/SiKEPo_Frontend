/* Shared verification criteria, labels, and helpers. */

import {
  getEquipmentCategoryId,
  getEquipmentId,
  getEquipmentLabId,
} from "../../shared/services/api.js";

const FIRMWARE_OPTIONAL_CATEGORY_IDS = new Set([3, 4]);

export const CHECKS = [
  "identitas",
  "kelengkapan",
  "firmware",
  "kondisi_fisik",
  "segel",
  "fungsi_awal",
  "metrologi",
  "sertifikat",
];

export const CHECK_LABELS = {
  identitas: "Identitas alat (merek, tipe/model, nomor seri)",
  kelengkapan: "Kelengkapan aksesori dan manual",
  firmware: "Versi peranti lunak/firmware",
  kondisi_fisik: "kondisi fisik",
  segel: "Keutuhan segel",
  fungsi_awal: "Fungsi awal",
  metrologi: "Karakteristik metrologi",
  sertifikat: "Sertifikat kalibrasi",
};

export const ACTIVITY_OPTIONS = [
  ["A1", "Penerimaan alat baru"],
  ["A2", "Setelah kalibrasi"],
  ["A3", "Setelah dipinjam/dipindah/disewa"],
  ["A4", "Setelah pemeliharaan"],
  ["A5", "Pengecekan antara/Verifikasi fungsi"],
];

export const ACTIVITY_REQUIREMENTS = {
  A1: {
    identitas: "W",
    kelengkapan: "W",
    firmware: "W",
    kondisi_fisik: "W",
    segel: "W",
    fungsi_awal: "W",
    metrologi: "W",
    sertifikat: "W",
  },
  A2: {
    identitas: "W",
    kelengkapan: "K",
    firmware: "W",
    kondisi_fisik: "W",
    segel: "W",
    fungsi_awal: "W",
    metrologi: "K",
    sertifikat: "W",
  },
  A3: {
    identitas: "W",
    kelengkapan: "K",
    firmware: "W",
    kondisi_fisik: "W",
    segel: "W",
    fungsi_awal: "W",
    metrologi: "K",
    sertifikat: "-",
  },
  A4: {
    identitas: "W",
    kelengkapan: "-",
    firmware: "W",
    kondisi_fisik: "W",
    segel: "W",
    fungsi_awal: "W",
    metrologi: "-",
    sertifikat: "-",
  },
  A5: {
    identitas: "W",
    kelengkapan: "K",
    firmware: "W",
    kondisi_fisik: "W",
    segel: "W",
    fungsi_awal: "W",
    metrologi: "K",
    sertifikat: "W",
  },
};

export const FOLLOW_UP_OPTIONS = [
  "Dapat Digunakan - Perbarui Daftar Peralatan",
  "Tidak Dapat Digunakan - Masuk Peralatan dalam Masa Peninjauan",
];

export function getEquipmentFirmwareVersion(equipment) {
  return String(
    equipment?.detail?.peranti_lunak_versi ||
      equipment?.peranti_lunak_versi ||
      "",
  ).trim();
}

export function getEquipmentAcuanKriteria(equipment) {
  return String(
    equipment?.detail?.acuan_kriteria ||
      equipment?.acuan_kriteria ||
      "",
  ).trim();
}

export function getApplicableRequirements(equipment, requirements) {
  const applicableRequirements = isMetrologyApplicable(equipment)
    ? requirements
    : { ...requirements, metrologi: "-" };

  const withOptionalFirmware = isFirmwareOptionalForEquipment(equipment)
    ? { ...applicableRequirements, firmware: "K" }
    : applicableRequirements;

  return hasCalibrationCertificate(equipment)
    ? withOptionalFirmware
    : { ...withOptionalFirmware, sertifikat: "K" };
}

export function hasCalibrationCertificate(equipment) {
  const detail = equipment?.detail || {};
  return Boolean(
    detail.no_sertifikat ||
      detail.sertifikat_pdf ||
      equipment?.no_sertifikat ||
      equipment?.sertifikat_pdf,
  );
}

export function isFirmwareOptionalForEquipment(equipment) {
  return FIRMWARE_OPTIONAL_CATEGORY_IDS.has(getEquipmentCategoryId(equipment));
}

export function getAutomaticFollowUp(form, equipment) {
  const requirements =
    ACTIVITY_REQUIREMENTS[form.kode_aktivitas] || ACTIVITY_REQUIREMENTS.A1;
  const applicableRequirements = getApplicableRequirements(
    equipment,
    requirements,
  );
  const requiredKeys = CHECKS.filter(
    (key) => applicableRequirements[key] === "W",
  );

  if (requiredKeys.some((key) => !form.hasil_verifikasi[key])) return "";

  const hasNonconformingResult = CHECKS.some(
    (key) =>
      applicableRequirements[key] !== "-" &&
      !(key === "firmware" && isFirmwareOptionalForEquipment(equipment)) &&
      form.hasil_verifikasi[key] === "TS",
  );

  return hasNonconformingResult ? FOLLOW_UP_OPTIONS[1] : FOLLOW_UP_OPTIONS[0];
}

export function isMetrologyApplicable(equipment) {
  return String(equipment?.nomor_aset || "")
    .trim()
    .toUpperCase()
    .startsWith("KAL");
}

export function getActivityLabel(code) {
  return (
    ACTIVITY_OPTIONS.find(([activityCode]) => activityCode === code)?.[1] ||
    "Aktivitas peralatan"
  );
}

export function getEquipmentInspectionMethod(equipment) {
  const method = String(
    equipment?.metode_pemeriksaan ||
      equipment?.detail?.metode_pemeriksaan ||
      "",
  )
    .trim()
    .toLowerCase();

  if (method.includes("verifikasi")) return "verifikasi_fungsi";
  if (method.includes("kalibrasi")) return "kalibrasi";

  const activityCode = String(equipment?.kode_aktivitas || "").toUpperCase();
  if (activityCode === "A5") return "verifikasi_fungsi";
  if (activityCode === "A2") return "kalibrasi";

  if (
    equipment?.detail?.jenis_pemeriksaan_berkala ||
    equipment?.detail?.no_laporan ||
    equipment?.detail?.pdf_laporan
  ) {
    return "verifikasi_fungsi";
  }

  return "kalibrasi";
}

export function getEquipmentKeterangan(equipment) {
  if (equipment?.status_verifikasi === "Ditolak") {
    return "Perlu verifikasi ulang";
  }
  if (equipment?.status_verifikasi === "Diajukan") {
    return "Menunggu persetujuan Manager";
  }
  if (equipment?.status_verifikasi !== "Disetujui") {
    return "Menunggu verifikasi";
  }

  switch (equipment?.status_alat) {
    case "Aktif":
      return "Masuk inventaris";
    case "Dalam Kalibrasi":
      return "Sedang dikalibrasi";
    case "Dipinjam":
      return "Sedang dipinjam";
    case "Rusak":
      return "Dalam kondisi rusak";
    case "Karantina":
      return "Dalam karantina";
    default:
      return equipment?.status_alat || "Masuk inventaris";
  }
}

export function isEquipmentInUserLab(equipment, roomsById, userLabId) {
  if (userLabId == null) return false;
  const roomLabId = getEquipmentLabId(equipment, roomsById);

  return roomLabId != null && String(roomLabId) === String(userLabId);
}

export function createVerificationEquipmentRowProps(item, onNavigate) {
  const equipment = item?.peralatan || item;
  const equipmentId = getEquipmentId(equipment) ?? item?.id_peralatan ?? item?.peralatan_id;
  if (!equipmentId || !onNavigate) return {};

  const detailPath = `/peralatan/detail/${equipmentId}?returnTo=${encodeURIComponent("/verifikasi")}`;
  const equipmentName =
    item?.peralatan?.nama_peralatan ||
    item?.nama_peralatan ||
    `Peralatan ID ${equipmentId}`;

  return {
    className: "cursor-pointer",
    onClick: () => onNavigate(detailPath),
    onKeyDown: (event) => {
      if (event.target !== event.currentTarget) return;
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        onNavigate(detailPath);
      }
    },
    tabIndex: 0,
    role: "link",
    "aria-label": `Lihat detail ${equipmentName}`,
  };
}

export const emptyForm = () => ({
  id_peralatan: "",
  tanggal_verifikasi: new Date().toISOString().slice(0, 10),
  kode_aktivitas: "A1",
  tindak_lanjut: "",
  catatan: "",
  acuan_kriteria: "",
  nomor_sertifikat: "",
  penyedia_kalibrasi: "",
  tanggal_kalibrasi: "",
  tanggal_verifikasi_fungsi: "",
  nomor_laporan: "",
  pelaksana_verifikasi: "",
  hasil_verifikasi_fungsi: "",
  dokumen_pemeriksaan: null,
  dokumen_pemeriksaan_url: "",
  dokumen_pemeriksaan_nama: "",
  kunci_field_pemeriksaan: {},
  berlaku_sampai: "",
  nilai_koreksi: "T Tidak diterapkan",
  firmware_versi_aktual: "",
  tb_alasan: {},
  ts_alasan: {},
  hasil_verifikasi: Object.fromEntries(CHECKS.map((key) => [key, ""])),
});
