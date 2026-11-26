import { useEffect, useMemo, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Heart, ShoppingBag, ChevronDown, Ruler, CheckCircle2, AlertCircle } from 'lucide-react';
import { Breadcrumb } from '@/components/store/Breadcrumb';
import { ProductGrid } from '@/components/store/ProductGrid';
import { PriceDisplay } from '@/components/ui/PriceDisplay';
import { Badge } from '@/components/ui/Badge';
import { ColorSwatch, type ColorOption } from '@/components/ui/ColorSwatch';
import { SizeSelector } from '@/components/ui/SizeSelector';
import { Button } from '@/components/ui/Button';
import { Modal } from '@/components/ui/Modal';
import { showToast } from '@/components/ui/Toast';
import { useProducts } from '@/hooks/useProducts';
import { useCart } from '@/hooks/useCart';
import { useFavorites } from '@/hooks/useFavorites';
import { cn } from '@/utils/cn';

export default function ProductDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { getProductById, allProducts, categories } = useProducts();
  const { addProductToCart } = useCart();
  const { isFavorite, toggleFavorite } = useFavorites();

  const product = id ? getProductById(id) : undefined;

  const [activeImage, setActiveImage] = useState(0);
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [openAccordion, setOpenAccordion] = useState<'desc' | 'care' | 'shipping' | null>('desc');
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  // Reset selections when product changes
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setActiveImage(0);
    setSelectedColor('');
    setSelectedSize('');
  }, [id]);

  const colors = useMemo<ColorOption[]>(() => {
    if (!product) return [];
    const map = new Map<string, string>();
    product.variants.forEach((v) => {
      if (!map.has(v.color)) {
        map.set(v.color, v.colorHex ?? '#000000');
      }
    });
    return Array.from(map.entries()).map(([name, hex]) => ({ name, hex }));
  }, [product]);

  // Auto-select color if there is only one
  useEffect(() => {
    if (colors.length === 1 && !selectedColor) {
      setSelectedColor(colors[0].name);
    }
  }, [colors, selectedColor]);

  const sizesForColor = useMemo(() => {
    if (!product) return [];
    const filtered = selectedColor
      ? product.variants.filter(
          (v) => v.color.toLowerCase() === selectedColor.toLowerCase()
        )
      : product.variants;

    const map = new Map<string, number>();
    filtered.forEach((v) => {
      map.set(v.size, (map.get(v.size) ?? 0) + v.stock);
    });
    return Array.from(map.entries()).map(([size, stock]) => ({ size, stock }));
  }, [product, selectedColor]);

  const selectedVariant = useMemo(() => {
    if (!product || !selectedColor || !selectedSize) return undefined;
    return product.variants.find(
      (v) =>
        v.color.toLowerCase() === selectedColor.toLowerCase() &&
        v.size === selectedSize
    );
  }, [product, selectedColor, selectedSize]);

  const relatedProducts = useMemo(() => {
    if (!product) return [];
    return allProducts
      .filter((p) => p.id !== product.id && p.categoryId === product.categoryId)
      .slice(0, 4);
  }, [allProducts, product]);

  if (!product) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20 text-center sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold uppercase tracking-tight">
          Producto no encontrado
        </h1>
        <p className="mt-2 text-sm text-gray-500">
          El artículo que buscas no está disponible o ha sido retirado.
        </p>
        <Link to="/tienda" className="mt-6 inline-block">
          <Button>Volver a la tienda</Button>
        </Link>
      </div>
    );
  }

  const category = categories.find((c) => c.id === product.categoryId);
  const fav = isFavorite(product.id);
  const canAdd = Boolean(selectedColor && selectedSize && selectedVariant && selectedVariant.stock > 0);

  const handleAddToCart = () => {
    if (!selectedVariant) return;
    addProductToCart(product, selectedVariant, 1);
    showToast.success(
      `${product.name} (${selectedVariant.color}, ${selectedVariant.size}) añadido al carrito`
    );
  };

  const handleToggleFav = () => {
    const added = toggleFavorite(product.id);
    showToast.info(added ? 'Guardado en favoritos' : 'Eliminado de favoritos');
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumb
        items={[
          ...(category
            ? [{ label: category.name, to: `/tienda/category/${category.slug}` }]
            : []),
          { label: product.name },
        ]}
        className="mb-8"
      />

      {/* Main Product Layout */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Image Gallery */}
        <div className="lg:col-span-7 flex flex-col-reverse gap-4 sm:flex-row">
          {/* Thumbnails */}
          {product.images.length > 1 && (
            <div className="flex gap-3 sm:flex-col sm:w-20 shrink-0">
              {product.images.map((img, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setActiveImage(idx)}
                  className={cn(
                    'aspect-[3/4] w-16 sm:w-full overflow-hidden border bg-gray-100 transition-all',
                    activeImage === idx
                      ? 'border-black ring-1 ring-black'
                      : 'border-gray-200 opacity-70 hover:opacity-100'
                  )}
                >
                  <img
                    src={img}
                    alt={`${product.name} vista ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}

          {/* Main Image */}
          <div className="relative flex-1 aspect-[3/4] overflow-hidden bg-gray-100">
            <img
              src={product.images[activeImage] ?? product.images[0]}
              alt={product.name}
              className="h-full w-full object-cover object-center"
            />
            <div className="absolute left-3 top-3 flex gap-1.5">
              {product.newArrival && <Badge variant="new">NEW</Badge>}
              {product.onSale && <Badge variant="sale">SALE</Badge>}
            </div>
          </div>
        </div>

        {/* Product Info & Selectors */}
        <div className="lg:col-span-5 flex flex-col">
          {product.brand && (
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-gray-500">
              {product.brand}
            </p>
          )}
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-black sm:text-3xl">
            {product.name}
          </h1>

          <div className="mt-3 flex items-center justify-between">
            <PriceDisplay
              price={product.price}
              salePrice={product.salePrice}
              onSale={product.onSale}
              size="lg"
            />
            <span className="text-xs text-gray-500">IVA incluido</span>
          </div>

          {/* Color Selector */}
          <div className="mt-8 space-y-3 border-t border-gray-200 pt-6">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wider text-gray-800">
                Color
              </span>
              <span className="text-gray-600">
                {selectedColor || 'Selecciona un color'}
              </span>
            </div>
            <ColorSwatch
              colors={colors}
              selectedColor={selectedColor}
              onSelect={(color) => {
                setSelectedColor(color);
                setSelectedSize('');
              }}
              size="lg"
            />
          </div>

          {/* Size Selector */}
          <div className="mt-6 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold uppercase tracking-wider text-gray-800">
                Talla
              </span>
              <button
                type="button"
                onClick={() => setSizeGuideOpen(true)}
                className="inline-flex items-center gap-1 text-gray-600 underline hover:text-black"
              >
                <Ruler className="h-3.5 w-3.5" />
                Guía de tallas
              </button>
            </div>
            <SizeSelector
              sizes={sizesForColor}
              selectedSize={selectedSize}
              onSelect={setSelectedSize}
            />
          </div>

          {/* Stock Availability */}
          <div className="mt-4 text-xs">
            {selectedVariant ? (
              selectedVariant.stock > 5 ? (
                <p className="inline-flex items-center gap-1.5 text-emerald-700 font-medium">
                  <CheckCircle2 className="h-4 w-4" />
                  En stock ({selectedVariant.stock} unidades disponibles)
                </p>
              ) : selectedVariant.stock > 0 ? (
                <p className="inline-flex items-center gap-1.5 text-amber-700 font-medium">
                  <AlertCircle className="h-4 w-4" />
                  ¡Últimas {selectedVariant.stock} unidades!
                </p>
              ) : (
                <p className="inline-flex items-center gap-1.5 text-red-600 font-medium">
                  <AlertCircle className="h-4 w-4" />
                  Agotado en esta combinación
                </p>
              )
            ) : (
              <p className="text-gray-500">
                Selecciona color y talla para ver disponibilidad
              </p>
            )}
          </div>

          {/* Actions */}
          <div className="mt-6 flex gap-3">
            <Button
              fullWidth
              size="lg"
              disabled={!canAdd}
              onClick={handleAddToCart}
            >
              <ShoppingBag className="h-4 w-4" />
              {!selectedColor || !selectedSize
                ? 'Selecciona color y talla'
                : 'Añadir al carrito'}
            </Button>

            <button
              type="button"
              onClick={handleToggleFav}
              aria-label={fav ? 'Quitar de favoritos' : 'Añadir a favoritos'}
              className={cn(
                'flex h-12 w-14 shrink-0 items-center justify-center border transition-colors',
                fav
                  ? 'border-black bg-black text-white'
                  : 'border-gray-300 bg-white text-black hover:border-black'
              )}
            >
              <Heart className={cn('h-5 w-5', fav && 'fill-current')} />
            </button>
          </div>

          {/* Description Accordion */}
          <div className="mt-8 divide-y divide-gray-200 border-y border-gray-200">
            <div>
              <button
                type="button"
                onClick={() =>
                  setOpenAccordion(openAccordion === 'desc' ? null : 'desc')
                }
                className="flex w-full items-center justify-between py-4 text-left text-xs font-bold uppercase tracking-wider text-black"
              >
                <span>Descripción</span>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 transition-transform',
                    openAccordion === 'desc' && 'rotate-180'
                  )}
                />
              </button>
              {openAccordion === 'desc' && (
                <p className="pb-4 text-sm leading-relaxed text-gray-600">
                  {product.description}
                </p>
              )}
            </div>

            <div>
              <button
                type="button"
                onClick={() =>
                  setOpenAccordion(openAccordion === 'care' ? null : 'care')
                }
                className="flex w-full items-center justify-between py-4 text-left text-xs font-bold uppercase tracking-wider text-black"
              >
                <span>Materiales y Cuidados</span>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 transition-transform',
                    openAccordion === 'care' && 'rotate-180'
                  )}
                />
              </button>
              {openAccordion === 'care' && (
                <div className="space-y-1.5 pb-4 text-sm text-gray-600">
                  <p>
                    <strong>Composición:</strong>{' '}
                    {product.material ?? 'Algodón seleccionado'}
                  </p>
                  <p>
                    {product.careInstructions ??
                      'Lavar a máquina máximo 30ºC. No usar lejía. Planchar a temperatura baja.'}
                  </p>
                </div>
              )}
            </div>

            <div>
              <button
                type="button"
                onClick={() =>
                  setOpenAccordion(
                    openAccordion === 'shipping' ? null : 'shipping'
                  )
                }
                className="flex w-full items-center justify-between py-4 text-left text-xs font-bold uppercase tracking-wider text-black"
              >
                <span>Envío y Devoluciones</span>
                <ChevronDown
                  className={cn(
                    'h-4 w-4 transition-transform',
                    openAccordion === 'shipping' && 'rotate-180'
                  )}
                />
              </button>
              {openAccordion === 'shipping' && (
                <p className="pb-4 text-sm leading-relaxed text-gray-600">
                  Envío estándar gratuito en pedidos superiores a 50 € (4,99 €
                  para pedidos inferiores). Devoluciones gratuitas en 30 días.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {relatedProducts.length > 0 && (
        <section className="mt-16 border-t border-gray-200 pt-12">
          <h2 className="mb-6 text-xl font-bold uppercase tracking-tight text-black sm:text-2xl">
            También te puede gustar
          </h2>
          <ProductGrid products={relatedProducts} />
        </section>
      )}

      {/* Size Guide Modal */}
      <Modal
        isOpen={sizeGuideOpen}
        onClose={() => setSizeGuideOpen(false)}
        title="Guía de Tallas"
      >
        <div className="overflow-x-auto text-sm">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-gray-200 text-xs uppercase text-gray-500">
                <th className="py-2.5 pr-4">Talla</th>
                <th className="py-2.5 pr-4">Pecho (cm)</th>
                <th className="py-2.5 pr-4">Cintura (cm)</th>
                <th className="py-2.5">Cadera (cm)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              <tr>
                <td className="py-2.5 font-semibold">XS</td>
                <td className="py-2.5">82-86</td>
                <td className="py-2.5">62-66</td>
                <td className="py-2.5">88-92</td>
              </tr>
              <tr>
                <td className="py-2.5 font-semibold">S</td>
                <td className="py-2.5">86-90</td>
                <td className="py-2.5">66-70</td>
                <td className="py-2.5">92-96</td>
              </tr>
              <tr>
                <td className="py-2.5 font-semibold">M</td>
                <td className="py-2.5">90-96</td>
                <td className="py-2.5">70-76</td>
                <td className="py-2.5">96-102</td>
              </tr>
              <tr>
                <td className="py-2.5 font-semibold">L</td>
                <td className="py-2.5">96-102</td>
                <td className="py-2.5">76-82</td>
                <td className="py-2.5">102-108</td>
              </tr>
              <tr>
                <td className="py-2.5 font-semibold">XL</td>
                <td className="py-2.5">102-108</td>
                <td className="py-2.5">82-88</td>
                <td className="py-2.5">108-114</td>
              </tr>
            </tbody>
          </table>
        </div>
      </Modal>
    </div>
  );
}
