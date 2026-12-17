import { X } from 'lucide-react';
import { useCatalogStore } from '@/store/catalogStore';
import { RangeSlider } from '@/components/ui/RangeSlider';
import { ColorSwatch } from '@/components/ui/ColorSwatch';
import { Button } from '@/components/ui/Button';
import { cn } from '@/utils/cn';

export interface FilterState {
  categorySlug: string;
  priceRange: [number, number];
  sizes: string[];
  colors: string[];
  inStockOnly: boolean;
}

export interface FilterSidebarProps {
  filters: FilterState;
  priceBounds: { min: number; max: number };
  availableSizes: string[];
  availableColors: { name: string; hex: string }[];
  onChange: (next: FilterState) => void;
  onReset: () => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  hideCategoryFilter?: boolean;
}

export function FilterSidebar({
  filters,
  priceBounds,
  availableSizes,
  availableColors,
  onChange,
  onReset,
  isMobileOpen = false,
  onCloseMobile,
  hideCategoryFilter = false,
}: FilterSidebarProps) {
  const categories = useCatalogStore((state) => state.categories);
  const toggleSize = (size: string) => {
    const exists = filters.sizes.includes(size);
    const nextSizes = exists
      ? filters.sizes.filter((s) => s !== size)
      : [...filters.sizes, size];
    onChange({ ...filters, sizes: nextSizes });
  };

  const toggleColor = (colorName: string) => {
    const exists = filters.colors.includes(colorName);
    const nextColors = exists
      ? filters.colors.filter((c) => c !== colorName)
      : [...filters.colors, colorName];
    onChange({ ...filters, colors: nextColors });
  };

  const content = (
    <div className="space-y-6">
      <div className="flex items-center justify-between border-b border-gray-200 pb-3">
        <h3 className="text-xs font-bold uppercase tracking-widest text-black">
          Filtros
        </h3>
        <button
          type="button"
          onClick={onReset}
          className="text-xs font-medium text-gray-500 underline hover:text-black"
        >
          Limpiar todo
        </button>
      </div>

      {/* Category */}
      {!hideCategoryFilter && (
        <div className="space-y-2.5">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-800">
            Categoría
          </h4>
          <ul className="space-y-1.5 text-sm">
            <li>
              <button
                type="button"
                onClick={() => onChange({ ...filters, categorySlug: 'todos' })}
                className={cn(
                  'w-full text-left py-1 transition-colors',
                  filters.categorySlug === 'todos' || !filters.categorySlug
                    ? 'font-semibold text-black'
                    : 'text-gray-600 hover:text-black'
                )}
              >
                Todas las categorías
              </button>
            </li>
            {categories.map((cat) => (
              <li key={cat.id}>
                <button
                  type="button"
                  onClick={() => onChange({ ...filters, categorySlug: cat.slug })}
                  className={cn(
                    'w-full text-left py-1 transition-colors',
                    filters.categorySlug === cat.slug
                      ? 'font-semibold text-black'
                      : 'text-gray-600 hover:text-black'
                  )}
                >
                  {cat.name}
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Price Range */}
      <div className="space-y-3 border-t border-gray-100 pt-5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-800">
          Precio
        </h4>
        <RangeSlider
          min={priceBounds.min}
          max={priceBounds.max}
          value={filters.priceRange}
          onChange={(priceRange) => onChange({ ...filters, priceRange })}
        />
      </div>

      {/* Sizes */}
      <div className="space-y-3 border-t border-gray-100 pt-5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-800">
          Talla
        </h4>
        <div className="flex flex-wrap gap-1.5">
          {availableSizes.map((size) => {
            const active = filters.sizes.includes(size);
            return (
              <button
                key={size}
                type="button"
                onClick={() => toggleSize(size)}
                className={cn(
                  'min-w-[2.5rem] border px-2.5 py-1.5 text-xs font-medium uppercase transition-colors',
                  active
                    ? 'border-black bg-black text-white'
                    : 'border-gray-300 bg-white text-gray-800 hover:border-black'
                )}
              >
                {size}
              </button>
            );
          })}
        </div>
      </div>

      {/* Colors */}
      <div className="space-y-3 border-t border-gray-100 pt-5">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-800">
          Color
        </h4>
        <ColorSwatch
          colors={availableColors}
          selectedColor={filters.colors[0]}
          onSelect={toggleColor}
          size="md"
        />
        {filters.colors.length > 0 && (
          <p className="text-xs text-gray-500">
            Seleccionado: {filters.colors.join(', ')}
          </p>
        )}
      </div>

      {/* Availability */}
      <div className="border-t border-gray-100 pt-5">
        <label className="flex cursor-pointer items-center gap-2.5 text-sm text-gray-800">
          <input
            type="checkbox"
            checked={filters.inStockOnly}
            onChange={(e) =>
              onChange({ ...filters, inStockOnly: e.target.checked })
            }
            className="h-4 w-4 accent-black"
          />
          <span>Solo productos en stock</span>
        </label>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-64 shrink-0">{content}</aside>

      {/* Mobile Modal Overlay */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onClick={onCloseMobile}
        >
          <div
            className="ml-auto flex h-full w-80 max-w-[85vw] flex-col bg-white p-6 shadow-2xl overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-widest">
                Filtrar productos
              </span>
              <button
                type="button"
                onClick={onCloseMobile}
                aria-label="Cerrar filtros"
                className="p-1 text-gray-500 hover:text-black"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1">{content}</div>
            <div className="mt-6 border-t border-gray-200 pt-4">
              <Button fullWidth onClick={onCloseMobile}>
                Aplicar filtros
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
