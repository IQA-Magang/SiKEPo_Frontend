import { createPortal } from "react-dom";
import {
  CheckCircle2,
  FileText,
  Printer,
  RefreshCw,
  XCircle,
} from "lucide-react";
import DataTable from "../../../shared/components/ui/DataTable.jsx";
import { Button } from "../../../shared/components/ui/index.js";
import {
  exportVerificationPdf,
  exportVerificationWord,
} from "../../../shared/lib/verificationPdf.js";
import SignatureDisplayCard from "./SignatureDisplayCard.jsx";
import VerificationDecisionForm from "./VerificationDecisionForm.jsx";
import {
  ACTIVITY_REQUIREMENTS,
  CHECKS,
  CHECK_LABELS,
  getActivityLabel,
  getApplicableRequirements,
  getEquipmentAcuanKriteria,
  getEquipmentFirmwareVersion,
  getEquipmentKeterangan,
} from "../verificationData.js";

function parseScheduleReport(rawNotes) {
  try {
    const data = JSON.parse(rawNotes || "{}");
    return ["SIKEPO/JADWAL-PEMERIKSAAN/v1", "SIKEPO/PEMERIKSAAN-BERKALA/v1"].includes(data.format)
      ? data.hasil_pemeriksaan || null
      : null;
  } catch {
    return null;
  }
}

