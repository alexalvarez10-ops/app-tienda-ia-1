import { useState } from 'react';
import { CreditCard, XCircle } from 'lucide-react';
import { useTPVStore } from '@/store/tpvStore';

interface SaleActionsProps {
  onCharge: () => void;
  onCancelFeedback?: () => void;
}

export default function SaleActions({ onCharge, onCancelFeedback }: SaleActionsProps) {
  const saleItems = useTPVStore((s) => s.saleItems);
  const clearSale = useTPVStore((s) => s.clearSale);

  const [confirmCancel, setConfirmCancel] = useState(false);
  const isEmpty = saleItems.length === 0;

  const handleCancelClick = () => {
    if (isEmpty) return;
    if (!confirmCancel) {
      setConfirmCancel(true);
      return;
    }
    clearSale();
    setConfirmCancel(false);
    onCancelFeedback?.();
  };

  return (
    <div className="p-4 pt-0 bg-gray-50 space-y-2 shrink-0">
      {confirmCancel && !isEmpty && (
        <div className="flex items-center justify-between bg-red-50 border border-red-200 rounded-md px-3 py-2 text-xs">
          <span className="text-red-800 font-medium">
            ¿Cancelar toda la venta actual?
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleCancelClick}
              className="px-2.5 py-1 bg-red-600 text-white font-semibold rounded hover:bg-red-700 cursor-pointer"
            >
              Sí, cancelar
            </button>
            <button
              type="button"
              onClick={() => setConfirmCancel(false)}
              className="px-2.5 py-1 bg-white text-gray-700 border border-gray-200 font-medium rounded hover:bg-gray-100 cursor-pointer"
            >
              Volver
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-5 gap-2">
        <button
          type="button"
          onClick={handleCancelClick}
          disabled={isEmpty}
          className="col-span-2 inline-flex items-center justify-center gap-1.5 py-3 px-3 rounded-lg border border-red-300 bg-red-50/60 text-red-700 hover:bg-red-100/70 text-xs font-bold uppercase tracking-wide transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <XCircle className="w-4 h-4" />
          <span>CANCELAR VENTA</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setConfirmCancel(false);
            onCharge();
          }}
          disabled={isEmpty}
          className="col-span-3 inline-flex items-center justify-center gap-2 py-3.5 px-4 rounded-lg bg-black hover:bg-gray-800 text-white text-sm font-bold uppercase tracking-wider transition-all active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer shadow-sm"
        >
          <CreditCard className="w-4 h-4" />
          <span>COBRAR</span>
        </button>
      </div>
    </div>
  );
}
