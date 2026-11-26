import { useState } from 'react';
import { Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useTPVStore } from '@/store/tpvStore';

interface SalePanelProps {
  onFeedback?: (message: string, type?: 'success' | 'error') => void;
}

export default function SalePanel({ onFeedback }: SalePanelProps) {
  const saleItems = useTPVStore((s) => s.saleItems);
  const updateQty = useTPVStore((s) => s.updateQty);
  const removeItem = useTPVStore((s) => s.removeItem);
  const clearSale = useTPVStore((s) => s.clearSale);

  const [confirmClear, setConfirmClear] = useState(false);

  const totalUnits = saleItems.reduce((sum, item) => sum + item.quantity, 0);

  const handleQtyChange = (itemId: string, nextQty: number) => {
    const res = updateQty(itemId, nextQty);
    if (!res.ok && res.error) {
      onFeedback?.(res.error, 'error');
    }
  };

  const handleConfirmClear = () => {
    clearSale();
    setConfirmClear(false);
    onFeedback?.('Venta vaciada', 'success');
  };

  return (
    <div className="flex flex-col flex-1 min-h-0 bg-white">
      {/* Header: VENTA ACTUAL + item count */}
      <div className="px-4 py-3 border-b border-gray-200 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-bold tracking-wider text-gray-900 uppercase">
            VENTA ACTUAL
          </h2>
          <span className="inline-flex items-center justify-center px-2 py-0.5 text-xs font-semibold rounded-full bg-black text-white tabular-nums">
            {totalUnits}
          </span>
        </div>

        {saleItems.length > 0 && (
          <div>
            {confirmClear ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleConfirmClear}
                  className="text-[11px] font-semibold px-2 py-1 rounded bg-red-600 text-white hover:bg-red-700 cursor-pointer"
                >
                  Confirmar
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClear(false)}
                  className="text-[11px] font-medium px-2 py-1 rounded bg-gray-100 text-gray-700 hover:bg-gray-200 cursor-pointer"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClear(true)}
                className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 hover:bg-red-50 px-2 py-1 rounded transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Vaciar venta</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Sale Items List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        {saleItems.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center py-10 px-4">
            <div className="w-12 h-12 rounded-full bg-gray-100 flex items-center justify-center mb-3 text-gray-400">
              <ShoppingBag className="w-6 h-6" />
            </div>
            <p className="text-sm font-medium text-gray-600">
              Añade productos para comenzar
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Selecciona talla y color en el catálogo de la izquierda
            </p>
          </div>
        ) : (
          saleItems.map((item) => {
            const lineTotal = item.price * item.quantity;
            return (
              <div
                key={item.id}
                className="bg-gray-50 border border-gray-200 rounded-lg p-2.5 flex items-center gap-2.5"
              >
                {/* Product Info */}
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-gray-900 truncate">
                    {item.name}
                  </p>
                  <div className="flex items-center gap-1.5 text-[11px] text-gray-500 mt-0.5">
                    <span className="font-medium text-gray-700">{item.size}</span>
                    <span>|</span>
                    <span className="truncate">{item.color}</span>
                    <span>·</span>
                    <span className="tabular-nums">€{item.price.toFixed(2)}/ud</span>
                  </div>
                </div>

                {/* Qty Controls */}
                <div className="flex items-center bg-white border border-gray-200 rounded-md shrink-0">
                  <button
                    type="button"
                    onClick={() => handleQtyChange(item.id, item.quantity - 1)}
                    aria-label="Disminuir cantidad"
                    className="w-7 h-7 flex items-center justify-center text-gray-600 hover:bg-gray-100 rounded-l-md cursor-pointer"
                  >
                    <Minus className="w-3 h-3" />
                  </button>
                  <span className="w-7 text-center text-xs font-bold text-gray-900 tabular-nums">
                    {item.quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleQtyChange(item.id, item.quantity + 1)}
                    aria-label="Aumentar cantidad"
                    className="w-7 h-7 flex items-center justify-center text-gray-600 hover:bg-gray-100 rounded-r-md cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                  </button>
                </div>

                {/* Line Total */}
                <div className="w-16 text-right shrink-0">
                  <span className="text-xs font-bold text-gray-900 tabular-nums">
                    €{lineTotal.toFixed(2)}
                  </span>
                </div>

                {/* Remove button */}
                <button
                  type="button"
                  onClick={() => removeItem(item.id)}
                  aria-label={`Eliminar ${item.name}`}
                  className="p-1 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors shrink-0 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
