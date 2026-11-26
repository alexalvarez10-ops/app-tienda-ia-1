import { Link } from 'react-router-dom';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import { categories as mockCategories } from '@/data/mockData';
import { cn } from '@/utils/cn';

export interface CategoryGridProps {
  title?: string;
  className?: string;
}

const HOME_CARDS = [
  {
    id: 'cat-1',
    name: 'Mujer',
    slug: 'mujer',
    subtitle: 'Sastrería, vestidos & abrigos',
    imageUrl: mockCategories.find((c) => c.slug === 'mujer')?.imageUrl,
  },
  {
    id: 'cat-2',
    name: 'Hombre',
    slug: 'hombre',
    subtitle: 'Esenciales, denim & punto',
    imageUrl: mockCategories.find((c) => c.slug === 'hombre')?.imageUrl,
  },
  {
    id: 'cat-3',
    name: 'Niños',
    slug: 'ninos',
    subtitle: 'Comodidad para el día a día',
    imageUrl: mockCategories.find((c) => c.slug === 'ninos')?.imageUrl,
  },
  {
    id: 'cat-4',
    name: 'Hogar & Accesorios',
    slug: 'accesorios',
    subtitle: 'Bolsos, piel & detalles',
    imageUrl: mockCategories.find((c) => c.slug === 'accesorios')?.imageUrl,
  },
];

export function CategoryGrid({
  title = 'Comprar por categoría',
  className,
}: CategoryGridProps) {
  return (
    <section className={cn('mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8', className)}>
      <div className="mb-8 flex items-end justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gray-500">
            Explorar
          </p>
          <h2 className="mt-1 text-2xl font-bold tracking-tight text-black sm:text-3xl">
            {title}
          </h2>
        </div>
        <Link
          to="/tienda/category/novedades"
          className="text-xs font-semibold uppercase tracking-wider text-black underline underline-offset-4 hover:text-gray-600"
        >
          Ver todo
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 lg:gap-6">
        {HOME_CARDS.map((cat) => (
          <Link
            key={cat.id}
            to={`/tienda/category/${cat.slug}`}
            className="group relative aspect-[3/4] overflow-hidden bg-gray-100"
          >
            {cat.imageUrl ? (
              <img
                src={cat.imageUrl}
                alt={cat.name}
                loading="lazy"
                className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-beige">
                <Sparkles className="h-10 w-10 text-gray-400" />
              </div>
            )}

            <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent transition-opacity duration-300" />

            <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-4 sm:p-5 text-white">
              <div>
                <h3 className="text-base sm:text-lg font-bold uppercase tracking-wider">
                  {cat.name}
                </h3>
                <p className="mt-0.5 hidden text-xs text-gray-200 sm:block">
                  {cat.subtitle}
                </p>
              </div>
              <span className="flex h-8 w-8 items-center justify-center bg-white text-black transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                <ArrowUpRight className="h-4 w-4" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
