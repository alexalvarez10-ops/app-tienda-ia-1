import { Link, NavLink } from 'react-router-dom';
import { Menu, Search, User, Heart, ShoppingBag, Home } from 'lucide-react';
import { useUIStore } from '@/store/uiStore';
import { useCart } from '@/hooks/useCart';
import { useFavorites } from '@/hooks/useFavorites';
import { useAuthStore } from '@/store/authStore';
import { SearchBar } from './SearchBar';
import { cn } from '@/utils/cn';

const NAV_ITEMS = [
  { label: 'Inicio', to: '/tienda', end: true },
  { label: 'Mujer', to: '/tienda/category/mujer' },
  { label: 'Hombre', to: '/tienda/category/hombre' },
  { label: 'Niños', to: '/tienda/category/ninos' },
  { label: 'Novedades', to: '/tienda/category/novedades' },
  { label: 'Rebajas', to: '/tienda/category/rebajas', isSale: true },
];

export function Header() {
  const toggleMobileMenu = useUIStore((s) => s.toggleMobileMenu);
  const searchOpen = useUIStore((s) => s.searchOpen);
  const toggleSearch = useUIStore((s) => s.toggleSearch);
  const closeSearch = useUIStore((s) => s.closeSearch);
  const { itemCount } = useCart();
  const { count: favCount } = useFavorites();
  const { isAuthenticated, user } = useAuthStore();

  const accountTarget = isAuthenticated
    ? user?.role === 'admin'
      ? '/admin'
      : user?.role === 'staff'
        ? '/tpv'
        : '/tienda/favorites'
    : '/login';

  return (
    <>
      <header className="sticky top-0 z-50 w-full border-b border-gray-200 bg-white/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          {/* Left: Mobile menu button + Logo */}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleMobileMenu}
              aria-label="Abrir menú"
              className="p-2 -ml-2 text-gray-800 hover:text-black lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <Link
              to="/tienda"
              className="text-lg sm:text-xl font-extrabold tracking-[0.18em] uppercase text-black"
            >
              FASHION STORE
            </Link>
          </div>

          {/* Center: Desktop Navigation */}
          <nav aria-label="Navegación principal" className="hidden lg:flex items-center gap-7">
            {NAV_ITEMS.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'relative py-1 text-xs font-medium uppercase tracking-widest transition-colors duration-150',
                    item.isSale
                      ? 'text-red-600 hover:text-red-700'
                      : 'text-gray-700 hover:text-black',
                    isActive &&
                      'text-black font-semibold after:absolute after:inset-x-0 after:-bottom-0.5 after:h-0.5 after:bg-black'
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
          </nav>

          {/* Right: Action Icons */}
          <div className="flex items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={toggleSearch}
              aria-label="Buscar"
              className="p-2 text-gray-800 hover:text-black transition-colors"
            >
              <Search className="h-5 w-5" />
            </button>

            <Link
              to={accountTarget}
              aria-label="Cuenta"
              className="hidden sm:inline-flex p-2 text-gray-800 hover:text-black transition-colors"
            >
              <User className="h-5 w-5" />
            </Link>

            <Link
              to="/tienda/favorites"
              aria-label="Favoritos"
              className="relative p-2 text-gray-800 hover:text-black transition-colors"
            >
              <Heart className="h-5 w-5" />
              {favCount > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-black px-1 text-[10px] font-bold text-white">
                  {favCount}
                </span>
              )}
            </Link>

            <Link
              to="/tienda/cart"
              aria-label="Carrito"
              className="relative p-2 text-gray-800 hover:text-black transition-colors"
            >
              <ShoppingBag className="h-5 w-5" />
              {itemCount > 0 && (
                <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-black px-1 text-[10px] font-bold text-white">
                  {itemCount}
                </span>
              )}
            </Link>
          </div>
        </div>

        {/* Expanding SearchBar */}
        <SearchBar isOpen={searchOpen} onClose={closeSearch} />
      </header>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Navegación móvil"
        className="fixed inset-x-0 bottom-0 z-40 flex h-14 items-center justify-around border-t border-gray-200 bg-white/95 backdrop-blur-md lg:hidden"
      >
        <Link
          to="/tienda"
          className="flex flex-col items-center gap-0.5 text-[10px] font-medium uppercase tracking-wider text-gray-700 hover:text-black"
        >
          <Home className="h-4 w-4" />
          Inicio
        </Link>
        <button
          type="button"
          onClick={toggleSearch}
          className="flex flex-col items-center gap-0.5 text-[10px] font-medium uppercase tracking-wider text-gray-700 hover:text-black"
        >
          <Search className="h-4 w-4" />
          Buscar
        </button>
        <Link
          to="/tienda/favorites"
          className="relative flex flex-col items-center gap-0.5 text-[10px] font-medium uppercase tracking-wider text-gray-700 hover:text-black"
        >
          <Heart className="h-4 w-4" />
          Favoritos
          {favCount > 0 && (
            <span className="absolute -top-0.5 right-1 h-2 w-2 rounded-full bg-black" />
          )}
        </Link>
        <Link
          to="/tienda/cart"
          className="relative flex flex-col items-center gap-0.5 text-[10px] font-medium uppercase tracking-wider text-gray-700 hover:text-black"
        >
          <ShoppingBag className="h-4 w-4" />
          Carrito ({itemCount})
        </Link>
      </nav>
    </>
  );
}
