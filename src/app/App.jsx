import React, { lazy, Suspense, useState, useEffect, useRef } from 'react';
import Sidebar from '../shared/components/layout/Sidebar.jsx';
import Topbar from '../shared/components/layout/Topbar.jsx';
import {
  Router,
  Routes,
  Route,
  ProtectedRoute,
  useNavigate,
  useLocation,
  useParams,
  Navigate,
  useRouteLoading,
} from './router/Router.jsx';
import { ToastProvider, useToast } from './providers/ToastContext.jsx';
import { ConfirmProvider } from './providers/ConfirmContext.jsx';
import { getCurrentUser, getToken, usersApi } from '../shared/services/api.js';
import { useLiveRefresh } from '../shared/lib/liveSync.js';
import { ACCESS, ACTIONS, getUserRole } from '../shared/utils/permissions.js';

// Pages are split into route-level chunks and loaded only when visited.
const Login = lazy(() => import('../features/auth/Login.jsx'));
const Dashboard = lazy(() => import('../features/dashboard/Dashboard.jsx'));
const EquipmentList = lazy(() => import('../features/equipment/EquipmentList.jsx'));
const EquipmentDetail = lazy(() => import('../features/equipment/EquipmentDetail.jsx'));
const EquipmentCreate = lazy(() => import('../features/equipment/EquipmentCreate.jsx'));
const UserManagement = lazy(() => import('../features/admin/users/UserManagement.jsx'));
const LabsManagement = lazy(() => import('../features/admin/laboratories/LabsManagement.jsx'));
const RuanganManagement = lazy(() => import('../features/admin/rooms/RuanganManagement.jsx'));
const AssetGroupManagement = lazy(() => import('../features/admin/asset-groups/AssetGroupManagement.jsx'));
const CategoryManagement = lazy(() => import('../features/admin/categories/CategoryManagement.jsx'));
const Settings = lazy(() => import('../features/settings/Settings.jsx'));
import NotFound from '../pages/NotFound.jsx';
import Forbidden from '../pages/Forbidden.jsx';
const VerificationManagement = lazy(() => import('../features/verification/VerificationManagement.jsx'));
const PengecekanAntaraPemeliharaan = lazy(() => import('../features/scheduling/PengecekanAntaraPemeliharaan.jsx'));
const InspectionCycleManagement = lazy(() => import('../features/inspection/InspectionCycleManagement.jsx'));
const LandingPage = lazy(() => import('../pages/LandingPage.jsx'));
const GuestEquipmentPage = lazy(() => import('../features/guest-equipment/GuestEquipmentPage.jsx'));
const LoanRequest = lazy(() => import('../features/loan/LoanRequest.jsx'));
const LoanApproval = lazy(() => import('../features/loan/LoanApproval.jsx'));
const EquipmentReviewManagement = lazy(() => import('../features/review/EquipmentReviewManagement.jsx'));
const QRScannerModal = lazy(() => import('../shared/components/QRScannerModal.jsx'));

// Wrapper for parameterized Equipment Detail
function EquipmentDetailRoute({ initialSection = 'informasi' }) {
  const { id } = useParams();
  const navigate = useNavigate();
  return <EquipmentDetail equipmentId={id} onNavigate={navigate} initialSection={initialSection} />;
}

function VerificationRoute() {
  const { id } = useParams();
  const navigate = useNavigate();
  return <VerificationManagement equipmentId={id} onNavigate={navigate} />;
}

function GuestEquipmentRoute() {
  const params = useParams();
  const nomorAset = params['*'] || params.nomor_aset || '';
  const navigate = useNavigate();
  return <GuestEquipmentPage equipmentNumber={nomorAset} onNavigate={navigate} />;
}

function EquipmentLifecycleRoute({ lifecycle, returnPath }) {
  const navigate = useNavigate();
  return (
    <EquipmentList
      onNavigate={navigate}
      initialLifecycle={lifecycle}
      returnPath={returnPath}
    />
  );
}

function LoanRequestRoute() {
  const { id } = useParams();
  const navigate = useNavigate();
  return <LoanRequest equipmentId={id} onNavigate={navigate} />;
}

function PageLoading() {
  const { setRouteSuspended } = useRouteLoading();

  useEffect(() => {
    setRouteSuspended(true);
    return () => setRouteSuspended(false);
  }, [setRouteSuspended]);

  return null;
}

// Global Event Listener for API Auth & Forbidden Notifications
function GlobalAuthListener() {
  const { error, warning } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    function handleSessionExpired(e) {
      const msg = e.detail?.message || 'Sesi login telah berakhir. Silakan masuk kembali.';
      warning(msg, 5000);
      navigate('/login');
    }

    function handleForbidden(e) {
      const msg = e.detail?.message || 'Akses ditolak: Anda tidak memiliki izin untuk tindakan ini.';
      error(msg, 5000);
    }

    window.addEventListener('sikepo_session_expired', handleSessionExpired);
    window.addEventListener('sikepo_auth_forbidden', handleForbidden);

    return () => {
      window.removeEventListener('sikepo_session_expired', handleSessionExpired);
      window.removeEventListener('sikepo_auth_forbidden', handleForbidden);
    };
  }, [error, warning, navigate]);

  return null;
}

