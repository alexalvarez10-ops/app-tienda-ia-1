import { X } from 'lucide-react';
import type { FilterState } from './FilterSidebar';
import { cn } from '@/utils/cn';

export interface FilterBarProps {
  filters: FilterState;
  priceBounds: { min: number; max: number };
  onChange: (next: FilterState) => void;
  onReset: () => void;
  className?: string;
}

export function FilterBar({
  filters,
  priceBounds,
  onChange,
  onReset,
  className,
}: FilterBarProps) {
  const chips: { key: string; label: string; onRemove: () => void }[] = [];

  if (
    filters.priceRange[0] > priceBounds.min ||
    filters.priceRange[1] < priceBounds.max
  ) {
    chips.push({
      key: 'price',
      label: `Precio: ${filters.priceRange[0]}€ - ${filters.priceRange[1]}€`,
      onRemove: () =>
        onChange({
          ...filters,
          priceRange: [priceBounds.min, priceBounds.max],
        }),
    });
  }

  filters.sizes.forEach((size) => {
    chips.push({
      key: `size-${size}`,
      label: `Talla: ${size}`,
      onRemove: () =>
        onChange({
          ...filters,
          sizes: filters.sizes.filter((s) => s !== size),
        }),
    });
  });

  filters.colors.forEach((color) => {
    chips.push({
      key: `color-${color}`,
      label: `Color: ${color}`,
      onRemove: () =>
        onChange({
          ...filters,
          colors: filters.colors.filter((c) => c !== color),
        }),
    });
  });

  if (filters.inStockOnly) {
    chips.push({
      key: 'stock',
      label: 'En stock',
      onRemove: () => onChange({ ...filters, inStockOnly: false }),
    });
  }

  if (chips.length === 0) return null;

  return (
    <div className={cn('flex flex-wrap items-center gap-2', className)}>
      {chips.map((chip) => (
        <button
          key={chip.key}
          type="button"
          onClick={chip.onRemove}
          className="inline-flex items-center gap-1.5 border border-gray-300 bg-gray-100 px-3 py-1 text-xs font-medium text-gray-800 transition-colors hover:border-black hover:bg-white"
        >
          <span>{chip.label}</span>
          <X className="h-3 w-3" />
        </button>
      ))}
      <button
        type="button"
        onClick={onReset}
        className="ml-1 text-xs font-medium text-gray-500 underline hover:text-black"
      >
        Borrar filtros
      </button>
    </div>
  );
}
