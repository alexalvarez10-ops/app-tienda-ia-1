import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, Suspense, lazy } from 'react';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { Wifi, WifiOff, X } from 'lucide-react';
import { useCartStore } from '@/store/cartStore';
import { useFavoritesStore } from '@/store/favoritesStore';
import { useAuthStore } from '@/store/authStore';
import { useCatalogStore } from '@/store/catalogStore';
import { getFirebaseAnalytics } from '@/lib/firebase/client';
import type { UserRole } from '@/types';

function ProtectedArea({
  roles,
  children,
}: {
  roles: UserRole[];
  children: ReactNode;
}) {
  const { user, isAuthenticated, isLoading } = useAuthStore();
  if (isLoading) return <PageSpinner />;
  if (!isAuthenticated || !user) return <Navigate to="/login" replace />;
  if (user.active !== true || !roles.includes(user.role)) {
    return (
      <Navigate
        to={user.active && user.role === 'staff' ? '/tpv' : '/login'}
        replace
      />
    );
  }
  return children;
}

function FirebaseConnectionStatus() {
  const [online, setOnline] = useState(navigator.onLine);
  const [showRestored, setShowRestored] = useState(false);
  const [syncError, setSyncError] = useState('');

  useEffect(() => {
    let restoredTimer = 0;
    const handleOnline = () => {
      setOnline(true);
      setShowRestored(true);
      window.clearTimeout(restoredTimer);
      restoredTimer = window.setTimeout(() => setShowRestored(false), 5000);
    };
    const handleOffline = () => {
      setOnline(false);
      setShowRestored(false);
    };
    const handleSyncError = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      setSyncError(detail || 'No se pudo guardar un cambio en Firebase.');
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    window.addEventListener('firebase-sync-error', handleSyncError);
    return () => {
      window.clearTimeout(restoredTimer);
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('firebase-sync-error', handleSyncError);
    };
  }, []);

  if (!syncError && online && !showRestored) return null;
  return (
    <div
      role={syncError ? 'alert' : 'status'}
      aria-live="polite"
      className={`fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-2 px-4 py-2 text-center text-xs font-medium text-white ${
        syncError ? 'bg-red-700' : online ? 'bg-emerald-700' : 'bg-amber-700'
      }`}
    >
      {syncError ? <X className="h-4 w-4" /> : online ? <Wifi className="h-4 w-4" /> : <WifiOff className="h-4 w-4" />}
      <span>
        {syncError
          ? `Error al guardar: ${syncError}`
          : online
            ? 'Conexión restablecida; Firebase está sincronizando los cambios pendientes.'
            : 'Sin conexión. Los cambios compatibles se guardan localmente y se sincronizarán al reconectar.'}
      </span>
      {syncError && (
        <button
          type="button"
          onClick={() => setSyncError('')}
          className="ml-2 underline"
          aria-label="Cerrar error de sincronización"
        >
          Cerrar
        </button>
      )}
    </div>
  );
}

// ── Lazy-loaded area roots ──────────────────────────────────
const StoreLayout   = lazy(() => import('@/pages/store/StoreLayout'));
const StorePage     = lazy(() => import('@/pages/store/StorePage'));
const ProductPage   = lazy(() => import('@/pages/store/ProductPage'));
const CategoryPage  = lazy(() => import('@/pages/store/CategoryPage'));
const CartPage      = lazy(() => import('@/pages/store/CartPage'));
const CheckoutPage  = lazy(() => import('@/pages/store/CheckoutPage'));
const FavoritesPage = lazy(() => import('@/pages/store/FavoritesPage'));
const SearchPage    = lazy(() => import('@/pages/store/SearchPage'));

const TPVLayout   = lazy(() => import('@/pages/tpv/TPVLayout'));
const TPVPage     = lazy(() => import('@/pages/tpv/TPVPage'));

const AdminLayout   = lazy(() => import('@/pages/admin/AdminLayout'));
const AdminDashboard = lazy(() => import('@/pages/admin/AdminDashboard'));
const AdminProducts  = lazy(() => import('@/pages/admin/AdminProducts'));
const AdminOrders    = lazy(() => import('@/pages/admin/AdminOrders'));
const AdminInventory = lazy(() => import('@/pages/admin/AdminInventory'));
const AdminReports   = lazy(() => import('@/pages/admin/AdminReports'));
const AdminSettings  = lazy(() => import('@/pages/admin/AdminSettings'));
const AdminStaff     = lazy(() => import('@/pages/admin/AdminStaff'));

const LoginPage = lazy(() => import('@/pages/LoginPage'));
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'));

// ── Loading fallback ───────────────────────────────────────
function PageSpinner() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-beige">
      <div className="w-8 h-8 border-2 border-black border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

// ── App ────────────────────────────────────────────────────
export default function App() {
  const loadCart      = useCartStore((s) => s.loadFromDB);
  const loadFavorites = useFavoritesStore((s) => s.loadFromDB);
  const checkSession  = useAuthStore((s) => s.checkSession);
  const startCatalogSync = useCatalogStore((s) => s.startSync);

  useEffect(() => {
    // Boot: initialize Firebase Analytics, sync catalog, restore IndexedDB + auth session
    void getFirebaseAnalytics();
    const stopCatalogSync = startCatalogSync();
    void loadCart();
    void loadFavorites();
    void checkSession();
    return () => {
      stopCatalogSync();
    };
  }, [loadCart, loadFavorites, checkSession, startCatalogSync]);

  return (
    <BrowserRouter>
      <FirebaseConnectionStatus />
      <Suspense fallback={<PageSpinner />}>
        <Routes>
          {/* ── TPV is the main entry point ── */}
          <Route
            path="/"
            element={
              <ProtectedArea roles={['admin', 'staff']}>
                <TPVLayout />
              </ProtectedArea>
            }
          >
            <Route index element={<TPVPage />} />
          </Route>
          <Route
            path="/tpv"
            element={
              <ProtectedArea roles={['admin', 'staff']}>
                <TPVLayout />
              </ProtectedArea>
            }
          >
            <Route index element={<TPVPage />} />
          </Route>

          {/* ── PUBLIC STORE ── */}
          <Route path="/tienda" element={<StoreLayout />}>
            <Route index element={<StorePage />} />
            <Route path="product/:id"       element={<ProductPage />} />
            <Route path="category/:slug"    element={<CategoryPage />} />
            <Route path="cart"              element={<CartPage />} />
            <Route path="checkout"          element={<CheckoutPage />} />
            <Route path="favorites"         element={<FavoritesPage />} />
            <Route path="search"            element={<SearchPage />} />
          </Route>

          {/* ── LOGIN ── */}
          <Route path="/login" element={<LoginPage />} />

          {/* ── ADMIN PANEL ── */}
          <Route
            path="/admin"
            element={
              <ProtectedArea roles={['admin']}>
                <AdminLayout />
              </ProtectedArea>
            }
          >
            <Route index element={<Navigate to="/admin/dashboard" replace />} />
            <Route path="dashboard"  element={<AdminDashboard />} />
            <Route path="products"   element={<AdminProducts />} />
            <Route path="orders"     element={<AdminOrders />} />
            <Route path="inventory"  element={<AdminInventory />} />
            <Route path="reports"    element={<AdminReports />} />
            <Route path="staff"      element={<AdminStaff />} />
            <Route path="settings"   element={<AdminSettings />} />
          </Route>

          {/* ── 404 ── */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}