// App Layout Shell (Topbar, Sidebar, Main Content)
function AppShell({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [isQrOpen, setIsQrOpen] = useState(false);
  const hamburgerRef = useRef(null);
  const { pathname } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    if (!sidebarOpen) return undefined;

    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setSidebarOpen(false);
        hamburgerRef.current?.focus();
      }
    }

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [sidebarOpen]);

  return (
    <div className="app-shell">
      {/* Mobile Drawer Overlay */}
      <div
        className={`sidebar-overlay ${sidebarOpen ? 'visible' : ''}`}
        onClick={() => setSidebarOpen(false)}
        role="button"
        aria-label="Tutup menu navigasi"
        aria-hidden={!sidebarOpen}
      />

      {/* Sidebar Navigasi Berbasis Role */}
      <Sidebar
        currentPath={pathname}
        onNavigate={(path) => {
          navigate(path);
          setSidebarOpen(false);
        }}
        onClose={() => setSidebarOpen(false)}
        open={sidebarOpen}
      />

      {/* Topbar Header */}
      <Topbar
        currentPath={pathname}
        onNavigate={navigate}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
        hamburgerRef={hamburgerRef}
        onScanQr={() => setIsQrOpen(true)}
      />

      {/* Konten Halaman Utama */}
      <main className="main-content" id="main-view">
        {children}
      </main>

      {isQrOpen && (
        <Suspense fallback={null}>
          <QRScannerModal
            isOpen={isQrOpen}
            onClose={() => setIsQrOpen(false)}
            onNavigate={navigate}
          />
        </Suspense>
      )}
    </div>
  );
}

function getLoginRedirectTarget() {
  const params = new URLSearchParams(window.location.search);
  const target = params.get('redirect') || params.get('returnUrl');
  if (target && target.startsWith('/') && !target.startsWith('//')) {
    return target;
  }
  return '/dashboard';
}

