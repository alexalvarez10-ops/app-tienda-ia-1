import { Link } from 'react-router-dom';
import { Truck, RotateCcw, ShieldCheck, ArrowRight } from 'lucide-react';
import { HeroBanner } from '@/components/store/HeroBanner';
import { CategoryGrid } from '@/components/store/CategoryGrid';
import { FeaturedSection } from '@/components/store/FeaturedSection';
import { ProductGrid } from '@/components/store/ProductGrid';
import { useProducts } from '@/hooks/useProducts';

export default function HomePage() {
  const { allProducts } = useProducts();

  const trendingProducts = allProducts.filter((p) => p.featured);
  const newArrivals = allProducts.filter((p) => p.newArrival).slice(0, 8);
  const saleProducts = allProducts.filter((p) => p.onSale).slice(0, 8);

  return (
    <div>
      {/* Editorial Hero */}
      <HeroBanner />

      {/* Category Grid */}
      <CategoryGrid title="Comprar por categoría" />

      {/* Featured Carousel */}
      <FeaturedSection
        title="Las tendencias del momento"
        subtitle="Tendencias"
        products={trendingProducts}
      />

      {/* New Arrivals */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gray-500">
              Recién llegado
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-black sm:text-3xl">
              Nuevas llegadas
            </h2>
          </div>
          <Link
            to="/tienda/category/novedades"
            className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-black underline underline-offset-4 hover:text-gray-600"
          >
            Ver todas <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <ProductGrid products={newArrivals} />
      </section>

      {/* Sale Section */}
      {saleProducts.length > 0 && (
        <section className="bg-gray-100 py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mb-8 flex items-end justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-red-600">
                  Precios especiales
                </p>
                <h2 className="mt-1 text-2xl font-bold tracking-tight text-black sm:text-3xl">
                  Rebajas
                </h2>
              </div>
              <Link
                to="/tienda/category/rebajas"
                className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-black underline underline-offset-4 hover:text-gray-600"
              >
                Ver rebajas <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <ProductGrid products={saleProducts} />
          </div>
        </section>
      )}

      {/* Store Info / Values Strip */}
      <section className="border-t border-gray-200 bg-white py-12">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-8 px-4 sm:grid-cols-3 sm:px-6 lg:px-8">
          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center bg-beige text-black">
              <Truck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-black">
                Envío Gratis +50€
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-gray-600">
                Entrega estándar en 24-48h laborables en toda la península.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center bg-beige text-black">
              <RotateCcw className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-black">
                Devoluciones Gratuitas
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-gray-600">
                Dispones de 30 días para cambiar o devolver tu pedido sin coste.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-4">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center bg-beige text-black">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-black">
                Compra Segura
              </h3>
              <p className="mt-1 text-xs leading-relaxed text-gray-600">
                Entorno de demostración con generación de tickets y comprobantes PDF.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
