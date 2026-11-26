import { Link } from 'react-router-dom';
import { Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { Breadcrumb } from '@/components/store/Breadcrumb';
import { Button } from '@/components/ui/Button';
import { PriceDisplay } from '@/components/ui/PriceDisplay';
import { showToast } from '@/components/ui/Toast';
import { useFavorites } from '@/hooks/useFavorites';
import { useCart } from '@/hooks/useCart';
import type { Product } from '@/types';

export default function FavoritesPage() {
  const { favoriteProducts, removeFavorite } = useFavorites();
  const { addProductToCart } = useCart();

  const handleAddToCart = (product: Product) => {
    const variant =
      product.variants.find((v) => v.stock > 0) ?? product.variants[0];
    if (!variant || variant.stock <= 0) {
      showToast.error('Producto sin stock disponible');
      return;
    }
    addProductToCart(product, variant, 1);
    showToast.success(
      `${product.name} (${variant.size}) añadido al carrito`
    );
  };

  const handleRemove = (product: Product) => {
    removeFavorite(product.id);
    showToast.info(`${product.name} eliminado de favoritos`);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumb items={[{ label: 'Favoritos' }]} className="mb-6" />

      <div className="mb-8 border-b border-gray-200 pb-5">
        <h1 className="text-3xl font-extrabold uppercase tracking-tight text-black">
          Favoritos
        </h1>
        <p className="mt-1 text-xs font-medium uppercase tracking-wider text-gray-500">
          {favoriteProducts.length}{' '}
          {favoriteProducts.length === 1 ? 'artículo guardado' : 'artículos guardados'}
        </p>
      </div>

      {favoriteProducts.length === 0 ? (
        <div className="flex min-h-[360px] flex-col items-center justify-center border border-dashed border-gray-300 bg-gray-50 px-6 py-16 text-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-white shadow-xs">
            <Heart className="h-7 w-7 text-gray-400" />
          </div>
          <h2 className="mt-5 text-lg font-bold uppercase tracking-wider text-black">
            Tu lista de favoritos está vacía
          </h2>
          <p className="mt-2 max-w-md text-sm text-gray-500">
            Guarda las prendas que más te gusten haciendo clic en el icono del
            corazón para encontrarlas fácilmente más tarde.
          </p>
          <Link to="/tienda" className="mt-6">
            <Button>Explorar colección</Button>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-4 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
          {favoriteProducts.map((product) => {
            const hasStock = product.variants.some((v) => v.stock > 0);
            return (
              <article
                key={product.id}
                className="group flex flex-col border border-gray-200 bg-white transition-shadow hover:shadow-md"
              >
                <Link
                  to={`/tienda/product/${product.id}`}
                  className="relative aspect-[3/4] overflow-hidden bg-gray-100"
                >
                  <img
                    src={product.images[0]}
                    alt={product.name}
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </Link>

                <div className="flex flex-1 flex-col justify-between p-4">
                  <div>
                    <Link to={`/tienda/product/${product.id}`}>
                      <h3 className="line-clamp-1 text-sm font-medium text-gray-900 hover:underline">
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

                  <div className="mt-4 space-y-2">
                    <Button
                      fullWidth
                      size="sm"
                      disabled={!hasStock}
                      onClick={() => handleAddToCart(product)}
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      {hasStock ? 'Añadir al carrito' : 'Agotado'}
                    </Button>

                    <button
                      type="button"
                      onClick={() => handleRemove(product)}
                      className="flex w-full items-center justify-center gap-1.5 py-1.5 text-xs font-medium text-gray-500 transition-colors hover:text-red-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Eliminar de favoritos
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
