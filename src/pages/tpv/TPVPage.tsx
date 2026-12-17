import { useEffect, useState } from 'react';
import { ShoppingBag, Grid, CheckCircle, AlertCircle } from 'lucide-react';
import { useCatalogStore } from '@/store/catalogStore';
import { useTPVStore } from '@/store/tpvStore';
import TPVHeader from '@/components/tpv/TPVHeader';
import ProductCatalog from '@/components/tpv/ProductCatalog';
import SalePanel from '@/components/tpv/SalePanel';
import SaleSummary from '@/components/tpv/SaleSummary';
import SaleActions from '@/components/tpv/SaleActions';
import PaymentModal from '@/components/tpv/PaymentModal';

interface ToastNotice {
  id: number;
  message: string;
  type: 'success' | 'error' | 'pending';
}

export default function TPVPage() {
  const products = useCatalogStore((s) => s.products);
  const startInventorySync = useTPVStore((s) => s.startInventorySync);
  const saleItems = useTPVStore((s) => s.saleItems);

  // Mobile view tab toggle: 'catalog' | 'sale'
  const [mobileTab, setMobileTab] = useState<'catalog' | 'sale'>('catalog');
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  useEffect(() => {
    const unsubscribe = startInventorySync();
    return () => {
      unsubscribe();
    };
  }, [startInventorySync]);

  const showToast = (
    message: string,
    type: 'success' | 'error' | 'pending' = 'success'
  ) => {
    const id = Date.now();
    setToast({ id, message, type });
    window.setTimeout(() => {
      setToast((curr) => (curr?.id === id ? null : curr));
    }, 2500);
  };

  const totalSaleUnits = saleItems.reduce((acc, item) => acc + item.quantity, 0);

  const handleCharge = () => {
    if (saleItems.length === 0) {
      showToast('No hay artículos en la venta', 'error');
      return;
    }
    setIsPaymentModalOpen(true);
  };

  const handleCancelSale = () => {
    showToast('Venta cancelada correctamente', 'success');
  };

  return (
    <div className="h-full flex flex-col bg-gray-100 overflow-hidden select-none">
      {/* Top Header */}
      <TPVHeader />

      {/* Floating Toast notification */}
      {toast && (
        <div className="fixed top-16 right-4 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
          <div
            className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold shadow-lg text-white ${
              toast.type === 'success'
                ? 'bg-emerald-600'
                : toast.type === 'pending'
                  ? 'bg-amber-600'
                  : 'bg-red-600'
            }`}
          >
            {toast.type === 'success' ? (
              <CheckCircle className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span>{toast.message}</span>
          </div>
        </div>
      )}

      {/* Mobile Tab Switcher */}
      <div className="lg:hidden flex border-b border-gray-200 bg-white shrink-0">
        <button
          type="button"
          onClick={() => setMobileTab('catalog')}
          className={`flex-1 py-2.5 text-xs font-bold flex items-center justify-center gap-2 border-b-2 transition-colors cursor-pointer ${
            mobileTab === 'catalog'
              ? 'border-black text-black bg-gray-50'
              : 'border-transparent text-gray-500 hover:text-gray-900'
          }`}
        >
          <Grid className="w-4 h-4" />
          <span>Catálogo</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileTab('sale')}
          className={`flex-1 py-2.5 text-xs font-bold flex items-center justify-center gap-2 border-b-2 transition-colors cursor-pointer ${
            mobileTab === 'sale'
              ? 'border-black text-black bg-gray-50'
              : 'border-transparent text-gray-500 hover:text-gray-900'
          }`}
        >
          <ShoppingBag className="w-4 h-4" />
          <span>Venta Actual</span>
          {totalSaleUnits > 0 && (
            <span className="bg-black text-white px-2 py-0.5 rounded-full text-[10px] font-extrabold tabular-nums">
              {totalSaleUnits}
            </span>
          )}
        </button>
      </div>

      {/* Main Split Layout: Left 60%, Right 40% */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT PANEL (Catalog): 60% on desktop */}
        <section
          className={`lg:w-[60%] lg:flex flex-col h-full border-r border-gray-200 min-h-0 ${
            mobileTab === 'catalog' ? 'flex w-full' : 'hidden'
          }`}
        >
          <ProductCatalog
            products={products}
            onFeedback={(msg, type) => showToast(msg, type)}
          />
        </section>

        {/* RIGHT PANEL (Current Sale): 40% on desktop */}
        <section
          className={`lg:w-[40%] lg:flex flex-col h-full bg-white min-h-0 ${
            mobileTab === 'sale' ? 'flex w-full' : 'hidden'
          }`}
        >
          <SalePanel onFeedback={(msg, type) => showToast(msg, type)} />
          <SaleSummary />
          <SaleActions
            onCharge={handleCharge}
            onCancelFeedback={handleCancelSale}
          />
        </section>
      </div>

      {/* Payment Modal */}
      <PaymentModal
        isOpen={isPaymentModalOpen}
        onClose={() => setIsPaymentModalOpen(false)}
        onSuccessSale={(syncStatus) => {
          showToast(
            syncStatus === 'saved'
              ? '¡Venta guardada y confirmada en Firebase!'
              : 'Venta guardada localmente; pendiente de sincronización.',
            syncStatus === 'saved' ? 'success' : 'pending'
          );
        }}
      />
    </div>
  );
}
