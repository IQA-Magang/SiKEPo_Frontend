import { useState } from "react";
import { ClipboardCheck, Eye, FileText, History, Printer } from "lucide-react";
import { usePagination } from "../../../shared/components/ui/Pagination.jsx";
import {
  exportVerificationPdf,
  exportVerificationWord,
} from "../../../shared/lib/verificationPdf.js";
import { getEquipmentId } from "../../../shared/services/api.js";
import { Button, Tabs } from "../../../shared/components/ui/index.js";
import WorkflowGuide from "../../../shared/components/ui/WorkflowGuide.jsx";
import { ACTIVITY_OPTIONS, getActivityLabel } from "../verificationData.js";
import VerificationHistoryTable from "./VerificationHistoryTable.jsx";
import PendingVerificationTable from "./PendingVerificationTable.jsx";
import ReviewVerificationTable from "./ReviewVerificationTable.jsx";
import VerificationActionLogModal from "./VerificationActionLogModal.jsx";

function formatVerificationInputDateTime(dateString) {
  if (!dateString) return "-";
  try {
    return new Date(dateString).toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  } catch {
    return dateString;
  }
}

const sortByAssetNumber = (items, getAssetNumber) =>
  [...items].sort((first, second) => {
    const firstNumber = getAssetNumber(first);
    const secondNumber = getAssetNumber(second);
    if (!firstNumber) return secondNumber ? 1 : 0;
    if (!secondNumber) return -1;
    return String(firstNumber).localeCompare(String(secondNumber), "id-ID", {
      numeric: true,
      sensitivity: "base",
    });
  });

