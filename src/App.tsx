import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useEffect, Suspense, lazy } from 'react';
import { useCartStore } from '@/store/cartStore';
import { useFavoritesStore } from '@/store/favoritesStore';
import { useAuthStore } from '@/store/authStore';
import { useCatalogStore } from '@/store/catalogStore';
import { getFirebaseAnalytics } from '@/lib/firebase/client';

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
      <Suspense fallback={<PageSpinner />}>
        <Routes>
          {/* ── TPV is the main entry point ── */}
          <Route path="/" element={<TPVLayout />}>
            <Route index element={<TPVPage />} />
          </Route>
          <Route path="/tpv" element={<TPVLayout />}>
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
          <Route path="/admin" element={<AdminLayout />}>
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
