import { useState, type FormEvent } from 'react';
import { Minus, Package, Plus, Trash2 } from 'lucide-react';
import { useConfig, useInventory, useProducts } from '@/hooks/useAdmin';
import { getInventorySyncErrorMessage } from '@/lib/firebase/inventory';
import { COLLECTIONS, fetchDocument, removeDocument, upsertDocument } from '@/lib/firebase/firestore';
import { uploadImage } from '@/lib/firebase/storage';
import { Modal } from '@/components/ui/Modal';
import { showToast } from '@/components/ui/Toast';
import type { Product, ProductVariant } from '@/types';

interface ProductForm {
  name: string;
  description: string;
  barcode: string;
  categoryId: string;
  categoryName: string;
  price: string;
  purchasePrice: string;
  salePrice: string;
  tags: string;
  featured: boolean;
  newArrival: boolean;
  onSale: boolean;
  variants: ProductVariant[];
}

const EMPTY_FORM: ProductForm = {
  name: '',
  description: '',
  barcode: '',
  categoryId: '',
  categoryName: '',
  price: '',
  purchasePrice: '',
  salePrice: '',
  tags: '',
  featured: false,
  newArrival: false,
  onSale: false,
  variants: [{ id: '', size: '', color: '', stock: 0, sku: '' }],
};

function formFromProduct(product: Product, purchasePrice?: number): ProductForm {
  return {
    name: product.name,
    description: product.description,
    barcode: product.barcode ?? '',
    categoryId: product.categoryId,
    categoryName: '',
    price: String(product.price),
    purchasePrice: purchasePrice === undefined ? '' : String(purchasePrice),
    salePrice: product.salePrice === undefined ? '' : String(product.salePrice),
    tags: product.tags.join(', '),
    featured: product.featured,
    newArrival: product.newArrival,
    onSale: product.onSale,
    variants: product.variants.map((variant) => ({ ...variant })),
  };
}

