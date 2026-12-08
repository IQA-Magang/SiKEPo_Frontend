import { useEffect, useRef } from 'react';

// Sinkronisasi data antar tab dan antar pengguna tanpa perlu muat ulang halaman.
// 1. Antar tab di browser yang sama: BroadcastChannel memberi tahu tab lain
//    setiap kali ada perubahan data (POST/PUT/PATCH/DELETE yang berhasil).
// 2. Antar perangkat: polling berkala selama tab terlihat, ditambah muat ulang
//    saat tab kembali aktif atau jendela mendapat fokus.

const CHANNEL_NAME = 'sikepo-sync';
let channel = null;

function getChannel() {
  if (channel) return channel;
  if (typeof BroadcastChannel === 'undefined') return null;
  try {
    channel = new BroadcastChannel(CHANNEL_NAME);
  } catch {
    channel = null;
  }
  return channel;
}

// Ambil nama modul dari endpoint, contoh '/api/peminjaman/5/keputusan' -> 'peminjaman'
export function topicFromEndpoint(endpoint) {
  const path = String(endpoint || '').split('?')[0];
  const parts = path.split('/').filter(Boolean);
  return parts[0] === 'api' ? parts[1] || '' : parts[0] || '';
}

// Beri tahu tab lain bahwa data suatu modul berubah.
export function announceDataChange(topic) {
  const ch = getChannel();
  if (!ch || !topic) return;
  try {
    ch.postMessage({ type: 'data-changed', topic, at: Date.now() });
  } catch {
    // abaikan: sinkron tetap berjalan lewat polling
  }
}

// Jalankan `callback` secara otomatis:
// - setiap `interval` ms selama tab terlihat,
// - saat tab kembali terlihat atau jendela mendapat fokus,
// - saat tab lain mengumumkan perubahan pada salah satu `topics` (kosong = semua).
export function useLiveRefresh(callback, { topics = [], interval = 10000, enabled = true } = {}) {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;
  const topicKey = topics.join('|');

  useEffect(() => {
    if (!enabled) return undefined;
    const topicList = topicKey ? topicKey.split('|') : [];
    let lastRun = Date.now();
    let pendingDirty = false;
    let inFlight = false;

    const run = async () => {
      if (document.visibilityState !== 'visible') return;
      if (inFlight) return;
      inFlight = true;
      pendingDirty = false;
      lastRun = Date.now();
      try {
        await callbackRef.current?.();
      } finally {
        inFlight = false;
      }
    };

    // Hindari muat ulang beruntun (misalnya focus dan visibilitychange bersamaan),
    // namun tetap muat ulang segera bila ada perubahan dari tab lain saat tab tersembunyi.
    const runIfIdle = () => {
      if (pendingDirty || Date.now() - lastRun > 1500) run();
    };

    const timer = setInterval(run, interval);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') runIfIdle();
    };
    const onMessage = (event) => {
      const msg = event?.data;
      if (!msg || msg.type !== 'data-changed') return;
      if (topicList.length === 0 || topicList.includes(msg.topic)) {
        if (document.visibilityState === 'visible') {
          run();
        } else {
          pendingDirty = true;
        }
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('focus', runIfIdle);
    const ch = getChannel();
    ch?.addEventListener('message', onMessage);

    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('focus', runIfIdle);
      ch?.removeEventListener('message', onMessage);
    };
  }, [topicKey, interval, enabled]);
}
