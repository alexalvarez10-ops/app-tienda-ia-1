import { useCallback } from 'react';
import { useCartStore } from '@/store/cartStore';
import type { Product, ProductVariant } from '@/types';
import { getEffectivePrice } from './useProducts';

/**
 * Cart operations wrapping Zustand cartStore + IndexedDB sync.
 */
export function useCart() {
  const items = useCartStore((s) => s.items);
  const isOpen = useCartStore((s) => s.isOpen);
  const itemCount = useCartStore((s) => s.itemCount);
  const subtotal = useCartStore((s) => s.subtotal);
  const tax = useCartStore((s) => s.tax);
  const total = useCartStore((s) => s.total);
  const addItem = useCartStore((s) => s.addItem);
  const removeItem = useCartStore((s) => s.removeItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const clearCart = useCartStore((s) => s.clearCart);
  const toggleCart = useCartStore((s) => s.toggleCart);
  const openCart = useCartStore((s) => s.openCart);
  const closeCart = useCartStore((s) => s.closeCart);
  const loadFromDB = useCartStore((s) => s.loadFromDB);

  const addProductToCart = useCallback(
    (product: Product, variant: ProductVariant, quantity = 1) => {
      addItem({
        productId: product.id,
        variantId: variant.id,
        name: product.name,
        image: product.images[0] ?? '',
        price: getEffectivePrice(product),
        size: variant.size,
        color: variant.color,
        quantity,
      });
    },
    [addItem]
  );

  return {
    items,
    isOpen,
    itemCount,
    subtotal,
    tax,
    total,
    addItem,
    addProductToCart,
    removeItem,
    updateQuantity,
    clearCart,
    toggleCart,
    openCart,
    closeCart,
    loadFromDB,
  };
}