export default function AdminProducts() {
  const { products, categories, addProduct, updateProduct, deleteProduct, addCategory } = useProducts();
  const { rows, updateStock } = useInventory();
  const { config } = useConfig();
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [savingVariantId, setSavingVariantId] = useState<string | null>(null);
  const [editingProductFormId, setEditingProductFormId] = useState<string | null>(null);
  const [isProductFormOpen, setIsProductFormOpen] = useState(false);
  const [productForm, setProductForm] = useState<ProductForm>(EMPTY_FORM);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [savingProduct, setSavingProduct] = useState(false);
  const [loadingProductId, setLoadingProductId] = useState<string | null>(null);

  const editingProduct = products.find((product) => product.id === editingProductId);
  const productBeingEdited = products.find((product) => product.id === editingProductFormId);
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
      const syncStatus = await updateStock(editingProduct.id, variantId, nextStock);
      showToast.success(
        syncStatus === 'saved'
          ? `Stock actualizado en Firebase: ${nextStock} unidades`
          : `Stock guardado localmente; pendiente de sincronización (${nextStock} unidades).`
      );
    } catch (error) {
      console.error('[AdminProducts] Error updating variant stock:', error);
      showToast.error(getInventorySyncErrorMessage(error));
    } finally {
      setSavingVariantId(null);
    }
  };

  const openNewProduct = () => {
    setEditingProductFormId(null);
    setIsProductFormOpen(true);
    setSelectedImage(null);
    setProductForm({
      ...EMPTY_FORM,
      variants: [{ id: '', size: '', color: '', stock: 0, sku: '' }],
    });
  };

  const openEditProduct = async (product: Product) => {
    setLoadingProductId(product.id);
    try {
      const cost = await fetchDocument<{ purchasePrice: number }>(
        COLLECTIONS.productCosts,
        product.id
      );
      setProductForm(formFromProduct(product, cost?.purchasePrice));
      setEditingProductFormId(product.id);
      setSelectedImage(null);
      setIsProductFormOpen(true);
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'No se pudo cargar el coste del producto.');
    } finally {
      setLoadingProductId(null);
    }
  };

  const closeProductForm = () => {
    if (savingProduct) return;
    setEditingProductFormId(null);
    setIsProductFormOpen(false);
    setSelectedImage(null);
  };

  const submitProduct = async (event: FormEvent) => {
    event.preventDefault();
    const price = Number(productForm.price);
    const purchasePrice = productForm.purchasePrice === '' ? undefined : Number(productForm.purchasePrice);
    const salePrice = productForm.salePrice === '' ? undefined : Number(productForm.salePrice);
    if (!Number.isFinite(price) || price < 0) {
      showToast.error('Introduce un precio de venta válido.');
      return;
    }
    if (purchasePrice !== undefined && (!Number.isFinite(purchasePrice) || purchasePrice < 0)) {
      showToast.error('Introduce un precio de compra válido.');
      return;
    }
    if (productForm.onSale && (salePrice === undefined || salePrice < 0 || salePrice > price)) {
      showToast.error('El precio de oferta debe ser válido y no superar el precio de venta.');
      return;
    }
    if (productForm.variants.length === 0 || productForm.variants.some(
      (variant) =>
        !variant.size.trim() ||
        !variant.color.trim() ||
        !variant.sku.trim() ||
        !Number.isInteger(variant.stock) ||
        variant.stock < 0
    )) {
      showToast.error('Completa talla, color, SKU y stock entero para cada variante.');
      return;
    }

    setSavingProduct(true);
    try {
      let categoryId = productForm.categoryId;
      if (!categoryId && productForm.categoryName.trim()) {
        const categoryName = productForm.categoryName.trim();
        const category = await addCategory({
          name: categoryName,
          slug: categoryName
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-|-$/g, ''),
        });
        categoryId = category.id;
      }
      if (!categoryId) throw new Error('Selecciona una categoría o crea una nueva.');

      const productId = productBeingEdited?.id;
      const imageUrl = selectedImage
        ? await uploadImage(selectedImage, `products/${crypto.randomUUID()}/${selectedImage.name}`)
        : undefined;
      const variants = productForm.variants.map((variant) => ({
        ...variant,
        id: variant.id || crypto.randomUUID(),
        size: variant.size.trim(),
        color: variant.color.trim(),
        sku: variant.sku.trim().toUpperCase(),
      }));
      const images = imageUrl
        ? [...(productBeingEdited?.images ?? []), imageUrl]
        : productBeingEdited?.images ?? [];
      const productData = {
        name: productForm.name.trim(),
        description: productForm.description.trim(),
        barcode: productForm.barcode.trim() || undefined,
        price,
        priceWithoutTax: Number((price / (1 + config.taxRate)).toFixed(2)),
        categoryId,
        images,
        variants,
        tags: productForm.tags.split(',').map((tag) => tag.trim()).filter(Boolean),
        featured: productForm.featured,
        newArrival: productForm.newArrival,
        onSale: productForm.onSale,
        salePrice: productForm.onSale ? salePrice : undefined,
      };

      if (productId) {
        await updateProduct(productId, productData);
        if (purchasePrice === undefined) {
          await removeDocument(COLLECTIONS.productCosts, productId);
        } else {
          await upsertDocument(COLLECTIONS.productCosts, productId, { purchasePrice });
        }
      } else {
        const product = await addProduct(productData);
        if (purchasePrice !== undefined) {
          await upsertDocument(COLLECTIONS.productCosts, product.id, { purchasePrice });
        }
      }

      showToast.success('Producto guardado en Firebase.');
      setEditingProductFormId(null);
      setIsProductFormOpen(false);
      setSelectedImage(null);
    } catch (error) {
      console.error('[AdminProducts] Product save failed:', error);
      showToast.error(error instanceof Error ? error.message : 'No se pudo guardar el producto.');
    } finally {
      setSavingProduct(false);
    }
  };

  const archiveProduct = async (product: Product) => {
    if (!window.confirm(`¿Archivar «${product.name}»? No volverá a aparecer en la tienda.`)) return;
    try {
      await deleteProduct(product.id);
      await removeDocument(COLLECTIONS.productCosts, product.id);
      showToast.success('Producto archivado.');
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'No se pudo archivar el producto.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold">Productos ({products.length})</h1>
          <p className="mt-1 text-sm text-gray-500">Gestiona el catálogo, las variantes, los precios y el inventario.</p>
        </div>
        <button type="button" onClick={openNewProduct} className="btn-primary">+ Añadir producto</button>
      </div>

      <div className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full min-w-[900px] text-sm">
          <thead className="border-b border-gray-200 bg-gray-50">
            <tr>
              {['Imagen', 'Nombre / SKU', 'Categoría', 'Precio PVP', 'Variantes', 'Stock total', 'Estado', 'Acciones'].map((heading) => (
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
                    {product.images[0] ? (
                      <img src={product.images[0]} alt={product.name} className="h-12 w-10 rounded object-cover" />
                    ) : <div className="grid h-12 w-10 place-items-center rounded bg-gray-100"><Package className="h-5 w-5 text-gray-400" /></div>}
                  </td>
                  <td className="max-w-xs px-4 py-3">
                    <p className="truncate font-medium">{product.name}</p>
                    <p className="text-xs text-gray-500">{product.variants.map((variant) => variant.sku).join(', ')}</p>
                  </td>
                  <td className="px-4 py-3 text-gray-500">{categories.find((category) => category.id === product.categoryId)?.name ?? product.categoryId}</td>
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
                      disabled={loadingProductId === product.id}
                      onClick={() => void openEditProduct(product)}
                      className="mr-3 text-xs text-blue-600 hover:underline"
                    >
                      {loadingProductId === product.id ? 'Cargando…' : 'Editar'}
                    </button>
                    <button type="button" onClick={() => void archiveProduct(product)} className="mr-3 text-xs text-red-500 hover:underline">
                      Archivar
                    </button>
                    <button type="button" onClick={() => setEditingProductId(product.id)} className="text-xs text-gray-600 hover:underline">
                      Stock
                    </button>
                  </td>
                </tr>
              );
            })}
            {products.length === 0 && (
              <tr><td colSpan={8} className="px-4 py-10 text-center text-gray-500">Todavía no hay productos. Añade uno para empezar.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal
        isOpen={isProductFormOpen}
        onClose={closeProductForm}
        title={productBeingEdited ? 'Editar producto' : 'Añadir producto'}
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={(event) => void submitProduct(event)} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="text-sm font-medium">Nombre
              <input required minLength={2} value={productForm.name} onChange={(event) => setProductForm((current) => ({ ...current, name: event.target.value }))} className="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium">Código de barras
              <input value={productForm.barcode} onChange={(event) => setProductForm((current) => ({ ...current, barcode: event.target.value }))} className="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium">Categoría
              <select value={productForm.categoryId} onChange={(event) => setProductForm((current) => ({ ...current, categoryId: event.target.value, categoryName: '' }))} className="mt-1 w-full rounded border border-gray-300 px-3 py-2">
                <option value="">Selecciona una categoría</option>
                {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
              </select>
            </label>
            {!productForm.categoryId && (
              <label className="text-sm font-medium">O crear categoría
                <input value={productForm.categoryName} onChange={(event) => setProductForm((current) => ({ ...current, categoryName: event.target.value }))} className="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
              </label>
            )}
            <label className="text-sm font-medium">Precio de venta (IVA incluido)
              <input required type="number" min="0" step="0.01" value={productForm.price} onChange={(event) => setProductForm((current) => ({ ...current, price: event.target.value }))} className="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium">Precio de compra (privado)
              <input type="number" min="0" step="0.01" value={productForm.purchasePrice} onChange={(event) => setProductForm((current) => ({ ...current, purchasePrice: event.target.value }))} className="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium">Precio de oferta
              <input type="number" min="0" step="0.01" value={productForm.salePrice} onChange={(event) => setProductForm((current) => ({ ...current, salePrice: event.target.value }))} className="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
            </label>
            <label className="text-sm font-medium">Etiquetas (separadas por comas)
              <input value={productForm.tags} onChange={(event) => setProductForm((current) => ({ ...current, tags: event.target.value }))} className="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
            </label>
          </div>
          <label className="block text-sm font-medium">Descripción
            <textarea rows={3} value={productForm.description} onChange={(event) => setProductForm((current) => ({ ...current, description: event.target.value }))} className="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
          </label>
          <label className="block text-sm font-medium">Fotografía
            <input type="file" accept="image/*" onChange={(event) => setSelectedImage(event.target.files?.[0] ?? null)} className="mt-1 block w-full text-sm" />
            <span className="mt-1 block text-xs text-gray-500">Se guardará en Firebase Storage; las fotografías ya existentes se conservan.</span>
          </label>
          <div className="flex flex-wrap gap-4 text-sm">
            {([
              ['featured', 'Destacado'],
              ['newArrival', 'Novedad'],
              ['onSale', 'En oferta'],
            ] as const).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2">
                <input type="checkbox" checked={productForm[key]} onChange={(event) => setProductForm((current) => ({ ...current, [key]: event.target.checked }))} />
                {label}
              </label>
            ))}
          </div>
          <div>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="text-sm font-semibold">Tallas, colores, SKU y stock inicial</h3>
              <button type="button" onClick={() => setProductForm((current) => ({ ...current, variants: [...current.variants, { id: '', size: '', color: '', stock: 0, sku: '' }] }))} className="inline-flex items-center gap-1 text-sm text-blue-700">
                <Plus className="h-4 w-4" /> Añadir variante
              </button>
            </div>
            <div className="space-y-2">
              {productForm.variants.map((variant, index) => (
                <div key={variant.id || index} className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1.2fr_0.7fr_auto]">
                  <input aria-label="Talla" placeholder="Talla" required value={variant.size} onChange={(event) => setProductForm((current) => ({ ...current, variants: current.variants.map((item, itemIndex) => itemIndex === index ? { ...item, size: event.target.value } : item) }))} className="rounded border border-gray-300 px-2 py-2 text-sm" />
                  <input aria-label="Color" placeholder="Color" required value={variant.color} onChange={(event) => setProductForm((current) => ({ ...current, variants: current.variants.map((item, itemIndex) => itemIndex === index ? { ...item, color: event.target.value } : item) }))} className="rounded border border-gray-300 px-2 py-2 text-sm" />
                  <input aria-label="SKU" placeholder="SKU" required value={variant.sku} onChange={(event) => setProductForm((current) => ({ ...current, variants: current.variants.map((item, itemIndex) => itemIndex === index ? { ...item, sku: event.target.value } : item) }))} className="rounded border border-gray-300 px-2 py-2 text-sm" />
                  <input aria-label="Stock" type="number" min="0" step="1" required value={variant.stock} onChange={(event) => setProductForm((current) => ({ ...current, variants: current.variants.map((item, itemIndex) => itemIndex === index ? { ...item, stock: Number(event.target.value) } : item) }))} className="rounded border border-gray-300 px-2 py-2 text-sm" />
                  <button type="button" aria-label="Eliminar variante" disabled={productForm.variants.length === 1} onClick={() => setProductForm((current) => ({ ...current, variants: current.variants.filter((_, itemIndex) => itemIndex !== index) }))} className="text-red-600 disabled:opacity-30"><Trash2 className="h-4 w-4" /></button>
                </div>
              ))}
            </div>
          </div>
          <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
            <button type="button" onClick={closeProductForm} className="border border-gray-300 px-4 py-2 text-sm">Cancelar</button>
            <button type="submit" disabled={savingProduct} className="btn-primary disabled:opacity-50">{savingProduct ? 'Guardando…' : 'Guardar producto'}</button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(editingProduct)}
        onClose={() => setEditingProductId(null)}
        title="Ajustar inventario"
        maxWidthClass="max-w-xl"
      >
        {editingProduct && (
          <div>
            <div className="mb-5 flex items-center gap-3">
              <Package className="h-5 w-5 text-gray-500" />
              <div>
                <p className="font-medium text-gray-900">{editingProduct.name}</p>
                <p className="text-xs text-gray-500">Los ajustes se registran en Firebase y dejan historial.</p>
              </div>
            </div>
            <div className="max-h-[55vh] divide-y divide-gray-100 overflow-y-auto">
              {editingProduct.variants.map((variant) => {
                const stock = stockByVariant.get(variant.id) ?? variant.stock;
                const isSaving = savingVariantId === variant.id;
                return (
                  <div key={variant.id} className="flex items-center justify-between gap-4 py-3">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-gray-800">Talla {variant.size} · {variant.color}</p>
                      <p className="mt-0.5 text-xs text-gray-400">{variant.sku}</p>
                    </div>
                    <div className="flex shrink-0 items-center gap-3">
                      <button type="button" aria-label={`Quitar una unidad de talla ${variant.size}, ${variant.color}`} disabled={isSaving || stock === 0} onClick={() => void adjustStock(variant.id, -1)} className="grid h-8 w-8 place-items-center rounded-full border border-gray-200 text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"><Minus className="h-4 w-4" /></button>
                      <span className="w-8 text-center text-sm font-semibold tabular-nums" aria-live="polite">{isSaving ? '…' : stock}</span>
                      <button type="button" aria-label={`Añadir una unidad a talla ${variant.size}, ${variant.color}`} disabled={isSaving} onClick={() => void adjustStock(variant.id, 1)} className="grid h-8 w-8 place-items-center rounded-full border border-gray-200 text-gray-700 hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"><Plus className="h-4 w-4" /></button>
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="mt-5 flex justify-end border-t border-gray-100 pt-4">
              <button type="button" onClick={() => setEditingProductId(null)} className="border border-gray-300 px-5 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cerrar</button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
