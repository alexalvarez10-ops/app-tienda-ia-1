import { useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Package,
  Tag,
  ClipboardList,
  ShoppingBag,
  Receipt,
  Users,
  Gift,
  Settings,
  Menu,
  X,
  LogOut,
  Store,
  Monitor,
} from 'lucide-react';
import { useAuthStore } from '@/store/authStore';

interface NavItem {
  label: string;
  to: string;
  matchPath: string;
  matchTab?: string | null;
  icon: React.ComponentType<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard',     to: '/admin/dashboard',               matchPath: '/admin/dashboard', icon: LayoutDashboard },
  { label: 'Productos',     to: '/admin/products',                matchPath: '/admin/products',  matchTab: null, icon: Package },
  { label: 'Categorías',    to: '/admin/products?tab=categories', matchPath: '/admin/products',  matchTab: 'categories', icon: Tag },
  { label: 'Inventario',    to: '/admin/inventory',               matchPath: '/admin/inventory', icon: ClipboardList },
  { label: 'Ventas',        to: '/admin/orders',                  matchPath: '/admin/orders',    matchTab: null, icon: ShoppingBag },
  { label: 'Tickets',       to: '/admin/orders?tab=tickets',      matchPath: '/admin/orders',    matchTab: 'tickets', icon: Receipt },
  { label: 'Usuarios',      to: '/admin/staff',                   matchPath: '/admin/staff',     icon: Users },
  { label: 'Promociones',   to: '/admin/reports',                 matchPath: '/admin/reports',   icon: Gift },
  { label: 'Configuración', to: '/admin/settings',                matchPath: '/admin/settings',  icon: Settings },
];

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { logout, user } = useAuthStore();
  const navigate = useNavigate();
  const location = useLocation();

  const searchParams = new URLSearchParams(location.search);
  const currentTab = searchParams.get('tab');

  const isItemActive = (item: NavItem) => {
    if (location.pathname !== item.matchPath) return false;
    if (item.matchTab !== undefined) {
      return currentTab === item.matchTab;
    }
    return true;
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-black text-white w-60 select-none">
      {/* Branding */}
      <div className="px-5 py-6 border-b border-neutral-800 flex items-center justify-between">
        <div>
          <p className="font-bold text-sm tracking-[0.18em] uppercase text-white">
            FASHION STORE
          </p>
          <p className="text-[11px] tracking-widest uppercase text-neutral-400 mt-0.5">
            ADMIN PANEL
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden text-neutral-400 hover:text-white p-1"
          aria-label="Cerrar menú"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 py-4 px-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isItemActive(item);
          return (
            <Link
              key={item.label}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
              className={`flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? 'bg-white text-black shadow-sm'
                  : 'text-neutral-400 hover:text-white hover:bg-neutral-900'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Quick links to Store & TPV */}
      <div className="px-3 py-3 border-t border-neutral-800 space-y-1">
        <Link
          to="/tienda"
          className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors"
        >
          <Store className="w-4 h-4" />
          <span>Ir a Tienda Online</span>
        </Link>
        <Link
          to="/tpv"
          className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs text-neutral-400 hover:text-white hover:bg-neutral-900 transition-colors"
        >
          <Monitor className="w-4 h-4" />
          <span>Abrir Terminal TPV</span>
        </Link>
      </div>

      {/* User info at bottom */}
      <div className="p-4 border-t border-neutral-800 bg-neutral-950">
        <div className="flex items-center gap-3 mb-3">
          <div className="w-8 h-8 rounded-full bg-neutral-800 flex items-center justify-center text-xs font-bold uppercase text-white shrink-0">
            {(user?.name ?? 'AD').slice(0, 2)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white truncate">
              {user?.name ?? 'Admin Demo'}
            </p>
            <p className="text-[11px] text-neutral-400 truncate">
              {user?.email ?? 'admin@demo.com'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium text-red-400 hover:text-red-300 hover:bg-neutral-900 transition-colors"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Cerrar sesión</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex bg-gray-50 text-gray-900">
      {/* Desktop Fixed Sidebar (240px) */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 z-30 w-60">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Mobile Drawer Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 transform transition-transform duration-200 lg:hidden ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        {sidebarContent}
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0 min-h-screen">
        {/* Mobile Top Bar */}
        <header className="lg:hidden sticky top-0 z-20 bg-white border-b border-gray-200 px-4 py-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="p-2 -ml-2 text-gray-700 hover:text-black rounded-lg hover:bg-gray-100"
            aria-label="Abrir menú"
          >
            <Menu className="w-5 h-5" />
          </button>
          <span className="font-bold text-xs tracking-widest uppercase">
            FASHION STORE ADMIN
          </span>
          <div className="w-8" />
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
