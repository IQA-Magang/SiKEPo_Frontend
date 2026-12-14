import { announceDataChange, topicFromEndpoint } from '../lib/liveSync.js';

export const API_BASE = (import.meta.env.VITE_API_BASE || 'http://localhost:5000').replace(/\/+$/, '');

const TOKEN_KEY = 'sikepo_token';
const USER_KEY = 'sikepo_user';
const SIGNATURE_KEY_PREFIX = 'sikepo_signature_';

// ------------------------------------------------------------------
// Helper: ambil token dari sessionStorage (dengan migrasi legacy localStorage)
// ------------------------------------------------------------------
export function getToken() {
  let token = sessionStorage.getItem(TOKEN_KEY);
  if (!token) {
    // Migrasi otomatis jika sebelumnya tersimpan di localStorage
    const legacy = localStorage.getItem(TOKEN_KEY);
    if (legacy) {
      sessionStorage.setItem(TOKEN_KEY, legacy);
      localStorage.removeItem(TOKEN_KEY);
      token = legacy;
    }
  }
  return token;
}

// ------------------------------------------------------------------
// Helper: ambil user yang sedang login
// ------------------------------------------------------------------
export function getCurrentUser() {
  try {
    let raw = sessionStorage.getItem(USER_KEY);
    if (!raw) {
      const legacy = localStorage.getItem(USER_KEY);
      if (legacy) {
        sessionStorage.setItem(USER_KEY, legacy);
        localStorage.removeItem(USER_KEY);
        raw = legacy;
      }
    }
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function getSignatureStorageKey(user) {
  const userId = user?.user_id ?? user?.id;
  return userId == null ? null : `${SIGNATURE_KEY_PREFIX}${userId}`;
}

export function getSavedSignature(user = getCurrentUser()) {
  const key = getSignatureStorageKey(user);
  if (!key) return '';

  const localValue = localStorage.getItem(key);
  if (localValue !== null) return localValue;

  const sessionValue = sessionStorage.getItem(key);
  if (sessionValue) {
    localStorage.setItem(key, sessionValue);
    sessionStorage.removeItem(key);
    return sessionValue;
  }

  return '';
}

export function saveSignature(signature, user = getCurrentUser()) {
  const key = getSignatureStorageKey(user);
  if (!key) {
    throw new Error('Tanda tangan tidak dapat disimpan karena identitas pengguna tidak tersedia.');
  }
  localStorage.setItem(key, signature);
}

export function removeSavedSignature(user = getCurrentUser()) {
  const key = getSignatureStorageKey(user);
  if (key) {
    localStorage.removeItem(key);
    sessionStorage.removeItem(key);
  }
}

// ------------------------------------------------------------------
// Central Error Formatter
// ------------------------------------------------------------------
export function parseApiError(data, status) {
  if (!data) {
    if (status === 401) return 'Sesi telah berakhir atau belum terautentikasi. Silakan login kembali.';
    if (status === 403) return 'Akses ditolak: Anda tidak memiliki izin untuk tindakan ini.';
    if (status === 404) return 'Resource yang diminta tidak ditemukan.';
    if (status >= 500) return 'Terjadi gangguan pada server. Silakan coba beberapa saat lagi.';
    return `Terjadi kesalahan (HTTP ${status || 'Unknown'})`;
  }

  if (typeof data === 'string') return data;
  if (data.message && typeof data.message === 'string') return data.message;
  if (data.error && typeof data.error === 'string') return data.error;
  if (Array.isArray(data.errors) && data.errors.length > 0) {
    return data.errors.map(e => e.message || e).join(', ');
  }

  return `Operasi gagal (Status ${status})`;
}

// ------------------------------------------------------------------
// fetchWithAuth — wrapper dengan Bearer token otomatis & central error handling
// ------------------------------------------------------------------
export async function fetchWithAuth(endpoint, options = {}) {
  const token = getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {}),
  };

  let res;
  try {
    res = await fetch(`${API_BASE}${endpoint}`, { ...options, headers });
  } catch (networkErr) {
    const err = new Error('Koneksi jaringan terputus atau backend tidak dapat dijangkau.');
    err.isNetworkError = true;
    throw err;
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    // 401: Auto Logout & cleanup
    if (res.status === 401) {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(USER_KEY);
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
      window.dispatchEvent(new CustomEvent('sikepo_session_expired', {
        detail: { message: 'Sesi login Anda telah berakhir. Silakan masuk kembali.' }
      }));
    }

    // 403: Forbidden handling
    if (res.status === 403 && !options.suppressForbiddenEvent) {
      window.dispatchEvent(new CustomEvent('sikepo_auth_forbidden', {
        detail: { message: data?.message || 'Akses ditolak: Role Anda tidak memiliki izin untuk tindakan ini.' }
      }));
    }

    const errorMsg = parseApiError(data, res.status);
    const err = new Error(errorMsg);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  // Perubahan data berhasil: beri tahu tab lain agar memuat ulang tanpa refresh manual
  const method = String(options.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    announceDataChange(topicFromEndpoint(endpoint));
  }

  return data;
}


// ------------------------------------------------------------------
// fetchFormData — untuk upload file (multipart)
// ------------------------------------------------------------------
export async function fetchFormData(endpoint, formData) {
  const token = getToken();
  const res = await fetch(`${API_BASE}${endpoint}`, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.message || `Upload gagal (${res.status})`);
  }
  announceDataChange(topicFromEndpoint(endpoint));
  return data;
}

