import {
  ACTIVITY_REQUIREMENTS,
  CHECKS,
  CHECK_LABELS,
  getApplicableRequirements,
  hasCalibrationCertificate,
  getEquipmentFirmwareVersion,
} from "../verificationData.js";

export default function VerificationChecklistSection({form, setForm, equipmentInfo}) {
  const applicableRequirements = getApplicableRequirements(
    equipmentInfo,
    ACTIVITY_REQUIREMENTS[form.kode_aktivitas] || {},
  );
  const certificateNotApplicable =
    Boolean(equipmentInfo) && !hasCalibrationCertificate(equipmentInfo);

  return (
    <>
          {/* B. Hasil Pemeriksaan Aspek Verifikasi */}
          <div style={{ marginBottom: "var(--sp-6)" }}>
            <div style={{ marginBottom: "var(--sp-3)" }}>
              <h3
                style={{
                  fontSize: "var(--text-base)",
                  fontWeight: "var(--fw-bold)",
                  margin: 0,
                }}
              >
                B. Hasil Pemeriksaan
              </h3>
              <p
                className="page-subtitle"
                style={{ fontSize: "var(--text-xs)", marginTop: 2 }}
              >
              </p>
            </div>

            {form.kode_aktivitas ? (
              <div className="form-grid-2">
                {CHECKS.filter(
                  (key) => applicableRequirements[key] !== "-",
                ).map((key) => {
                  const requirement = applicableRequirements[key];
                  const registeredFirmwareVersion =
                    getEquipmentFirmwareVersion(equipmentInfo);
                  const isTB = form.hasil_verifikasi[key] === "TB";
                  const isFirmwareUnavailable =
                    key === "firmware" && isTB;
                  const isTS =
                    key !== "firmware" && form.hasil_verifikasi[key] === "TS";
                  const isUnselected = !form.hasil_verifikasi[key];
                  const isCertificateNotApplicable =
                    key === "sertifikat" && certificateNotApplicable;
                  return (
                    <div
                      key={key}
                      className="form-group"
                      style={{
                        padding: "var(--sp-3)",
                        borderRadius: "var(--radius-md, 6px)",
                        background: isUnselected
                          ? "#f3f4f6"
                          : isTS
                            ? "#fff1f2"
                            : isTB || isFirmwareUnavailable
                              ? "#f8fafc"
                              : "#f0fdf4",
                        border: `1px solid ${
                          isUnselected
                            ? "#d1d5db"
                            : isTS
                              ? "#fecdd3"
                              : isTB || isFirmwareUnavailable
                                ? "#e2e8f0"
                                : "#bbf7d0"
                        }`,
                      }}
                    >
                      <label
                        className="form-label"
                        style={{
                          fontWeight: "var(--fw-semibold)",
                          fontSize: "var(--text-xs)",
                        }}
                      >
                        {CHECK_LABELS[key]}
                        <span
                          style={{
                            marginLeft: 6,
                            color:
                              requirement === "W"
                                ? "#b91c1c"
                                : "#64748b",
                            fontWeight: "var(--fw-medium)",
                          }}
                        >
                          {key === "firmware"
                            ? requirement === "W"
                              ? "(Wajib: Ada/Tidak Ada)"
                              : "(Opsional: Ada/Tidak Ada)"
                            : requirement === "W"
                              ? "(Wajib)"
                              : "(Opsional)"}
                        </span>
                      </label>
                      <select
                        className="form-select"
                        value={isCertificateNotApplicable
                          ? "TB"
                          : form.hasil_verifikasi[key]}
                        disabled={isCertificateNotApplicable}
                        style={
                          isUnselected && !isCertificateNotApplicable
                            ? {
                                backgroundColor: "#f3f4f6",
                                borderColor: "#9ca3af",
                                boxShadow: "none",
                              }
                            : undefined
                        }
                        onChange={(e) => {
                          const value = e.target.value;
                          setForm({
                            ...form,
                            hasil_verifikasi: {
                              ...form.hasil_verifikasi,
                              [key]: value,
                            },
                            ...(key === "firmware"
                              ? {
                                  firmware_versi_aktual:
                                    value === "S"
                                      ? registeredFirmwareVersion
                                      : "",
                                }
                              : {}),
                          });
                        }}
                      >
                        <option value="">
                          {key === "firmware" && requirement !== "W"
                            ? "Pilih hasil verifikasi"
                            : "Pilih hasil verifikasi"}
                        </option>
                        {key === "firmware" ? (
                          <>
                            <option value="S">Ada</option>
                            <option value="TB">Tidak Ada</option>
                          </>
                        ) : (
                          <>
                            <option value="S">Sesuai</option>
                            <option value="TS">Tidak Sesuai</option>
                          </>
                        )}
                        {key !== "firmware" && requirement !== "W" && (
                          <option value="TB">Tidak Berlaku</option>
                        )}
                      </select>

                      {key === "firmware" && (
                        <div style={{ marginTop: 6 }}>
           
                          {form.hasil_verifikasi.firmware === "S" && (
                            <div className="form-group" style={{ marginBottom: 0 }}>
                              <label className="form-label" style={{ fontSize: "var(--text-xs)" }}>
                                Nama / versi firmware yang terpasang{" "}
                                {requirement === "W" && (
                                  <span style={{ color: "red" }}>*</span>
                                )}
                              </label>
                              <input
                                className="form-input"
                                type="text"
                                value={form.firmware_versi_aktual}
                                onChange={(e) =>
                                  setForm({
                                    ...form,
                                    firmware_versi_aktual: e.target.value,
                                  })
                                }
                                placeholder="Masukkan nama atau versi firmware"
                                required={requirement === "W"}
                              />
                              <small
                                style={{
                                  display: "block",
                                  marginTop: 6,
                                  color: "#64748b",
                                  fontSize: "var(--text-xs)",
                                }}
                              >
                                Terisi otomatis dari data peralatan dan dapat
                                diubah jika hasil pemeriksaan berbeda.
                              </small>
                              {registeredFirmwareVersion &&
                                form.firmware_versi_aktual.trim() &&
                                form.firmware_versi_aktual.trim() !==
                                  registeredFirmwareVersion && (
                                  <small
                                    style={{
                                      display: "block",
                                      marginTop: 6,
                                      color: "#b45309",
                                      fontSize: "var(--text-xs)",
                                    }}
                                  >
                                    Versi berbeda dari data peralatan. Catat versi ini untuk pembaruan data peralatan.
                                  </small>
                                )}
                            </div>
                          )}
                        </div>
                      )}

                      {isTS && (
                        <div style={{ marginTop: 6 }}>
                          <label
                            className="form-label"
                            style={{ fontSize: "var(--text-xs)" }}
                          >
                            Keterangan / alasan{" "}
                            {key === "firmware" ? "Tidak Ada" : "Tidak Sesuai"}{" "}
                            <span style={{ color: "red" }}>*</span>
                          </label>
                          <textarea
                            className="form-textarea"
                            rows={2}
                            placeholder={`Jelaskan alasan hasil ${
                              key === "firmware" ? "Tidak Ada" : "Tidak Sesuai"
                            }...`}
                            value={form.ts_alasan[key] || ""}
                            onChange={(event) =>
                              setForm({
                                ...form,
                                ts_alasan: {
                                  ...form.ts_alasan,
                                  [key]: event.target.value,
                                },
                              })
                            }
                            required
                          />
                        </div>
                      )}

                    </div>
                  );
                })}
              </div>
            ) : (
              <p
                className="page-subtitle"
                style={{ fontSize: "var(--text-xs)" }}
              >
                Pilih kode aktivitas untuk menampilkan aspek pemeriksaan yang
                berlaku.
              </p>
            )}
          </div>
    </>
  );
}
