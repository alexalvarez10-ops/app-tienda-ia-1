import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Heart, ShoppingBag } from 'lucide-react';
import type { Product } from '@/types';
import { cn } from '@/utils/cn';
import { Badge } from './Badge';
import { PriceDisplay } from './PriceDisplay';
import { ColorSwatch, type ColorOption } from './ColorSwatch';
import { useCart } from '@/hooks/useCart';
import { useFavorites } from '@/hooks/useFavorites';
import { showToast } from './Toast';

export interface ProductCardProps {
  product: Product;
  className?: string;
}

export function ProductCard({ product, className }: ProductCardProps) {
  const { addProductToCart } = useCart();
  const { isFavorite, toggleFavorite } = useFavorites();

  const colors = useMemo<ColorOption[]>(() => {
    const map = new Map<string, string>();
    product.variants.forEach((v) => {
      if (!map.has(v.color)) {
        map.set(v.color, v.colorHex ?? '#000000');
      }
    });
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [product.variants]);

  const [selectedColor, setSelectedColor] = useState<string>(
    colors[0]?.name ?? ''
  );

  const fav = isFavorite(product.id);

  const firstAvailableVariant = useMemo(() => {
    return (
      product.variants.find(
        (v) =>
          v.stock > 0 &&
          (!selectedColor ||
            v.color.toLowerCase() === selectedColor.toLowerCase())
      ) ??
      product.variants.find((v) => v.stock > 0) ??
      product.variants[0]
    );
  }, [product.variants, selectedColor]);

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!firstAvailableVariant || firstAvailableVariant.stock <= 0) {
      showToast.error('Producto sin stock disponible');
      return;
    }
    addProductToCart(product, firstAvailableVariant, 1);
    showToast.success(`${product.name} (${firstAvailableVariant.size}) añadido al carrito`);
  };

  const handleToggleFavorite = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const added = toggleFavorite(product.id);
    showToast.info(
      added ? 'Añadido a favoritos' : 'Eliminado de favoritos'
    );
  };

  return (
    <article
      className={cn(
        'group relative flex flex-col bg-white transition-shadow duration-300 hover:shadow-lg',
        className
      )}
    >
      {/* Image Container */}
      <Link
        to={`/tienda/product/${product.id}`}
        className="relative block aspect-[3/4] w-full overflow-hidden bg-gray-100"
      >
        <img
          src={product.images[0]}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-cover object-center transition-transform duration-500 ease-out group-hover:scale-105"
        />

        {/* Badges */}
        <div className="absolute left-2.5 top-2.5 flex flex-col gap-1">
          {product.newArrival && <Badge variant="new">NEW</Badge>}
          {product.onSale && <Badge variant="sale">SALE</Badge>}
        </div>

        {/* Favorite Button */}
        <button
          type="button"
          onClick={handleToggleFavorite}
          aria-label={fav ? 'Quitar de favoritos' : 'Añadir a favoritos'}
          className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-gray-800 shadow-xs backdrop-blur-xs transition-transform duration-200 hover:scale-110"
        >
          <Heart
            className={cn(
              'h-4 w-4 transition-colors',
              fav ? 'fill-black text-black' : 'text-gray-700'
            )}
          />
        </button>

        {/* Quick Add Button (slides up on hover) */}
        <div className="absolute inset-x-0 bottom-0 translate-y-full bg-white/95 p-2 backdrop-blur-xs transition-transform duration-200 group-hover:translate-y-0">
          <button
            type="button"
            onClick={handleQuickAdd}
            disabled={!firstAvailableVariant || firstAvailableVariant.stock <= 0}
            className="flex w-full items-center justify-center gap-2 bg-black py-2.5 text-xs font-medium uppercase tracking-wider text-white transition-colors hover:bg-gray-800 disabled:bg-gray-300 disabled:cursor-not-allowed"
          >
            <ShoppingBag className="h-3.5 w-3.5" />
            {firstAvailableVariant && firstAvailableVariant.stock > 0
              ? 'Añadir rápido'
              : 'Agotado'}
          </button>
        </div>
      </Link>

      {/* Product Info */}
      <div className="flex flex-1 flex-col justify-between p-3">
        <div>
          <Link to={`/tienda/product/${product.id}`} className="block">
            <h3 className="line-clamp-1 text-sm font-medium text-gray-900 group-hover:underline">
              {product.name}
            </h3>
          </Link>
          <div className="mt-1">
            <PriceDisplay
              price={product.price}
              salePrice={product.salePrice}
              onSale={product.onSale}
              size="sm"
            />
          </div>
        </div>

        {colors.length > 0 && (
          <div className="mt-2.5">
            <ColorSwatch
              colors={colors}
              selectedColor={selectedColor}
              onSelect={setSelectedColor}
              size="sm"
            />
          </div>
        )}
      </div>
    </article>
  );
}
