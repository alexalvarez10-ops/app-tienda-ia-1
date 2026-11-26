import { cn } from '@/utils/cn';

export interface SizeOption {
  size: string;
  stock: number;
}

export interface SizeSelectorProps {
  sizes: SizeOption[];
  selectedSize?: string;
  onSelect: (size: string) => void;
  className?: string;
}

export function SizeSelector({
  sizes,
  selectedSize,
  onSelect,
  className,
}: SizeSelectorProps) {
  return (
    <div className={cn('grid grid-cols-4 gap-2 sm:grid-cols-5', className)}>
      {sizes.map(({ size, stock }) => {
        const isSelected = selectedSize === size;
        const outOfStock = stock <= 0;

        return (
          <button
            key={size}
            type="button"
            disabled={outOfStock}
            onClick={() => onSelect(size)}
            aria-pressed={isSelected}
            className={cn(
              'relative border py-2.5 text-xs font-medium uppercase tracking-wider transition-all duration-150',
              outOfStock
                ? 'border-gray-200 bg-gray-50 text-gray-300 cursor-not-allowed line-through'
                : isSelected
                  ? 'border-black bg-black text-white'
                  : 'border-gray-300 bg-white text-gray-900 hover:border-black'
            )}
          >
            {size}
          </button>
        );
      })}
    </div>
  );
}