export default function VerificationDetailsModal({
  selected,
  role,
  canApprove,
  staffIsPengelola,
  busy,
  managerSignature,
  setManagerSignature,
  approvalMode,
  setApprovalMode,
  rejectReason,
  setRejectReason,
  rejectCatatan,
  setRejectCatatan,
  affirmApproved,
  setAffirmApproved,
  handleApproveFromModal,
  handleRejectFromModal,
  handleSignatureChange,
  setSelected,
}) {
  const picSigner =
    selected?.pic_user ||
    selected?.pic ||
    selected?.peralatan?.pic_user ||
    selected?.peralatan?.pic ||
    selected?.peralatan?.ruangan?.pic_user;
  const notes = selected ? officialNotes(selected) : null;
  const scheduleReport = selected ? parseScheduleReport(selected.catatan) : null;
  const previousFirmwareVersion = String(
    notes?.firmware?.versi_tercatat ||
      getEquipmentFirmwareVersion(selected?.peralatan) ||
      "",
  ).trim();
  const updatedFirmwareVersion = String(
    notes?.firmware?.versi_aktual ||
      selected?.hasil_verifikasi?.[0]?.nama_firmware ||
      "",
  ).trim();
  const firmwareWasUpdated =
    selected?.hasil_verifikasi?.[0]?.firmware === "S" &&
    previousFirmwareVersion &&
    updatedFirmwareVersion &&
    previousFirmwareVersion !== updatedFirmwareVersion;
  const previousAcuanKriteria = String(
    notes?.acuan_kriteria_tercatat ||
      getEquipmentAcuanKriteria(selected?.peralatan) ||
      "",
  ).trim();
  const updatedAcuanKriteria = String(notes?.acuan_kriteria || "").trim();
  const acuanWasUpdated =
    previousAcuanKriteria &&
    updatedAcuanKriteria &&
    previousAcuanKriteria !== updatedAcuanKriteria;
  const applicableRequirements = getApplicableRequirements(
    selected?.peralatan,
    ACTIVITY_REQUIREMENTS[selected?.kode_aktivitas] || {},
  );

  function officialNotes(item) {
    try {
      const data = JSON.parse(item.catatan || "{}");
      return data.format === "TLKM13/F/003-v05" ? data : null;
    } catch {
      return null;
    }
  }

  return (
    <>
      {selected &&
        createPortal(
          <div
            className="modal-overlay verification-review-overlay"
            role="presentation"
            onClick={() => setSelected(null)}
          >
            <div
              className="modal modal-xl verification-review-modal"
              role="dialog"
              aria-modal="true"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="modal-header">
                <div>
                  <h2 className="modal-title">
                    {role === "manager"
                      ? "Pengajuan Verifikasi"
                      : "Rincian Verifikasi"}
                  </h2>
                  <p
                    className="page-subtitle"
                    style={{ margin: "4px 0 0", fontSize: "var(--text-xs)" }}
                  >
                    {selected.peralatan?.nomor_aset
                      ? `${selected.peralatan.nomor_aset} — `
                      : ""}
                    {selected.peralatan?.nama_peralatan ||
                      `Peralatan ID ${selected.id_peralatan}`}
                  </p>
                </div>
              </div>

              <div className="modal-body">
                <div
                  className="form-grid-2 verification-review-summary"
                  style={{ marginBottom: "var(--sp-3)" }}
                >
                  <div>
                    <strong>Aktivitas:</strong>
                    <p style={{ margin: "2px 0 0" }}>
                      {selected.nama_aktivitas ||
                        getActivityLabel(selected.kode_aktivitas)}
                    </p>
                  </div>
                  <div>
                    <strong>Keterangan:</strong>
                    <p style={{ margin: "2px 0 0" }}>
                      <span
                        className={`badge ${
                          selected.status === "Disetujui"
                            ? "badge-aktif"
                            : selected.status === "Ditolak"
                              ? "badge-rusak"
                              : "badge-kalibrasi"
                        }`}
                      >
                        {getEquipmentKeterangan({
                          ...selected.peralatan,
                          status_verifikasi: selected.status,
                        })}
                      </span>
                    </p>
                  </div>
                  <div>
                    <strong>Tindak Lanjut:</strong>
                    <p style={{ margin: "2px 0 0" }}>
                      {selected.tindak_lanjut || "-"}
                    </p>
                  </div>
                  <div>
                    <strong>Tanggal:</strong>
                    <p style={{ margin: "2px 0 0" }}>
                      {selected.tanggal_verifikasi
                        ? new Date(
                            selected.tanggal_verifikasi,
                          ).toLocaleDateString("id-ID")
                        : "-"}
                    </p>
                  </div>
                </div>

                {canApprove &&
                  selected.status === "Diajukan" &&
                  firmwareWasUpdated && (
                    <section
                      role="status"
                      aria-label="Pemberitahuan perubahan firmware"
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "var(--sp-3)",
                        marginBottom: "var(--sp-4)",
                        padding: "var(--sp-3)",
                        background: "#fff7ed",
                        border: "1px solid #fed7aa",
                        borderRadius: "var(--radius-md)",
                        color: "#9a3412",
                      }}
                    >
                      <RefreshCw
                        size={18}
                        aria-hidden="true"
                        style={{ flexShrink: 0, marginTop: 2 }}
                      />
                      <div>
                        <strong>Perubahan firmware terdeteksi</strong>
                        <p
                          style={{
                            margin: "4px 0 0",
                            fontSize: "var(--text-xs)",
                            color: "#7c2d12",
                          }}
                        >
                          Versi firmware diubah dari{" "}
                          <strong>{previousFirmwareVersion}</strong> menjadi{" "}
                          <strong>{updatedFirmwareVersion}</strong>.
                        </p>
                      </div>
                    </section>
                  )}

                {canApprove &&
                  selected.status === "Diajukan" &&
                  acuanWasUpdated && (
                    <section
                      role="status"
                      aria-label="Pemberitahuan perubahan acuan dokumen"
                      style={{
                        display: "flex",
                        alignItems: "flex-start",
                        gap: "var(--sp-3)",
                        marginBottom: "var(--sp-4)",
                        padding: "var(--sp-3)",
                        background: "#fff7ed",
                        border: "1px solid #fed7aa",
                        borderRadius: "var(--radius-md)",
                        color: "#9a3412",
                      }}
                    >
                      <RefreshCw
                        size={18}
                        aria-hidden="true"
                        style={{ flexShrink: 0, marginTop: 2 }}
                      />
                      <div>
                        <strong>Perubahan acuan IK / TP / Manual Book terdeteksi</strong>
                        <p
                          style={{
                            margin: "4px 0 0",
                            fontSize: "var(--text-xs)",
                            color: "#7c2d12",
                          }}
                        >
                          Acuan diubah dari{" "}
                          <strong>{previousAcuanKriteria}</strong> menjadi{" "}
                          <strong>{updatedAcuanKriteria}</strong>.
                        </p>
                      </div>
                    </section>
                  )}

                <div className="verification-review-signatures">
                  <SignatureDisplayCard
                    title="Tanda Tangan Pengelola Peralatan"
                    roleLabel="Staff Pengelola Penguji"
                    signature={selected.pic_signature}
                    signerName={
                      picSigner?.nama_lengkap ||
                      picSigner?.nama ||
                      picSigner?.name ||
                      picSigner?.username ||
                      picSigner?.email ||
                      "-"
                    }
                    signerNip={
                      picSigner?.nip
                        ? `NIP: ${picSigner.nip}`
                        : picSigner?.username
                          ? `@${picSigner.username}`
                          : null
                    }
                    signedAt={
                      selected.pic_signed_at || selected.tanggal_verifikasi
                    }
                  />
                  <SignatureDisplayCard
                    title="Persetujuan Manager"
                    roleLabel="Manager Laboratorium"
                    signature={selected.manager_signature}
                    signerName={
                      selected.verified_by_user?.nama_lengkap ||
                      selected.manager?.nama_lengkap ||
                      (selected.status === "Disetujui" ? "Manager Lab" : "-")
                    }
                    signerNip={
                      selected.verified_by_user?.nip
                        ? `NIP: ${selected.verified_by_user.nip}`
                        : selected.verified_by_user?.username
                          ? `@${selected.verified_by_user.username}`
                          : null
                    }
                    signedAt={
                      selected.manager_signed_at || selected.verified_at
                    }
                  />
                </div>

                <h4
                  style={{
                    margin: "var(--sp-4) 0 var(--sp-2)",
                    fontSize: "var(--text-sm)",
                  }}
                >
                  Hasil Aspek Pemeriksaan
                </h4>
                <DataTable
                  className="verification-details-table"
                  columns={[
                    {
                      key: "number",
                      header: "No.",
                      headerStyle: { width: 56 },
                      render: (_, index) => index + 1,
                    },
                    {
                      key: "check",
                      header: "Hasil Pemeriksaan",
                      render: (key) => CHECK_LABELS[key],
                    },
                    {
                      key: "result",
                      header: "Penilaian",
                      render: (key) => {
                        const result =
                          selected.hasil_verifikasi?.[0]?.[key] || "-";
                        const label =
                          result === "S"
                            ? key === "firmware"
                              ? "Ada"
                              : "S (Sesuai)"
                            : result === "TS"
                              ? key === "firmware"
                                ? "Tidak Ada"
                                : "TS (Tidak Sesuai)"
                              : key === "firmware" && result === "TB"
                                ? "Tidak Ada"
                                : result;
                        return (
                          <span
                            className={`badge ${
                              result === "S"
                                ? "badge-aktif"
                                : result === "TS"
                                  ? key === "firmware"
                                    ? "badge-gray"
                                    : "badge-rusak"
                                  : "badge-gray"
                            }`}
                          >
                            {label}
                          </span>
                        );
                      },
                    },
                    {
                      key: "reason",
                      header: "Alasan / Keterangan",
                      render: (key) => {
                        const result =
                          selected.hasil_verifikasi?.[0]?.[key] || "-";
                        const notes = officialNotes(selected);
                        return result === "TS"
                          ? notes?.alasan_ts?.[key] ||
                              "Belum ada alasan yang dicatat"
                          : result === "TB"
                            ? key === "firmware"
                              ? "-"
                              : notes?.alasan_tb?.[key] || "-"
                            : "-";
                      },
                    },
                  ]}
                  rows={CHECKS.filter(
                    (key) => applicableRequirements[key] !== "-",
                  )}
                  rowKey={(key) => key}
                />

                {scheduleReport && (
                  <section
                    className="verification-schedule-report"
                    aria-label={Array.isArray(scheduleReport.pembacaan)
                      ? "Hasil pengecekan antara"
                      : "Hasil pemeliharaan"}
                  >
                    <h4>{Array.isArray(scheduleReport.pembacaan)
                      ? "Hasil Pengecekan Antara"
                      : "Hasil Pemeliharaan"}</h4>
                    {Array.isArray(scheduleReport.pembacaan) ? (
                      <>
                        <div className="verification-schedule-report-grid">
                          <ReportValue label="Acuan pembanding" value={scheduleReport.acuan_pembanding} />
                          <ReportValue label="Nilai acuan" value={scheduleReport.nilai_acuan} />
                          <ReportValue label="Batas toleransi" value={scheduleReport.batas_toleransi} />
                          <ReportValue label="Simpangan maksimum" value={scheduleReport.simpangan_maksimum} />
                        </div>
                        <div className="verification-schedule-readings">
                          <strong>Lima hasil pembacaan</strong>
                          <div>
                            {scheduleReport.pembacaan.map((value, index) => (
                              <span key={`verification-reading-${index + 1}`}>
                                <small>{index + 1}</small>{Number(value).toLocaleString("id-ID")}
                              </span>
                            ))}
                          </div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="verification-schedule-report-grid">
                          <ReportValue label="Versi perangkat lunak" value={scheduleReport.versi_perangkat_lunak} />
                          <ReportValue label="Butir pekerjaan" value={scheduleReport.daftar_pekerjaan?.join(", ")} />
                          <ReportValue label="Temuan dan tindakan" value={scheduleReport.temuan} />
                          <ReportValue label="Menyentuh komponen ukur" value={scheduleReport.menyentuh_komponen ? "Ya" : "Tidak"} />
                        </div>
                      </>
                    )}
                  </section>
                )}

                {officialNotes(selected) && (
                  <div style={{ marginTop: "var(--sp-4)" }}>
                    <h4
                      style={{
                        margin: "0 0 var(--sp-2)",
                        fontSize: "var(--text-sm)",
                      }}
                    >
                      Data Pendukung
                    </h4>
                    <div
                      className="form-grid-2 verification-review-notes"
                      style={{ fontSize: "var(--text-xs)" }}
                    >
                      <div>
                        <strong>Acuan Instruksi Kerja / Test Prosedur / Manual Book:</strong>
                        <p style={{ margin: "2px 0" }}>
                          {officialNotes(selected).acuan_kriteria || "-"}
                        </p>
                      </div>
                      <div>
                        <strong>Sertifikat:</strong>
                        <p style={{ margin: "2px 0" }}>
                          {officialNotes(selected).sertifikat?.nomor || "-"}
                          {officialNotes(selected).sertifikat?.berlaku_sampai
                            ? ` (s/d ${officialNotes(selected).sertifikat.berlaku_sampai})`
                            : ""}
                        </p>
                      </div>
                      <div>
                        <strong>Firmware terverifikasi:</strong>
                        <p style={{ margin: "2px 0" }}>
                          {officialNotes(selected).firmware?.versi_aktual || "-"}
                        </p>
                      </div>
                      <div>
                        <strong>Nilai Koreksi:</strong>
                        <p style={{ margin: "2px 0" }}>
                          {officialNotes(selected).sertifikat
                            ?.penerapan_nilai_koreksi || "-"}
                        </p>
                      </div>
                    </div>
                    {officialNotes(selected).catatan_pic && (
                      <div style={{ marginTop: "var(--sp-2)" }}>
                        <strong>Catatan Pengelola:</strong>
                        <p
                          style={{
                            margin: "2px 0",
                            fontSize: "var(--text-xs)",
                            background: "var(--clr-dark-50)",
                            padding: 8,
                            borderRadius: 4,
                          }}
                        >
                          {officialNotes(selected).catatan_pic}
                        </p>
                      </div>
                    )}
                  </div>
                )}

                {/* Form Persetujuan Manager — inline di dalam modal tinjau */}
                {canApprove && selected.status === "Diajukan" && (
                  <VerificationDecisionForm
                    approvalMode={approvalMode}
                    setApprovalMode={setApprovalMode}
                    managerSignature={managerSignature}
                    setManagerSignature={setManagerSignature}
                    handleSignatureChange={handleSignatureChange}
                    affirmApproved={affirmApproved}
                    setAffirmApproved={setAffirmApproved}
                    rejectReason={rejectReason}
                    setRejectReason={setRejectReason}
                    rejectCatatan={rejectCatatan}
                    setRejectCatatan={setRejectCatatan}
                  />
                )}
              </div>

              <div className="modal-footer verification-review-footer">
                {canApprove &&
                  selected.status === "Diajukan" &&
                  (approvalMode === "approve" ? (
                    <Button
                      variant="primary"
                      className="verification-review-confirm"
                      icon={<CheckCircle2 size={15} />}
                      disabled={
                        busy || !managerSignature?.trim() || !affirmApproved
                      }
                      onClick={handleApproveFromModal}
                    >
                      {busy ? "Menyetujui..." : "Konfirmasi Persetujuan"}
                    </Button>
                  ) : (
                    <Button
                      variant="danger"
                      icon={<XCircle size={15} />}
                      disabled={
                        busy ||
                        !managerSignature?.trim() ||
                        !rejectReason.trim() ||
                        !rejectCatatan.trim()
                      }
                      onClick={handleRejectFromModal}
                    >
                      {busy ? "Menolak..." : "Konfirmasi Penolakan"}
                    </Button>
                  ))}
                {selected.status === "Disetujui" &&
                  (canApprove || staffIsPengelola) && (
                    <>
                      <Button
                        variant="secondary"
                        icon={<Printer size={15} />}
                        onClick={() => exportVerificationPdf(selected)}
                      >
                        Export PDF
                      </Button>
                      <Button
                        variant="secondary"
                        icon={<FileText size={15} />}
                        onClick={() => exportVerificationWord(selected)}
                      >
                        Export Word
                      </Button>
                    </>
                  )}
                <Button
                  variant="secondary"
                  onClick={() => setSelected(null)}
                >
                  Tutup
                </Button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}

function ReportValue({ label, value }) {
  return (
    <div>
      <strong>{label}</strong>
      <span>{value == null || value === "" ? "—" : String(value)}</span>
    </div>
  );
}
