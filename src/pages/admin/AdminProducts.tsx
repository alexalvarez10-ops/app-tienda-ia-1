import { useState } from 'react';
import { Minus, Package, Plus } from 'lucide-react';
import { useInventory } from '@/hooks/useAdmin';
import { getInventorySyncErrorMessage } from '@/lib/firebase/inventory';
import { Modal } from '@/components/ui/Modal';
import { showToast } from '@/components/ui/Toast';

export default function AdminProducts() {
  const { products, rows, updateStock } = useInventory();
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [savingVariantId, setSavingVariantId] = useState<string | null>(null);

  const editingProduct = products.find((product) => product.id === editingProductId);
  const stockByVariant = new Map(rows.map((row) => [row.variantId, row.stock]));

  const adjustStock = async (variantId: string, change: number) => {
    if (!editingProduct) return;

    const variant = editingProduct.variants.find((item) => item.id === variantId);
    if (!variant) return;

    const currentStock = stockByVariant.get(variantId) ?? variant.stock;
    const nextStock = Math.max(0, currentStock + change);
    if (nextStock === currentStock) return;

    setSavingVariantId(variantId);
    try {
      await updateStock(editingProduct.id, variantId, nextStock);
      showToast.success(`Stock actualizado: ${nextStock} unidades`);
    } catch (error) {
      console.error('[AdminProducts] Error updating variant stock:', error);
      showToast.error(getInventorySyncErrorMessage(error));
    } finally {
      setSavingVariantId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold">Productos ({products.length})</h1>
          <p className="mt-1 text-sm text-gray-500">Consulta el catálogo y ajusta las unidades por talla y color.</p>
        </div>
        <button type="button" className="btn-primary">+ Añadir producto</button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="border-b border-gray-200 bg-gray-50">
            <tr>
              {['Imagen', 'Nombre', 'Categoría', 'Precio PVP', 'Variantes', 'Stock total', 'Estado', 'Acciones'].map((heading) => (
                <th key={heading} className="whitespace-nowrap px-4 py-3 text-left font-medium text-gray-600">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {products.map((product) => {
              const totalStock = product.variants.reduce(
                (sum, variant) => sum + (stockByVariant.get(variant.id) ?? variant.stock),
                0,
              );
              return (
                <tr key={product.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3">
                    <img src={product.images[0]} alt={product.name} className="h-12 w-10 rounded object-cover" />
                  </td>
                  <td className="max-w-xs truncate px-4 py-3 font-medium">{product.name}</td>
                  <td className="px-4 py-3 text-gray-500">{product.categoryId}</td>
                  <td className="whitespace-nowrap px-4 py-3">{product.price.toFixed(2)} €</td>
                  <td className="px-4 py-3">{product.variants.length}</td>
                  <td className="px-4 py-3">
                    <span className={totalStock < 10 ? 'font-semibold text-amber-600' : ''}>{totalStock}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {product.featured && <span className="badge bg-black px-1.5 py-0.5 text-xs text-white">★</span>}
                      {product.newArrival && <span className="badge bg-blue-600 px-1.5 py-0.5 text-xs text-white">NEW</span>}
                      {product.onSale && <span className="badge bg-red-600 px-1.5 py-0.5 text-xs text-white">SALE</span>}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setEditingProductId(product.id)}
                      className="mr-3 text-xs text-blue-600 hover:underline"
                    >
                      Editar
                    </button>
                    <button type="button" className="text-xs text-red-500 hover:underline">Eliminar</button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal
        isOpen={Boolean(editingProduct)}
        onClose={() => setEditingProductId(null)}
        title="Editar unidades"
        maxWidthClass="max-w-xl"
      >
        {editingProduct && (
          <div>
            <div className="mb-5 flex items-center gap-3">
              <Package className="h-5 w-5 text-gray-500" />
              <div>
                <p className="font-medium text-gray-900">{editingProduct.name}</p>
                <p className="text-xs text-gray-500">Los cambios se guardan automáticamente en el inventario.</p>
              </div>
            </div>

            <div className="max-h-[55vh] divide-y divide-gray-100 overflow-y-auto">
              {editingProduct.variants.map((variant) => {
                const stock = stockByVariant.get(variant.id) ?? variant.stock;
                const isSaving = savingVariantId === variant.id;
                return (
                  <div key={variant.id} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-800">
                        Talla {variant.size} · {variant.color}
                      </p>
                      <p className="mt-0.5 text-xs text-gray-400">{variant.sku}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <button
                        type="button"
                        aria-label={`Quitar una unidad de talla ${variant.size}, ${variant.color}`}
                        disabled={isSaving || stock === 0}
                        onClick={() => void adjustStock(variant.id, -1)}
                        className="grid h-8 w-8 place-items-center rounded-full border border-gray-200 text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <span className="w-8 text-center text-sm font-semibold tabular-nums" aria-live="polite">
                        {isSaving ? '…' : stock}
                      </span>
                      <button
                        type="button"
                        aria-label={`Añadir una unidad a talla ${variant.size}, ${variant.color}`}
                        disabled={isSaving}
                        onClick={() => void adjustStock(variant.id, 1)}
                        className="grid h-8 w-8 place-items-center rounded-full border border-gray-200 text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 flex justify-end border-t border-gray-100 pt-4">
              <button
                type="button"
                onClick={() => setEditingProductId(null)}
                className="border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                Cerrar
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
