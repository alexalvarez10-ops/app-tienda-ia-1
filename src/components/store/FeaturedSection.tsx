import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { Product } from '@/types';
import { ProductCard } from '@/components/ui/ProductCard';
import { cn } from '@/utils/cn';

export interface FeaturedSectionProps {
  title?: string;
  subtitle?: string;
  products: Product[];
  className?: string;
}

export function FeaturedSection({
  title = 'Las tendencias del momento',
  subtitle = 'Selección editorial',
  products,
  className,
}: FeaturedSectionProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scrollBy = (direction: 'left' | 'right') => {
    if (!scrollRef.current) return;
    const distance = scrollRef.current.clientWidth * 0.75;
    scrollRef.current.scrollBy({
      left: direction === 'left' ? -distance : distance,
      behavior: 'smooth',
    });
  };

  if (products.length === 0) return null;

  return (
    <section className={cn('bg-beige/60 py-14', className)}>
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="mb-8 flex items-end justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-gray-500">
              {subtitle}
            </p>
            <h2 className="mt-1 text-2xl font-bold tracking-tight text-black sm:text-3xl">
              {title}
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollBy('left')}
              aria-label="Anterior"
              className="flex h-10 w-10 items-center justify-center border border-black bg-white text-black transition-colors hover:bg-black hover:text-white"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollBy('right')}
              aria-label="Siguiente"
              className="flex h-10 w-10 items-center justify-center border border-black bg-white text-black transition-colors hover:bg-black hover:text-white"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={scrollRef}
          className="flex gap-4 overflow-x-auto pb-4 snap-x snap-mandatory scrollbar-none"
        >
          {products.map((product) => (
            <div
              key={product.id}
              className="w-[68%] shrink-0 snap-start sm:w-[42%] md:w-[31%] lg:w-[24%]"
            >
              <ProductCard product={product} />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
