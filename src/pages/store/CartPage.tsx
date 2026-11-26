import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShoppingBag, ArrowRight, Trash2 } from 'lucide-react';
import { useCartStore } from '@/store/cartStore';
import { CartItem } from '@/components/store/CartItem';
import { OrderSummary, type DiscountResult } from '@/components/store/OrderSummary';

const DISCOUNT_STORAGE_KEY = 'fashion-store-discount';

export default function CartPage() {
  const navigate = useNavigate();
  const { items, subtotal, itemCount, updateQuantity, removeItem, clearCart } =
    useCartStore();

  const [discount, setDiscount] = useState<DiscountResult | null>(() => {
    try {
      const saved = sessionStorage.getItem(DISCOUNT_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as DiscountResult) : null;
    } catch {
      return null;
    }
  });

  useEffect(() => {
    try {
      if (discount) {
        sessionStorage.setItem(DISCOUNT_STORAGE_KEY, JSON.stringify(discount));
      } else {
        sessionStorage.removeItem(DISCOUNT_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }
  }, [discount]);

  if (items.length === 0) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
        <div className="max-w-md mx-auto text-center">
          <div className="w-20 h-20 mx-auto mb-6 bg-gray-100 flex items-center justify-center">
            <ShoppingBag className="w-9 h-9 text-gray-400" strokeWidth={1.5} />
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">
            Tu carrito está vacío
          </h1>
          <p className="mt-3 text-sm text-gray-500">
            Parece que aún no has añadido ninguna prenda a tu bolsa. Explora nuestra nueva
            colección y encuentra tus favoritos.
          </p>
          <Link
            to="/tienda"
            className="mt-8 inline-flex items-center gap-2 btn-primary"
          >
            <span>Seguir comprando</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      {/* Page header */}
      <div className="flex flex-wrap items-baseline justify-between gap-4 pb-6 border-b border-gray-200">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 uppercase">
            Tu Carrito
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            {itemCount} {itemCount === 1 ? 'artículo' : 'artículos'} en tu bolsa
          </p>
        </div>
        <button
          type="button"
          onClick={clearCart}
          className="inline-flex items-center gap-1.5 text-xs uppercase tracking-wider text-gray-500 hover:text-red-600 transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Vaciar carrito</span>
        </button>
      </div>

      {/* Main grid: stacked on mobile, 2 columns on desktop */}
      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Product list */}
        <div className="lg:col-span-7 xl:col-span-8">
          <div className="divide-y divide-gray-200 border-b border-gray-200">
            {items.map((item) => (
              <CartItem
                key={item.id}
                item={item}
                onUpdateQuantity={updateQuantity}
                onRemove={removeItem}
              />
            ))}
          </div>
        </div>

        {/* Order summary sidebar */}
        <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-24">
          <OrderSummary
            subtotal={subtotal}
            discountCode={discount?.code}
            discountPercentage={discount?.percentage ?? 0}
            onApplyDiscount={setDiscount}
            showDiscountInput={true}
            ctaLabel="Proceder al pago"
            onCtaClick={() => navigate('/tienda/checkout')}
            showContinueShopping={true}
          />
        </div>
      </div>
    </div>
  );
}