// Route Switcher
function AppContent() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const token = getToken();
  const [, setProfileRevision] = useState(0);

  useLiveRefresh(async () => {
    if (!getToken() || !getCurrentUser()) return;

    try {
      const response = await usersApi.getCurrent();
      const latestUser = response.data;
      const savedUser = getCurrentUser();

      if (response.token && response.token !== getToken()) {
        sessionStorage.setItem('sikepo_token', response.token);
      }

      if (JSON.stringify(savedUser) !== JSON.stringify(latestUser)) {
        sessionStorage.setItem('sikepo_user', JSON.stringify(latestUser));
        setProfileRevision((revision) => revision + 1);
        window.dispatchEvent(new CustomEvent('sikepo_user_profile_updated'));
      }
    } catch (error) {
      if (error.status !== 401) {
        console.error('Gagal memperbarui profil pengguna:', error);
      }
    }
  }, {
    topics: ['users'],
    interval: 10000,
    enabled: Boolean(token),
  });

  if (pathname === '/') {
    return (
      <Suspense fallback={<PageLoading />}>
        <LandingPage onNavigate={navigate} />
      </Suspense>
    );
  }

  // Login page rendered without AppShell
  if (pathname === '/login') {
    if (token) {
      return <Navigate to={getLoginRedirectTarget()} />;
    }
    return (
      <Suspense fallback={<PageLoading />}>
        <Login onNavigate={navigate} />
      </Suspense>
    );
  }

  if (pathname.startsWith('/guest/peralatan/')) {
    return (
      <Suspense fallback={<PageLoading />}>
        <Routes fallback={<NotFound />}>
          <Route
            path="/guest/peralatan/*"
            element={<GuestEquipmentRoute />}
          />
        </Routes>
      </Suspense>
    );
  }

  // If user has no token and is accessing anything else, ProtectedRoute will redirect to /login
  if (!token) {
    return <Navigate to="/" />;
  }

  return (
    <AppShell>
      <Suspense fallback={<PageLoading />}>
        <Routes fallback={<NotFound />}>
          {/* Dashboard */}
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard onNavigate={navigate} />
              </ProtectedRoute>
            }
          />

        {/* Equipment Routes */}
        <Route
          path="/peralatan"
          element={
            <ProtectedRoute feature={ACCESS.MASTER_EQUIPMENT}>
              <EquipmentList onNavigate={navigate} returnPath="/peralatan" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/peralatan/tambah"
          element={
            <ProtectedRoute feature={ACCESS.INPUT_EQUIPMENT} action={ACTIONS.ADD}>
              <EquipmentCreate onNavigate={navigate} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/peralatan/detail/:id"
          element={
            <ProtectedRoute feature={ACCESS.MASTER_EQUIPMENT}>
              <EquipmentDetailRoute />
            </ProtectedRoute>
          }
        />
        <Route
          path="/peralatan/qr/:id"
          element={
            <ProtectedRoute feature={ACCESS.QR_CODE}>
              <EquipmentDetailRoute initialSection="qr" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/peminjaman"
          element={
            <ProtectedRoute feature={ACCESS.LOAN_REQUEST}>
              <LoanApproval onNavigate={navigate} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/peminjaman/tambah"
          element={
            <ProtectedRoute feature={ACCESS.LOAN_REQUEST} action={ACTIONS.ADD}>
              <LoanRequest onNavigate={navigate} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/peminjaman/tambah/:id"
          element={
            <ProtectedRoute feature={ACCESS.LOAN_REQUEST} action={ACTIONS.ADD}>
              <LoanRequestRoute />
            </ProtectedRoute>
          }
        />
        <Route
          path="/peminjaman/:id"
          element={
            <ProtectedRoute feature={ACCESS.LOAN_REQUEST}>
              <LoanRequestRoute />
            </ProtectedRoute>
          }
        />
        <Route path="/peralatan/menunggu-verifikasi" element={<ProtectedRoute feature={ACCESS.EQUIPMENT_ELIGIBILITY}><EquipmentLifecycleRoute lifecycle="pending" returnPath="/peralatan/menunggu-verifikasi" /></ProtectedRoute>} />
        <Route path="/peralatan/dalam-peninjauan" element={<ProtectedRoute feature={ACCESS.EQUIPMENT_ELIGIBILITY}><EquipmentReviewManagement onNavigate={navigate} /></ProtectedRoute>} />
        <Route
          path="/verifikasi"
          element={
            <ProtectedRoute feature={ACCESS.EQUIPMENT_ELIGIBILITY}>
              <VerificationManagement onNavigate={navigate} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/verifikasi/:id"
          element={
            <ProtectedRoute feature={ACCESS.EQUIPMENT_ELIGIBILITY}>
              <VerificationRoute />
            </ProtectedRoute>
          }
        />
        <Route
          path="/penjadwalan"
          element={
            <ProtectedRoute feature={ACCESS.DIGITAL_CHECK_FORM}>
              <PengecekanAntaraPemeliharaan />
            </ProtectedRoute>
          }
        />
        <Route
          path="/pemeriksaan/kalibrasi"
          element={
            <ProtectedRoute feature={ACCESS.CALIBRATION_DOCUMENTS}>
              <InspectionCycleManagement type="kalibrasi" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/pemeriksaan/verifikasi-fungsi"
          element={
            <ProtectedRoute feature={ACCESS.EQUIPMENT_ELIGIBILITY}>
              <InspectionCycleManagement type="verifikasi-fungsi" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/pemeriksaan/pengecekan-antara"
          element={
            <ProtectedRoute feature={ACCESS.DIGITAL_CHECK_FORM}>
              <PengecekanAntaraPemeliharaan initialType="pengecekan_antara" />
            </ProtectedRoute>
          }
        />
        <Route
          path="/pemeriksaan/pemeliharaan"
          element={
            <ProtectedRoute feature={ACCESS.DIGITAL_CHECK_FORM}>
              <PengecekanAntaraPemeliharaan initialType="pemeliharaan" />
            </ProtectedRoute>
          }
        />

        {/* Admin Management Routes */}
        <Route
          path="/admin/users"
          element={
            <ProtectedRoute roles={['admin', 'manager']}>
              <UserManagement onNavigate={navigate} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/labs"
          element={
            <ProtectedRoute feature={ACCESS.MASTER_LAB}>
              <LabsManagement onNavigate={navigate} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/ruangan"
          element={
            <ProtectedRoute feature={ACCESS.MASTER_EQUIPMENT}>
              <RuanganManagement onNavigate={navigate} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/kelompok-aset"
          element={
            <ProtectedRoute feature={ACCESS.MASTER_EQUIPMENT}>
              <AssetGroupManagement onNavigate={navigate} />
            </ProtectedRoute>
          }
        />
        <Route
          path="/admin/kategori"
          element={
            <ProtectedRoute roles={['admin', 'manager']}>
              <CategoryManagement onNavigate={navigate} />
            </ProtectedRoute>
          }
        />

        {/* Settings */}
        <Route
          path="/settings"
          element={
            <ProtectedRoute feature={ACCESS.SYSTEM_SETTINGS}>
              <Settings onNavigate={navigate} />
            </ProtectedRoute>
          }
        />

          {/* Error Pages */}
          <Route path="/unauthorized" element={<Forbidden />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </AppShell>
  );
}

export default function App() {
  return (
    <Router>
      <ToastProvider>
        <ConfirmProvider>
          <GlobalAuthListener />
          <AppContent />
        </ConfirmProvider>
      </ToastProvider>
    </Router>
  );
}
