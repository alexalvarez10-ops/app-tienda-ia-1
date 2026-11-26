import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { X, Heart, ShoppingBag, User, ChevronRight } from 'lucide-react';
import { useUIStore } from '@/store/uiStore';
import { useCart } from '@/hooks/useCart';
import { useFavorites } from '@/hooks/useFavorites';
import { cn } from '@/utils/cn';

const NAV_LINKS = [
  { label: 'Inicio', to: '/tienda' },
  { label: 'Mujer', to: '/tienda/category/mujer' },
  { label: 'Hombre', to: '/tienda/category/hombre' },
  { label: 'Niños', to: '/tienda/category/ninos' },
  { label: 'Novedades', to: '/tienda/category/novedades' },
  { label: 'Rebajas', to: '/tienda/category/rebajas', highlight: true },
];

export function MobileMenu() {
  const mobileMenu = useUIStore((s) => s.mobileMenu);
  const closeMobileMenu = useUIStore((s) => s.closeMobileMenu);
  const { itemCount } = useCart();
  const { count: favCount } = useFavorites();

  const isOpen = mobileMenu === 'open';

  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMobileMenu();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, closeMobileMenu]);

  return (
    <div
      className={cn(
        'fixed inset-0 z-50 lg:hidden transition-visibility duration-300',
        isOpen ? 'visible' : 'invisible pointer-events-none'
      )}
      aria-hidden={!isOpen}
    >
      {/* Backdrop */}
      <div
        onClick={closeMobileMenu}
        className={cn(
          'fixed inset-0 bg-black/50 backdrop-blur-xs transition-opacity duration-300',
          isOpen ? 'opacity-100' : 'opacity-0'
        )}
      />

      {/* Drawer */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 flex w-80 max-w-[85vw] flex-col bg-white shadow-2xl transition-transform duration-300 ease-out',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <span className="text-base font-extrabold tracking-widest uppercase text-black">
            FASHION STORE
          </span>
          <button
            type="button"
            onClick={closeMobileMenu}
            aria-label="Cerrar menú"
            className="p-1.5 text-gray-600 hover:text-black"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-5 py-6">
          <ul className="space-y-1">
            {NAV_LINKS.map((link) => (
              <li key={link.to}>
                <Link
                  to={link.to}
                  onClick={closeMobileMenu}
                  className={cn(
                    'flex items-center justify-between border-b border-gray-100 py-3.5 text-sm font-medium uppercase tracking-wider transition-colors hover:text-black',
                    link.highlight ? 'text-red-600 font-semibold' : 'text-gray-900'
                  )}
                >
                  <span>{link.label}</span>
                  <ChevronRight className="h-4 w-4 text-gray-400" />
                </Link>
              </li>
            ))}
          </ul>

          <div className="mt-8 space-y-3 border-t border-gray-200 pt-6">
            <Link
              to="/tienda/favorites"
              onClick={closeMobileMenu}
              className="flex items-center justify-between py-2 text-sm text-gray-700 hover:text-black"
            >
              <span className="flex items-center gap-3">
                <Heart className="h-4 w-4" /> Favoritos
              </span>
              {favCount > 0 && (
                <span className="bg-gray-100 px-2 py-0.5 text-xs font-semibold">
                  {favCount}
                </span>
              )}
            </Link>

            <Link
              to="/tienda/cart"
              onClick={closeMobileMenu}
              className="flex items-center justify-between py-2 text-sm text-gray-700 hover:text-black"
            >
              <span className="flex items-center gap-3">
                <ShoppingBag className="h-4 w-4" /> Carrito
              </span>
              {itemCount > 0 && (
                <span className="bg-black text-white px-2 py-0.5 text-xs font-semibold">
                  {itemCount}
                </span>
              )}
            </Link>

            <Link
              to="/login"
              onClick={closeMobileMenu}
              className="flex items-center gap-3 py-2 text-sm text-gray-700 hover:text-black"
            >
              <User className="h-4 w-4" /> Iniciar sesión / Acceso Staff
            </Link>
          </div>
        </nav>

        <div className="border-t border-gray-200 bg-beige px-5 py-4 text-xs text-gray-600">
          Envío gratis en pedidos +50€ · Devoluciones 30 días
        </div>
      </aside>
    </div>
  );
}
