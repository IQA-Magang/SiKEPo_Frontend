import React, { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import {
  AlertOctagon,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileCheck,
  FileText,
  Info,
  Printer,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Wrench,
  X,
} from "lucide-react";
import WorkflowGuide from "../../shared/components/ui/WorkflowGuide.jsx";
import TableFilters from "../../shared/components/ui/TableFilters.jsx";
import Pagination, { usePagination } from "../../shared/components/ui/Pagination.jsx";
import SignatureField from "../../shared/components/ui/SignatureField.jsx";
import { useToast } from "../../app/providers/ToastContext.jsx";
import { getSavedSignature, peninjauanApi } from "../../shared/services/api.js";
import { isStaffPengelola } from "../../shared/utils/permissions.js";
import { useLiveRefresh } from "../../shared/lib/liveSync.js";

// Pemicu masuk peninjauan sesuai TLKM13/IK/014 Bab 6 (sama dengan label backend).
export const TRIGGER_OPTIONS = [
  { code: "T1", label: "T1 — Hasil verifikasi berkode TS pada butir wajib" },
  { code: "T2", label: "T2 — Hasil kalibrasi atau verifikasi fungsi di luar kriteria keberterimaan" },
  { code: "T3", label: "T3 — Pengecekan antara melanggar aturan Kritis (satu titik di luar ±3σ)" },
  { code: "T4", label: "T4 — Uji banding gagal dengan sebab ditetapkan pada alat" },
  { code: "T5", label: "T5 — Alat kelebihan beban, salah penanganan, jatuh, terkena air/panas di luar spesifikasi" },
  { code: "T6", label: "T6 — Alat memberi hasil meragukan, tidak stabil, atau malfungsi saat dipakai" },
  { code: "T7", label: "T7 — Alat kembali dari peminjaman dengan kondisi fisik atau segel tidak sesuai" },
  { code: "T8", label: "T8 — Alat dipakai untuk pengujian setelah bukti kelayakannya kedaluwarsa" },
  { code: "T9", label: "T9 — Keluhan pelanggan atau temuan audit yang menunjuk pada alat" },
  { code: "T10", label: "T10 — Benda uji kendali atau golden sample diduga berubah" },
];

// Tiga pertanyaan evaluasi dampak sesuai TLKM13/IK/014 Langkah 2.
export const EVALUATION_QUESTIONS = [
  {
    key: "q1",
    label: "1. Apakah besaran yang menyimpang dipakai untuk hasil ini?",
  },
  {
    key: "q2",
    label: "2. Apakah besar penyimpangan dapat mengubah nilai yang dilaporkan melebihi ketidakpastiannya?",
  },
  {
    key: "q3",
    label: "3. Apakah penyimpangan dapat mengubah pernyataan kesesuaian (lulus/gagal)?",
  },
];

export const REPORT_ACTION_OPTIONS = [
  { value: "DIBIARKAN", label: "Dibiarkan dengan penjelasan" },
  { value: "AMANDEMEN", label: "Amandemen Laporan" },
  { value: "DITARIK", label: "Ditarik (Recall)" },
  { value: "DIGANTI", label: "Diganti Laporan Baru" },
  { value: "DIUJI_ULANG", label: "Diuji Ulang (Retest)" },
];

export const CAUSE_OPTIONS = [
  {
    value: "Alat",
    label: "Alat",
    desc: "Penyimpangan berasal dari kerusakan atau pergeseran karakteristik teknis peralatan itu sendiri.",
  },
  {
    value: "Personel",
    label: "Personel",
    desc: "Penyimpangan akibat kekeliruan pembacaan, pengaturan, atau pengoperasian oleh personel.",
  },
  {
    value: "Metode",
    label: "Metode",
    desc: "Penyimpangan disebabkan ketidaksesuaian prosedur atau metode pemeriksaan yang diterapkan.",
  },
  {
    value: "Bahan Acuan",
    label: "Bahan Acuan",
    desc: "Penyimpangan berasal dari artefak standar / bahan acuan yang digunakan saat pemeriksaan.",
  },
];

// Urutan kunci dipakai juga untuk urutan pilihan filter.
const STATUS_META = {
  BELUM_DIBUKA: {
    label: "Belum Dibuka",
    color: "#991b1b",
    bg: "#fee2e2",
    border: "#fecaca",
    stepIndex: 0,
  },
  TAHAP_2_EVALUASI_LOG: {
    label: "Evaluasi Dampak Log",
    color: "#b45309",
    bg: "#fef3c7",
    border: "#fde68a",
    stepIndex: 1,
  },
  TAHAP_3_TINDAKAN_LAPORAN: {
    label: "Tindakan Laporan Terdampak",
    color: "#c2410c",
    bg: "#ffedd5",
    border: "#fed7aa",
    stepIndex: 2,
  },
  TAHAP_4_SEBAB_PENYIMPANGAN: {
    label: "Penetapan Sebab Penyimpangan",
    color: "#1d4ed8",
    bg: "#dbeafe",
    border: "#bfdbfe",
    stepIndex: 3,
  },
  TAHAP_5_TINDAK_LANJUT: {
    label: "Keputusan Korektif dan Tindak Lanjut",
    color: "#6d28d9",
    bg: "#ede9fe",
    border: "#ddd6fe",
    stepIndex: 4,
  },
  MENUNGGU_REVIEW_MANAGER: {
    label: "Menunggu Review Manager Lab",
    color: "#0e7490",
    bg: "#cffafe",
    border: "#a5f3fc",
    stepIndex: 5,
  },
  SELESAI: {
    label: "Selesai Ditinjau",
    color: "#15803d",
    bg: "#dcfce7",
    border: "#bbf7d0",
    stepIndex: 6,
  },
};

const TAHAP_BERJALAN = [
  "TAHAP_2_EVALUASI_LOG",
  "TAHAP_3_TINDAKAN_LAPORAN",
  "TAHAP_4_SEBAB_PENYIMPANGAN",
  "TAHAP_5_TINDAK_LANJUT",
];

// Warna badge status alat. Nilainya ditampilkan apa adanya dari backend
// (peralatan.status_alat); warna hanya pelengkap.
const STATUS_ALAT_STYLE = {
  "Do Not Use": { bg: "#fee2e2", color: "#991b1b" },
  Karantina: { bg: "#fef3c7", color: "#92400e" },
  Rusak: { bg: "#ffedd5", color: "#9a3412" },
  Dihapuskan: { bg: "#e2e8f0", color: "#334155" },
  Aktif: { bg: "#dcfce7", color: "#166534" },
};

function getStatusAlatStyle(status) {
  return STATUS_ALAT_STYLE[status] || { bg: "#f1f5f9", color: "#475569" };
}

// Tanggal dari backend berupa ISO (tanggal_masuk) atau YYYY-MM-DD.
function formatTanggal(value) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime()) || d.getFullYear() < 2000) return "-";
  return d.toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" });
}

function formatPeminjam(log) {
  return log.lab_peminjam ? `${log.peminjam} (${log.lab_peminjam})` : log.peminjam || "-";
}

// Sesuai flowchart: "Terdapat satu jawaban 'Ya' atau 'belum diketahui'?" -> Ya = TERDAMPAK, Tidak = TIDAK TERDAMPAK
function isLogImpacted(log) {
  return [log.q1, log.q2, log.q3].some(
    (ans) => ans === "Ya" || ans === "Belum Diketahui",
  );
}

// Pratinjau rujukan sebelum diajukan. Labelnya sama dengan rujukan_label backend
// (API_PENINJAUAN §3.7); setelah tersimpan, tampilan memakai rujukan_label.
function computeRujukanLabel(alatMasihDigunakan, alatDiperbaiki, sebabPenyimpangan) {
  if (sebabPenyimpangan && sebabPenyimpangan !== "Alat") {
    return "Verifikasi Peralatan";
  }
  if (!alatMasihDigunakan) return "Belum dapat ditentukan";
  if (alatMasihDigunakan === "TIDAK") {
    return "Penghapusan Peralatan";
  }
  if (alatDiperbaiki === "YA") {
    return "Perbaikan Peralatan, lalu Verifikasi Peralatan";
  }
  return "Verifikasi Peralatan";
}

function getTriggerLabel(code) {
  const found = TRIGGER_OPTIONS.find((t) => t.code === code);
  return found ? found.label : code;
}

function getPemicuLabel(review) {
  if (review.pemicu_label) return review.pemicu_label;
  if (review.pemicu_kode) return getTriggerLabel(review.pemicu_kode);
  return "Pemicu belum ditentukan";
}

// Tahap tujuan saat Manager Lab mengembalikan laporan (API_PENINJAUAN §3.8).
const KEMBALI_KE_TAHAP_OPTIONS = [
  { value: "TAHAP_2_EVALUASI_LOG", label: "Tahap 2 — Evaluasi Dampak Log" },
  { value: "TAHAP_3_TINDAKAN_LAPORAN", label: "Tahap 3 — Tindakan Laporan Terdampak", butuhTerdampak: true },
  { value: "TAHAP_4_SEBAB_PENYIMPANGAN", label: "Tahap 4 — Penetapan Sebab Penyimpangan" },
  { value: "TAHAP_5_TINDAK_LANJUT", label: "Tahap 5 — Keputusan Korektif dan Tindak Lanjut" },
];

const EMPTY_REVIEW_FORM = { catatan: "", ttd: "", kembali_ke_tahap: "" };

function tabForStatus(status) {
  const meta = STATUS_META[status];
  return meta ? Math.min(Math.max(meta.stepIndex + 1, 2), 5) : 2;
}

// Membungkus isian tahap: saat bukan giliran user, semua input ikut nonaktif.
const FIELDSET_RESET = { border: 0, padding: 0, margin: 0, minWidth: 0 };

