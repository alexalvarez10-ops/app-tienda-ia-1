import { Outlet, Link } from 'react-router-dom';
import { Header } from '@/components/store/Header';
import { MobileMenu } from '@/components/store/MobileMenu';
import { BannerStrip } from '@/components/store/BannerStrip';
import { StoreToaster } from '@/components/ui/Toast';

export default function StoreLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-white text-gray-900 pb-14 lg:pb-0">
      <BannerStrip />
      <Header />
      <MobileMenu />
      <StoreToaster />

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="border-t border-gray-200 bg-gray-100 text-gray-700">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <h3 className="text-sm font-extrabold uppercase tracking-[0.2em] text-black">
                FASHION STORE
              </h3>
              <p className="mt-3 text-xs leading-relaxed text-gray-600">
                Moda contemporánea, minimalista y accesible. Proyecto de
                demostración escolar con tienda online, TPV y panel de gestión.
              </p>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-black">
                Comprar
              </h4>
              <ul className="mt-3 space-y-2 text-xs">
                <li>
                  <Link to="/tienda/category/mujer" className="hover:text-black hover:underline">
                    Mujer
                  </Link>
                </li>
                <li>
                  <Link to="/tienda/category/hombre" className="hover:text-black hover:underline">
                    Hombre
                  </Link>
                </li>
                <li>
                  <Link to="/tienda/category/ninos" className="hover:text-black hover:underline">
                    Niños
                  </Link>
                </li>
                <li>
                  <Link to="/tienda/category/novedades" className="hover:text-black hover:underline">
                    Novedades
                  </Link>
                </li>
                <li>
                  <Link to="/tienda/category/rebajas" className="text-red-600 hover:underline">
                    Rebajas
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-black">
                Ayuda &amp; Servicios
              </h4>
              <ul className="mt-3 space-y-2 text-xs">
                <li>Envío gratuito a partir de 50 €</li>
                <li>Devoluciones gratuitas en 30 días</li>
                <li>Pago seguro (Modo demostración)</li>
                <li>Atención al cliente: hola@fashionstore.demo</li>
              </ul>
            </div>

            <div>
              <h4 className="text-xs font-bold uppercase tracking-wider text-black">
                Gestión Interna
              </h4>
              <ul className="mt-3 space-y-2 text-xs">
                <li>
                  <Link to="/login" className="hover:text-black hover:underline">
                    Acceso Staff / Admin
                  </Link>
                </li>
                <li>
                  <Link to="/tpv" className="hover:text-black hover:underline">
                    Terminal TPV
                  </Link>
                </li>
                <li>
                  <Link to="/admin" className="hover:text-black hover:underline">
                    Panel de Administración
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="mt-10 flex flex-col items-center justify-between gap-4 border-t border-gray-200 pt-6 text-xs text-gray-500 sm:flex-row">
            <p>© {new Date().getFullYear()} FASHION STORE — Proyecto Demo Escolar.</p>
            <p>IVA 21% incluido en todos los precios.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
