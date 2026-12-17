import { useState, type FormEvent } from 'react';
import { Tag, X } from 'lucide-react';
import { useTPVStore } from '@/store/tpvStore';
import type { PaymentMethod } from '@/types';

const PAYMENT_OPTIONS: { id: PaymentMethod; label: string; icon: string }[] = [
  { id: 'cash', label: 'Efectivo', icon: '💵' },
  { id: 'card', label: 'Tarjeta', icon: '💳' },
  { id: 'bizum', label: 'Bizum', icon: '📱' },
];

export default function SaleSummary() {
  const subtotal = useTPVStore((s) => s.subtotal);
  const iva = useTPVStore((s) => s.iva);
  const total = useTPVStore((s) => s.total);
  const discountAmount = useTPVStore((s) => s.discountAmount);
  const discountCode = useTPVStore((s) => s.discountCode);
  const discountLabel = useTPVStore((s) => s.discountLabel);
  const discountError = useTPVStore((s) => s.discountError);
  const paymentMethod = useTPVStore((s) => s.paymentMethod);

  const applyDiscountCode = useTPVStore((s) => s.applyDiscountCode);
  const clearDiscount = useTPVStore((s) => s.clearDiscount);
  const setPaymentMethod = useTPVStore((s) => s.setPaymentMethod);

  const [codeInput, setCodeInput] = useState('');
  const [isValidating, setIsValidating] = useState(false);

  const handleApplyCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    setIsValidating(true);
    try {
      if (await applyDiscountCode(codeInput)) setCodeInput('');
    } finally {
      setIsValidating(false);
    }
  };

  return (
    <div className="bg-gray-50 border-t border-gray-200 p-4 space-y-3 shrink-0">
      {/* Discount Code Input */}
      <div>
        {discountCode ? (
          <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-md px-2.5 py-1.5 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-emerald-800">
              <Tag className="w-3.5 h-3.5" />
              {discountCode} ({discountLabel})
            </span>
            <button
              type="button"
              onClick={clearDiscount}
              aria-label="Quitar descuento"
              className="text-emerald-700 hover:text-emerald-900 p-0.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <form onSubmit={handleApplyCode} className="flex gap-1.5">
            <div className="relative flex-1">
              <Tag className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="Código de promoción"
                className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white border border-gray-200 rounded-md focus:outline-none focus:border-black uppercase"
              />
            </div>
            <button
              type="submit"
              disabled={isValidating}
              className="px-3 py-1.5 text-xs font-semibold bg-gray-900 text-white rounded-md hover:bg-black transition-colors cursor-pointer"
            >
              {isValidating ? 'Validando…' : 'Aplicar'}
            </button>
          </form>
        )}
        {discountError && (
          <p className="text-[11px] text-red-600 mt-1">{discountError}</p>
        )}
      </div>

      {/* Payment Method Selector */}
      <div>
        <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wider mb-1.5">
          Método de pago
        </p>
        <div className="grid grid-cols-3 gap-1.5">
          {PAYMENT_OPTIONS.map((opt) => {
            const active = paymentMethod === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setPaymentMethod(opt.id)}
                className={`flex items-center justify-center gap-1.5 py-2 px-2 rounded-md text-xs font-semibold border transition-all cursor-pointer ${
                  active
                    ? 'bg-black text-white border-black shadow-xs'
                    : 'bg-white text-gray-700 border-gray-200 hover:border-gray-300'
                }`}
              >
                <span>{opt.icon}</span>
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Economic Breakdown */}
      <div className="space-y-1 pt-1 text-xs">
        <div className="flex justify-between text-gray-600">
          <span>Base imponible:</span>
          <span className="tabular-nums font-medium">€{subtotal.toFixed(2)}</span>
        </div>
        <div className="flex justify-between text-gray-600">
          <span>IVA (21%):</span>
          <span className="tabular-nums font-medium">€{iva.toFixed(2)}</span>
        </div>
        {discountAmount > 0 && (
          <div className="flex justify-between text-emerald-700 font-medium">
            <span>Descuento:</span>
            <span className="tabular-nums">−€{discountAmount.toFixed(2)}</span>
          </div>
        )}

        <div className="border-t-2 border-dashed border-gray-300 my-2" />

        <div className="flex justify-between items-baseline">
          <span className="text-sm font-bold text-gray-900 uppercase tracking-wide">
            TOTAL:
          </span>
          <span className="text-2xl font-extrabold text-black tabular-nums">
            €{total.toFixed(2)}
          </span>
        </div>
      </div>
    </div>
  );
}
