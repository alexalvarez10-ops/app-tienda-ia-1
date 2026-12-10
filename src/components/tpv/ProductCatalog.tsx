import { useMemo, useState } from 'react';
import { Check, Plus, Search, Package } from 'lucide-react';
import type { Product } from '@/types';
import { useTPVStore } from '@/store/tpvStore';

interface ProductCatalogProps {
  products: Product[];
  onFeedback?: (message: string, type?: 'success' | 'error') => void;
}

const CATEGORY_TABS = [
  { id: 'all', label: 'Todos' },
  { id: 'cat-1', label: 'Mujer' },
  { id: 'cat-2', label: 'Hombre' },
  { id: 'cat-3', label: 'Niños' },
];

interface ProductCardItemProps {
  product: Product;
  onFeedback?: (message: string, type?: 'success' | 'error') => void;
}

function TPVProductCard({ product, onFeedback }: ProductCardItemProps) {
  const addItem = useTPVStore((s) => s.addItem);

  const uniqueColors = useMemo(() => {
    const seen = new Map<string, string | undefined>();
    for (const v of product.variants) {
      if (!seen.has(v.color)) {
        seen.set(v.color, v.colorHex);
      }
    }
    return Array.from(seen.entries()).map(([color, hex]) => ({ color, hex }));
  }, [product.variants]);

  const [selectedColor, setSelectedColor] = useState<string>(
    uniqueColors[0]?.color ?? ''
  );

  const sizesForColor = useMemo(() => {
    return product.variants.filter((v) => v.color === selectedColor);
  }, [product.variants, selectedColor]);

  const [selectedSize, setSelectedSize] = useState<string>(
    sizesForColor[0]?.size ?? product.variants[0]?.size ?? ''
  );

  const [justAdded, setJustAdded] = useState(false);

  // Keep selectedSize valid when color changes
  const activeSize = sizesForColor.some((v) => v.size === selectedSize)
    ? selectedSize
    : sizesForColor[0]?.size ?? '';

  const activeVariant = product.variants.find(
    (v) => v.color === selectedColor && v.size === activeSize
  );

  const liveVariantStock = useTPVStore((s) =>
    activeVariant ? s.inventoryMap[activeVariant.id] : undefined
  );
  const stock = activeVariant
    ? liveVariantStock ?? activeVariant.stock
    : 0;
  const quantityInSale = useTPVStore((s) =>
    activeVariant
      ? s.saleItems.find((item) => item.variantId === activeVariant.id)?.quantity ?? 0
      : 0
  );
  const remainingStock = Math.max(0, stock - quantityInSale);

  const displayPrice =
    product.onSale && product.salePrice !== undefined
      ? product.salePrice
      : product.price;

  const handleColorChange = (color: string) => {
    setSelectedColor(color);
    const matching = product.variants.filter((v) => v.color === color);
    if (matching.length > 0 && !matching.some((v) => v.size === selectedSize)) {
      setSelectedSize(matching[0].size);
    }
  };

  const handleAdd = () => {
    if (!activeVariant) return;
    const res = addItem(product, activeVariant.size, activeVariant.color, 1);
    if (res.ok) {
      setJustAdded(true);
      window.setTimeout(() => setJustAdded(false), 650);
      onFeedback?.(`Añadido: ${product.name} (${activeVariant.size})`, 'success');
    } else {
      onFeedback?.(res.error ?? 'No se pudo añadir el producto', 'error');
    }
  };

  return (
    <div
      className={`bg-white rounded-lg border transition-all duration-200 p-2.5 flex flex-col justify-between gap-2 shadow-xs ${
        justAdded
          ? 'border-emerald-500 ring-2 ring-emerald-500/20 scale-[0.99]'
          : 'border-gray-200 hover:border-gray-300'
      }`}
    >
      {/* Top: Photo + Name + Price */}
      <div className="flex gap-2.5">
        <div className="w-16 h-16 rounded-md overflow-hidden bg-gray-100 shrink-0 relative">
          {product.images[0] ? (
            <img
              src={product.images[0]}
              alt={product.name}
              className="w-full h-full object-cover"
              loading="lazy"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-gray-400">
              <Package className="w-5 h-5" />
            </div>
          )}
          {product.onSale && (
            <span className="absolute top-0.5 left-0.5 bg-red-600 text-white text-[9px] font-bold px-1 py-0.5 rounded">
              DTO
            </span>
          )}
        </div>

        <div className="min-w-0 flex-1 flex flex-col justify-between">
          <div>
            <h3 className="text-xs font-semibold text-gray-900 line-clamp-2 leading-tight">
              {product.name}
            </h3>
            {product.subcategory && (
              <p className="text-[11px] text-gray-400 truncate mt-0.5">
                {product.subcategory}
              </p>
            )}
          </div>

          <div className="flex items-baseline gap-1.5 mt-1">
            <span className="text-sm font-bold text-gray-900 tabular-nums">
              €{displayPrice.toFixed(2)}
            </span>
            {product.onSale && product.salePrice !== undefined && (
              <span className="text-[11px] text-gray-400 line-through tabular-nums">
                €{product.price.toFixed(2)}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Middle: Color Swatches + Size Dropdown */}
      <div className="flex items-center justify-between gap-2 pt-1 border-t border-gray-100">
        {/* Color Swatches */}
        <div className="flex items-center gap-1 flex-wrap" title={selectedColor}>
          {uniqueColors.map(({ color, hex }) => {
            const isSelected = color === selectedColor;
            return (
              <button
                key={color}
                type="button"
                onClick={() => handleColorChange(color)}
                title={color}
                aria-label={`Color ${color}`}
                className={`w-4 h-4 rounded-full border transition-transform ${
                  isSelected
                    ? 'ring-2 ring-black ring-offset-1 scale-110 border-gray-400'
                    : 'border-gray-300 hover:scale-105'
                }`}
                style={{ backgroundColor: hex ?? '#d1d5db' }}
              />
            );
          })}
        </div>

        {/* Size Selector */}
        <select
          value={activeSize}
          onChange={(e) => setSelectedSize(e.target.value)}
          aria-label="Seleccionar talla"
          className="text-xs font-medium bg-gray-50 border border-gray-200 rounded px-1.5 py-1 text-gray-800 focus:outline-none focus:border-black"
        >
          {sizesForColor.map((v) => (
            <option key={v.id} value={v.size}>
              {v.size}
            </option>
          ))}
        </select>
      </div>

      {/* Bottom: Stock indicator + Add button */}
      <div className="flex items-center justify-between gap-2">
        <span
          className={`text-[11px] font-medium px-1.5 py-0.5 rounded ${
            remainingStock <= 0
              ? 'bg-red-50 text-red-600'
              : remainingStock < 5
              ? 'bg-amber-50 text-amber-700'
              : 'bg-gray-100 text-gray-600'
          }`}
        >
          {remainingStock <= 0 ? 'Sin stock' : `${remainingStock} uds.`}
        </span>

        <button
          type="button"
          onClick={handleAdd}
          disabled={remainingStock <= 0}
          className={`flex-1 inline-flex items-center justify-center gap-1 text-xs font-semibold py-1.5 px-2.5 rounded-md transition-all cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
            justAdded
              ? 'bg-emerald-600 text-white'
              : 'bg-black hover:bg-gray-800 text-white active:scale-95'
          }`}
        >
          {justAdded ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>Añadido</span>
            </>
          ) : (
            <>
              <Plus className="w-3.5 h-3.5" />
              <span>Añadir</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}

export default function ProductCatalog({ products, onFeedback }: ProductCatalogProps) {
  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState('all');

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCat =
        activeCategory === 'all' || p.categoryId === activeCategory;
      if (!matchesCat) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.subcategory?.toLowerCase().includes(q) ?? false) ||
        p.tags.some((t) => t.toLowerCase().includes(q)) ||
        p.variants.some((v) => v.sku.toLowerCase().includes(q))
      );
    });
  }, [products, search, activeCategory]);

  return (
    <div className="flex flex-col h-full bg-gray-100">
      {/* Search + Category Filter Bar */}
      <div className="p-3 sm:p-4 bg-white border-b border-gray-200 space-y-3 shrink-0">
        <div className="relative">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nombre, categoría, etiqueta o SKU..."
            className="w-full pl-9 pr-4 py-2 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:bg-white focus:border-black transition-colors"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {CATEGORY_TABS.map((tab) => {
            const isActive = activeCategory === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCategory(tab.id)}
                className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-black text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
          <span className="ml-auto text-xs text-gray-400 font-medium pl-2 whitespace-nowrap">
            {filteredProducts.length} productos
          </span>
        </div>
      </div>

      {/* Product Grid */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-4">
        {filteredProducts.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-gray-400 py-12">
            <Package className="w-10 h-10 mb-2 opacity-40" />
            <p className="text-sm font-medium text-gray-500">
              No se encontraron productos
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Prueba con otro término de búsqueda o categoría
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
            {filteredProducts.map((product) => (
              <TPVProductCard
                key={product.id}
                product={product}
                onFeedback={onFeedback}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
