import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Tag, Truck, Check, X } from 'lucide-react';
import { fetchActivePromotion } from '@/lib/firebase/firestore';

export const FREE_SHIPPING_THRESHOLD = 50;
export const SHIPPING_COST = 4.99;

export interface DiscountResult {
  code: string;
  percentage: number;
}

interface OrderSummaryProps {
  subtotal: number;
  discountCode?: string;
  discountPercentage?: number;
  onApplyDiscount?: (discount: DiscountResult | null) => void;
  showDiscountInput?: boolean;
  ctaLabel?: string;
  onCtaClick?: () => void;
  ctaDisabled?: boolean;
  showContinueShopping?: boolean;
}

export function OrderSummary({
  subtotal,
  discountCode = '',
  discountPercentage = 0,
  onApplyDiscount,
  showDiscountInput = true,
  ctaLabel = 'Proceder al pago',
  onCtaClick,
  ctaDisabled = false,
  showContinueShopping = true,
}: OrderSummaryProps) {
  const [codeInput, setCodeInput] = useState(discountCode);
  const [codeError, setCodeError] = useState('');
  const [isValidating, setIsValidating] = useState(false);

  const discountAmount = parseFloat(((subtotal * discountPercentage) / 100).toFixed(2));
  const discountedSubtotal = Math.max(0, parseFloat((subtotal - discountAmount).toFixed(2)));
  const isFreeShipping = subtotal >= FREE_SHIPPING_THRESHOLD || subtotal === 0;
  const shipping = isFreeShipping ? 0 : SHIPPING_COST;
  const total = parseFloat((discountedSubtotal + shipping).toFixed(2));
  const includedIva = parseFloat((total - total / 1.21).toFixed(2));

  const handleApplyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = codeInput.trim().toUpperCase();
    if (!normalized) {
      setCodeError('Introduce un código de descuento');
      return;
    }
    setIsValidating(true);
    try {
      const promotion = await fetchActivePromotion(normalized, subtotal);
      const discountValue =
        promotion.type === 'percentage'
          ? (subtotal * Math.min(promotion.amount, 100)) / 100
          : Math.min(subtotal, promotion.amount);
      const pct = subtotal > 0 ? (discountValue / subtotal) * 100 : 0;
      setCodeError('');
      onApplyDiscount?.({ code: normalized, percentage: pct });
    } catch (error) {
      setCodeError(
        error instanceof Error ? error.message : 'No se pudo validar la promoción.'
      );
    } finally {
      setIsValidating(false);
    }
  };

  const handleRemoveDiscount = () => {
    setCodeInput('');
    setCodeError('');
    onApplyDiscount?.(null);
  };

  return (
    <div className="bg-gray-50 border border-gray-200 p-6">
      <h2 className="text-base font-bold uppercase tracking-wider text-gray-900 mb-5">
        Resumen del pedido
      </h2>

      {/* Free shipping progress */}
      {subtotal > 0 && subtotal < FREE_SHIPPING_THRESHOLD && (
        <div className="mb-5 p-3 bg-beige border border-gray-200 text-xs text-gray-800 flex items-start gap-2.5">
          <Truck className="w-4 h-4 shrink-0 mt-0.5 text-black" />
          <div>
            Te faltan{' '}
            <strong>{(FREE_SHIPPING_THRESHOLD - subtotal).toFixed(2)} €</strong> para
            conseguir <strong>envío gratis</strong>.
          </div>
        </div>
      )}

      {/* Breakdown lines */}
      <div className="space-y-3 text-sm">
        <div className="flex justify-between text-gray-700">
          <span>Subtotal</span>
          <span className="font-medium text-gray-900">{subtotal.toFixed(2)} €</span>
        </div>

        {discountPercentage > 0 && (
          <div className="flex justify-between text-emerald-700">
            <span className="flex items-center gap-1.5">
              Descuento ({discountCode} −{discountPercentage}%)
              {onApplyDiscount && (
                <button
                  type="button"
                  onClick={handleRemoveDiscount}
                  aria-label="Quitar descuento"
                  className="text-gray-400 hover:text-red-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </span>
            <span className="font-medium">−{discountAmount.toFixed(2)} €</span>
          </div>
        )}

        <div className="flex justify-between text-gray-700">
          <span>Envío</span>
          {isFreeShipping ? (
            <span className="font-semibold text-emerald-700">GRATIS</span>
          ) : (
            <span className="font-medium text-gray-900">{shipping.toFixed(2)} €</span>
          )}
        </div>
        <p className="text-[11px] text-gray-500 -mt-1.5">
          GRATIS en pedidos +50€ (estándar 4,99 €)
        </p>

        <div className="flex justify-between text-gray-600 pt-1">
          <span>IVA (21%)</span>
          <span className="text-xs text-gray-500">
            Incluido en el precio ({includedIva.toFixed(2)} €)
          </span>
        </div>
      </div>

      {/* Discount code input */}
      {showDiscountInput && onApplyDiscount && (
        <form onSubmit={handleApplyCode} className="mt-5 pt-5 border-t border-gray-200">
          <label
            htmlFor="discount-code"
            className="block text-xs font-medium uppercase tracking-wider text-gray-700 mb-2"
          >
            Código de descuento
          </label>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Tag className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="discount-code"
                type="text"
                value={codeInput}
                onChange={(e) => {
                  setCodeInput(e.target.value);
                  if (codeError) setCodeError('');
                }}
                placeholder="Ej: FASHION10"
                className="w-full border border-gray-300 bg-white pl-8 pr-3 py-2 text-xs uppercase focus:outline-none focus:border-black"
              />
            </div>
            <button
              type="submit"
              disabled={isValidating}
              className="px-4 py-2 border border-black bg-white text-black text-xs font-medium uppercase tracking-wider hover:bg-black hover:text-white transition-colors"
            >
              {isValidating ? 'Validando…' : 'Aplicar'}
            </button>
          </div>
          {codeError && <p className="mt-1.5 text-xs text-red-600">{codeError}</p>}
          {discountPercentage > 0 && !codeError && (
            <p className="mt-1.5 text-xs text-emerald-700 flex items-center gap-1">
              <Check className="w-3.5 h-3.5" />
              Código {discountCode} aplicado ({discountPercentage}% dto.)
            </p>
          )}
        </form>
      )}

      {/* Total */}
      <div className="mt-5 pt-5 border-t border-gray-300 flex items-baseline justify-between">
        <span className="text-base font-bold uppercase tracking-wide text-gray-900">
          TOTAL
        </span>
        <span className="text-2xl font-extrabold text-gray-900">
          {total.toFixed(2)} €
        </span>
      </div>

      {/* Primary CTA */}
      {onCtaClick && (
        <button
          type="button"
          onClick={onCtaClick}
          disabled={ctaDisabled}
          className="mt-6 w-full btn-primary py-3.5 text-center"
        >
          {ctaLabel}
        </button>
      )}

      {showContinueShopping && (
        <Link
          to="/tienda"
          className="mt-3 block w-full text-center text-xs font-medium uppercase tracking-wider text-gray-600 hover:text-black underline underline-offset-4 py-2 transition-colors"
        >
          Seguir comprando
        </Link>
      )}
    </div>
  );
}

export default OrderSummary;
