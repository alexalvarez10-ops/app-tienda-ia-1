import { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { SlidersHorizontal } from 'lucide-react';
import { Breadcrumb } from '@/components/store/Breadcrumb';
import { FilterSidebar, type FilterState } from '@/components/store/FilterSidebar';
import { FilterBar } from '@/components/store/FilterBar';
import { ProductGrid } from '@/components/store/ProductGrid';
import { Select } from '@/components/ui/Select';
import { useProducts, type SortOption } from '@/hooks/useProducts';

const CATEGORY_TITLES: Record<string, string> = {
  mujer: 'Mujer',
  hombre: 'Hombre',
  ninos: 'Niños',
  accesorios: 'Accesorios',
  zapatos: 'Zapatos',
  novedades: 'Novedades',
  rebajas: 'Rebajas',
  todos: 'Toda la colección',
};

export default function CategoryPage() {
  const { slug = 'todos' } = useParams<{ slug: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const { availableSizes, availableColors, priceBounds } = useProducts();

  // Initialize from URL params
  const sortBy = (searchParams.get('sort') as SortOption) || 'relevance';
  const minPriceParam = Number(searchParams.get('minPrice') ?? priceBounds.min);
  const maxPriceParam = Number(searchParams.get('maxPrice') ?? priceBounds.max);
  const sizesParam = searchParams.get('sizes')?.split(',').filter(Boolean) ?? [];
  const colorsParam = searchParams.get('colors')?.split(',').filter(Boolean) ?? [];
  const inStockParam = searchParams.get('inStock') === 'true';

  const filters: FilterState = useMemo(
    () => ({
      categorySlug: slug,
      priceRange: [
        Number.isNaN(minPriceParam) ? priceBounds.min : minPriceParam,
        Number.isNaN(maxPriceParam) ? priceBounds.max : maxPriceParam,
      ],
      sizes: sizesParam,
      colors: colorsParam,
      inStockOnly: inStockParam,
    }),
    [slug, minPriceParam, maxPriceParam, sizesParam, colorsParam, inStockParam, priceBounds]
  );

  // Sync URL params when filter changes
  const updateFilters = (next: FilterState) => {
    const params = new URLSearchParams(searchParams);
    if (next.priceRange[0] > priceBounds.min) {
      params.set('minPrice', String(next.priceRange[0]));
    } else {
      params.delete('minPrice');
    }
    if (next.priceRange[1] < priceBounds.max) {
      params.set('maxPrice', String(next.priceRange[1]));
    } else {
      params.delete('maxPrice');
    }
    if (next.sizes.length > 0) {
      params.set('sizes', next.sizes.join(','));
    } else {
      params.delete('sizes');
    }
    if (next.colors.length > 0) {
      params.set('colors', next.colors.join(','));
    } else {
      params.delete('colors');
    }
    if (next.inStockOnly) {
      params.set('inStock', 'true');
    } else {
      params.delete('inStock');
    }
    setSearchParams(params, { replace: true });
  };

  const handleSortChange = (nextSort: SortOption) => {
    const params = new URLSearchParams(searchParams);
    if (nextSort === 'relevance') {
      params.delete('sort');
    } else {
      params.set('sort', nextSort);
    }
    setSearchParams(params, { replace: true });
  };

  const resetFilters = () => {
    const params = new URLSearchParams();
    if (sortBy !== 'relevance') params.set('sort', sortBy);
    setSearchParams(params, { replace: true });
  };

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [slug]);

  const { products } = useProducts({
    categorySlug: slug,
    minPrice: filters.priceRange[0],
    maxPrice: filters.priceRange[1],
    sizes: filters.sizes,
    colors: filters.colors,
    inStockOnly: filters.inStockOnly,
    sortBy,
  });

  const title = CATEGORY_TITLES[slug.toLowerCase()] ?? slug;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumb items={[{ label: title }]} className="mb-6" />

      {/* Category Header */}
      <div className="mb-8 flex flex-col gap-4 border-b border-gray-200 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold uppercase tracking-tight text-black sm:text-4xl">
            {title}
          </h1>
          <p className="mt-1 text-xs font-medium uppercase tracking-wider text-gray-500">
            {products.length} {products.length === 1 ? 'producto' : 'productos'}
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileFiltersOpen(true)}
            className="inline-flex items-center gap-2 border border-black bg-white px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-black lg:hidden"
          >
            <SlidersHorizontal className="h-4 w-4" />
            Filtros
          </button>

          <div className="w-48 sm:w-56">
            <Select
              aria-label="Ordenar por"
              value={sortBy}
              onChange={(e) => handleSortChange(e.target.value as SortOption)}
              options={[
                { value: 'relevance', label: 'Ordenar: Relevancia' },
                { value: 'price-asc', label: 'Precio: Menor a Mayor' },
                { value: 'price-desc', label: 'Precio: Mayor a Menor' },
                { value: 'newest', label: 'Novedades' },
              ]}
            />
          </div>
        </div>
      </div>

      {/* Main Layout */}
      <div className="flex gap-8">
        <FilterSidebar
          filters={filters}
          priceBounds={priceBounds}
          availableSizes={availableSizes}
          availableColors={availableColors}
          onChange={updateFilters}
          onReset={resetFilters}
          isMobileOpen={mobileFiltersOpen}
          onCloseMobile={() => setMobileFiltersOpen(false)}
          hideCategoryFilter
        />

        <div className="min-w-0 flex-1 space-y-5">
          <FilterBar
            filters={filters}
            priceBounds={priceBounds}
            onChange={updateFilters}
            onReset={resetFilters}
          />
          <ProductGrid products={products} />
        </div>
      </div>
    </div>
  );
}
