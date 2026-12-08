import React, { useCallback, useEffect, useState } from 'react';
import { Activity, ChevronLeft, ChevronRight, MapPin, RotateCcw } from 'lucide-react';
import { penggunaanApi } from '../../shared/services/api.js';
import { useLiveRefresh } from '../../shared/lib/liveSync.js';
import Button from '../../shared/components/ui/Button.jsx';
import './equipment-usage.css';

const PAGE_SIZE = 10;

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Waktu tidak tersedia';
  return new Intl.DateTimeFormat('id-ID', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(date);
}

export default function EquipmentUsageHistory({ equipmentId, refreshKey = 0 }) {
  const [history, setHistory] = useState(null);
  const [frequency, setFrequency] = useState(null);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [frequencyLoading, setFrequencyLoading] = useState(true);
  const [historyError, setHistoryError] = useState('');
  const [frequencyError, setFrequencyError] = useState('');
  const [page, setPage] = useState(1);
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [search, setSearch] = useState('');

  const loadUsage = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setHistoryLoading(true);
      setFrequencyLoading(true);
      setHistoryError('');
      setFrequencyError('');
    }

    const [historyResult, frequencyResult] = await Promise.allSettled([
      penggunaanApi.getHistory(equipmentId, {
        page,
        limit: PAGE_SIZE,
        from,
        to,
        q: search.trim(),
      }),
      penggunaanApi.getFrequency(equipmentId),
    ]);

    if (historyResult.status === 'fulfilled') {
      setHistory(historyResult.value?.data || null);
      if (silent) setHistoryError('');
    } else if (!silent) {
      setHistory(null);
      setHistoryError(historyResult.reason?.message || 'Gagal memuat riwayat penggunaan.');
    }

    if (frequencyResult.status === 'fulfilled') {
      setFrequency(frequencyResult.value?.data || null);
      if (silent) setFrequencyError('');
    } else if (!silent) {
      setFrequency(null);
      setFrequencyError(frequencyResult.reason?.message || 'Gagal memuat frekuensi penggunaan.');
    }

    if (!silent) {
      setHistoryLoading(false);
      setFrequencyLoading(false);
    }
  }, [equipmentId, from, page, search, to]);

  useEffect(() => {
    loadUsage();
  }, [loadUsage, refreshKey]);

  useLiveRefresh(() => loadUsage({ silent: true }), {
    topics: ['peralatan'],
    interval: 10000,
    enabled: Boolean(equipmentId),
  });

  const totalPages = Math.max(1, Math.ceil((history?.total || 0) / PAGE_SIZE));
  const highestMonthlyCount = Math.max(1, ...(frequency?.per_bulan || []).map((item) => item.jumlah));

  function resetFilters() {
    setFrom('');
    setTo('');
    setSearch('');
    setPage(1);
  }

  return (
    <section className="equipment-usage-history" aria-label="Riwayat penggunaan peralatan">
      <section className="equipment-usage-frequency">
        <div className="equipment-usage-section-heading">
          <Activity size={18} />
          <div>
            <h3>Frekuensi penggunaan</h3>
            <p>
              {frequency?.rentang
                ? `${frequency.rentang.from} – ${frequency.rentang.to}`
                : '12 bulan kalender terakhir'}
            </p>
          </div>
        </div>
        {frequencyError ? (
          <p className="equipment-usage-error" role="alert">{frequencyError}</p>
        ) : frequencyLoading ? (
          <p className="equipment-usage-muted" role="status">Memuat frekuensi...</p>
        ) : (
          <>
            <div className="equipment-usage-totals">
              <div><strong>{frequency?.total_sepanjang_masa ?? 0}</strong><span>Total penggunaan</span></div>
              <div><strong>{frequency?.jumlah_dalam_rentang ?? 0}</strong><span>Dalam rentang ini</span></div>
            </div>
            <div className="equipment-usage-months">
              {(frequency?.per_bulan || []).map((month) => (
                <div className="equipment-usage-month" key={month.bulan}>
                  <span>{month.bulan}</span>
                  <div className="equipment-usage-month__bar" aria-hidden="true">
                    <span style={{ width: `${Math.max(4, (month.jumlah / highestMonthlyCount) * 100)}%` }} />
                  </div>
                  <strong>{month.jumlah}</strong>
                </div>
              ))}
            </div>
          </>
        )}
      </section>

      <section className="equipment-usage-records">
        <div className="equipment-usage-section-heading">
          <div>
            <h3>Riwayat penggunaan</h3>
            <p>{history?.total ?? 0} sesi tercatat</p>
          </div>
        </div>
        <div className="equipment-usage-filters" aria-label="Filter riwayat penggunaan">
          <label>
            <span>Cari pengguna atau lokasi</span>
            <input
              className="form-input"
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Nama pengguna atau lokasi"
            />
          </label>
          <label>
            <span>Dari tanggal</span>
            <input
              className="form-input"
              type="date"
              value={from}
              max={to || undefined}
              onChange={(event) => {
                setFrom(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <label>
            <span>Sampai tanggal</span>
            <input
              className="form-input"
              type="date"
              value={to}
              min={from || undefined}
              onChange={(event) => {
                setTo(event.target.value);
                setPage(1);
              }}
            />
          </label>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={resetFilters}
            aria-label="Reset filter riwayat penggunaan"
          >
            <RotateCcw size={15} />
            Reset
          </Button>
        </div>
        {historyError ? (
          <p className="equipment-usage-error" role="alert">{historyError}</p>
        ) : historyLoading ? (
          <p className="equipment-usage-muted" role="status">Memuat riwayat...</p>
        ) : (history?.items || []).length === 0 ? (
          <p className="equipment-usage-muted">Belum ada penggunaan yang tercatat.</p>
        ) : (
          <div className="equipment-usage-record-list">
            {history.items.map((item) => (
              <article className="equipment-usage-record" key={item.id}>
                <div className="equipment-usage-record__main">
                  <strong>{item.user_name || 'Pengguna tidak diketahui'}</strong>
                  <span>{formatDate(item.digunakan_pada)}</span>
                </div>
                <div className="equipment-usage-record__location"><MapPin size={14} />{item.lokasi_penggunaan}</div>
              </article>
            ))}
          </div>
        )}
        {!historyError && !historyLoading && history?.total > PAGE_SIZE && (
          <div className="equipment-usage-pagination">
            <span>Halaman {page} dari {totalPages}</span>
            <div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPage((current) => Math.max(1, current - 1))}
                disabled={page <= 1}
                aria-label="Halaman sebelumnya"
              >
                <ChevronLeft size={16} />
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
                disabled={page >= totalPages}
                aria-label="Halaman berikutnya"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </section>
    </section>
  );
}