export default function EquipmentReviewManagement({ onNavigate }) {
  const { success, error: toastError } = useToast();

  const [reviews, setReviews] = useState([]);
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("SEMUA");
  const [triggerFilter, setTriggerFilter] = useState("SEMUA");

  // Detail kasus yang sedang dibuka (GET /api/peninjauan/:id).
  const [selectedReview, setSelectedReview] = useState(null);
  const [loadingDetailId, setLoadingDetailId] = useState(null);
  const [activeTabStage, setActiveTabStage] = useState(2);
  const [saving, setSaving] = useState(false);
  const [buktiPilihan, setBuktiPilihan] = useState("");
  const [reviewForm, setReviewForm] = useState(EMPTY_REVIEW_FORM);

  // Dialog "Buka Tinjauan" untuk baris BELUM_DIBUKA.
  const [bukaTarget, setBukaTarget] = useState(null);
  const [bukaForm, setBukaForm] = useState({ pemicu_kode: "", pemicu_detail: "" });

  const userIsPengelola = isStaffPengelola();
  const savedSignature = getSavedSignature();

  // Form tahap hanya bisa diisi Pengelola dan hanya pada tahap kasus saat ini.
  function canEditStage(status) {
    return Boolean(
      selectedReview?.akses?.pengelola && selectedReview.status_tinjauan === status,
    );
  }

  const loadReviews = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoadingList(true);
      setListError("");
    }
    try {
      const res = await peninjauanApi.getAll();
      setReviews(Array.isArray(res?.data) ? res.data : []);
      if (silent) setListError("");
    } catch (err) {
      if (!silent) {
        setReviews([]);
        setListError(err.message || "Gagal memuat daftar peninjauan.");
      }
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, []);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  useLiveRefresh(() => loadReviews({ silent: true }), {
    topics: [
      "peninjauan",
      "peralatan",
      "verifikasi",
      "kalibrasi",
      "verifikasi-fungsi",
      "pengecekan-antara",
      "pemeliharaan",
      "peminjaman",
    ],
    interval: 10000,
  });

  const summary = {
    belumDibuka: reviews.filter((r) => r.status_tinjauan === "BELUM_DIBUKA").length,
    berjalan: reviews.filter((r) => TAHAP_BERJALAN.includes(r.status_tinjauan)).length,
    menungguReview: reviews.filter((r) => r.status_tinjauan === "MENUNGGU_REVIEW_MANAGER").length,
    selesai: reviews.filter((r) => r.status_tinjauan === "SELESAI").length,
  };

  const filteredReviews = reviews.filter((item) => {
    const q = searchQuery.toLowerCase();
    const p = item.peralatan || {};
    const matchSearch =
      (item.kode_tinjauan || "").toLowerCase().includes(q) ||
      (p.nama_peralatan || "").toLowerCase().includes(q) ||
      (p.nomor_aset || "").toLowerCase().includes(q) ||
      (p.lab || "").toLowerCase().includes(q);
    if (!matchSearch) return false;

    if (statusFilter !== "SEMUA" && item.status_tinjauan !== statusFilter) {
      return false;
    }
    if (triggerFilter !== "SEMUA" && item.pemicu_kode !== triggerFilter) {
      return false;
    }
    return true;
  });

  const pagination = usePagination(
    filteredReviews.length,
    `${searchQuery}\u0000${statusFilter}\u0000${triggerFilter}`,
  );
  const paginatedReviews = filteredReviews.slice(
    pagination.startIndex,
    pagination.endIndex,
  );

  async function fetchDetail(id) {
    const res = await peninjauanApi.getById(id);
    return res?.data || null;
  }

  async function handleOpenModal(review) {
    // Baris BELUM_DIBUKA belum punya kasus (id 0), jadi tidak ada detail.
    if (!review.id) return;
    setLoadingDetailId(review.id);
    try {
      const detail = await fetchDetail(review.id);
      if (!detail) {
        toastError("Detail peninjauan tidak ditemukan.");
        return;
      }
      applyDetail(detail);
      setBuktiPilihan("");
    } catch (err) {
      toastError(err.message || "Gagal memuat detail peninjauan.");
    } finally {
      setLoadingDetailId(null);
    }
  }

  function closeModal() {
    setSelectedReview(null);
    setBuktiPilihan("");
    setReviewForm(EMPTY_REVIEW_FORM);
  }

  function updateSelectedReview(updater) {
    setSelectedReview((prev) => (prev ? updater(prev) : prev));
  }

  function handleUpdateLogAnswer(logId, field, value) {
    updateSelectedReview((rev) => ({
      ...rev,
      usage_logs: (rev.usage_logs || []).map((log) =>
        log.id === logId ? { ...log, [field]: value } : log,
      ),
    }));
  }

  // Ganti state dengan detail terbaru dari backend lalu pindah ke tab tahap aktif.
  function applyDetail(detail) {
    if (!detail) return;
    setSelectedReview(detail);
    setActiveTabStage(tabForStatus(detail.status_tinjauan));
    setReviewForm(EMPTY_REVIEW_FORM);
  }

  // Semua tombol simpan: panggil endpoint, ganti state dengan "data",
  // toast memakai "message" dari backend.
  async function submitStage(request) {
    if (!selectedReview || saving) return;
    setSaving(true);
    try {
      const res = await request();
      applyDetail(res?.data);
      if (res?.message) success(res.message);
      loadReviews();
    } catch (err) {
      toastError(err.message || "Gagal menyimpan peninjauan.");
      // 409: tahap kasus sudah berubah; muat ulang supaya tampilan sesuai.
      if (err.status === 409) {
        try {
          applyDetail(await fetchDetail(selectedReview.id));
        } catch {
          /* pesan error sudah ditampilkan */
        }
        loadReviews();
      }
    } finally {
      setSaving(false);
    }
  }

  // Tahap 2: ganti bukti kelayakan sah terakhir dari kandidat.
  function handleGantiBukti() {
    if (!buktiPilihan) {
      toastError("Pilih bukti kelayakan terlebih dahulu.");
      return;
    }
    const [jenis, referensiId] = buktiPilihan.split(":");
    submitStage(() =>
      peninjauanApi.setBuktiKelayakan(selectedReview.id, {
        jenis,
        referensi_id: Number(referensiId),
      }),
    ).then(() => setBuktiPilihan(""));
  }

  // Simpan Tahap 2: Evaluasi Dampak Log Pemakaian & Peminjaman
  function handleSaveStage2() {
    if (!selectedReview) return;
    const logs = selectedReview.usage_logs || [];

    for (const log of logs) {
      if (!log.q1 || !log.q2 || !log.q3) {
        toastError(`Jawab ketiga pertanyaan evaluasi untuk log ${log.kode_referensi}.`);
        return;
      }
      if (!isLogImpacted(log) && !log.alasan_tidak_terdampak?.trim()) {
        toastError(
          `Alasan wajib diisi untuk log ${log.kode_referensi} yang ditandai TIDAK TERDAMPAK.`,
        );
        return;
      }
    }

    const body = {
      usage_logs: logs.map((log) => ({
        id: log.id,
        q1: log.q1,
        q2: log.q2,
        q3: log.q3,
        alasan_tidak_terdampak: isLogImpacted(log) ? "" : log.alasan_tidak_terdampak.trim(),
      })),
    };
    // ttd boleh kosong bila akun sudah punya tanda tangan tersimpan di backend.
    if (selectedReview.evaluasi_ttd_pengelola) body.ttd = selectedReview.evaluasi_ttd_pengelola;

    submitStage(() => peninjauanApi.evaluasiDampak(selectedReview.id, body));
  }

  // Simpan Tahap 3: Tindakan per Laporan yang Terdampak
  function handleSaveStage3() {
    if (!selectedReview) return;
    const impactedLogs = (selectedReview.usage_logs || []).filter(isLogImpacted);

    for (const log of impactedLogs) {
      if (!log.tindakan_laporan) {
        toastError(`Pilih tindakan laporan untuk ${log.kode_referensi}.`);
        return;
      }
      if (log.tindakan_laporan === "DIBIARKAN" && !log.keterangan_tindakan?.trim()) {
        toastError(`Penjelasan wajib diisi untuk ${log.kode_referensi} yang dibiarkan.`);
        return;
      }
    }

    submitStage(() =>
      peninjauanApi.tindakanLaporan(selectedReview.id, {
        usage_logs: impactedLogs.map((log) => ({
          id: log.id,
          tindakan_laporan: log.tindakan_laporan,
          keterangan_tindakan:
            log.tindakan_laporan === "DIBIARKAN" ? log.keterangan_tindakan.trim() : "",
        })),
      }),
    );
  }

  // Simpan Tahap 4: Penetapan Sebab Penyimpangan.
  // Status alat tidak berubah di tahap ini (tetap Do Not Use sampai review Manager Lab).
  function handleSaveStage4() {
    if (!selectedReview) return;
    if (!selectedReview.sebab_penyimpangan) {
      toastError("Pilih sebab penyimpangan terlebih dahulu (Alat, Personel, Metode, atau Bahan Acuan).");
      return;
    }

    const isCauseAlat = selectedReview.sebab_penyimpangan === "Alat";
    if (isCauseAlat && !selectedReview.tingkat_ketidaksesuaian) {
      toastError("Tingkat ketidaksesuaian wajib dipilih apabila Penyebab = Alat.");
      return;
    }
    if (!isCauseAlat && !selectedReview.alasan_pelepasan?.trim()) {
      toastError("Alasan pelepasan wajib diisi apabila penyebab bukan alat.");
      return;
    }

    const body = {
      sebab_penyimpangan: selectedReview.sebab_penyimpangan,
      tingkat_ketidaksesuaian: isCauseAlat ? selectedReview.tingkat_ketidaksesuaian : "",
      uraian_ketidaksesuaian: (selectedReview.uraian_ketidaksesuaian || "").trim(),
      alasan_pelepasan: isCauseAlat ? "" : selectedReview.alasan_pelepasan.trim(),
    };
    if (selectedReview.keputusan_penyebab_ttd) body.ttd = selectedReview.keputusan_penyebab_ttd;

    submitStage(() => peninjauanApi.sebabPenyimpangan(selectedReview.id, body));
  }

  // Simpan Tahap 5: Tindakan Korektif & Jalur Keluar, lalu ajukan ke Manager Lab
  function handleSaveStage5() {
    if (!selectedReview) return;
    const isCauseAlat = selectedReview.sebab_penyimpangan === "Alat";

    if (!selectedReview.usulan_korektif) {
      toastError("Pilih usulan tindakan korektif terlebih dahulu.");
      return;
    }
    if (selectedReview.usulan_korektif === "TIDAK_PENGECUALIAN") {
      if (selectedReview.korektif_wajib) {
        toastError("Tindakan korektif wajib karena ada laporan yang diamandemen, ditarik, atau diganti.");
        return;
      }
      if (!selectedReview.alasan_tanpa_korektif?.trim()) {
        toastError("Alasan tidak perlu tindakan korektif (dengan pengecualian) wajib diisi.");
        return;
      }
    }
    if (isCauseAlat) {
      if (!selectedReview.alat_masih_digunakan) {
        toastError("Pilih apakah alat masih digunakan.");
        return;
      }
      if (selectedReview.alat_masih_digunakan === "YA" && !selectedReview.alat_diperbaiki) {
        toastError("Pilih apakah alat diperbaiki terlebih dahulu.");
        return;
      }
    }

    submitStage(() =>
      peninjauanApi.tindakLanjut(selectedReview.id, {
        usulan_korektif: selectedReview.usulan_korektif,
        alasan_tanpa_korektif:
          selectedReview.usulan_korektif === "TIDAK_PENGECUALIAN"
            ? selectedReview.alasan_tanpa_korektif.trim()
            : "",
        alat_masih_digunakan: isCauseAlat ? selectedReview.alat_masih_digunakan : "",
        alat_diperbaiki:
          isCauseAlat && selectedReview.alat_masih_digunakan === "YA"
            ? selectedReview.alat_diperbaiki
            : "",
      }),
    );
  }

  // Review Manager Lab: Setujui (butuh tanda tangan) atau Kembalikan (butuh catatan + tahap).
  function handleReview(setuju) {
    if (!selectedReview) return;
    const catatan = reviewForm.catatan.trim();

    if (setuju) {
      const body = { setuju: true, catatan };
      if (reviewForm.ttd) body.ttd = reviewForm.ttd;
      submitStage(() => peninjauanApi.review(selectedReview.id, body));
      return;
    }

    if (!catatan) {
      toastError("Catatan wajib diisi saat mengembalikan laporan ke Pengelola.");
      return;
    }
    if (!reviewForm.kembali_ke_tahap) {
      toastError("Pilih tahap yang harus diperbaiki Pengelola.");
      return;
    }
    submitStage(() =>
      peninjauanApi.review(selectedReview.id, {
        setuju: false,
        catatan,
        kembali_ke_tahap: reviewForm.kembali_ke_tahap,
      }),
    );
  }

  // Baris BELUM_DIBUKA: buka dialog sebelum memanggil POST /api/peninjauan/buka.
  function handleOpenBuka(row) {
    setBukaTarget(row);
    setBukaForm({ pemicu_kode: "", pemicu_detail: "" });
  }

  async function handleSubmitBuka() {
    if (!bukaTarget || saving) return;
    const perluPilihPemicu = !bukaTarget.pemicu_kode;
    const uraianWajib = perluPilihPemicu && !bukaTarget.verifikasi_id;
    const uraian = bukaForm.pemicu_detail.trim();

    if (perluPilihPemicu && !bukaForm.pemicu_kode) {
      toastError("Pilih kode pemicu (T1–T10) terlebih dahulu.");
      return;
    }
    if (uraianWajib && !uraian) {
      toastError("Uraian pemicu wajib diisi karena tidak ada verifikasi yang ditolak.");
      return;
    }

    const body = { peralatan_id: bukaTarget.peralatan?.id };
    if (perluPilihPemicu) {
      body.pemicu_kode = bukaForm.pemicu_kode;
      if (uraian) body.pemicu_detail = uraian;
    }

    setSaving(true);
    try {
      const res = await peninjauanApi.buka(body);
      setBukaTarget(null);
      applyDetail(res?.data);
      if (res?.message) success(res.message);
      loadReviews();
    } catch (err) {
      toastError(err.message || "Gagal membuka tinjauan.");
      if (err.status === 409) {
        setBukaTarget(null);
        loadReviews();
      }
    } finally {
      setSaving(false);
    }
  }

  // Cetak Lembar Peninjauan Peralatan
  function openPrintWindow() {
    const win = window.open("", "_blank", "width=920,height=820");
    if (!win) {
      toastError("Pop-up cetak diblokir browser. Izinkan pop-up untuk mencetak lembar peninjauan.");
    }
    return win;
  }

  function handlePrintReport(review) {
    const win = openPrintWindow();
    if (win) writePrintDocument(win, review);
  }

  // Dari daftar: data baris belum memuat log dan isian tahap, jadi ambil detail dulu.
  // Jendela dibuka lebih dulu agar tidak diblokir browser sebagai pop-up.
  async function handlePrintFromList(row) {
    if (!row.id) return;
    const win = openPrintWindow();
    if (!win) return;
    win.document.write("<p style=\"font-family:Arial,sans-serif\">Memuat data peninjauan...</p>");
    try {
      const detail = await fetchDetail(row.id);
      if (!detail) throw new Error("Detail peninjauan tidak ditemukan.");
      win.document.open();
      writePrintDocument(win, detail);
    } catch (err) {
      win.close();
      toastError(err.message || "Gagal memuat data untuk dicetak.");
    }
  }

  function writePrintDocument(win, review) {
    const logs = review.usage_logs || [];
    const p = review.peralatan || {};
    const bukti = review.bukti_kelayakan;
    const impactedCount = logs.filter(isLogImpacted).length;
    const rujukan =
      review.rujukan_label ||
      (review.sebab_penyimpangan
        ? computeRujukanLabel(review.alat_masih_digunakan, review.alat_diperbaiki, review.sebab_penyimpangan)
        : "-");

    const rowsHtml = logs
      .map((l, idx) => {
        const imp = isLogImpacted(l);
        return `
          <tr>
            <td style="text-align:center">${idx + 1}</td>
            <td><strong>${l.kode_referensi}</strong><br/><span style="font-size:10px;color:#475569">${l.tanggal}</span></td>
            <td>${formatPeminjam(l)}<br/><span style="font-size:10px;color:#475569">${l.kegiatan}</span></td>
            <td style="text-align:center">P1: ${l.q1} | P2: ${l.q2} | P3: ${l.q3}</td>
            <td style="text-align:center;font-weight:bold;color:${imp ? "#b91c1c" : "#15803d"}">
              ${imp ? "TERDAMPAK" : "TIDAK TERDAMPAK"}
            </td>
            <td>${imp ? `Tindakan: <strong>${REPORT_ACTION_OPTIONS.find((o) => o.value === l.tindakan_laporan)?.label || l.tindakan_laporan || "-"}</strong>${l.keterangan_tindakan ? ` — ${l.keterangan_tindakan}` : ""}` : `Alasan: ${l.alasan_tidak_terdampak || "-"}`}</td>
          </tr>
        `;
      })
      .join("");

    win.document.write(`
      <!doctype html>
      <html>
      <head>
        <title>Lembar Peninjauan Peralatan — ${review.kode_tinjauan}</title>
        <style>
          body { font-family: Arial, sans-serif; font-size: 11.5px; color: #0f172a; padding: 24px; }
          h2 { margin: 0 0 4px; color: #991b1b; }
          .sub { font-size: 11px; color: #475569; margin-bottom: 16px; }
          .section { font-weight: bold; background: #f1f5f9; padding: 6px 10px; border-left: 4px solid #e30613; margin: 14px 0 8px; text-transform: uppercase; font-size: 11px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 10px; }
          th, td { border: 1px solid #cbd5e1; padding: 6px 8px; text-align: left; vertical-align: top; }
          th { background: #f8fafc; font-size: 11px; }
        </style>
      </head>
      <body>
        <h2>LEMBAR PENINJAUAN PERALATAN</h2>
        <div class="sub">Kode Tinjauan: <strong>${review.kode_tinjauan}</strong> &bull; Tanggal Masuk: ${formatTanggal(review.tanggal_masuk)} &bull; Status: <strong>${STATUS_META[review.status_tinjauan]?.label || review.status_label || review.status_tinjauan}</strong></div>

        <div class="section">1. Identitas Peralatan & Pemicu Peninjauan</div>
        <table>
          <tr>
            <th width="22%">Nama Peralatan</th><td width="28%">${p.nama_peralatan || "-"}</td>
            <th width="22%">No. Aset / No. Seri</th><td width="28%">${p.nomor_aset || "-"} / ${p.nomor_seri || "-"}</td>
          </tr>
          <tr>
            <th>Laboratorium / Ruangan</th><td>${p.lab || "-"}${p.ruangan ? ` (${p.ruangan})` : ""}</td>
            <th>Rentang Evaluasi Log</th><td>${p.tgl_kondisi_normal_terakhir ? formatTanggal(p.tgl_kondisi_normal_terakhir) : "Belum ada bukti kelayakan"} s/d ${formatTanggal(p.tgl_do_not_use)}</td>
          </tr>
          <tr>
            <th>Status Alat</th><td colspan="3"><strong>${p.status_alat || "-"}</strong></td>
          </tr>
          <tr>
            <th>Pemicu (T1–T10)</th><td colspan="3"><strong>${getPemicuLabel(review)}</strong><br/>${review.pemicu_detail || "-"}</td>
          </tr>
          <tr>
            <th>Bukti Kelayakan Sah Terakhir</th><td colspan="3">${bukti ? `<strong>${bukti.jenis_label || bukti.jenis}</strong> — No. ${bukti.nomor || "-"}, tanggal ${formatTanggal(bukti.tanggal)}` : "Belum ada bukti kelayakan tercatat"}</td>
          </tr>
        </table>

        <div class="section">2. Evaluasi Dampak Log Pemakaian & Peminjaman (${impactedCount} Terdampak dari ${logs.length} Log)</div>
        <table>
          <thead>
            <tr>
              <th width="4%">No</th>
              <th width="18%">No. Referensi & Tanggal</th>
              <th width="26%">Peminjam & Kegiatan</th>
              <th width="18%">Jawaban 3 Pertanyaan</th>
              <th width="14%">Status Dampak</th>
              <th width="20%">Alasan / Tindakan Laporan</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>

        <div class="section">3. Sebab Penyimpangan & Keputusan Tindak Lanjut</div>
        <table>
          <tr>
            <th width="25%">Sebab Penyimpangan</th>
            <td width="25%"><strong>${review.sebab_penyimpangan || "-"}</strong></td>
            <th width="25%">${review.sebab_penyimpangan === "Alat" ? "Tingkat Ketidaksesuaian" : "Alasan Pelepasan"}</th>
            <td width="25%">${review.sebab_penyimpangan === "Alat" ? `<strong>${review.tingkat_ketidaksesuaian || "-"}</strong> (${review.uraian_ketidaksesuaian || "-"})` : review.alasan_pelepasan || "-"}</td>
          </tr>
          <tr>
            <th>Usulan Tindakan Korektif</th>
            <td>${review.usulan_korektif === "TIDAK_PENGECUALIAN" ? `Tidak (Dengan Pengecualian): ${review.alasan_tanpa_korektif || "-"}` : review.usulan_korektif === "YA" ? "Ya" : "-"}</td>
            <th>Rujukan Tindak Lanjut</th>
            <td><strong>${rujukan}</strong></td>
          </tr>
          <tr>
            <th>Catatan Review Manager Lab</th>
            <td colspan="3">${review.catatan_manager_review || "-"}</td>
          </tr>
        </table>
        <script>window.onload = function() { window.print(); };</script>
      </body>
      </html>
    `);
    win.document.close();
  }

  return (
    <div className="page-container fade-in-up">
      {/* 1. HEADER HALAMAN */}
      <div
        className="page-header"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "flex-start",
          flexWrap: "wrap",
          gap: "var(--sp-4)",
          marginBottom: "var(--sp-4)",
        }}
      >
        <div>
          <h1 className="page-title" style={{ margin: 0 }}>
            Modul Peninjauan Peralatan
          </h1>
          <p className="page-subtitle" style={{ marginTop: 4 }}>
            Evaluasi dampak riwayat pemakaian/peminjaman, penetapan sebab penyimpangan, dan keputusan tindak lanjut peralatan berstatus Do Not Use.
          </p>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={loadReviews}
            disabled={loadingList}
            style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
          >
            <RotateCcw size={14} /> {loadingList ? "Memuat..." : "Muat Ulang"}
          </button>
        </div>
      </div>

      {/* 2. ALUR PROSES PENINJAUAN — SWIMLANE FLOWCHART */}
      <WorkflowGuide
        title="Alur Proses Peninjauan Peralatan (TLKM13/IK/014)"
        description="Ikuti 5 tahapan peninjauan peralatan sejak alat berstatus Do Not Use hingga review laporan oleh Manager Lab."
        steps={[
          {
            title: "Deteksi Pemicu (T1–T10)",
            description:
              "Alat dengan pemicu T1–T10 masuk daftar peninjauan. Kasus dibuka otomatis dari pengembalian, atau dibuka Pengelola lewat tombol Buka Tinjauan.",
          },
          {
            title: "Evaluasi Dampak Log",
            description:
              "Pengelola menjawab 3 pertanyaan pada tiap baris log pemakaian/peminjaman lalu menandatangani.",
          },
          {
            title: "Tindakan Laporan Terdampak",
            description:
              "Jika ada log terdampak, ditetapkan tindakan per laporan (Dibiarkan dengan penjelasan, Amandemen, Ditarik, Diganti, Diuji ulang).",
          },
          {
            title: "Penetapan Sebab Penyimpangan",
            description:
              "Menetapkan penyebab (Alat, Personel, Metode, Bahan Acuan). Status alat tetap Do Not Use sampai laporan disetujui.",
          },
          {
            title: "Tindak Lanjut & Review Laporan",
            description:
              "Pengelola menentukan tindakan korektif dan jalur keluar lalu mengajukan ke Manager Lab; Manager Lab menyetujui atau mengembalikan laporan.",
          },
        ]}
      />

      {/* KARTU RINGKASAN STATUS */}
      <div className="stats-grid" style={{ marginBottom: "var(--sp-4)" }}>
        {[
          { key: "BELUM_DIBUKA", label: "Belum Dibuka", value: summary.belumDibuka, accent: "red", icon: <ShieldAlert size={20} /> },
          { key: "BERJALAN", label: "Sedang Ditinjau (Tahap 2–5)", value: summary.berjalan, accent: "amber", icon: <ClipboardCheck size={20} /> },
          { key: "MENUNGGU_REVIEW_MANAGER", label: "Menunggu Review Manager Lab", value: summary.menungguReview, accent: "blue", icon: <FileCheck size={20} /> },
          { key: "SELESAI", label: "Selesai Ditinjau", value: summary.selesai, accent: "green", icon: <CheckCircle2 size={20} /> },
        ].map((card) => (
          <div key={card.key} className={`stat-card accent-${card.accent}`}>
            <div className={`stat-icon ${card.accent}`}>{card.icon}</div>
            <div className="stat-value">
              {loadingList ? <div className="skeleton skeleton-stat" /> : card.value}
            </div>
            <div className="stat-label">{card.label}</div>
          </div>
        ))}
      </div>

      {/* 3. FILTER & PENCARIAN */}
      <TableFilters
        fields={[
          {
            type: "search",
            id: "review-f011-search",
            label: "Cari peralatan",
            placeholder: "Kode tinjauan, nama alat, atau nomor aset...",
            value: searchQuery,
            onChange: (e) => setSearchQuery(e.target.value),
          },
          {
            type: "select",
            id: "review-f011-trigger",
            label: "Pemicu (T1–T10)",
            placeholder: "Semua pemicu",
            placeholderValue: "SEMUA",
            value: triggerFilter,
            onChange: (e) => setTriggerFilter(e.target.value),
            options: TRIGGER_OPTIONS.map((t) => ({
              value: t.code,
              label: t.label,
            })),
          },
          {
            type: "select",
            id: "review-f011-status",
            label: "Tahap Peninjauan",
            placeholder: "Semua tahap",
            placeholderValue: "SEMUA",
            value: statusFilter,
            onChange: (e) => setStatusFilter(e.target.value),
            options: Object.entries(STATUS_META).map(([value, meta]) => ({
              value,
              label: meta.label,
            })),
          },
        ]}
        actions={
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setSearchQuery("");
              setTriggerFilter("SEMUA");
              setStatusFilter("SEMUA");
            }}
            title="Reset filter"
            aria-label="Reset filter peninjauan"
          >
            <RotateCcw size={16} />
          </button>
        }
      />

      {/* 5. TABEL DAFTAR PENINJAUAN */}
      <div
        className="card"
        style={{ overflow: "hidden", marginBottom: "var(--sp-5)" }}
      >
        <div className="table-responsive">
          <table
            className="table"
            style={{ width: "100%", borderCollapse: "collapse" }}
          >
            <thead>
              <tr
                style={{
                  background: "#f8fafc",
                  borderBottom: "1.5px solid #e2e8f0",
                  textAlign: "left",
                }}
              >
                <th style={{ padding: "12px 16px", fontSize: "12px", fontWeight: 600, color: "#475569" }}>
                  Kode & Tanggal
                </th>
                <th style={{ padding: "12px 16px", fontSize: "12px", fontWeight: 600, color: "#475569" }}>
                  Peralatan
                </th>
                <th style={{ padding: "12px 16px", fontSize: "12px", fontWeight: 600, color: "#475569" }}>
                  Pemicu (T1–T10)
                </th>
                <th style={{ padding: "12px 16px", fontSize: "12px", fontWeight: 600, color: "#475569" }}>
                  Status Alat
                </th>
                <th style={{ padding: "12px 16px", fontSize: "12px", fontWeight: 600, color: "#475569" }}>
                  Rujukan
                </th>
                <th style={{ padding: "12px 16px", fontSize: "12px", fontWeight: 600, color: "#475569" }}>
                  Status
                </th>
                <th style={{ padding: "12px 16px", fontSize: "12px", fontWeight: 600, color: "#475569", textAlign: "center" }}>
                  Aksi
                </th>
              </tr>
            </thead>
            <tbody>
              {paginatedReviews.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    style={{
                      textAlign: "center",
                      padding: "var(--sp-6)",
                      color: "#94a3b8",
                    }}
                  >
                    {loadingList
                      ? "Memuat data peninjauan..."
                      : listError
                        ? <span style={{ color: "#b91c1c" }}>{listError}</span>
                        : reviews.length === 0
                          ? "Belum ada peralatan dalam peninjauan."
                          : "Tidak ada data peninjauan peralatan yang cocok dengan filter."}
                  </td>
                </tr>
              ) : (
                paginatedReviews.map((rev) => {
                  const meta = STATUS_META[rev.status_tinjauan] || {
                    label: rev.status_label || rev.status_tinjauan,
                    color: "#475569",
                    bg: "#f1f5f9",
                    border: "#e2e8f0",
                  };
                  const p = rev.peralatan || {};
                  const statusAlatStyle = getStatusAlatStyle(p.status_alat);
                  const isBelumDibuka = rev.status_tinjauan === "BELUM_DIBUKA";
                  const isPending = rev.status_tinjauan !== "SELESAI";
                  const isLoadingDetail = loadingDetailId === rev.id;

                  return (
                    <tr
                      key={rev.id ? `kasus-${rev.id}` : `alat-${p.id}`}
                      style={{
                        borderBottom: "1px solid #e2e8f0",
                        background: isPending ? "#fffbeb" : "#ffffff",
                      }}
                    >
                      {/* 1. Kode & Tanggal */}
                      <td style={{ padding: "12px 16px", verticalAlign: "top" }}>
                        <div style={{ fontWeight: 700, color: isBelumDibuka ? "#94a3b8" : "#0f172a", fontSize: "13px", fontStyle: isBelumDibuka ? "italic" : "normal" }}>
                          {rev.kode_tinjauan || "Belum ada kasus"}
                        </div>
                        <div style={{ fontSize: "11px", color: "#64748b", marginTop: 2 }}>
                          {isBelumDibuka
                            ? `Do Not Use sejak: ${formatTanggal(p.tgl_do_not_use)}`
                            : `Masuk: ${formatTanggal(rev.tanggal_masuk)}`}
                        </div>
                      </td>

                      {/* 2. Peralatan */}
                      <td style={{ padding: "12px 16px", verticalAlign: "top" }}>
                        <div style={{ fontWeight: 600, color: "#0f172a", fontSize: "13px" }}>
                          {p.nama_peralatan || "-"}
                        </div>
                        <div style={{ fontSize: "11.5px", color: "#475569", marginTop: 2 }}>
                          <code>{p.nomor_aset || "-"}</code> &bull; SN: {p.nomor_seri || "-"}
                        </div>
                        <div style={{ fontSize: "11px", color: "#64748b", marginTop: 2 }}>
                          {p.lab || "-"}
                          {p.ruangan ? ` (${p.ruangan})` : ""}
                        </div>
                      </td>

                      {/* 3. Pemicu */}
                      <td style={{ padding: "12px 16px", verticalAlign: "top", maxWidth: 260 }}>
                        <span
                          style={{
                            display: "inline-block",
                            fontSize: "11px",
                            fontWeight: 700,
                            background: "#fef2f2",
                            color: "#b91c1c",
                            border: "1px solid #fecaca",
                            padding: "2px 8px",
                            borderRadius: 6,
                            marginBottom: 4,
                          }}
                        >
                          {rev.pemicu_kode ? `Pemicu ${rev.pemicu_kode}` : "Pemicu belum ditentukan"}
                        </span>
                        {rev.pemicu_kode && (
                          <div style={{ fontSize: "11.5px", fontWeight: 600, color: "#7f1d1d", lineHeight: 1.35 }}>
                            {getPemicuLabel(rev)}
                          </div>
                        )}
                        {rev.pemicu_detail && (
                          <div style={{ fontSize: "11.5px", color: "#334155", lineHeight: 1.35, marginTop: 2 }}>
                            {rev.pemicu_detail}
                          </div>
                        )}
                      </td>

                      {/* 4. Status Alat (apa adanya dari backend) */}
                      <td style={{ padding: "12px 16px", verticalAlign: "top" }}>
                        <span
                          style={{
                            display: "inline-block",
                            fontSize: "11px",
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: 6,
                            background: statusAlatStyle.bg,
                            color: statusAlatStyle.color,
                          }}
                        >
                          {p.status_alat || "-"}
                        </span>
                        {p.status_verifikasi && (
                          <div style={{ fontSize: "11px", color: "#64748b", marginTop: 4 }}>
                            Verifikasi: {p.status_verifikasi}
                          </div>
                        )}
                      </td>

                      {/* 5. Rujukan */}
                      <td style={{ padding: "12px 16px", verticalAlign: "top" }}>
                        <span
                          style={{
                            fontSize: "12px",
                            fontWeight: rev.rujukan_label ? 600 : 400,
                            color: rev.rujukan_label ? "#991b1b" : "#94a3b8",
                          }}
                        >
                          {rev.rujukan_label || "Belum ditetapkan"}
                        </span>
                      </td>

                      {/* 6. Status */}
                      <td style={{ padding: "12px 16px", verticalAlign: "top" }}>
                        <span
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 5,
                            fontSize: "11.5px",
                            fontWeight: 700,
                            padding: "4px 10px",
                            borderRadius: 999,
                            color: meta.color,
                            background: meta.bg,
                            border: `1px solid ${meta.border}`,
                          }}
                        >
                          {meta.label}
                        </span>
                      </td>

                      {/* 7. Aksi */}
                      <td style={{ padding: "12px 16px", verticalAlign: "top", textAlign: "center" }}>
                        <div
                          style={{
                            display: "flex",
                            flexDirection: "column",
                            gap: 6,
                            alignItems: "center",
                          }}
                        >
                          {isBelumDibuka ? (
                            userIsPengelola ? (
                              <button
                                type="button"
                                className="btn btn-primary btn-sm"
                                onClick={() => handleOpenBuka(rev)}
                                style={{
                                  width: "126px",
                                  justifyContent: "center",
                                  fontSize: "12px",
                                  height: "28px",
                                }}
                              >
                                <ShieldAlert size={13} /> Buka Tinjauan
                              </button>
                            ) : (
                              <span style={{ fontSize: "11.5px", color: "#64748b", maxWidth: 140, lineHeight: 1.35 }}>
                                Menunggu dibuka Pengelola
                              </span>
                            )
                          ) : (
                          <>
                          <button
                            type="button"
                            className="btn btn-primary btn-sm"
                            onClick={() => handleOpenModal(rev)}
                            disabled={isLoadingDetail}
                            style={{
                              width: "126px",
                              justifyContent: "center",
                              fontSize: "12px",
                              height: "28px",
                            }}
                          >
                            {isLoadingDetail ? (
                              "Memuat..."
                            ) : rev.status_tinjauan === "SELESAI" ? (
                              <>
                                <Eye size={13} /> Detail
                              </>
                            ) : (
                              <>
                                <ClipboardCheck size={13} /> Tinjau Alat
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handlePrintFromList(rev)}
                            style={{
                              width: "126px",
                              justifyContent: "center",
                              fontSize: "12px",
                              height: "28px",
                              color: "#1d4ed8",
                              borderColor: "#bfdbfe",
                              background: "#eff6ff",
                              fontWeight: 600,
                            }}
                          >
                            <Printer size={13} /> Cetak
                          </button>
                          </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <Pagination
          totalItems={filteredReviews.length}
          currentPage={pagination.currentPage}
          onPageChange={pagination.setCurrentPage}
          startIndex={pagination.startIndex}
          endIndex={pagination.endIndex}
          totalPages={pagination.totalPages}
        />
      </div>

      {/* 6. MODAL LEMBAR PENINJAUAN PERALATAN */}
      {selectedReview &&
        createPortal(
          <div
            className="modal-overlay"
            onClick={closeModal}
          >
            <div
              className="modal"
              onClick={(e) => e.stopPropagation()}
              style={{
                maxWidth: "980px",
                width: "96%",
                maxHeight: "92vh",
                display: "flex",
                flexDirection: "column",
                overflow: "hidden",
              }}
            >
              {/* Modal Header */}
              <div className="modal-header">
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <ShieldAlert size={20} style={{ color: "#e30613" }} />
                    <h3 className="modal-title" style={{ margin: 0 }}>
                      Lembar Peninjauan Peralatan — {selectedReview.kode_tinjauan}
                    </h3>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        padding: "2px 8px",
                        borderRadius: 999,
                        background: STATUS_META[selectedReview.status_tinjauan]?.bg,
                        color: STATUS_META[selectedReview.status_tinjauan]?.color,
                      }}
                    >
                      {STATUS_META[selectedReview.status_tinjauan]?.label}
                    </span>
                  </div>
                  <p
                    className="page-subtitle"
                    style={{ margin: "4px 0 0", fontSize: "var(--text-xs)" }}
                  >
                    {selectedReview.peralatan?.nama_peralatan} ({selectedReview.peralatan?.nomor_aset}) &bull;{" "}
                    {selectedReview.peralatan?.lab}
                    {selectedReview.peralatan?.ruangan ? ` — ${selectedReview.peralatan.ruangan}` : ""}
                  </p>
                </div>
                <button
                  type="button"
                  className="modal-close"
                  onClick={closeModal}
                  aria-label="Tutup"
                >
                  <X size={18} />
                </button>
              </div>

              {/* Modal Body */}
              <div className="modal-body" style={{ overflowY: "auto", padding: "var(--sp-4)" }}>
                {/* Laporan dikembalikan Manager Lab: tampilkan alasannya */}
                {TAHAP_BERJALAN.includes(selectedReview.status_tinjauan) &&
                  selectedReview.review_at &&
                  selectedReview.catatan_manager_review && (
                    <div
                      style={{
                        background: "#fffbeb",
                        border: "1.5px solid #fcd34d",
                        borderRadius: 10,
                        padding: "10px 14px",
                        marginBottom: "var(--sp-4)",
                        fontSize: "12px",
                        color: "#78350f",
                        display: "flex",
                        gap: 8,
                        alignItems: "flex-start",
                      }}
                    >
                      <AlertTriangle size={16} style={{ flexShrink: 0, marginTop: 1 }} />
                      <div>
                        <strong>Laporan dikembalikan oleh Manager Lab</strong>
                        {selectedReview.review_oleh?.name ? ` (${selectedReview.review_oleh.name})` : ""}
                        {` pada ${formatTanggal(selectedReview.review_at)}.`}
                        <div style={{ marginTop: 2 }}>Catatan: {selectedReview.catatan_manager_review}</div>
                      </div>
                    </div>
                  )}

                {/* Ringkasan Pemicu (T1-T10) & Bukti Kelayakan */}
                <div
                  style={{
                    background: "#fef2f2",
                    border: "1.5px solid #fecaca",
                    borderRadius: 10,
                    padding: "12px 16px",
                    marginBottom: "var(--sp-4)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: 8,
                      marginBottom: 8,
                    }}
                  >
                    <div
                      style={{
                        fontSize: "12px",
                        fontWeight: 800,
                        color: "#991b1b",
                        textTransform: "uppercase",
                        display: "flex",
                        alignItems: "center",
                        gap: 6,
                      }}
                    >
                      <AlertOctagon size={16} /> Pemicu Peninjauan & Bukti Kelayakan
                    </div>
                    <span
                      style={{
                        fontSize: "11px",
                        fontWeight: 700,
                        background: getStatusAlatStyle(selectedReview.peralatan?.status_alat).bg,
                        color: getStatusAlatStyle(selectedReview.peralatan?.status_alat).color,
                        border: "1px solid #fca5a5",
                        padding: "2px 10px",
                        borderRadius: 6,
                      }}
                    >
                      Status Alat: {selectedReview.peralatan?.status_alat || "-"}
                    </span>
                  </div>

                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))",
                      gap: 12,
                      fontSize: "12px",
                    }}
                  >
                    <div
                      style={{
                        background: "#ffffff",
                        padding: "10px 12px",
                        borderRadius: 8,
                        border: "1px solid #fee2e2",
                      }}
                    >
                      <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>
                        Pemicu (T1 – T10)
                      </div>
                      <div style={{ fontWeight: 700, color: "#991b1b", marginTop: 2 }}>
                        {getPemicuLabel(selectedReview)}
                      </div>
                      <div style={{ color: "#334155", marginTop: 4, lineHeight: 1.4 }}>
                        {selectedReview.pemicu_detail || "-"}
                      </div>
                      {selectedReview.pelapor?.name && (
                        <div style={{ fontSize: "11px", color: "#64748b", marginTop: 4 }}>
                          Pelapor: {selectedReview.pelapor.name}
                        </div>
                      )}
                    </div>

                    <div
                      style={{
                        background: "#ffffff",
                        padding: "10px 12px",
                        borderRadius: 8,
                        border: "1px solid #fee2e2",
                      }}
                    >
                      <div style={{ fontSize: "11px", color: "#64748b", fontWeight: 600 }}>
                        Bukti Kelayakan Sah Terakhir
                      </div>
                      {selectedReview.bukti_kelayakan ? (
                        <>
                          <div style={{ fontWeight: 700, color: "#0f172a", marginTop: 2 }}>
                            {selectedReview.bukti_kelayakan.jenis_label || selectedReview.bukti_kelayakan.jenis}
                          </div>
                          <div style={{ fontSize: "11px", color: "#64748b", marginTop: 2 }}>
                            No. {selectedReview.bukti_kelayakan.nomor || "-"} &bull; Tanggal{" "}
                            {formatTanggal(selectedReview.bukti_kelayakan.tanggal)}
                          </div>
                          <div style={{ color: "#334155", marginTop: 4, lineHeight: 1.4 }}>
                            Tanggal bukti ini menjadi awal rentang log yang dievaluasi.
                          </div>
                        </>
                      ) : (
                        <div style={{ color: "#334155", marginTop: 4, lineHeight: 1.4 }}>
                          Belum ada bukti kelayakan tercatat; semua peminjaman sebelum kasus dibuka dievaluasi.
                        </div>
                      )}

                      {/* Pilih bukti lain dari kandidat (hanya Pengelola di Tahap 2) */}
                      {canEditStage("TAHAP_2_EVALUASI_LOG") &&
                        (selectedReview.kandidat_bukti_kelayakan || []).length > 0 && (
                          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
                            <select
                              className="form-input"
                              value={buktiPilihan}
                              onChange={(e) => setBuktiPilihan(e.target.value)}
                              aria-label="Pilih bukti kelayakan sah terakhir"
                              style={{ fontSize: "12px", padding: "4px 8px", flex: 1, minWidth: 180 }}
                            >
                              <option value="">-- Ganti bukti kelayakan --</option>
                              {selectedReview.kandidat_bukti_kelayakan.map((b) => (
                                <option key={`${b.jenis}:${b.referensi_id}`} value={`${b.jenis}:${b.referensi_id}`}>
                                  {b.jenis_label || b.jenis} — {b.nomor || "tanpa nomor"} ({formatTanggal(b.tanggal)})
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={handleGantiBukti}
                              disabled={!buktiPilihan || saving}
                              style={{ fontSize: "12px" }}
                            >
                              Gunakan Bukti Ini
                            </button>
                          </div>
                        )}
                    </div>
                  </div>
                </div>

                {/* Navigasi Tab Langkah Peninjauan (Agar Mudah Menguji Seluruh Cabang Flowchart) */}
                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    flexWrap: "wrap",
                    marginBottom: "var(--sp-4)",
                    paddingBottom: 10,
                    borderBottom: "1px solid #e2e8f0",
                  }}
                >
                  {[
                    {
                      stage: 2,
                      title: "Evaluasi Dampak Log (Pengelola)",
                      done: Boolean(selectedReview.evaluasi_at),
                    },
                    {
                      stage: 3,
                      title: "Tindakan Laporan Terdampak",
                      done: Boolean(selectedReview.langkah3_dikonfirmasi),
                    },
                    {
                      stage: 4,
                      title: "Sebab Penyimpangan",
                      done: Boolean(selectedReview.keputusan_penyebab_at),
                    },
                    {
                      stage: 5,
                      title: "Tindak Lanjut & Review Laporan",
                      done: selectedReview.status_tinjauan === "SELESAI",
                    },
                  ].map((tab, idx) => {
                    const isActive = activeTabStage === tab.stage;
                    return (
                      <button
                        key={tab.stage}
                        type="button"
                        onClick={() => setActiveTabStage(tab.stage)}
                        style={{
                          display: "inline-flex",
                          alignItems: "center",
                          gap: 8,
                          padding: "8px 14px",
                          borderRadius: 8,
                          fontSize: "12px",
                          fontWeight: 700,
                          cursor: "pointer",
                          border: isActive
                            ? "1.5px solid #e30613"
                            : "1px solid #cbd5e1",
                          background: isActive
                            ? "#fff5f5"
                            : tab.done
                              ? "#f0fdf4"
                              : "#ffffff",
                          color: isActive
                            ? "#b91c1c"
                            : tab.done
                              ? "#166534"
                              : "#334155",
                        }}
                      >
                        <span
                          style={{
                            width: 20,
                            height: 20,
                            borderRadius: "50%",
                            display: "inline-flex",
                            alignItems: "center",
                            justifyContent: "center",
                            fontSize: "11px",
                            background: isActive
                              ? "#e30613"
                              : tab.done
                                ? "#16a34a"
                                : "#e2e8f0",
                            color: isActive || tab.done ? "#ffffff" : "#475569",
                          }}
                        >
                          {tab.done ? "✓" : idx + 1}
                        </span>
                        {tab.title}
                      </button>
                    );
                  })}
                </div>

                {/* ============================================================== */}
                {/* TAB 2: EVALUASI DAMPAK LOG PEMAKAIAN & PEMINJAMAN              */}
                {/* ============================================================== */}
                {activeTabStage === 2 && (
                  <div>
                  <fieldset disabled={!canEditStage("TAHAP_2_EVALUASI_LOG") || saving} style={FIELDSET_RESET}>
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 8,
                        marginBottom: 10,
                      }}
                    >
                      <div>
                        <h4 style={{ margin: 0, fontSize: "14px", color: "#0f172a" }}>
                          Log Pemakaian & Peminjaman Sejak Kondisi Normal Terakhir (
                          {selectedReview.peralatan?.tgl_kondisi_normal_terakhir
                            ? formatTanggal(selectedReview.peralatan.tgl_kondisi_normal_terakhir)
                            : "belum ada bukti kelayakan"}
                          ) hingga Do Not Use ({formatTanggal(selectedReview.peralatan?.tgl_do_not_use)})
                        </h4>
                        <div style={{ fontSize: "12px", color: "#64748b", marginTop: 2 }}>
                          Jawab 3 pertanyaan evaluasi pada setiap baris log. Jika terdapat minimal satu jawaban{" "}
                          <strong>&quot;Ya&quot;</strong> atau <strong>&quot;Belum Diketahui&quot;</strong>, sistem otomatis menandai log sebagai{" "}
                          <strong style={{ color: "#b91c1c" }}>TERDAMPAK</strong>.
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "flex", flexDirection: "column", gap: 12, marginBottom: 16 }}>
                      {(selectedReview.usage_logs || []).length === 0 && (
                        <div
                          style={{
                            background: "#f1f5f9",
                            border: "1px dashed #cbd5e1",
                            borderRadius: 10,
                            padding: "12px 14px",
                            fontSize: "12px",
                            color: "#64748b",
                          }}
                        >
                          Tidak ada log peminjaman dalam rentang evaluasi.
                        </div>
                      )}
                      {(selectedReview.usage_logs || []).map((log, index) => {
                        const impacted = isLogImpacted(log);
                        return (
                          <div
                            key={log.id}
                            style={{
                              border: impacted ? "1.5px solid #fca5a5" : "1.5px solid #86efac",
                              background: impacted ? "#fff5f5" : "#f0fdf4",
                              borderRadius: 10,
                              padding: "12px 14px",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                flexWrap: "wrap",
                                gap: 8,
                                marginBottom: 10,
                              }}
                            >
                              <div>
                                <span style={{ fontWeight: 700, fontSize: "13px", color: "#0f172a" }}>
                                  #{index + 1} &bull; {log.kode_referensi}
                                </span>
                                <span style={{ fontSize: "12px", color: "#475569", marginLeft: 8 }}>
                                  ({log.tanggal}) &mdash; {formatPeminjam(log)}
                                </span>
                                <div style={{ fontSize: "12px", color: "#334155", marginTop: 2 }}>
                                  Kegiatan: <strong>{log.kegiatan}</strong>
                                </div>
                              </div>
                              <span
                                style={{
                                  fontSize: "11.5px",
                                  fontWeight: 800,
                                  padding: "4px 10px",
                                  borderRadius: 999,
                                  background: impacted ? "#dc2626" : "#16a34a",
                                  color: "#ffffff",
                                }}
                              >
                                {impacted ? "TERDAMPAK" : "TIDAK TERDAMPAK"}
                              </span>
                            </div>

                            {/* 3 Pertanyaan per baris log */}
                            <div
                              style={{
                                background: "#ffffff",
                                borderRadius: 8,
                                padding: "10px 12px",
                                border: "1px solid #e2e8f0",
                                display: "flex",
                                flexDirection: "column",
                                gap: 8,
                              }}
                            >
                              {EVALUATION_QUESTIONS.map((q) => (
                                <div
                                  key={q.key}
                                  style={{
                                    display: "flex",
                                    justifyContent: "space-between",
                                    alignItems: "center",
                                    flexWrap: "wrap",
                                    gap: 8,
                                    fontSize: "12px",
                                    paddingBottom: 6,
                                    borderBottom: "1px dashed #e2e8f0",
                                  }}
                                >
                                  <span style={{ color: "#1e293b", flex: 1, minWidth: 240 }}>
                                    {q.label}
                                  </span>
                                  <div style={{ display: "flex", gap: 12 }}>
                                    {["Ya", "Tidak", "Belum Diketahui"].map((opt) => (
                                      <label
                                        key={opt}
                                        style={{
                                          display: "inline-flex",
                                          alignItems: "center",
                                          gap: 4,
                                          cursor: "pointer",
                                          fontWeight: log[q.key] === opt ? 700 : 400,
                                          color:
                                            log[q.key] === opt
                                              ? opt === "Tidak"
                                                ? "#15803d"
                                                : "#b91c1c"
                                              : "#475569",
                                        }}
                                      >
                                        <input
                                          type="radio"
                                          name={`${log.id}-${q.key}`}
                                          checked={log[q.key] === opt}
                                          onChange={() =>
                                            handleUpdateLogAnswer(log.id, q.key, opt)
                                          }
                                        />
                                        {opt}
                                      </label>
                                    ))}
                                  </div>
                                </div>
                              ))}

                              {/* Jika TIDAK TERDAMPAK -> Wajib isi alasan sesuai flowchart */}
                              {!impacted && (
                                <div style={{ marginTop: 4 }}>
                                  <label
                                    style={{
                                      display: "block",
                                      fontSize: "11.5px",
                                      fontWeight: 700,
                                      color: "#166534",
                                      marginBottom: 4,
                                    }}
                                  >
                                    Alasan Dinyatakan Tidak Terdampak{" "}
                                    <span style={{ color: "#dc2626" }}>*</span>
                                  </label>
                                  <input
                                    type="text"
                                    className="form-input"
                                    value={log.alasan_tidak_terdampak}
                                    onChange={(e) =>
                                      handleUpdateLogAnswer(
                                        log.id,
                                        "alasan_tidak_terdampak",
                                        e.target.value,
                                      )
                                    }
                                    placeholder="Jelaskan alasan teknis mengapa laporan/log pemakaian ini tidak terdampak..."
                                    style={{ fontSize: "12px", padding: "6px 10px" }}
                                  />
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Tanda Tangan Lembar Evaluasi Dampak oleh Pengelola Peralatan */}
                    <div
                      style={{
                        background: "#f8fafc",
                        border: "1px solid #cbd5e1",
                        borderRadius: 10,
                        padding: "14px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: 8,
                        }}
                      >
                        <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#0f172a" }}>
                          Pengesahan Lembar Evaluasi Dampak (Pengelola Peralatan)
                        </div>
                      </div>
                      <SignatureField
                        label="Tanda Tangan Pengelola Peralatan"
                        required={false}
                        value={selectedReview.evaluasi_ttd_pengelola}
                        onChange={(sig) =>
                          updateSelectedReview((r) => ({
                            ...r,
                            evaluasi_ttd_pengelola: sig,
                          }))
                        }
                        savedSignature={savedSignature}
                        onRestore={() =>
                          updateSelectedReview((r) => ({
                            ...r,
                            evaluasi_ttd_pengelola: savedSignature,
                          }))
                        }
                      />
                      <div style={{ fontSize: "11px", color: "#64748b", marginTop: 4 }}>
                        Boleh dikosongkan bila akun Anda sudah punya tanda tangan tersimpan di sistem.
                      </div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "flex-end",
                          marginTop: 12,
                        }}
                      >
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={handleSaveStage2}
                        >
                          <CheckCircle2 size={15} /> {saving ? "Menyimpan..." : "Tandatangani Evaluasi Dampak"}
                        </button>
                      </div>
                    </div>
                  </fieldset>
                  </div>
                )}

                {/* ============================================================== */}
                {/* TAB 3: TINDAKAN PER LAPORAN YANG TERDAMPAK                     */}
                {/* ============================================================== */}
                {activeTabStage === 3 && (
                  <div>
                  <fieldset disabled={!canEditStage("TAHAP_3_TINDAKAN_LAPORAN") || saving} style={FIELDSET_RESET}>
                    {(selectedReview.usage_logs || []).filter(isLogImpacted).length === 0 ? (
                      <div
                        style={{
                          background: "#f0fdf4",
                          border: "1.5px solid #86efac",
                          borderRadius: 10,
                          padding: "16px",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          flexWrap: "wrap",
                          gap: 12,
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                          <CheckCircle2 size={24} style={{ color: "#16a34a" }} />
                          <div>
                            <div style={{ fontWeight: 700, color: "#166534", fontSize: "13px" }}>
                              Tidak Ada Log / Laporan yang Terdampak
                            </div>
                            <div style={{ fontSize: "12px", color: "#15803d", marginTop: 2 }}>
                              Sesuai percabangan flowchart (&quot;Apakah ada yang TERDAMPAK? = Tidak&quot;), tahap tindakan per laporan otomatis dilewati dan langsung menuju Penetapan Sebab Penyimpangan.
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary btn-sm"
                          onClick={() => setActiveTabStage(4)}
                        >
                          Lanjut ke Sebab Penyimpangan <ArrowRight size={14} />
                        </button>
                      </div>
                    ) : (
                      <div>
                        <h4 style={{ margin: "0 0 4px", fontSize: "14px", color: "#0f172a" }}>
                          Penetapan Tindakan per Laporan yang Terdampak
                        </h4>
                        <p style={{ margin: "0 0 12px", fontSize: "12px", color: "#64748b" }}>
                          Pilih tindakan untuk setiap laporan yang berstatus <strong>TERDAMPAK</strong> (Dibiarkan dengan penjelasan, Amandemen, Ditarik, Diganti, atau Diuji ulang), lalu konfirmasi selesai.
                        </p>

                        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
                          {(selectedReview.usage_logs || [])
                            .filter(isLogImpacted)
                            .map((log, idx) => (
                              <div
                                key={log.id}
                                style={{
                                  background: "#fff5f5",
                                  border: "1.5px solid #fecaca",
                                  borderRadius: 10,
                                  padding: "12px 14px",
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  flexWrap: "wrap",
                                  gap: 12,
                                }}
                              >
                                <div style={{ flex: 1, minWidth: 260 }}>
                                  <div style={{ fontWeight: 700, fontSize: "13px", color: "#991b1b" }}>
                                    Laporan Terdampak #{idx + 1}: {log.kode_referensi}
                                  </div>
                                  <div style={{ fontSize: "12px", color: "#334155", marginTop: 2 }}>
                                    {formatPeminjam(log)} &bull; {log.tanggal}
                                  </div>
                                  <div style={{ fontSize: "11.5px", color: "#475569", marginTop: 2 }}>
                                    Kegiatan: {log.kegiatan}
                                  </div>
                                </div>

                                <div style={{ minWidth: 240 }}>
                                  <label
                                    style={{
                                      display: "block",
                                      fontSize: "11px",
                                      fontWeight: 700,
                                      color: "#991b1b",
                                      marginBottom: 4,
                                    }}
                                  >
                                    Tindakan atas Laporan <span style={{ color: "#dc2626" }}>*</span>
                                  </label>
                                  <select
                                    className="form-input"
                                    value={log.tindakan_laporan}
                                    onChange={(e) =>
                                      handleUpdateLogAnswer(
                                        log.id,
                                        "tindakan_laporan",
                                        e.target.value,
                                      )
                                    }
                                    style={{ fontSize: "12px", padding: "6px 10px" }}
                                  >
                                    <option value="">-- Pilih Tindakan Laporan --</option>
                                    {REPORT_ACTION_OPTIONS.map((opt) => (
                                      <option key={opt.value} value={opt.value}>
                                        {opt.label}
                                      </option>
                                    ))}
                                  </select>
                                  {log.tindakan_laporan === "DIBIARKAN" && (
                                    <div style={{ marginTop: 8 }}>
                                      <label
                                        style={{
                                          display: "block",
                                          fontSize: "11px",
                                          fontWeight: 700,
                                          color: "#991b1b",
                                          marginBottom: 4,
                                        }}
                                      >
                                        Penjelasan <span style={{ color: "#dc2626" }}>*</span>
                                      </label>
                                      <textarea
                                        rows={2}
                                        className="form-input"
                                        value={log.keterangan_tindakan || ""}
                                        onChange={(e) =>
                                          handleUpdateLogAnswer(
                                            log.id,
                                            "keterangan_tindakan",
                                            e.target.value,
                                          )
                                        }
                                        placeholder="Jelaskan mengapa laporan ini dibiarkan, mis. selisih masih dalam ketidakpastian laporan..."
                                        style={{ fontSize: "12px" }}
                                      />
                                    </div>
                                  )}
                                </div>
                              </div>
                            ))}
                        </div>

                        <div style={{ display: "flex", justifyContent: "flex-end" }}>
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={handleSaveStage3}
                          >
                            <CheckCircle2 size={15} /> {saving ? "Menyimpan..." : "Konfirmasi Tindakan Laporan Selesai"}
                          </button>
                        </div>
                      </div>
                    )}
                  </fieldset>
                  </div>
                )}

                {/* ============================================================== */}
                {/* TAB 4: PENETAPAN SEBAB PENYIMPANGAN                            */}
                {/* ============================================================== */}
                {activeTabStage === 4 && (
                  <div>
                  <fieldset disabled={!canEditStage("TAHAP_4_SEBAB_PENYIMPANGAN") || saving} style={FIELDSET_RESET}>
                    <h4 style={{ margin: "0 0 4px", fontSize: "14px", color: "#0f172a" }}>
                      Penetapan Sebab Penyimpangan
                    </h4>
                    <p style={{ margin: "0 0 12px", fontSize: "12px", color: "#64748b" }}>
                      Pilih sumber penyebab penyimpangan. Sesuai flowchart: jika <strong>Penyebab = Alat</strong> maka isi tingkat ketidaksesuaian; jika <strong>bukan Alat</strong> maka isi alasan pelepasan. Status alat <strong>tidak berubah</strong> di tahap ini: tetap Do Not Use sampai Manager Lab menyetujui laporan dan alat lolos verifikasi.
                    </p>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                        gap: 10,
                        marginBottom: 16,
                      }}
                    >
                      {CAUSE_OPTIONS.map((item) => {
                        const selected = selectedReview.sebab_penyimpangan === item.value;
                        return (
                          <div
                            key={item.value}
                            onClick={() => {
                              // div tidak ikut dinonaktifkan oleh fieldset, jadi cek manual.
                              if (!canEditStage("TAHAP_4_SEBAB_PENYIMPANGAN") || saving) return;
                              updateSelectedReview((r) => ({
                                ...r,
                                sebab_penyimpangan: item.value,
                              }));
                            }}
                            style={{
                              padding: "12px",
                              borderRadius: 10,
                              cursor: canEditStage("TAHAP_4_SEBAB_PENYIMPANGAN") ? "pointer" : "default",
                              border: selected
                                ? "2px solid #e30613"
                                : "1px solid #cbd5e1",
                              background: selected ? "#fff5f5" : "#ffffff",
                            }}
                          >
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                fontWeight: 700,
                                fontSize: "13px",
                                color: selected ? "#b91c1c" : "#0f172a",
                              }}
                            >
                              <span>Penyebab: {item.label}</span>
                              <input
                                type="radio"
                                checked={selected}
                                onChange={() => {}}
                              />
                            </div>
                            <div
                              style={{
                                fontSize: "11.5px",
                                color: "#475569",
                                marginTop: 4,
                                lineHeight: 1.35,
                              }}
                            >
                              {item.desc}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Percabangan Flowchart: Penyebab = Alat? */}
                    {selectedReview.sebab_penyimpangan === "Alat" && (
                      <div
                        style={{
                          background: "#fff5f5",
                          border: "1.5px solid #fecaca",
                          borderRadius: 10,
                          padding: "14px",
                          marginBottom: 16,
                        }}
                      >
                        <div
                          style={{
                            fontSize: "12.5px",
                            fontWeight: 700,
                            color: "#991b1b",
                            marginBottom: 10,
                          }}
                        >
                          Cabang Flowchart: Penyebab = Alat
                        </div>
                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                            gap: 12,
                          }}
                        >
                          <div>
                            <label
                              style={{
                                display: "block",
                                fontSize: "12px",
                                fontWeight: 600,
                                color: "#0f172a",
                                marginBottom: 4,
                              }}
                            >
                              Tingkat Ketidaksesuaian <span style={{ color: "#dc2626" }}>*</span>
                            </label>
                            <select
                              className="form-input"
                              value={selectedReview.tingkat_ketidaksesuaian}
                              onChange={(e) =>
                                updateSelectedReview((r) => ({
                                  ...r,
                                  tingkat_ketidaksesuaian: e.target.value,
                                }))
                              }
                              style={{ fontSize: "12px" }}
                            >
                              <option value="">-- Pilih Tingkat Ketidaksesuaian --</option>
                              <option value="Minor">Minor (Penyimpangan kecil / dapat dikoreksi faktor koreksi)</option>
                              <option value="Mayor">Mayor (Melampaui batas toleransi fungsi utama)</option>
                              <option value="Kritis">Kritis (Kerusakan perangkat keras / tidak layak pakai)</option>
                            </select>
                          </div>
                          <div>
                            <label
                              style={{
                                display: "block",
                                fontSize: "12px",
                                fontWeight: 600,
                                color: "#0f172a",
                                marginBottom: 4,
                              }}
                            >
                              Uraian Teknis Ketidaksesuaian Alat
                            </label>
                            <input
                              type="text"
                              className="form-input"
                              value={selectedReview.uraian_ketidaksesuaian}
                              onChange={(e) =>
                                updateSelectedReview((r) => ({
                                  ...r,
                                  uraian_ketidaksesuaian: e.target.value,
                                }))
                              }
                              placeholder="Uraian komponen atau parameter alat yang mengalami ketidaksesuaian..."
                              style={{ fontSize: "12px" }}
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    {selectedReview.sebab_penyimpangan &&
                      selectedReview.sebab_penyimpangan !== "Alat" && (
                        <div
                          style={{
                            background: "#f0fdf4",
                            border: "1.5px solid #86efac",
                            borderRadius: 10,
                            padding: "14px",
                            marginBottom: 16,
                          }}
                        >
                          <div
                            style={{
                              fontSize: "12.5px",
                              fontWeight: 700,
                              color: "#166534",
                              marginBottom: 6,
                            }}
                          >
                            Cabang Flowchart: Penyebab Bukan Alat ({selectedReview.sebab_penyimpangan}) — Rujukan otomatis Verifikasi Peralatan
                          </div>
                          <label
                            style={{
                              display: "block",
                              fontSize: "12px",
                              fontWeight: 600,
                              color: "#14532d",
                              marginBottom: 4,
                            }}
                          >
                            Alasan Pelepasan{" "}
                            <span style={{ color: "#dc2626" }}>*</span>
                          </label>
                          <textarea
                            rows={2}
                            className="form-input"
                            value={selectedReview.alasan_pelepasan}
                            onChange={(e) =>
                              updateSelectedReview((r) => ({
                                ...r,
                                alasan_pelepasan: e.target.value,
                              }))
                            }
                            placeholder="Jelaskan bukti bahwa peralatan dalam kondisi baik dan penyimpangan murni berasal dari faktor non-alat..."
                            style={{ fontSize: "12px" }}
                          />
                        </div>
                      )}

                    {/* Tanda Tangan Keputusan Penyebab */}
                    <div
                      style={{
                        background: "#f8fafc",
                        border: "1px solid #cbd5e1",
                        borderRadius: 10,
                        padding: "14px",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          marginBottom: 8,
                        }}
                      >
                        <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#0f172a" }}>
                          Pengesahan Keputusan Penyebab Penyimpangan
                        </div>
                      </div>
                      <SignatureField
                        label="Tanda Tangan Keputusan Penyebab"
                        required={false}
                        value={selectedReview.keputusan_penyebab_ttd}
                        onChange={(sig) =>
                          updateSelectedReview((r) => ({
                            ...r,
                            keputusan_penyebab_ttd: sig,
                          }))
                        }
                        savedSignature={savedSignature}
                        onRestore={() =>
                          updateSelectedReview((r) => ({
                            ...r,
                            keputusan_penyebab_ttd: savedSignature,
                          }))
                        }
                      />
                      <div style={{ fontSize: "11px", color: "#64748b", marginTop: 4 }}>
                        Boleh dikosongkan bila akun Anda sudah punya tanda tangan tersimpan di sistem.
                      </div>
                      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 12 }}>
                        <button
                          type="button"
                          className="btn btn-primary"
                          onClick={handleSaveStage4}
                        >
                          <CheckCircle2 size={15} /> {saving ? "Menyimpan..." : "Rekam Keputusan Penyebab & Lanjut ke Tindak Lanjut"}
                        </button>
                      </div>
                    </div>
                  </fieldset>
                  </div>
                )}

                {/* ============================================================== */}
                {/* TAB 5: TINDAK LANJUT (PENGELOLA) & REVIEW MANAGER LAB          */}
                {/* ============================================================== */}
                {activeTabStage === 5 && (() => {
                  const isCauseAlat = selectedReview.sebab_penyimpangan === "Alat";
                  const canEdit5 = canEditStage("TAHAP_5_TINDAK_LANJUT");
                  const sudahDiajukan = ["MENUNGGU_REVIEW_MANAGER", "SELESAI"].includes(
                    selectedReview.status_tinjauan,
                  );
                  const canReview =
                    Boolean(selectedReview.akses?.manager) &&
                    selectedReview.status_tinjauan === "MENUNGGU_REVIEW_MANAGER";
                  const rujukanTampil =
                    selectedReview.rujukan_label ||
                    computeRujukanLabel(
                      selectedReview.alat_masih_digunakan,
                      selectedReview.alat_diperbaiki,
                      selectedReview.sebab_penyimpangan,
                    );
                  const radioLabel = (enabled) => ({
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 6,
                    cursor: enabled ? "pointer" : "not-allowed",
                  });

                  return (
                  <div>
                    <h4 style={{ margin: "0 0 4px", fontSize: "14px", color: "#0f172a" }}>
                      Keputusan Tindakan Korektif, Jalur Keluar, & Review Laporan
                    </h4>
                    <p style={{ margin: "0 0 14px", fontSize: "12px", color: "#64748b" }}>
                      Pengelola menentukan usulan tindakan korektif dan kelanjutan penggunaan peralatan, lalu mengajukan laporan ke Manager Lab untuk direview.
                    </p>

                    <fieldset disabled={!canEdit5 || saving} style={FIELDSET_RESET}>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                        gap: 14,
                        marginBottom: 16,
                      }}
                    >
                      {/* Diamond 1: Mengusulkan tindakan korektif? */}
                      <div
                        style={{
                          background: "#ffffff",
                          border: "1px solid #cbd5e1",
                          borderRadius: 10,
                          padding: "12px 14px",
                        }}
                      >
                        <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#0f172a", marginBottom: 8 }}>
                          1. Mengusulkan Tindakan Korektif? <span style={{ color: "#dc2626" }}>*</span>
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 6, fontSize: "12px" }}>
                          <label style={radioLabel(canEdit5)}>
                            <input
                              type="radio"
                              name="usulan_korektif"
                              checked={selectedReview.usulan_korektif === "YA"}
                              onChange={() =>
                                updateSelectedReview((r) => ({ ...r, usulan_korektif: "YA" }))
                              }
                            />
                            <strong>Ya</strong> — Usulkan tindakan korektif
                          </label>
                          <label
                            style={{
                              ...radioLabel(canEdit5 && !selectedReview.korektif_wajib),
                              color: selectedReview.korektif_wajib ? "#94a3b8" : undefined,
                            }}
                          >
                            <input
                              type="radio"
                              name="usulan_korektif"
                              disabled={Boolean(selectedReview.korektif_wajib)}
                              checked={selectedReview.usulan_korektif === "TIDAK_PENGECUALIAN"}
                              onChange={() =>
                                updateSelectedReview((r) => ({
                                  ...r,
                                  usulan_korektif: "TIDAK_PENGECUALIAN",
                                }))
                              }
                            />
                            <strong>Tidak (Dengan Pengecualian)</strong>
                          </label>
                        </div>

                        {selectedReview.korektif_wajib && (
                          <div
                            style={{
                              marginTop: 8,
                              fontSize: "11.5px",
                              color: "#92400e",
                              background: "#fffbeb",
                              border: "1px solid #fde68a",
                              borderRadius: 6,
                              padding: "6px 8px",
                            }}
                          >
                            Tindakan korektif wajib karena ada laporan yang diamandemen, ditarik, atau diganti.
                          </div>
                        )}

                        {selectedReview.usulan_korektif === "TIDAK_PENGECUALIAN" && (
                          <div style={{ marginTop: 10 }}>
                            <label
                              style={{
                                display: "block",
                                fontSize: "11.5px",
                                fontWeight: 700,
                                color: "#991b1b",
                                marginBottom: 4,
                              }}
                            >
                              Alasan Tidak Perlu Tindakan Korektif <span style={{ color: "#dc2626" }}>*</span>
                            </label>
                            <textarea
                              rows={2}
                              className="form-input"
                              value={selectedReview.alasan_tanpa_korektif || ""}
                              onChange={(e) =>
                                updateSelectedReview((r) => ({
                                  ...r,
                                  alasan_tanpa_korektif: e.target.value,
                                }))
                              }
                              placeholder="Jelaskan alasan pengecualian mengapa tidak diperlukan tindakan korektif..."
                              style={{ fontSize: "12px" }}
                            />
                          </div>
                        )}
                      </div>

                      {/* Diamond 2 & 3: hanya bila penyebab = Alat */}
                      {isCauseAlat ? (
                        <div
                          style={{
                            background: "#ffffff",
                            border: "1px solid #cbd5e1",
                            borderRadius: 10,
                            padding: "12px 14px",
                          }}
                        >
                          <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#0f172a", marginBottom: 8 }}>
                            2. Apakah Alat Masih Digunakan? <span style={{ color: "#dc2626" }}>*</span>
                          </div>
                          <div style={{ display: "flex", gap: 16, fontSize: "12px", marginBottom: 12 }}>
                            <label style={radioLabel(canEdit5)}>
                              <input
                                type="radio"
                                name="alat_masih_digunakan"
                                checked={selectedReview.alat_masih_digunakan === "YA"}
                                onChange={() =>
                                  updateSelectedReview((r) => ({ ...r, alat_masih_digunakan: "YA" }))
                                }
                              />
                              <strong>Ya (Masih Digunakan)</strong>
                            </label>
                            <label style={radioLabel(canEdit5)}>
                              <input
                                type="radio"
                                name="alat_masih_digunakan"
                                checked={selectedReview.alat_masih_digunakan === "TIDAK"}
                                onChange={() =>
                                  updateSelectedReview((r) => ({
                                    ...r,
                                    alat_masih_digunakan: "TIDAK",
                                    alat_diperbaiki: "",
                                  }))
                                }
                              />
                              <strong>Tidak (Hapus Peralatan)</strong>
                            </label>
                          </div>

                          {selectedReview.alat_masih_digunakan === "YA" && (
                            <div style={{ paddingTop: 10, borderTop: "1px dashed #cbd5e1" }}>
                              <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#0f172a", marginBottom: 8 }}>
                                3. Apakah Alat Diperbaiki Terlebih Dahulu? <span style={{ color: "#dc2626" }}>*</span>
                              </div>
                              <div style={{ display: "flex", gap: 16, fontSize: "12px" }}>
                                <label style={radioLabel(canEdit5)}>
                                  <input
                                    type="radio"
                                    name="alat_diperbaiki"
                                    checked={selectedReview.alat_diperbaiki === "YA"}
                                    onChange={() =>
                                      updateSelectedReview((r) => ({ ...r, alat_diperbaiki: "YA" }))
                                    }
                                  />
                                  <strong>Ya (Perlu Perbaikan)</strong>
                                </label>
                                <label style={radioLabel(canEdit5)}>
                                  <input
                                    type="radio"
                                    name="alat_diperbaiki"
                                    checked={selectedReview.alat_diperbaiki === "TIDAK"}
                                    onChange={() =>
                                      updateSelectedReview((r) => ({ ...r, alat_diperbaiki: "TIDAK" }))
                                    }
                                  />
                                  <strong>Tidak (Langsung Verifikasi)</strong>
                                </label>
                              </div>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div
                          style={{
                            background: "#f1f5f9",
                            border: "1px solid #cbd5e1",
                            borderRadius: 10,
                            padding: "12px 14px",
                            fontSize: "12px",
                            color: "#64748b",
                          }}
                        >
                          Penyebab bukan alat ({selectedReview.sebab_penyimpangan || "belum ditetapkan"}), jadi pertanyaan kelanjutan penggunaan alat tidak diperlukan. Rujukan otomatis <strong>Verifikasi Peralatan</strong>.
                        </div>
                      )}
                    </div>
                    </fieldset>

                    {/* Rujukan tindak lanjut */}
                    <div
                      style={{
                        background: "#fff5f5",
                        border: "1.5px solid #fca5a5",
                        borderRadius: 10,
                        padding: "12px 16px",
                        marginBottom: 16,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        flexWrap: "wrap",
                        gap: 12,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: "11px", fontWeight: 700, color: "#991b1b", textTransform: "uppercase" }}>
                          Rujukan Tindak Lanjut {selectedReview.rujukan_label ? "" : "(pratinjau)"}
                        </div>
                        <div style={{ fontSize: "15px", fontWeight: 800, color: "#0f172a", marginTop: 2 }}>
                          {rujukanTampil}
                        </div>
                        {selectedReview.status_tinjauan === "SELESAI" && (
                          <div style={{ fontSize: "11.5px", color: "#475569", marginTop: 2 }}>
                            Status alat sekarang: <strong>{selectedReview.peralatan?.status_alat || "-"}</strong>
                          </div>
                        )}
                      </div>
                      {selectedReview.status_tinjauan === "SELESAI" &&
                        selectedReview.rujukan !== "PENGHAPUSAN" && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => {
                              closeModal();
                              onNavigate?.("/verifikasi");
                            }}
                            style={{ fontSize: "12px" }}
                          >
                            Buka Modul Verifikasi <ArrowRight size={13} />
                          </button>
                        )}
                    </div>

                    {sudahDiajukan && selectedReview.diajukan_at && (
                      <div style={{ fontSize: "11.5px", color: "#64748b", marginBottom: 12 }}>
                        Diajukan ke Manager Lab
                        {selectedReview.diajukan_oleh?.name ? ` oleh ${selectedReview.diajukan_oleh.name}` : ""} pada{" "}
                        {formatTanggal(selectedReview.diajukan_at)}.
                      </div>
                    )}

                    {/* Review Manager Lab */}
                    {canReview && (
                      <div
                        style={{
                          background: "#f8fafc",
                          border: "1px solid #cbd5e1",
                          borderRadius: 10,
                          padding: "14px",
                          marginBottom: 14,
                        }}
                      >
                        <div style={{ fontSize: "12.5px", fontWeight: 700, color: "#0f172a", marginBottom: 8 }}>
                          Review Laporan oleh Manager Lab
                        </div>
                        <fieldset disabled={saving} style={FIELDSET_RESET}>
                          <label
                            style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#0f172a", marginBottom: 4 }}
                          >
                            Catatan Review <span style={{ fontWeight: 400, color: "#64748b" }}>(wajib bila dikembalikan)</span>
                          </label>
                          <textarea
                            rows={2}
                            className="form-input"
                            value={reviewForm.catatan}
                            onChange={(e) => setReviewForm((f) => ({ ...f, catatan: e.target.value }))}
                            placeholder="Catatan persetujuan, atau alasan laporan dikembalikan..."
                            style={{ fontSize: "12px", marginBottom: 10 }}
                          />

                          <label
                            style={{ display: "block", fontSize: "12px", fontWeight: 600, color: "#0f172a", marginBottom: 4 }}
                          >
                            Kembalikan ke Tahap <span style={{ fontWeight: 400, color: "#64748b" }}>(wajib bila dikembalikan)</span>
                          </label>
                          <select
                            className="form-input"
                            value={reviewForm.kembali_ke_tahap}
                            onChange={(e) => setReviewForm((f) => ({ ...f, kembali_ke_tahap: e.target.value }))}
                            style={{ fontSize: "12px", marginBottom: 10 }}
                          >
                            <option value="">-- Pilih tahap yang harus diperbaiki --</option>
                            {KEMBALI_KE_TAHAP_OPTIONS.filter(
                              (opt) => !opt.butuhTerdampak || selectedReview.jumlah_terdampak > 0,
                            ).map((opt) => (
                              <option key={opt.value} value={opt.value}>
                                {opt.label}
                              </option>
                            ))}
                          </select>

                          <SignatureField
                            label="Tanda Tangan Manager Lab (wajib bila disetujui)"
                            required={false}
                            value={reviewForm.ttd}
                            onChange={(sig) => setReviewForm((f) => ({ ...f, ttd: sig }))}
                            savedSignature={savedSignature}
                            onRestore={() => setReviewForm((f) => ({ ...f, ttd: savedSignature }))}
                          />
                          <div style={{ fontSize: "11px", color: "#64748b", marginTop: 4 }}>
                            Tanda tangan boleh dikosongkan bila akun Anda sudah punya tanda tangan tersimpan di sistem.
                          </div>
                        </fieldset>
                      </div>
                    )}

                    {/* Hasil review terakhir (setelah selesai) */}
                    {selectedReview.status_tinjauan === "SELESAI" && (
                      <div
                        style={{
                          background: "#f0fdf4",
                          border: "1px solid #86efac",
                          borderRadius: 10,
                          padding: "10px 14px",
                          marginBottom: 14,
                          fontSize: "12px",
                          color: "#166534",
                        }}
                      >
                        Disetujui Manager Lab
                        {selectedReview.review_oleh?.name ? ` (${selectedReview.review_oleh.name})` : ""}
                        {selectedReview.review_at ? ` pada ${formatTanggal(selectedReview.review_at)}` : ""}.
                        {selectedReview.catatan_manager_review && (
                          <div style={{ marginTop: 2 }}>Catatan: {selectedReview.catatan_manager_review}</div>
                        )}
                      </div>
                    )}

                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        flexWrap: "wrap",
                        gap: 10,
                      }}
                    >
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => handlePrintReport(selectedReview)}
                        style={{
                          color: "#1d4ed8",
                          borderColor: "#bfdbfe",
                          background: "#eff6ff",
                          fontWeight: 600,
                        }}
                      >
                        <Printer size={15} /> Cetak Lembar Peninjauan
                      </button>

                      <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                        {canEdit5 && (
                          <button
                            type="button"
                            className="btn btn-primary"
                            onClick={handleSaveStage5}
                            disabled={saving}
                          >
                            <FileCheck size={15} /> {saving ? "Mengajukan..." : "Ajukan ke Manager Lab"}
                          </button>
                        )}
                        {canReview && (
                          <>
                            <button
                              type="button"
                              className="btn btn-secondary"
                              onClick={() => handleReview(false)}
                              disabled={saving}
                            >
                              <RotateCcw size={15} /> Kembalikan ke Pengelola
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary"
                              onClick={() => handleReview(true)}
                              disabled={saving}
                            >
                              <CheckCircle2 size={15} /> {saving ? "Menyimpan..." : "Setujui Laporan"}
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  );
                })()}
              </div>

              {/* Modal Footer */}
              <div className="modal-footer verification-review-footer">
                <div style={{ fontSize: "11.5px", color: "#64748b", marginRight: "auto" }}>
                  Lembar Peninjauan Peralatan (TLKM13/IK/014) &bull; Klik tab tahapan untuk melihat isian setiap langkah.
                </div>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={closeModal}
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}

      {/* DIALOG BUKA TINJAUAN (baris BELUM_DIBUKA) */}
      {bukaTarget &&
        createPortal(
          <div className="modal-overlay" onClick={() => !saving && setBukaTarget(null)}>
            <div
              className="modal"
              onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: "560px", width: "94%" }}
            >
              <div className="modal-header">
                <div>
                  <h3 className="modal-title" style={{ margin: 0 }}>
                    Buka Tinjauan Peralatan
                  </h3>
                  <p className="page-subtitle" style={{ margin: "4px 0 0", fontSize: "var(--text-xs)" }}>
                    {bukaTarget.peralatan?.nama_peralatan} ({bukaTarget.peralatan?.nomor_aset}) &bull;{" "}
                    {bukaTarget.peralatan?.lab}
                  </p>
                </div>
                <button
                  type="button"
                  className="modal-close"
                  onClick={() => setBukaTarget(null)}
                  disabled={saving}
                  aria-label="Tutup"
                >
                  <X size={18} />
                </button>
              </div>

              <div className="modal-body" style={{ padding: "var(--sp-4)", fontSize: "12px" }}>
                {bukaTarget.pemicu_detail && (
                  <div
                    style={{
                      background: "#fef2f2",
                      border: "1px solid #fecaca",
                      borderRadius: 8,
                      padding: "8px 10px",
                      marginBottom: 12,
                      color: "#7f1d1d",
                      lineHeight: 1.4,
                    }}
                  >
                    {bukaTarget.pemicu_detail}
                  </div>
                )}

                <label style={{ display: "block", fontWeight: 600, color: "#0f172a", marginBottom: 4 }}>
                  Kode Pemicu (T1–T10) {!bukaTarget.pemicu_kode && <span style={{ color: "#dc2626" }}>*</span>}
                </label>
                {bukaTarget.pemicu_kode ? (
                  <div
                    className="form-input"
                    style={{ background: "#f1f5f9", color: "#64748b", marginBottom: 12 }}
                  >
                    {getPemicuLabel(bukaTarget)} (ditentukan otomatis)
                  </div>
                ) : (
                  <>
                    <select
                      className="form-input"
                      value={bukaForm.pemicu_kode}
                      onChange={(e) => setBukaForm((f) => ({ ...f, pemicu_kode: e.target.value }))}
                      disabled={saving}
                      style={{ fontSize: "12px", marginBottom: 12 }}
                    >
                      <option value="">-- Pilih kode pemicu --</option>
                      {TRIGGER_OPTIONS.map((t) => (
                        <option key={t.code} value={t.code}>
                          {t.label}
                        </option>
                      ))}
                    </select>

                    <label style={{ display: "block", fontWeight: 600, color: "#0f172a", marginBottom: 4 }}>
                      Uraian Pemicu{" "}
                      {bukaTarget.verifikasi_id ? (
                        <span style={{ fontWeight: 400, color: "#64748b" }}>(opsional, ditambahkan ke uraian verifikasi)</span>
                      ) : (
                        <span style={{ color: "#dc2626" }}>*</span>
                      )}
                    </label>
                    <textarea
                      rows={3}
                      className="form-input"
                      value={bukaForm.pemicu_detail}
                      onChange={(e) => setBukaForm((f) => ({ ...f, pemicu_detail: e.target.value }))}
                      disabled={saving}
                      placeholder="Uraikan temuan yang menjadi pemicu peninjauan..."
                      style={{ fontSize: "12px" }}
                    />
                  </>
                )}
                <div style={{ marginTop: 10, color: "#64748b", lineHeight: 1.4 }}>
                  Setelah dibuka, kasus masuk Tahap 2 (Evaluasi Dampak Log) dan semua Pengelola di lab pemilik alat mendapat notifikasi.
                </div>
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setBukaTarget(null)}
                  disabled={saving}
                >
                  Batal
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSubmitBuka}
                  disabled={saving}
                >
                  <ShieldAlert size={15} /> {saving ? "Membuka..." : "Buka Tinjauan"}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
