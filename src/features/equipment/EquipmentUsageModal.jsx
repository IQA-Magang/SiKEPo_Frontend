import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Activity, CheckCircle2, LoaderCircle, MapPin, X } from 'lucide-react';
import { penggunaanApi } from '../../shared/services/api.js';
import './equipment-usage.css';

function createIdempotencyKey() {
  if (window.crypto?.randomUUID) return window.crypto.randomUUID();

  if (!window.crypto?.getRandomValues) {
    throw new Error('Browser tidak mendukung pembuatan kunci keamanan. Perbarui browser lalu coba lagi.');
  }

  const bytes = window.crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export default function EquipmentUsageModal({
  equipment,
  laboratories = [],
  rooms = [],
  defaultLabId,
  defaultRoomId,
  canUse,
  isOpen,
  onClose,
  onSuccess,
}) {
  const [selectedLabId, setSelectedLabId] = useState('');
  const [selectedRoomId, setSelectedRoomId] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);
  const idempotencyKey = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const equipmentRoom = rooms.find(
      (room) => String(room.id) === String(defaultRoomId),
    );
    const initialLabId = equipmentRoom?.labs_id
      ?? equipmentRoom?.labs?.id
      ?? defaultLabId
      ?? '';
    const roomLabId = equipmentRoom?.labs_id ?? equipmentRoom?.labs?.id;

    setSelectedLabId(String(initialLabId));
    setSelectedRoomId(
      equipmentRoom && String(roomLabId) === String(initialLabId)
        ? String(equipmentRoom.id)
        : '',
    );
    setError('');
    setSaved(false);
    idempotencyKey.current = null;
  }, [defaultLabId, defaultRoomId, equipment?.id, isOpen, rooms]);

  useEffect(() => {
    if (!isOpen) return undefined;

    function handleKeyDown(event) {
      if (event.key === 'Escape' && !submitting) onClose();
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, submitting]);

  if (!isOpen) return null;

  const roomsForSelectedLab = rooms.filter((room) => {
    const roomLabId = room.labs_id ?? room.labs?.id;
    return String(roomLabId ?? '') === String(selectedLabId);
  });

  const handleLabChange = (event) => {
    setSelectedLabId(event.target.value);
    setSelectedRoomId('');
    setError('');
    idempotencyKey.current = null;
  };

  const handleRoomChange = (event) => {
    setSelectedRoomId(event.target.value);
    setError('');
    idempotencyKey.current = null;
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const selectedRoom = roomsForSelectedLab.find(
      (room) => String(room.id) === String(selectedRoomId),
    );
    const trimmedLocation = String(selectedRoom?.nama_ruangan || '').trim();
    if (!selectedLabId || !selectedRoom || !trimmedLocation) {
      setError('Pilih laboratorium dan lokasi ruangan terlebih dahulu.');
      return;
    }
    if (Array.from(trimmedLocation).length > 255) {
      setError('Lokasi penggunaan maksimal 255 karakter.');
      return;
    }
    if (!canUse) {
      setError('Penggunaan hanya diizinkan untuk status Aktif, Karantina, atau Dipinjam.');
      return;
    }

    try {
      if (!idempotencyKey.current) {
        idempotencyKey.current = createIdempotencyKey();
      }
    } catch (keyError) {
      setError(keyError.message);
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await penggunaanApi.create(equipment.id, {
        idempotency_key: idempotencyKey.current,
        lokasi_penggunaan: trimmedLocation,
      });
      setSaved(true);
      onSuccess?.();
    } catch (requestError) {
      setError(requestError?.message || 'Gagal menyimpan penggunaan. Silakan coba lagi.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="equipment-usage-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !submitting) onClose();
      }}
    >
      <section
        className="equipment-usage-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="equipment-usage-title"
      >
        <header className="equipment-usage-modal__header">
          <div className="equipment-usage-modal__icon"><Activity size={20} /></div>
          <div>
            <h2 id="equipment-usage-title">Gunakan Peralatan</h2>
            <p>{equipment?.nama_peralatan || 'Peralatan'} · {equipment?.nomor_aset || '—'}</p>
          </div>
          <button
            type="button"
            className="equipment-usage-modal__close"
            onClick={onClose}
            disabled={submitting}
            aria-label="Tutup form penggunaan"
          >
            <X size={19} />
          </button>
        </header>

        {saved ? (
          <div className="equipment-usage-success" role="status">
            <CheckCircle2 size={26} />
            <strong>Penggunaan berhasil dicatat.</strong>
            <span>Riwayat dan frekuensi penggunaan telah diperbarui.</span>
            <button type="button" className="btn btn-primary" onClick={onClose}>Selesai</button>
          </div>
        ) : (
          <form className="equipment-usage-form" onSubmit={handleSubmit} noValidate>
            {!canUse && (
              <p className="equipment-usage-error" role="alert">
                Penggunaan hanya diizinkan untuk status Aktif, Karantina, atau Dipinjam.
              </p>
            )}
            <label htmlFor="equipment-usage-lab">
              <span>Laboratorium <b aria-hidden="true">*</b></span>
              <select
                id="equipment-usage-lab"
                value={selectedLabId}
                onChange={handleLabChange}
                disabled={submitting || !canUse}
                required
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'equipment-usage-error' : 'equipment-usage-lab-help'}
              >
                <option value="">
                  {laboratories.length ? '– Pilih Laboratorium –' : 'Data laboratorium tidak tersedia'}
                </option>
                {laboratories.map((lab) => (
                  <option key={lab.id} value={lab.id}>
                    {lab.nama_labs}{lab.kode_labs ? ` (${lab.kode_labs})` : ''}
                  </option>
                ))}
              </select>
              <p id="equipment-usage-lab-help" className="equipment-usage-hint">
                Pilih laboratorium pemilik atau pengguna utama peralatan.
              </p>
            </label>
            <label htmlFor="equipment-usage-room">
              <span><MapPin size={15} /> Lokasi <b aria-hidden="true">*</b></span>
              <select
                id="equipment-usage-room"
                value={selectedRoomId}
                onChange={handleRoomChange}
                disabled={submitting || !canUse || !selectedLabId}
                required
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'equipment-usage-error' : 'equipment-usage-room-help'}
              >
                <option value="">
                  {selectedLabId ? '– Pilih Lokasi –' : 'Pilih laboratorium terlebih dahulu'}
                </option>
                {roomsForSelectedLab.map((room) => (
                  <option key={room.id} value={room.id}>
                    {room.nama_ruangan}
                    {room.kode_ruangan ? ` (${room.kode_ruangan})` : ''}
                    {room.lantai_ruangan ? ` — Lt. ${room.lantai_ruangan}` : ''}
                  </option>
                ))}
              </select>
              <p id="equipment-usage-room-help" className="equipment-usage-hint">
                Pilihan lokasi mengikuti laboratorium yang dipilih.
              </p>
            </label>
            {error && (
              <p id="equipment-usage-error" className="equipment-usage-error" role="alert">
                {error}
              </p>
            )}
            <p className="equipment-usage-hint">
              Laboratorium dan ruangan awal mengikuti lokasi terdaftar peralatan. Lokasi ruangan yang dipilih akan dicatat.
            </p>
            <div className="equipment-usage-actions">
              <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
                Batal
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting || !canUse}>
                {submitting ? <><LoaderCircle size={16} className="equipment-usage-spin" /> Menyimpan...</> : 'Simpan penggunaan'}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>,
    document.body,
  );
}