export default function VerificationListPage({
  pendingEquipment,
  items,
  role,
  staffIsPengelola,
  canApprove,
  busy,
  onNavigate,
  onReview,
  onSelect,
}) {
  const [activeTab, setActiveTab] = useState("pending");
  const [pendingSearch, setPendingSearch] = useState("");
  const [pendingCategoryFilter, setPendingCategoryFilter] = useState("");
  const [pendingActivityFilter, setPendingActivityFilter] = useState("");
  const [reviewSearch, setReviewSearch] = useState("");
  const [reviewCategoryFilter, setReviewCategoryFilter] = useState("");
  const [reviewActivityFilter, setReviewActivityFilter] = useState("");
  const [historySearch, setHistorySearch] = useState("");
  const [historyStatusFilter, setHistoryStatusFilter] = useState("");
  const [historyActivityFilter, setHistoryActivityFilter] = useState("");
  const [logTarget, setLogTarget] = useState(null);

  const id = (item) => item.id_verifikasi ?? item.id;
  const pendingItems = sortByAssetNumber(pendingEquipment.filter((item) => {
    const query = pendingSearch.trim().toLocaleLowerCase("id-ID");
    const searchable = [
      item.nama_peralatan,
      item.nomor_aset,
      item.merek,
      item.tipe_model,
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase("id-ID");
    const category = item.kategori_peralatan?.nama_kategori || "Kategori Umum";
    return (
      (!query || searchable.includes(query)) &&
      (!pendingCategoryFilter || category === pendingCategoryFilter) &&
      (!pendingActivityFilter ||
        String(item.kode_aktivitas || "").toUpperCase() === pendingActivityFilter)
    );
  }), (item) => item.nomor_aset || item.peralatan?.nomor_aset);
  const reviewItems = items.filter((item) => item.status === "Diajukan");
  const filteredReviewItems = sortByAssetNumber(reviewItems.filter((item) => {
    const category =
      item.peralatan?.kategori_peralatan?.nama_kategori ||
      item.kategori_peralatan?.nama_kategori ||
      "Kategori Umum";
    const query = reviewSearch.trim().toLocaleLowerCase("id-ID");
    const searchable = [
      item.peralatan?.nama_peralatan,
      item.peralatan?.nomor_aset,
      item.pic_user?.name,
      item.pic_user?.nama_lengkap,
      item.pic_user?.nama,
      item.pic_user?.nip,
    ]
      .filter(Boolean)
      .join(" ")
      .toLocaleLowerCase("id-ID");
    return (
      (!query || searchable.includes(query)) &&
      (!reviewCategoryFilter || category === reviewCategoryFilter) &&
      (!reviewActivityFilter ||
        String(item.kode_aktivitas || "").toUpperCase() === reviewActivityFilter)
    );
  }), (item) => item.peralatan?.nomor_aset || item.nomor_aset);
  const reviewCategories = [
    ...new Set(
      reviewItems.map(
        (item) =>
          item.peralatan?.kategori_peralatan?.nama_kategori ||
          item.kategori_peralatan?.nama_kategori ||
          "Kategori Umum",
      ),
    ),
  ].sort((first, second) => first.localeCompare(second, "id-ID"));
  const pendingCategories = [
    ...new Set(
      pendingEquipment.map(
        (item) => item.kategori_peralatan?.nama_kategori || "Kategori Umum",
      ),
    ),
  ].sort((first, second) => first.localeCompare(second, "id-ID"));
  const completedItems = items.filter(
    (item) => item.status === "Disetujui" || item.status === "Ditolak",
  );
  const historyItems = sortByAssetNumber(completedItems.filter((item) => {
    const query = historySearch.trim().toLocaleLowerCase("id-ID");
    const equipmentName = item.peralatan?.nama_peralatan || "";
    const assetNumber = item.peralatan?.nomor_aset || "";
    const searchable = `${equipmentName} ${assetNumber}`.toLocaleLowerCase("id-ID");
    return (
      (!query || searchable.includes(query)) &&
      (!historyStatusFilter || item.status === historyStatusFilter) &&
      (!historyActivityFilter ||
        String(item.kode_aktivitas || "").toUpperCase() === historyActivityFilter)
    );
  }), (item) => item.peralatan?.nomor_aset || item.nomor_aset);
  const pendingPagination = usePagination(
    pendingItems.length,
    `${pendingSearch}\u0000${pendingCategoryFilter}\u0000${pendingActivityFilter}`,
  );
  const reviewPagination = usePagination(
    filteredReviewItems.length,
    `${reviewSearch}\u0000${reviewCategoryFilter}\u0000${reviewActivityFilter}`,
  );
  const historyPagination = usePagination(
    historyItems.length,
    `${historySearch}\u0000${historyStatusFilter}\u0000${historyActivityFilter}`,
  );
  const pendingColumns = [
    {
      key: "number",
      header: "No.",
      headerStyle: { width: 40 },
      cellStyle: { color: "var(--clr-dark-400)", width: 40 },
      render: (_, index) => pendingPagination.startIndex + index + 1,
    },
    {
      key: "asset",
      header: "No. Aset",
      render: (item) => (
        <code
          style={{
            fontSize: "var(--text-xs)",
            background: "var(--clr-dark-100)",
            padding: "2px 6px",
            borderRadius: "var(--radius-sm)",
          }}
        >
          {item.nomor_aset || "-"}
        </code>
      ),
    },
    {
      key: "name",
      header: "Peralatan",
      render: (item) => (
        <>
          <div style={{ fontWeight: "var(--fw-medium)", color: "var(--clr-dark-900)" }}>
            {item.peralatan?.nama_peralatan || item.nama_peralatan || `Peralatan ID ${item.id_peralatan}`}
          </div>
          {(item.peralatan?.merek || item.merek) && (
            <div style={{ fontSize: "var(--text-xs)", color: "var(--clr-dark-400)" }}>
              {item.peralatan?.merek || item.merek}
              {(item.peralatan?.tipe_model || item.tipe_model) &&
                ` — ${item.peralatan?.tipe_model || item.tipe_model}`}
            </div>
          )}
        </>
      ),
    },
    {
      key: "created-by",
      header: "Diinput Oleh",
      render: (item) => (
        <span style={{ fontWeight: "var(--fw-medium)", color: "var(--clr-dark-900)" }}>
          {item.created_by?.name ||
            item.created_by?.nama_lengkap ||
            item.created_by?.nama ||
            item.peralatan?.created_by?.name ||
            item.peralatan?.pic_user?.name ||
            item.pic_user?.name ||
            "-"}
        </span>
      ),
    },
    {
      key: "created-at",
      header: "Tanggal Input",
      render: (item) => (
        <span style={{ color: "var(--clr-dark-700)", whiteSpace: "nowrap" }}>
          {formatVerificationInputDateTime(item.created_at)}
        </span>
      ),
    },
    {
      key: "category-location",
      header: "Kategori & Lokasi",
      render: (item) => {
        const equipment = item.peralatan || item;
        const room = equipment.ruangan || item.ruangan;
        const lab =
          equipment.laboratorium ||
          item.laboratorium ||
          room?.labs ||
          room?.laboratorium;
        const location = [
          lab?.nama_labs || lab?.nama_lab,
          room?.nama_ruangan,
        ]
          .filter(Boolean)
          .join(" · ");

        return (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: 4,
            }}
          >
            <span
              className="badge badge-gray"
              style={{ fontSize: "var(--text-xs)" }}
            >
              {equipment.kategori_peralatan?.nama_kategori ||
                item.kategori_peralatan?.nama_kategori ||
                "–"}
            </span>
            <span
              style={{
                fontSize: "var(--text-xs)",
                color: "var(--clr-dark-500)",
              }}
            >
              {location || "Lokasi belum tersedia"}
            </span>
          </div>
        );
      },
    },
    {
      key: "description",
      header: "Keterangan",
      render: (item) => (
        <>
          {getActivityLabel(item.kode_aktivitas)}
          {item.status_verifikasi === "Ditolak" && (
            <small style={{ display: "block", marginTop: 4, color: "var(--clr-danger-600, #b91c1c)" }}>
              Perlu verifikasi ulang
            </small>
          )}
        </>
      ),
    },
    {
      key: "actions",
      header: "Aksi",
      cellProps: () => ({ onClick: (event) => event.stopPropagation() }),
      render: (item) => (
        (staffIsPengelola || role === "admin") && (
          <Button
            variant="primary"
            size="sm"
            icon={<ClipboardCheck size={14} />}
            onClick={() =>
              onNavigate(
                `/verifikasi/${getEquipmentId(item)}?returnTo=${encodeURIComponent("/verifikasi")}`,
              )
            }
            title="Mulai pengisian tahapan verifikasi alat"
          >
            {item.status_verifikasi === "Ditolak" ? "Verifikasi Ulang" : "Mulai Verifikasi"}
          </Button>
        )
      ),
    },
  ];
  const reviewColumns = [
    {
      key: "number",
      header: "No.",
      headerStyle: { width: 40 },
      cellStyle: { color: "var(--clr-dark-400)", width: 40 },
      render: (_, index) => reviewPagination.startIndex + index + 1,
    },
    {
      key: "asset",
      header: "No. Aset",
      render: (item) => (
        <code className="verification-asset-number">{item.peralatan?.nomor_aset || "-"}</code>
      ),
    },
    {
      key: "name",
      header: "Peralatan",
      render: (item) => (
        <>
          <div style={{ fontWeight: "var(--fw-medium)", color: "var(--clr-dark-900)" }}>
            {item.peralatan?.nama_peralatan || item.nama_peralatan || `Peralatan ID ${item.id_peralatan}`}
          </div>
          {(item.peralatan?.merek || item.merek) && (
            <div style={{ fontSize: "var(--text-xs)", color: "var(--clr-dark-400)" }}>
              {item.peralatan?.merek || item.merek}
              {(item.peralatan?.tipe_model || item.tipe_model) &&
                ` — ${item.peralatan?.tipe_model || item.tipe_model}`}
            </div>
          )}
        </>
      ),
    },
    {
      key: "submitted-by",
      header: "Diajukan Oleh",
      render: (item) => {
        const applicant = item.pic_user || item.pic;
        const name = applicant?.name || applicant?.nama_lengkap || applicant?.nama || "-";
        return (
          <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            <span style={{ fontWeight: "var(--fw-medium)", color: "var(--clr-dark-900)" }}>{name}</span>
            {applicant?.nip && (
              <small style={{ color: "var(--clr-dark-500)" }}>{applicant.nip}</small>
            )}
          </div>
        );
      },
    },
    {
      key: "category-location",
      header: "Kategori & Lokasi",
      render: (item) => {
        const equipment = item.peralatan || item;
        const room = equipment.ruangan || item.ruangan;
        const lab =
          equipment.laboratorium ||
          item.laboratorium ||
          room?.labs ||
          room?.laboratorium;
        const location = [
          lab?.nama_labs || lab?.nama_lab,
          room?.nama_ruangan,
        ]
          .filter(Boolean)
          .join(" · ");

        return (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: 4,
            }}
          >
            <span
              className="badge badge-gray"
              style={{ fontSize: "var(--text-xs)" }}
            >
              {equipment.kategori_peralatan?.nama_kategori ||
                item.kategori_peralatan?.nama_kategori ||
                "–"}
            </span>
            <span
              style={{
                fontSize: "var(--text-xs)",
                color: "var(--clr-dark-500)",
              }}
            >
              {location || "Lokasi belum tersedia"}
            </span>
          </div>
        );
      },
    },
    {
      key: "submitted-at",
      header: "Tanggal Pengajuan",
      render: (item) =>
        item.tanggal_verifikasi
          ? new Date(item.tanggal_verifikasi).toLocaleDateString("id-ID")
          : "-",
    },
    {
      key: "description",
      header: "Keterangan",
      render: (item) => getActivityLabel(item.kode_aktivitas),
    },
    {
      key: "actions",
      header: "Aksi",
      cellProps: () => ({ onClick: (event) => event.stopPropagation() }),
      render: (item) => (
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          {canApprove ? (
            <Button
              variant="primary"
              size="sm"
              icon={<ClipboardCheck size={13} />}
              onClick={() => onReview(item)}
            >
              Tinjau Pengajuan
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => onSelect(item)}>
              Lihat Pengajuan
            </Button>
          )}
        </div>
      ),
    },
  ];
  const historyColumns = [
    {
      key: "number",
      header: "No.",
      headerStyle: { width: 40 },
      cellStyle: { color: "var(--clr-dark-400)", width: 40 },
      render: (_, index) => historyPagination.startIndex + index + 1,
    },
    {
      key: "asset",
      header: "No. Aset",
      render: (item) => <code className="verification-asset-number">{item.peralatan?.nomor_aset || "-"}</code>,
    },
    {
      key: "equipment",
      header: "Peralatan",
      render: (item) => (
        <>
          <div style={{ fontWeight: "var(--fw-medium)", color: "var(--clr-dark-900)" }}>
            {item.peralatan?.nama_peralatan || item.nama_peralatan || `Peralatan ID ${item.id_peralatan}`}
          </div>
          {(item.peralatan?.merek || item.merek) && (
            <div style={{ fontSize: "var(--text-xs)", color: "var(--clr-dark-400)" }}>
              {item.peralatan?.merek || item.merek}
              {(item.peralatan?.tipe_model || item.tipe_model) &&
                ` — ${item.peralatan?.tipe_model || item.tipe_model}`}
            </div>
          )}
        </>
      ),
    },
    {
      key: "verified-at",
      header: "Tanggal Verifikasi",
      render: (item) =>
        item.tanggal_verifikasi
          ? new Date(item.tanggal_verifikasi).toLocaleDateString("id-ID")
          : "-",
    },
    {
      key: "description",
      header: "Keterangan",
      render: (item) => getActivityLabel(item.kode_aktivitas),
    },
    {
      key: "actions",
      header: "Aksi",
      cellProps: () => ({ onClick: (event) => event.stopPropagation() }),
      render: (item) => (
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Button
            variant="secondary"
            size="sm"
            icon={<Eye size={14} />}
            onClick={() => onSelect(item)}
          >
            Detail
          </Button>
          <Button
            variant="secondary"
            size="sm"
            icon={<History size={14} />}
            onClick={() => setLogTarget(item)}
          >
            Log
          </Button>
          {item.status === "Disetujui" && (canApprove || staffIsPengelola) && (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="verification-export-action"
                icon={<Printer size={14} />}
                onClick={() => exportVerificationPdf(item)}
                title="Export PDF (TLKM13/F/003)"
              >
                PDF
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="verification-export-action"
                icon={<FileText size={14} />}
                onClick={() => exportVerificationWord(item)}
                title="Ekspor Word"
              >
                Word
              </Button>
            </>
          )}
        </div>
      ),
    },
  ];

  // =========================================================================

  return (
    <div className="page-container fade-in-up">
      <VerificationActionLogModal
        verification={logTarget}
        onClose={() => setLogTarget(null)}
      />
      <div
        className="page-header"
        style={{
          display: "flex",
          alignItems: "flex-start",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: "var(--sp-3)",
        }}
      >
        <div>
          <h1 className="page-title">Verifikasi Peralatan</h1>
          <p className="page-subtitle">
            Kelola pemeriksaan dan persetujuan verifikasi peralatan laboratorium.
          </p>
        </div>
      </div>

      <WorkflowGuide
        title="Alur proses persetujuan verifikasi peralatan"
        description="Ikuti tahapan berikut sampai verifikasi peralatan disetujui."
        steps={[
          {
            title: "Penunjukan Pengelola",
            description:
              "Manager menetapkan staff sebagai Pengelola",
          },
          {
            title: "Pilih Peralatan",
            description:
              "Pengelola memilih peralatan",
          },
          {
            title: "Isi dan Ajukan",
            description:
              "Isi hasil pemeriksaan dan tanda tangan pengelola",
          },
          {
            title: "Tinjauan Manager",
            description:
              "Manager menyetujui atau menolak pengajuan",
          },
          {
            title: "Verifikasi Berhasil",
            description:
              "Peralatan telah diverifikasi",
          },
        ]}  
      />

      {/* Tabs Alur Verifikasi */}
      <Tabs
        className="settings-tabs"
        ariaLabel="Alur verifikasi"
        activeId={activeTab}
        onChange={setActiveTab}
        tabs={[
          {
            id: "pending",
            idAttribute: "verification-tab-pending",
            label: (
              <>
                <ClipboardCheck size={16} />
                Menunggu Verifikasi Pengelola ({pendingItems.length})
              </>
            ),
          },
          ...((canApprove || role === "staff")
            ? [{
                id: "review",
                idAttribute: "verification-tab-review",
                label: (
                  <>
                    <Eye size={16} />
                    Menunggu Persetujuan Manager ({filteredReviewItems.length})
                  </>
                ),
              }]
            : []),
          {
            id: "history",
            idAttribute: "verification-tab-history",
            label: (
              <>
                <FileText size={16} />
                Riwayat Verifikasi ({historyItems.length})
              </>
            ),
          },
        ]}
      />

      {/* Tabel Konten per Tab */}
      <div className="verification-table-content">
        {/* TAB 1: MENUNGGU VERIFIKASI (Alat Perlu Verifikasi) */}
        {activeTab === "pending" && (
          <PendingVerificationTable
            items={pendingItems}
            pagination={pendingPagination}
            columns={pendingColumns}
            search={pendingSearch}
            onSearchChange={setPendingSearch}
            categoryFilter={pendingCategoryFilter}
            onCategoryChange={setPendingCategoryFilter}
            categories={pendingCategories}
            activityFilter={pendingActivityFilter}
            onActivityChange={setPendingActivityFilter}
            onResetFilters={() => {
              setPendingSearch("");
              setPendingCategoryFilter("");
              setPendingActivityFilter("");
            }}
            busy={busy}
            onNavigate={onNavigate}
          />
        )}
        {/* TAB 2: PERSETUJUAN VERIFIKASI (Menunggu Persetujuan Manager) */}
        {activeTab === "review" && (
          <ReviewVerificationTable
            items={filteredReviewItems}
            pagination={reviewPagination}
            columns={reviewColumns}
            search={reviewSearch}
            onSearchChange={setReviewSearch}
            categoryFilter={reviewCategoryFilter}
            onCategoryChange={setReviewCategoryFilter}
            categories={reviewCategories}
            activityFilter={reviewActivityFilter}
            onActivityChange={setReviewActivityFilter}
            onResetFilters={() => {
              setReviewSearch("");
              setReviewCategoryFilter("");
              setReviewActivityFilter("");
            }}
            busy={busy}
            onNavigate={onNavigate}
          />
        )}
        {/* TAB 3: RIWAYAT VERIFIKASI (Disetujui / Ditolak) */}
        {activeTab === "history" && (
          <VerificationHistoryTable
            items={historyItems}
            pagination={historyPagination}
            columns={historyColumns}
            search={historySearch}
            onSearchChange={setHistorySearch}
            statusFilter={historyStatusFilter}
            onStatusChange={setHistoryStatusFilter}
            activityFilter={historyActivityFilter}
            onActivityChange={setHistoryActivityFilter}
            onResetFilters={() => {
              setHistorySearch("");
              setHistoryStatusFilter("");
              setHistoryActivityFilter("");
            }}
            busy={busy}
            onNavigate={onNavigate}
          />
        )}
      </div>


    </div>
  );
}
