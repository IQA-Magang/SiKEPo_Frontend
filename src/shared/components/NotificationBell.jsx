import React, { useState, useEffect, useRef } from 'react';
import { Bell, CheckCheck, Package, Clock, ExternalLink } from 'lucide-react';
import { notificationApi, getCurrentUser } from '../services/api.js';
import { useLiveRefresh } from '../lib/liveSync.js';

export default function NotificationBell({ onNavigate }) {
  const user = getCurrentUser();
  const userId = user?.user_id ?? user?.id;
  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState('');
  const drawerRef = useRef(null);

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  useEffect(() => {
    if (userId) {
      loadNotifications();

      const handleReload = (e) => {
        // Optimistic instant update: kurangi angka lonceng seketika tanpa jeda
        if (e?.detail?.ticketCode) {
          const code = String(e.detail.ticketCode).trim();
          const escaped = code.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
          const regex = new RegExp(`\\b${escaped}\\b`, 'i');
          setNotifications((prev) =>
            prev.map((n) => {
              if (!n.is_read && (regex.test(n.message || '') || regex.test(n.title || ''))) {
                return { ...n, is_read: true };
              }
              return n;
            })
          );
        } else if (e?.detail?.readIds && Array.isArray(e.detail.readIds)) {
          setNotifications((prev) =>
            prev.map((n) => (e.detail.readIds.includes(n.id) ? { ...n, is_read: true } : n))
          );
        }
        // Sinkronisasi data terkini dengan backend
        loadNotifications();
      };
      window.addEventListener('notifications:reload', handleReload);

      return () => {
        window.removeEventListener('notifications:reload', handleReload);
      };
    }
  }, [userId]);

  // Muat ulang otomatis: tiap 10 detik selama tab terlihat, saat tab aktif kembali,
  // dan seketika saat tab lain melakukan perubahan data (lintas role di browser yang sama)
  useLiveRefresh(() => loadNotifications({ silent: true }), { interval: 10000, enabled: Boolean(userId) });

  // Handle click outside to close dropdown
  useEffect(() => {
    const handler = (e) => {
      if (drawerRef.current && !drawerRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  async function loadNotifications({ silent = false } = {}) {
    if (!userId) return;
    if (!silent) {
      setLoading(true);
      setLoadError('');
    }
    try {
      const res = await notificationApi.getByUserId(userId);
      setNotifications(res.data || []);
      if (silent) setLoadError('');
    } catch (err) {
      if (!silent) {
        setLoadError(err.message || 'Gagal memuat notifikasi. Silakan coba lagi.');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }

  function getNotificationTarget(notif) {
    if (!notif) return null;
    const type = (notif.type || '').toLowerCase();
    const title = (notif.title || '').toLowerCase();
    const message = (notif.message || '').toLowerCase();

    if (type === 'inspection_schedule_review') {
      return message.includes('pemeliharaan')
        ? '/pemeriksaan/pemeliharaan'
        : '/pemeriksaan/pengecekan-antara';
    }

    // Notifikasi Peminjaman, Serah Terima & Pengembalian
    if (
      type.startsWith('peminjaman') ||
      type.startsWith('serah_terima') ||
      type.includes('pengembalian') ||
      type === 'serah_terima_menunggu_ttd' ||
      type === 'serah_terima_selesai' ||
      title.includes('peminjaman') ||
      title.includes('serah terima') ||
      title.includes('pengembalian') ||
      title.includes('siap diserahkan') ||
      title.includes('diserahterimakan') ||
      message.includes('pengajuan pjm-') ||
      message.includes('konfirmasi penerimaan') ||
      message.includes('serah terima') ||
      message.includes('pengembalian')
    ) {
      return '/peminjaman';
    }

    // Notifikasi Peninjauan Peralatan (peninjauan_baru, _menunggu_review, _dikembalikan, _selesai)
    if (type.startsWith('peninjauan')) {
      return '/peralatan/dalam-peninjauan';
    }

    // Notifikasi Verifikasi
    if (
      type === 'verification_submitted' ||
      type === 'peralatan_verification_updated' ||
      type.startsWith('verifikasi') ||
      title.includes('verifikasi')
    ) {
      return '/verifikasi';
    }

    // Detail peralatan atau master peralatan
    if (notif.peralatan_id) return `/peralatan/detail/${notif.peralatan_id}`;
    if (type === 'peralatan_created' || title.includes('peralatan')) return '/peralatan';

    return null;
  }

  function getNotificationActionLabel(target) {
    if (!target) return '';
    if (target.startsWith('/peminjaman')) return 'Buka Peminjaman';
    if (target.startsWith('/verifikasi')) return 'Buka Verifikasi';
    if (target.startsWith('/pemeriksaan/')) return 'Buka Pemeriksaan';
    if (target.startsWith('/peralatan/detail')) return 'Buka Alat';
    if (target.startsWith('/peralatan')) return 'Daftar Alat';
    return 'Lihat Detail';
  }

  async function handleMarkRead(notif) {
    if (!notif.is_read) {
      try {
        await notificationApi.markRead(notif.id);
        setNotifications((prev) =>
          prev.map((n) => (n.id === notif.id ? { ...n, is_read: true } : n))
        );
        setLoadError('');
      } catch (err) {
        setLoadError(err.message || 'Gagal menandai notifikasi sebagai dibaca.');
      }
    }

    const target = getNotificationTarget(notif);
    if (target && onNavigate) {
      setOpen(false);
      onNavigate(target);
    }
  }

  async function markAllRead() {
    const unread = notifications.filter((n) => !n.is_read);
    const results = await Promise.allSettled(unread.map((n) => notificationApi.markRead(n.id)));
    const succeededIds = new Set(
      results.flatMap((result, index) => result.status === 'fulfilled' ? [unread[index].id] : [])
    );
    setNotifications((prev) => prev.map((n) => (
      succeededIds.has(n.id) ? { ...n, is_read: true } : n
    )));
    const failedCount = results.filter((result) => result.status === 'rejected').length;
    setLoadError(failedCount
      ? `${failedCount} notifikasi gagal ditandai dibaca. Coba lagi.`
      : '');
  }

  function formatTime(dateStr) {
    try {
      const d = new Date(dateStr);
      const now = new Date();
      const diff = Math.floor((now - d) / 1000);
      if (diff < 60) return 'Baru saja';
      if (diff < 3600) return `${Math.floor(diff / 60)} menit lalu`;
      if (diff < 86400) return `${Math.floor(diff / 3600)} jam lalu`;
      return `${Math.floor(diff / 86400)} hari lalu`;
    } catch {
      return '';
    }
  }

  return (
    <div style={{ position: 'relative' }} ref={drawerRef}>
      <button
        className="icon-badge-button"
        onClick={() => {
          setOpen((prev) => !prev);
          if (!open && userId) loadNotifications();
        }}
        title="Notifikasi Masuk"
        id="btn-notif-bell"
        aria-label="Notifikasi"
      >
        <Bell size={18} />
        {unreadCount > 0 ? (
          <span
            style={{
              position: 'absolute',
              top: '4px',
              right: '4px',
              background: '#FFFFFF',
              color: '#E30613',
              fontSize: '10px',
              fontWeight: 800,
              padding: '1px 5px',
              borderRadius: '9999px',
              border: '2px solid #E30613',
              lineHeight: 1.2,
            }}
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        ) : (
          <span className="notification-dot" />
        )}
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            top: '52px',
            right: 0,
            width: '360px',
            maxHeight: '480px',
            background: '#FFFFFF',
            borderRadius: '16px',
            border: '1px solid #E5E7EB',
            boxShadow: '0 16px 36px rgba(0, 0, 0, 0.15)',
            zIndex: 300,
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
            animation: 'fadeIn 0.15s ease',
          }}
        >
          {/* Dropdown Header */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '14px 18px',
              borderBottom: '1px solid #F3F4F6',
              background: '#FAFAFA',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <strong style={{ fontSize: '14px', color: '#111111' }}>Notifikasi</strong>
              {unreadCount > 0 && (
                <span
                  style={{
                    background: '#FEF2F2',
                    color: '#DC2626',
                    fontSize: '11px',
                    fontWeight: 700,
                    padding: '2px 8px',
                    borderRadius: '9999px',
                    border: '1px solid #FCA5A5',
                  }}
                >
                  {unreadCount} Baru
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#DC2626',
                  fontSize: '12px',
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
                onClick={markAllRead}
              >
                <CheckCheck size={14} /> Tandai Dibaca
              </button>
            )}
          </div>

          {/* Notification List */}
          <div style={{ flex: 1, overflowY: 'auto', maxHeight: '380px' }}>
            {loadError && (
              <div role="alert" style={{ padding: '10px 18px', color: '#B91C1C', background: '#FEF2F2', fontSize: '12px' }}>
                {loadError}
              </div>
            )}
            {loading && notifications.length === 0 ? (
              <div style={{ padding: '32px', textAlign: 'center', color: '#6B7280' }}>
                <div className="spinner-mini" style={{ margin: '0 auto 8px' }} />
                <span style={{ fontSize: '12.5px' }}>Memeriksa notifikasi lab...</span>
              </div>
            ) : notifications.length === 0 ? (
              <div style={{ padding: '36px 20px', textAlign: 'center', color: '#9CA3AF' }}>
                <Bell size={28} style={{ opacity: 0.35, margin: '0 auto 8px', display: 'block' }} />
                <p style={{ fontSize: '13px', margin: 0 }}>Belum ada notifikasi baru untuk Anda</p>
              </div>
            ) : (
              notifications.map((n) => {
                const target = getNotificationTarget(n);
                return (
                <div
                  key={n.id}
                  onClick={() => handleMarkRead(n)}
                  role={target ? 'button' : undefined}
                  tabIndex={target ? 0 : undefined}
                  onKeyDown={(event) => {
                    if (target && (event.key === 'Enter' || event.key === ' ')) {
                      event.preventDefault();
                      handleMarkRead(n);
                    }
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'flex-start',
                    gap: '12px',
                    padding: '12px 18px',
                    borderBottom: '1px solid #F9FAFB',
                    cursor: 'pointer',
                    background: n.is_read ? '#FFFFFF' : '#FEF2F2',
                    transition: 'background 0.15s ease',
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = n.is_read ? '#F9FAFB' : '#FEE2E2')}
                  onMouseLeave={(e) => (e.currentTarget.style.background = n.is_read ? '#FFFFFF' : '#FEF2F2')}
                >
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '8px',
                      background: n.is_read ? '#F3F4F6' : '#DC2626',
                      color: n.is_read ? '#6B7280' : '#FFFFFF',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      marginTop: '2px',
                    }}
                  >
                    <Package size={16} />
                  </div>

                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <span
                        style={{
                          fontSize: '13px',
                          fontWeight: n.is_read ? 600 : 700,
                          color: '#111111',
                        }}
                      >
                        {n.title}
                      </span>
                      {!n.is_read && (
                        <span
                          style={{
                            width: '7px',
                            height: '7px',
                            borderRadius: '50%',
                            background: '#DC2626',
                            flexShrink: 0,
                          }}
                        />
                      )}
                    </div>

                    <p
                      style={{
                        fontSize: '12px',
                        color: '#4B5563',
                        margin: '3px 0 6px',
                        lineHeight: 1.4,
                      }}
                    >
                      {n.message}
                    </p>

                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: '11px',
                        color: '#9CA3AF',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Clock size={11} /> {formatTime(n.created_at)}
                      </span>
                      {target && (
                        <span style={{ color: '#DC2626', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                          {getNotificationActionLabel(target)} <ExternalLink size={10} />
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