// ------------------------------------------------------------------
// fetchBlobWithAuth — untuk resource binary yang dilindungi autentikasi
// ------------------------------------------------------------------
export async function fetchBlobWithAuth(endpoint, { cache = "default" } = {}) {
  const token = getToken();
  let res;
  try {
    res = await fetch(`${API_BASE}${endpoint}`, {
      cache,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
  } catch {
    throw new Error('Koneksi jaringan terputus atau backend tidak dapat dijangkau.');
  }

  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(parseApiError(data, res.status));
  }

  return res.blob();
}

// ------------------------------------------------------------------
// Helper: format URL foto/gambar
// ------------------------------------------------------------------
export function formatPhotoUrl(foto) {
  if (!foto) return null;
  const clean = String(foto).trim();
  if (!clean || ['null', 'undefined', 'none', '-'].includes(clean)) return null;
  if (clean.startsWith('data:image/') || clean.startsWith('http')) return clean;
  const path = clean.startsWith('/') ? clean : `/${clean}`;
  return `${API_BASE}${path}`;
}

// ID ini adalah primary key peralatan yang dipakai oleh seluruh endpoint.
// Alias dipertahankan agar frontend tetap kompatibel dengan bentuk respons lama.
export function getEquipmentId(peralatan) {
  return peralatan?.id ?? peralatan?.peralatan_id ?? peralatan?.id_peralatan ?? peralatan?.equipment_id ?? null;
}

export function getEquipmentLabId(peralatan, roomsById) {
  const equipmentRoom = peralatan?.ruangan;
  const roomId =
    peralatan?.ruangan_id ?? peralatan?.room_id ?? equipmentRoom?.id;
  const room = roomsById.get(String(roomId)) || equipmentRoom;

  return room?.labs_id ?? room?.labs?.id ?? null;
}

// Backend memakai kategori_peralatan_id sebagai foreign key.
// kategori_id tetap didukung untuk respons lama, tetapi nilai 0 bukan ID valid.
export function getEquipmentCategoryId(peralatan) {
  const legacyId = Number(peralatan?.kategori_id);
  if (Number.isInteger(legacyId) && legacyId > 0) return legacyId;

  const categoryId = Number(peralatan?.kategori_peralatan_id);
  return Number.isInteger(categoryId) && categoryId > 0 ? categoryId : null;
}

export const STATIC_EQUIPMENT_CATEGORIES = [
  {
    id: 1,
    label: 'Alat Ukur',
    desc: 'Peralatan yang menghasilkan nilai terukur, dan ketelitiannya mempengaruhi keabsahan hasil yang dilaporkan.',
  },
  {
    id: 2,
    label: 'Alat Bantu',
    desc: 'Peralatan yang diperlukan agar pengujian dapat berjalan, tetapi pembacaannya tidak masuk ke perhitungan hasil.',
  },
  {
    id: 3,
    label: 'Artefak Acuan',
    desc: 'Benda yang menjadi acuan pembanding sebagai yang diukur, bukan yang membaca. Mencakup Alat Standar dan Golden Sample.',
  },
  {
    id: 4,
    label: 'Komponen Pendukung',
    desc: 'Bahan atau data yang habis, kedaluwarsa, atau diperbarui — bukan barang inventaris yang tetap.',
  },
];

// =============================================================
// AUTH
// POST /api/users/login
// GET  /recaptcha/sitekey
// =============================================================
export const authApi = {
  login: async ({ email, password, recaptcha_token }) => {
    // Bersihkan kredensial lama sebelum mengirim request login baru
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);

    let res;
    try {
      res = await fetch(`${API_BASE}/api/users/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, recaptcha_token }),
      });
    } catch (networkErr) {
      throw new Error('Koneksi jaringan terputus atau server backend tidak dapat dijangkau.');
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      const errMsg = parseApiError(data, res.status);
      throw new Error(errMsg || `Login gagal (${res.status})`);
    }

    // Simpan ke sessionStorage (Prioritas 1: Hindari localStorage untuk mitigasi risiko XSS)
    sessionStorage.setItem(TOKEN_KEY, data.data.token);
    sessionStorage.setItem(USER_KEY, JSON.stringify(data.data.user));

    return data.data;
  },

  logout: () => {
    // Hapus kredensial sesi, tetapi pertahankan tanda tangan yang tersimpan per user
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(USER_KEY);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    window.dispatchEvent(new CustomEvent('sikepo_auth_logout'));
  },

  getRecaptchaSiteKey: async () => {
    try {
      const res = await fetch(`${API_BASE}/recaptcha/sitekey`);
      const data = await res.json().catch(() => ({}));
      return data.site_key || null;
    } catch {
      return null;
    }
  },
};

// =============================================================
// USERS  — /api/users
// GET /          → { success, data: User[] } [admin]
// GET /manager/  → { success, data: User[] } [manager, scoped to lab]
// GET /me        → { success, data: User, token? } [authenticated]
// GET /:id       → { success, data: User }
// POST /         → { success, data: User }  [admin]
// PUT /:id       → { success, data: User }  [admin]
// PATCH /manager/:id/pengelola → { success, data: User } [manager]
// PUT /me/password → { success, message }
// DELETE /:id    → { success }              [admin]
// =============================================================
function usersPath() {
  return getCurrentUser()?.role?.trim().toLowerCase() === 'manager'
    ? '/api/users/manager'
    : '/api/users';
}

export const usersApi = {
  getAll: () => fetchWithAuth(`${usersPath()}/`),
  getById: (id) => fetchWithAuth(`${usersPath()}/${id}`),
  create: (body) =>
    fetchWithAuth('/api/users/', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) =>
    fetchWithAuth(`/api/users/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  setPengelola: (id, pengelola) =>
    fetchWithAuth(`/api/users/manager/${id}/pengelola`, {
      method: 'PATCH',
      body: JSON.stringify({ pengelola }),
    }),
  getCurrent: () => fetchWithAuth('/api/users/me'),
  changePassword: (body) =>
    fetchWithAuth('/api/users/me/password', {
      method: 'PUT',
      body: JSON.stringify(body),
    }),
  delete: (id) => fetchWithAuth(`/api/users/${id}`, { method: 'DELETE' }),
};

// =============================================================
// LABS  — /api/labs
// =============================================================
export const labsApi = {
  getAll: () => fetchWithAuth('/api/labs'),
  getById: (id) => fetchWithAuth(`/api/labs/${id}`),
  create: (body) =>
    fetchWithAuth('/api/labs/', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) =>
    fetchWithAuth(`/api/labs/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (id) => fetchWithAuth(`/api/labs/${id}`, { method: 'DELETE' }),
};

// =============================================================
// RUANGAN  — /api/ruangan
// =============================================================
export const ruanganApi = {
  getAll: () => fetchWithAuth('/api/ruangan'),
  getByLabsId: (labsId) => fetchWithAuth(`/api/ruangan/labs/${labsId}`),
  getByPicId: (picId) => fetchWithAuth(`/api/ruangan/pic/${picId}`),
  getById: (id) => fetchWithAuth(`/api/ruangan/${id}`),
  create: (body) =>
    fetchWithAuth('/api/ruangan/', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) =>
    fetchWithAuth(`/api/ruangan/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (id) => fetchWithAuth(`/api/ruangan/${id}`, { method: 'DELETE' }),
};

// =============================================================
// KELOMPOK ASSET  — /api/kelompok-asset
// =============================================================
export const kelompokAssetApi = {
  getAll: () => fetchWithAuth('/api/kelompok-asset'),
  getById: (id) => fetchWithAuth(`/api/kelompok-asset/${id}`),
  create: (body) =>
    fetchWithAuth('/api/kelompok-asset/', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) =>
    fetchWithAuth(`/api/kelompok-asset/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (id) => fetchWithAuth(`/api/kelompok-asset/${id}`, { method: 'DELETE' }),
};

// =============================================================
// PERALATAN  — /api/peralatan
// GET /      → { status, data: Peralatan[] }
// GET /:nomor_aset → { status, data: { peralatan, detail } }
// getById resolves the frontend's numeric ID through GET / before requesting by nomor_aset.
// POST /     → { status, nomor_aset, id, pic_id }
// POST /:id/foto   → multipart upload
// GET  /:id/qr     → image/png
// =============================================================
export const peralatanApi = {
  getAll: () => fetchWithAuth('/api/peralatan'),
  getById: async (id) => {
    const response = await fetchWithAuth('/api/peralatan/');
    const items = response?.data;
    if (!Array.isArray(items)) {
      throw new Error('Format respons daftar peralatan tidak valid.');
    }

    const equipment = items.find(
      (item) => String(getEquipmentId(item)) === String(id)
    );
    if (!equipment) {
      throw new Error('Peralatan tidak ditemukan.');
    }
    if (!equipment.nomor_aset) {
      throw new Error('Nomor aset peralatan tidak tersedia.');
    }

    return fetchWithAuth(`/api/peralatan/${encodeURIComponent(equipment.nomor_aset)}`);
  },
  getByAssetNumber: (assetNumber) =>
    fetchWithAuth(`/api/peralatan/${encodeURIComponent(assetNumber)}`),
  create: (body) =>
    fetchWithAuth('/api/peralatan/', { method: 'POST', body: JSON.stringify(body) }),
  updateNomorAset: (id, nomor_aset) =>
    fetchWithAuth(`/api/peralatan/${id}/nomor-aset`, {
      method: 'PUT',
      body: JSON.stringify({ nomor_aset }),
    }),
  uploadFoto: (id, file) => {
    const form = new FormData();
    form.append('foto', file);
    return fetchFormData(`/api/peralatan/${id}/foto`, form);
  },
  downloadBulkTemplate: () => fetchBlobWithAuth('/api/peralatan/template-bulk'),
  uploadBulk: (workbook, attachments = []) => {
    const form = new FormData();
    form.append('file_excel', workbook);
    attachments.forEach((file) => form.append('lampiran', file));
    return fetchFormData('/api/peralatan/bulk-upload', form);
  },
  getQRCodeUrl: (id) => `${API_BASE}/api/peralatan/${id}/qr`,
};

export const kalibrasiApi = {
  create: (peralatanId, body) =>
    fetchWithAuth(`/api/peralatan/${peralatanId}/kalibrasi`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getByEquipment: (peralatanId) =>
    fetchWithAuth(`/api/peralatan/${peralatanId}/kalibrasi`),
  getById: (id) => fetchWithAuth(`/api/kalibrasi/${id}`),
  updateStatus: (id, status) =>
    fetchWithAuth(`/api/kalibrasi/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  updateDueDate: (id, tgl_jatuh_tempo) =>
    fetchWithAuth(`/api/kalibrasi/${id}/jatuh-tempo`, {
      method: 'PATCH',
      body: JSON.stringify({ tgl_jatuh_tempo }),
    }),
  recordEquipmentOut: (id, body) =>
    fetchWithAuth(`/api/kalibrasi/${id}/alat-keluar`, {
      method: 'PATCH',
      body: JSON.stringify(body),
    }),
  complete: (id, {
    no_sertifikat,
    diterbitkan_oleh,
    tgl_kalibrasi,
    sertifikat_pdf,
    buat_rencana_berikutnya = true,
  }) => {
    const form = new FormData();
    form.append('no_sertifikat', no_sertifikat);
    form.append('diterbitkan_oleh', diterbitkan_oleh);
    form.append('tgl_kalibrasi', tgl_kalibrasi);
    form.append('sertifikat_pdf', sertifikat_pdf);
    form.append('buat_rencana_berikutnya', String(buat_rencana_berikutnya));
    return fetchFormData(`/api/kalibrasi/${id}/selesai`, form);
  },
};

export const verifikasiFungsiApi = {
  create: (peralatanId, body, pdfFile) => {
    if (!pdfFile) {
      return fetchWithAuth(`/api/peralatan/${peralatanId}/verifikasi-fungsi`, {
        method: 'POST',
        body: JSON.stringify(body),
      });
    }

    const form = new FormData();
    form.append('data', JSON.stringify(body));
    form.append('pdf_laporan', pdfFile);
    return fetchFormData(`/api/peralatan/${peralatanId}/verifikasi-fungsi`, form);
  },
  updateStatus: (id, status) =>
    fetchWithAuth(`/api/verifikasi-fungsi/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  updateDueDate: (id, tgl_jatuh_tempo) =>
    fetchWithAuth(`/api/verifikasi-fungsi/${id}/jatuh-tempo`, {
      method: 'PATCH',
      body: JSON.stringify({ tgl_jatuh_tempo }),
    }),
  complete: (id, {
    tgl_pemeriksaan_terakhir,
    tgl_jatuh_tempo,
    pelaksana,
    hasil,
    no_laporan,
    pdf_laporan,
  }) => {
    const form = new FormData();
    form.append('tgl_pemeriksaan_terakhir', tgl_pemeriksaan_terakhir);
    form.append('tgl_jatuh_tempo', tgl_jatuh_tempo);
    form.append('pelaksana', pelaksana);
    form.append('hasil', hasil);
    form.append('no_laporan', no_laporan);
    form.append('pdf_laporan', pdf_laporan);
    return fetchFormData(`/api/verifikasi-fungsi/${id}/selesai`, form);
  },
  getByEquipment: (peralatanId) =>
    fetchWithAuth(`/api/peralatan/${peralatanId}/verifikasi-fungsi`),
  getById: (id) => fetchWithAuth(`/api/verifikasi-fungsi/${id}`),
};

// =============================================================
// PENGECEKAN ANTARA — /api/pengecekan-antara
// =============================================================
export const pengecekanAntaraApi = {
  getAll: () => fetchWithAuth('/api/pengecekan-antara/'),
  getById: (id) => fetchWithAuth(`/api/pengecekan-antara/${id}`),
  create: (body) =>
    fetchWithAuth('/api/pengecekan-antara/', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateRealisasi: (id, body) =>
    fetchWithAuth(`/api/pengecekan-antara/${id}/realisasi`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  review: (id, body) =>
    fetchWithAuth(`/api/pengecekan-antara/${id}/review`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};

// =============================================================
// PEMELIHARAAN — /api/pemeliharaan
// =============================================================
export const pemeliharaanApi = {
  getAll: () => fetchWithAuth('/api/pemeliharaan/'),
  getById: (id) => fetchWithAuth(`/api/pemeliharaan/${id}`),
  create: (body) =>
    fetchWithAuth('/api/pemeliharaan/', {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  updateRealisasi: (id, body) =>
    fetchWithAuth(`/api/pemeliharaan/${id}/realisasi`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  review: (id, body) =>
    fetchWithAuth(`/api/pemeliharaan/${id}/review`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
};

export function normalizePemeriksaanSchedule(schedule, jenisJadwal) {
  return {
    ...schedule,
    id: `${jenisJadwal}-${schedule.id}`,
    record_id: schedule.id,
    jenis_jadwal: jenisJadwal,
    peran_jadwal: 'tambahan',
  };
}

export async function getAllPemeriksaanSchedules({ silent = false } = {}) {
  const opts = silent ? { suppressForbiddenEvent: true } : {};

  const [pengecekanResult, pemeliharaanResult] = await Promise.allSettled([
    fetchWithAuth('/api/pengecekan-antara/', opts),
    fetchWithAuth('/api/pemeliharaan/', opts),
  ]);

  // Jika keduanya 403 (manager belum punya akses GET di backend lama), return []
  const isForbidden = (r) => r.status === 'rejected' && r.reason?.status === 403;
  if (isForbidden(pengecekanResult) && isForbidden(pemeliharaanResult)) {
    return [];
  }

  // Jika bukan 403, lempar error agar caller bisa tahu
  if (pengecekanResult.status === 'rejected') throw pengecekanResult.reason;
  if (pemeliharaanResult.status === 'rejected') throw pemeliharaanResult.reason;

  const pengecekanResponse = pengecekanResult.value;
  const pemeliharaanResponse = pemeliharaanResult.value;

  if (!Array.isArray(pengecekanResponse?.data) || !Array.isArray(pemeliharaanResponse?.data)) {
    throw new Error('Format respons pengecekan antara atau pemeliharaan tidak valid.');
  }
  return [
    ...pengecekanResponse.data.map((schedule) => normalizePemeriksaanSchedule(schedule, 'pengecekan_antara')),
    ...pemeliharaanResponse.data.map((schedule) => normalizePemeriksaanSchedule(schedule, 'pemeliharaan')),
  ];
}

// =============================================================
// KATEGORI PERALATAN  — /api/kategori-peralatan
// =============================================================
export const kategoriPeralatanApi = {
  getAll: () => fetchWithAuth('/api/kategori-peralatan/'),
  getById: (id) => fetchWithAuth(`/api/kategori-peralatan/${id}`),
  create: (body) =>
    fetchWithAuth('/api/kategori-peralatan/', { method: 'POST', body: JSON.stringify(body) }),
  update: (id, body) =>
    fetchWithAuth(`/api/kategori-peralatan/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (id) => fetchWithAuth(`/api/kategori-peralatan/${id}`, { method: 'DELETE' }),
};

// =============================================================
// VERIFIKASI PERALATAN — /api/verifikasi
// =============================================================
export const verifikasiApi = {
  getAll: () => fetchWithAuth('/api/verifikasi/'),
  getPengajuan: () => fetchWithAuth('/api/verifikasi/pengajuan'),
  getLogPeninjauan: () => fetchWithAuth('/api/verifikasi/log-peninjauan'),
  getLogByPeralatanId: (peralatanId) =>
    fetchWithAuth(`/api/verifikasi/log-peninjauan/peralatan/${peralatanId}`),
  getByPeralatanId: (peralatanId) =>
    fetchWithAuth(`/api/verifikasi/peralatan/${peralatanId}`),
  getHistoriByPeralatanId: (peralatanId) =>
    fetchWithAuth(`/api/verifikasi/histori/${peralatanId}`),
  getActionHistory: (id) =>
    fetchWithAuth(`/api/verifikasi/riwayat-aksi/${id}`),
  getById: (id) => fetchWithAuth(`/api/verifikasi/${id}`),
  create: (body) =>
    fetchWithAuth('/api/verifikasi/', { method: 'POST', body: JSON.stringify(body) }),
  signPic: (id, signature) =>
    fetchWithAuth(`/api/verifikasi/${id}/sign-pic`, {
      method: 'PUT', body: JSON.stringify({ signature }),
    }),
  approve: (id, signature) =>
    fetchWithAuth(`/api/verifikasi/${id}/approve`, {
      method: 'PUT', body: JSON.stringify({ signature }),
    }),
  reject: (id, body) =>
    fetchWithAuth(`/api/verifikasi/${id}/reject`, {
      method: 'PUT', body: JSON.stringify(body),
    }),
  delete: (id) => fetchWithAuth(`/api/verifikasi/${id}`, { method: 'DELETE' }),
};

// =============================================================
// DOKUMEN PERALATAN  — /api/dokumen-peralatan
// =============================================================
export const dokumenApi = {
  getAll: () => fetchWithAuth('/api/dokumen-peralatan'),
  getByPeralatanId: (id) => fetchWithAuth(`/api/dokumen-peralatan/peralatan/${id}`),
  getById: (id) => fetchWithAuth(`/api/dokumen-peralatan/${id}`),
  create: (body) =>
    fetchWithAuth('/api/dokumen-peralatan/', { method: 'POST', body: JSON.stringify(body) }),
  upload: (peralatanId, file, namaDokumen = file.name) => {
    const form = new FormData();
    form.append('dokumen', file);
    form.append('nama_dokumen', namaDokumen);
    form.append('peralatan_id', String(peralatanId));
    return fetchFormData('/api/dokumen-peralatan/', form);
  },
  update: (id, body) =>
    fetchWithAuth(`/api/dokumen-peralatan/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  delete: (id) => fetchWithAuth(`/api/dokumen-peralatan/${id}`, { method: 'DELETE' }),
};

// =============================================================
// NOTIFICATIONS  — /api/notifications  [manager only]
// GET /user/:user_id  → { status, data: Notification[], count }
// PATCH /:id/read     → { status }
// =============================================================
export const notificationApi = {
  getByUserId: (userId) => fetchWithAuth(`/api/notifications/user/${userId}`),
  markRead: (id) =>
    fetchWithAuth(`/api/notifications/${id}/read`, { method: 'PATCH' }),
};

export async function markNotificationsAsReadByRef({ ticketCode } = {}) {
  try {
    const user = getCurrentUser();
    const userId = user?.user_id ?? user?.id;
    if (!userId) return;

    const codeStr = (ticketCode || '').trim();
    // Harus ada kode tiket spesifik dengan format valid (misal: PJM-2026-0001)
    if (!codeStr || codeStr.length < 5) return;

    // 1. Dispatch optimistic reload seketika agar angka pada badge lonceng langsung berkurang
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('notifications:reload', { detail: { ticketCode: codeStr } }));
    }

    const res = await notificationApi.getByUserId(userId);
    const notifications = res?.data || [];
    const unread = notifications.filter((n) => !n.is_read);
    if (!unread.length) return;

    // Gunakan word boundary regex agar hanya mencocokkan kode tiket utuh dan presisi
    // (Mencegah false positive substring seperti 'pjm-20' mencocokkan semua tahun '2026')
    const escaped = codeStr.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&');
    const regex = new RegExp(`\\b${escaped}\\b`, 'i');

    const targets = unread.filter((n) => {
      const msg = n.message || '';
      const title = n.title || '';
      return regex.test(msg) || regex.test(title);
    });

    if (targets.length > 0) {
      const readIds = targets.map((t) => t.id);
      await Promise.allSettled(readIds.map((id) => notificationApi.markRead(id)));
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('notifications:reload', { detail: { ticketCode: codeStr, readIds } }));
      }
    }
  } catch (err) {
    console.warn('Auto mark notification read failed:', err);
  }
}

// =============================================================
// LOGBOOK PERALATAN — /api/peralatan/:id/logbook
// GET /:id/logbook?jenis=... → { success, data: LogbookItem[] }
// =============================================================
export const logbookApi = {
  getByPeralatanId: (peralatanId, jenis = 'peminjaman') => {
    const query = jenis ? `?jenis=${encodeURIComponent(jenis)}` : '';
    return fetchWithAuth(`/api/peralatan/${peralatanId}/logbook${query}`);
  },
};

export const penggunaanApi = {
  create: (peralatanId, body) =>
    fetchWithAuth(`/api/peralatan/${peralatanId}/penggunaan`, {
      method: 'POST',
      body: JSON.stringify(body),
    }),
  getHistory: (peralatanId, params = {}) => {
    const query = new URLSearchParams();
    if (params.from) query.set('from', params.from);
    if (params.to) query.set('to', params.to);
    if (params.q) query.set('q', params.q);
    query.set('page', String(params.page || 1));
    query.set('limit', String(params.limit || 20));
    return fetchWithAuth(`/api/peralatan/${peralatanId}/penggunaan?${query}`);
  },
  getFrequency: (peralatanId, params = {}) => {
    const query = new URLSearchParams();
    if (params.from) query.set('from', params.from);
    if (params.to) query.set('to', params.to);
    const queryString = query.toString();
    const suffix = queryString ? `?${queryString}` : '';
    return fetchWithAuth(`/api/peralatan/${peralatanId}/penggunaan/frekuensi${suffix}`);
  },
};

// =============================================================
// PEMINJAMAN PERALATAN — /api/peminjaman
// GET /          → { success, data: Peminjaman[] }
// POST /         → { success, data: Peminjaman }
// GET /:id       → { success, data: Peminjaman }
// PUT /:id/keputusan → { success, data: Peminjaman }
// =============================================================
export const peminjamanApi = {
  getAll: (params = {}) => {
    const searchParams = new URLSearchParams();
    if (params.peran) searchParams.append('peran', params.peran);
    if (params.status && params.status !== 'SEMUA') searchParams.append('status', params.status);
    if (params.menunggu_saya !== undefined && params.menunggu_saya !== null && params.menunggu_saya !== '') {
      searchParams.append('menunggu_saya', String(params.menunggu_saya));
    }
    if (params.peralatan_id) searchParams.append('peralatan_id', String(params.peralatan_id));
    const query = searchParams.toString() ? `?${searchParams.toString()}` : '';
    return fetchWithAuth(`/api/peminjaman${query}`);
  },
  getById: (id) => fetchWithAuth(`/api/peminjaman/${id}`),
  getAllJadwal: () => fetchWithAuth('/api/peminjaman/jadwal'),
  getJadwal: (peralatanId) => fetchWithAuth(`/api/peminjaman/jadwal/${peralatanId}`),
  create: (body) =>
    fetchWithAuth('/api/peminjaman', { method: 'POST', body: JSON.stringify(body) }),
  keputusan: (id, body) =>
    fetchWithAuth(`/api/peminjaman/${id}/keputusan`, { method: 'PUT', body: JSON.stringify(body) }),
  serahTerima: (id, body) =>
    fetchWithAuth(`/api/peminjaman/${id}/serah-terima`, { method: 'POST', body: JSON.stringify(body) }),
  pengembalian: (id, body) =>
    fetchWithAuth(`/api/peminjaman/${id}/pengembalian`, { method: 'POST', body: JSON.stringify(body) }),
  persetujuanKembali: (id, body) =>
    fetchWithAuth(`/api/peminjaman/${id}/persetujuan-kembali`, { method: 'PUT', body: JSON.stringify(body) }),
  ajukanPerpanjangan: (id, body) =>
    fetchWithAuth(`/api/peminjaman/${id}/perpanjangan`, { method: 'POST', body: JSON.stringify(body) }),
  keputusanPerpanjangan: (id, perpanjanganId, body) =>
    fetchWithAuth(`/api/peminjaman/${id}/perpanjangan/${perpanjanganId}/keputusan`, { method: 'PUT', body: JSON.stringify(body) }),
};

// =============================================================
// PENINJAUAN PERALATAN — /api/peninjauan (TLKM13/IK/014)
// GET /api/peninjauan     → { success, data: [ringkasan] } (termasuk baris BELUM_DIBUKA, id 0)
// GET /api/peninjauan/:id → { success, data: detail }
// POST/PUT (buka & per tahap) → { success, message, data: detail terbaru }
// =============================================================
const putPeninjauan = (id, path, body) =>
  fetchWithAuth(`/api/peninjauan/${id}/${path}`, { method: 'PUT', body: JSON.stringify(body) });

export const peninjauanApi = {
  getAll: (params = {}) => {
    const searchParams = new URLSearchParams();
    if (params.status && params.status !== 'SEMUA') searchParams.append('status', params.status);
    if (params.pemicu && params.pemicu !== 'SEMUA') searchParams.append('pemicu', params.pemicu);
    if (params.q) searchParams.append('q', params.q);
    const query = searchParams.toString() ? `?${searchParams.toString()}` : '';
    return fetchWithAuth(`/api/peninjauan${query}`);
  },
  getById: (id) => fetchWithAuth(`/api/peninjauan/${id}`),
  // Baris BELUM_DIBUKA: { peralatan_id, pemicu_kode?, pemicu_detail? }
  buka: (body) =>
    fetchWithAuth('/api/peninjauan/buka', { method: 'POST', body: JSON.stringify(body) }),
  setBuktiKelayakan: (id, body) => putPeninjauan(id, 'bukti-kelayakan', body),
  evaluasiDampak: (id, body) => putPeninjauan(id, 'evaluasi-dampak', body),
  tindakanLaporan: (id, body) => putPeninjauan(id, 'tindakan-laporan', body),
  sebabPenyimpangan: (id, body) => putPeninjauan(id, 'sebab-penyimpangan', body),
  tindakLanjut: (id, body) => putPeninjauan(id, 'tindak-lanjut', body),
  review: (id, body) => putPeninjauan(id, 'review', body),
};

// =============================================================
// AKUN & TANDA TANGAN — /api/akun
// GET    /api/akun/ttd → { status: 'success', data: { user_id, nama, ttd, updated_at } }
// PUT    /api/akun/ttd → { status: 'success', message: '...', data: { user_id, ttd, updated_at } }
// DELETE /api/akun/ttd → { status: 'success', message: '...' }
// =============================================================
export const akunApi = {
  getTtd: () => fetchWithAuth('/api/akun/ttd'),
  saveTtd: (ttd) =>
    fetchWithAuth('/api/akun/ttd', { method: 'PUT', body: JSON.stringify({ ttd }) }),
  deleteTtd: () =>
    fetchWithAuth('/api/akun/ttd', { method: 'DELETE' }),
};


export const STATUS_ALAT_OPTIONS = [
  'Karantina', 'Aktif', 'Dipinjam', 'Dalam Kalibrasi', 'Dalam Verifikasi Fungsi', 'Do Not Use', 'Rusak'
];

export const STATUS_BADGE_CLASS = {
  'Aktif': 'badge-aktif',
  'Dipinjam': 'badge-dipinjam',
  'Dalam Kalibrasi': 'badge-kalibrasi',
  'Dalam Verifikasi Fungsi': 'badge-kalibrasi',
  'Do Not Use': 'badge-rusak',
  'Rusak': 'badge-rusak',
  'Karantina': 'badge-rusak',
};
