import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Download,
  Lock,
  ShoppingBag,
} from 'lucide-react';
import { v4 as uuidv4 } from 'uuid';
import { useCartStore } from '@/store/cartStore';
import { useCatalogStore } from '@/store/catalogStore';
import { inventoryDB, ordersDB } from '@/lib/db/indexedDB';
import { trackEvent } from '@/lib/firebase/client';
import { COLLECTIONS, upsertDocument } from '@/lib/firebase/firestore';
import {
  InsufficientStockError,
  commitOnlineOrderTransaction,
  type StockCheckItem,
} from '@/lib/firebase/inventory';
import {
  broadcastInventoryUpdate,
  broadcastSalesUpdate,
} from '@/lib/sync/broadcastSync';
import type { InventoryItem } from '@/types';
import { showToast } from '@/components/ui/Toast';
import type { CartItem as CartItemType, Order, PaymentMethod } from '@/types';
import { CartItem } from '@/components/store/CartItem';
import {
  OrderSummary,
  FREE_SHIPPING_THRESHOLD,
  SHIPPING_COST,
  type DiscountResult,
} from '@/components/store/OrderSummary';
import { CheckoutSteps } from '@/components/store/CheckoutSteps';
import { generateTicketPDF, downloadTicketBlob } from '@/lib/pdf/generateTicket';

const BUYER_STORAGE_KEY = 'fashion-store-buyer-data';
const DISCOUNT_STORAGE_KEY = 'fashion-store-discount';

type DemoPaymentOption = 'card' | 'bizum' | 'transfer';

interface BuyerForm {
  nombre: string;
  apellidos: string;
  email: string;
  telefono: string;
  direccion: string;
  cp: string;
  ciudad: string;
  provincia: string;
  saveData: boolean;
}

type FormErrors = Partial<Record<keyof BuyerForm, string>>;

interface ConfirmedOrderSnapshot {
  orderNumber: string;
  createdAt: Date;
  items: CartItemType[];
  subtotal: number;
  discountCode?: string;
  discountAmount: number;
  shippingCost: number;
  total: number;
  buyer: BuyerForm;
  paymentMethod: DemoPaymentOption;
  paymentLabel: string;
}

const INITIAL_BUYER: BuyerForm = {
  nombre: '',
  apellidos: '',
  email: '',
  telefono: '',
  direccion: '',
  cp: '',
  ciudad: '',
  provincia: '',
  saveData: true,
};

const PAYMENT_LABELS: Record<DemoPaymentOption, string> = {
  card: 'Tarjeta bancaria (DEMO)',
  bizum: 'Bizum (DEMO)',
  transfer: 'Transferencia bancaria (DEMO)',
};

function mapToStorePaymentMethod(option: DemoPaymentOption): PaymentMethod {
  if (option === 'bizum') return 'bizum';
  return 'card';
}

function generateOrderNumber(): string {
  const year = new Date().getFullYear();
  const rand = Math.floor(100000 + Math.random() * 900000);
  return `FS-${year}-${rand}`;
}

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { items, subtotal, clearCart } = useCartStore();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [discount] = useState<DiscountResult | null>(() => {
    try {
      const saved = sessionStorage.getItem(DISCOUNT_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as DiscountResult) : null;
    } catch {
      return null;
    }
  });

  const [buyer, setBuyer] = useState<BuyerForm>(() => {
    try {
      const saved = localStorage.getItem(BUYER_STORAGE_KEY);
      return saved ? { ...INITIAL_BUYER, ...(JSON.parse(saved) as Partial<BuyerForm>) } : INITIAL_BUYER;
    } catch {
      return INITIAL_BUYER;
    }
  });
  const [errors, setErrors] = useState<FormErrors>({});

  const [paymentOption, setPaymentOption] = useState<DemoPaymentOption>('card');
  const [cardNumber, setCardNumber] = useState('4532 •••• •••• 0000');
  const [cardExpiry, setCardExpiry] = useState('12/28');
  const [cardCvv, setCardCvv] = useState('000');
  const [cardHolder, setCardHolder] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);

  const [confirmedOrder, setConfirmedOrder] = useState<ConfirmedOrderSnapshot | null>(null);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [step]);

  const discountPercentage = discount?.percentage ?? 0;
  const discountAmount = parseFloat(((subtotal * discountPercentage) / 100).toFixed(2));
  const discountedSubtotal = Math.max(0, parseFloat((subtotal - discountAmount).toFixed(2)));
  const shippingCost = subtotal >= FREE_SHIPPING_THRESHOLD || subtotal === 0 ? 0 : SHIPPING_COST;
  const finalTotal = parseFloat((discountedSubtotal + shippingCost).toFixed(2));

  // Empty cart guard (unless already on confirmation step)
  if (items.length === 0 && step !== 4) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 text-center">
        <div className="max-w-md mx-auto">
          <div className="w-16 h-16 mx-auto mb-5 bg-gray-100 flex items-center justify-center">
            <ShoppingBag className="w-8 h-8 text-gray-400" strokeWidth={1.5} />
          </div>
          <h1 className="text-xl font-bold text-gray-900">No hay productos en tu pedido</h1>
          <p className="mt-2 text-sm text-gray-500">
            Añade artículos a tu carrito antes de proceder al pago.
          </p>
          <Link to="/tienda" className="mt-6 inline-block btn-primary">
            Volver a la tienda
          </Link>
        </div>
      </div>
    );
  }

  const handleBuyerChange = (field: keyof BuyerForm, value: string | boolean) => {
    setBuyer((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
  };

  const validateBuyerForm = (): boolean => {
    const newErrors: FormErrors = {};
    if (!buyer.nombre.trim()) newErrors.nombre = 'El nombre es obligatorio';
    if (!buyer.apellidos.trim()) newErrors.apellidos = 'Los apellidos son obligatorios';
    if (!buyer.email.trim()) {
      newErrors.email = 'El email es obligatorio';
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(buyer.email.trim())) {
      newErrors.email = 'Introduce un email válido';
    }
    if (!buyer.telefono.trim()) newErrors.telefono = 'El teléfono es obligatorio';
    if (!buyer.direccion.trim()) newErrors.direccion = 'La dirección es obligatoria';
    if (!buyer.cp.trim()) {
      newErrors.cp = 'El código postal es obligatorio';
    } else if (!/^\d{5}$/.test(buyer.cp.trim())) {
      newErrors.cp = 'El CP debe tener 5 dígitos';
    }
    if (!buyer.ciudad.trim()) newErrors.ciudad = 'La ciudad es obligatoria';
    if (!buyer.provincia.trim()) newErrors.provincia = 'La provincia es obligatoria';

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleStep2Submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateBuyerForm()) return;

    try {
      if (buyer.saveData) {
        localStorage.setItem(BUYER_STORAGE_KEY, JSON.stringify(buyer));
      } else {
        localStorage.removeItem(BUYER_STORAGE_KEY);
      }
    } catch {
      // ignore storage errors
    }

    setStep(3);
  };

  const handleConfirmPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsProcessing(true);

    // Brief simulated processing delay
    await new Promise((resolve) => setTimeout(resolve, 600));

    const orderNumber = generateOrderNumber();
    const now = new Date();
    const isoNow = now.toISOString();
    const taxAmount = parseFloat((finalTotal - finalTotal / 1.21).toFixed(2));

    const snapshot: ConfirmedOrderSnapshot = {
      orderNumber,
      createdAt: now,
      items: [...items],
      subtotal,
      discountCode: discount?.code,
      discountAmount,
      shippingCost,
      total: finalTotal,
      buyer: { ...buyer },
      paymentMethod: paymentOption,
      paymentLabel: PAYMENT_LABELS[paymentOption],
    };

    const newOrder: Order = {
      id: uuidv4(),
      items: items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId,
        name: i.name,
        image: i.image,
        price: i.price,
        size: i.size,
        color: i.color,
        quantity: i.quantity,
      })),
      subtotal,
      tax: taxAmount,
      total: finalTotal,
      status: 'confirmed',
      paymentMethod: mapToStorePaymentMethod(paymentOption),
      shippingAddress: {
        fullName: `${buyer.nombre} ${buyer.apellidos}`.trim(),
        street: buyer.direccion,
        city: buyer.ciudad,
        postalCode: buyer.cp,
        country: `España (${buyer.provincia})`,
        phone: buyer.telefono,
      },
      createdAt: isoNow,
      updatedAt: isoNow,
      notes: `Pedido DEMO ${orderNumber} · Pago: ${PAYMENT_LABELS[paymentOption]}`,
    };

    const catalogProducts = useCatalogStore.getState().products;
    const catalogInventory = useCatalogStore.getState().inventoryMap;
    const stockCheckItems: StockCheckItem[] = items.map((cartItem) => {
      const product = catalogProducts.find((p) => p.id === cartItem.productId);
      const variant = product?.variants.find((v) => v.id === cartItem.variantId);
      const fallbackStock =
        catalogInventory[cartItem.variantId]?.stock ?? variant?.stock ?? cartItem.quantity;
      return {
        productId: cartItem.productId,
        variantId: cartItem.variantId,
        name: cartItem.name,
        size: cartItem.size,
        color: cartItem.color,
        sku: variant?.sku ?? cartItem.variantId,
        quantity: cartItem.quantity,
        fallbackStock,
      };
    });

    try {
      const updatedItems = await commitOnlineOrderTransaction(stockCheckItems, newOrder);
      for (const invItem of updatedItems) {
        await inventoryDB.put(invItem);
      }
      await ordersDB.put(newOrder);
      useCatalogStore.setState((state) => {
        const nextMap = { ...state.inventoryMap };
        for (const invItem of updatedItems) {
          nextMap[invItem.variantId] = invItem;
        }
        return { inventoryMap: nextMap };
      });
      broadcastInventoryUpdate(updatedItems);
      broadcastSalesUpdate();
      trackEvent('purchase', {
        transaction_id: newOrder.id,
        value: newOrder.total,
        currency: 'EUR',
        payment_type: paymentOption,
      });
    } catch (err) {
      if (err instanceof InsufficientStockError) {
        setIsProcessing(false);
        showToast.error(err.message);
        return;
      }
      console.warn('[CheckoutPage] Firestore order transaction fallback to local:', err);
      const localUpdated: InventoryItem[] = [];
      for (const item of stockCheckItems) {
        const existingInv = await inventoryDB.getByVariant(item.variantId);
        const baseStock = existingInv ? existingInv.stock : item.fallbackStock;
        const nextInv: InventoryItem = {
          productId: item.productId,
          variantId: item.variantId,
          sku: existingInv?.sku ?? item.sku,
          stock: Math.max(0, baseStock - item.quantity),
          minStock: existingInv?.minStock ?? 5,
          location: existingInv?.location ?? 'Tienda Principal',
          lastUpdated: isoNow,
        };
        await inventoryDB.put(nextInv);
        localUpdated.push(nextInv);
        void upsertDocument(COLLECTIONS.inventory, item.variantId, nextInv).catch(() => {});
      }
      useCatalogStore.setState((state) => {
        const nextMap = { ...state.inventoryMap };
        for (const invItem of localUpdated) {
          nextMap[invItem.variantId] = invItem;
        }
        return { inventoryMap: nextMap };
      });
      broadcastInventoryUpdate(localUpdated);
      broadcastSalesUpdate();
      try {
        await ordersDB.put(newOrder);
      } catch (idbErr) {
        console.error('[CheckoutPage] Failed to save order to IndexedDB:', idbErr);
      }
      void upsertDocument(COLLECTIONS.orders, newOrder.id, newOrder).catch(() => {});
    }

    try {
      sessionStorage.removeItem(DISCOUNT_STORAGE_KEY);
    } catch {
      // ignore
    }

    clearCart();
    setConfirmedOrder(snapshot);
    setIsProcessing(false);
    setStep(4);
  };

  const handleDownloadPDF = () => {
    if (!confirmedOrder) return;
    const blob = generateTicketPDF({
      documentNumber: confirmedOrder.orderNumber,
      date: confirmedOrder.createdAt,
      customerName: `${confirmedOrder.buyer.nombre} ${confirmedOrder.buyer.apellidos}`.trim(),
      customerEmail: confirmedOrder.buyer.email,
      shippingAddress: `${confirmedOrder.buyer.direccion}, ${confirmedOrder.buyer.cp} ${confirmedOrder.buyer.ciudad} (${confirmedOrder.buyer.provincia})`,
      items: confirmedOrder.items.map((item) => ({
        name: item.name,
        size: item.size,
        color: item.color,
        quantity: item.quantity,
        unitPrice: item.price,
        total: item.price * item.quantity,
      })),
      subtotal: confirmedOrder.subtotal,
      discountAmount: confirmedOrder.discountAmount,
      discountCode: confirmedOrder.discountCode,
      shippingCost: confirmedOrder.shippingCost,
      total: confirmedOrder.total,
      paymentMethodLabel: confirmedOrder.paymentLabel,
    });
    downloadTicketBlob(blob, `comprobante-${confirmedOrder.orderNumber}.pdf`);
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
      {/* Title & Stepper */}
      <div className="mb-8">
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900 uppercase text-center mb-4">
          Finalizar Compra
        </h1>
        <CheckoutSteps currentStep={step} />
      </div>

      {/* ============================================================
          STEP 1: Resumen del pedido
         ============================================================ */}
      {step === 1 && (
        <div className="space-y-6">
          <div className="bg-amber-50 border border-amber-300 text-amber-900 px-4 py-3.5 flex items-center gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
            <p className="text-xs sm:text-sm font-semibold tracking-wide">
              MODO DEMOSTRACIÓN - Los pagos son simulados
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-7 bg-white border border-gray-200 p-6">
              <div className="flex items-center justify-between pb-4 border-b border-gray-200">
                <h2 className="text-base font-bold uppercase tracking-wider text-gray-900">
                  Artículos del pedido ({items.reduce((acc, i) => acc + i.quantity, 0)})
                </h2>
                <Link
                  to="/tienda/cart"
                  className="text-xs font-medium underline underline-offset-4 text-gray-600 hover:text-black"
                >
                  Editar carrito
                </Link>
              </div>
              <div className="divide-y divide-gray-200">
                {items.map((item) => (
                  <CartItem key={item.id} item={item} readOnly />
                ))}
              </div>
            </div>

            <div className="lg:col-span-5">
              <OrderSummary
                subtotal={subtotal}
                discountCode={discount?.code}
                discountPercentage={discountPercentage}
                showDiscountInput={false}
                ctaLabel="Continuar a datos de envío"
                onCtaClick={() => setStep(2)}
                showContinueShopping={false}
              />
            </div>
          </div>
        </div>
      )}

      {/* ============================================================
          STEP 2: Datos del comprador
         ============================================================ */}
      {step === 2 && (
        <form onSubmit={handleStep2Submit} noValidate className="max-w-3xl mx-auto">
          <div className="bg-white border border-gray-200 p-6 sm:p-8">
            <h2 className="text-lg font-bold uppercase tracking-wider text-gray-900 pb-4 border-b border-gray-200 mb-6">
              Datos del comprador y envío
            </h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-gray-700 mb-1.5">
                  Nombre *
                </label>
                <input
                  type="text"
                  value={buyer.nombre}
                  onChange={(e) => handleBuyerChange('nombre', e.target.value)}
                  className={`input-field ${errors.nombre ? 'border-red-500' : ''}`}
                  placeholder="Ej: Laura"
                />
                {errors.nombre && <p className="mt-1 text-xs text-red-600">{errors.nombre}</p>}
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-gray-700 mb-1.5">
                  Apellidos *
                </label>
                <input
                  type="text"
                  value={buyer.apellidos}
                  onChange={(e) => handleBuyerChange('apellidos', e.target.value)}
                  className={`input-field ${errors.apellidos ? 'border-red-500' : ''}`}
                  placeholder="Ej: García López"
                />
                {errors.apellidos && (
                  <p className="mt-1 text-xs text-red-600">{errors.apellidos}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-gray-700 mb-1.5">
                  Email *
                </label>
                <input
                  type="email"
                  value={buyer.email}
                  onChange={(e) => handleBuyerChange('email', e.target.value)}
                  className={`input-field ${errors.email ? 'border-red-500' : ''}`}
                  placeholder="laura@ejemplo.com"
                />
                {errors.email && <p className="mt-1 text-xs text-red-600">{errors.email}</p>}
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-gray-700 mb-1.5">
                  Teléfono *
                </label>
                <input
                  type="tel"
                  value={buyer.telefono}
                  onChange={(e) => handleBuyerChange('telefono', e.target.value)}
                  className={`input-field ${errors.telefono ? 'border-red-500' : ''}`}
                  placeholder="600 000 000"
                />
                {errors.telefono && (
                  <p className="mt-1 text-xs text-red-600">{errors.telefono}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium uppercase tracking-wider text-gray-700 mb-1.5">
                  Dirección *
                </label>
                <input
                  type="text"
                  value={buyer.direccion}
                  onChange={(e) => handleBuyerChange('direccion', e.target.value)}
                  className={`input-field ${errors.direccion ? 'border-red-500' : ''}`}
                  placeholder="Calle, número, piso, puerta"
                />
                {errors.direccion && (
                  <p className="mt-1 text-xs text-red-600">{errors.direccion}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-gray-700 mb-1.5">
                  Código Postal *
                </label>
                <input
                  type="text"
                  maxLength={5}
                  value={buyer.cp}
                  onChange={(e) => handleBuyerChange('cp', e.target.value)}
                  className={`input-field ${errors.cp ? 'border-red-500' : ''}`}
                  placeholder="28013"
                />
                {errors.cp && <p className="mt-1 text-xs text-red-600">{errors.cp}</p>}
              </div>

              <div>
                <label className="block text-xs font-medium uppercase tracking-wider text-gray-700 mb-1.5">
                  Ciudad *
                </label>
                <input
                  type="text"
                  value={buyer.ciudad}
                  onChange={(e) => handleBuyerChange('ciudad', e.target.value)}
                  className={`input-field ${errors.ciudad ? 'border-red-500' : ''}`}
                  placeholder="Madrid"
                />
                {errors.ciudad && <p className="mt-1 text-xs text-red-600">{errors.ciudad}</p>}
              </div>

              <div className="sm:col-span-2">
                <label className="block text-xs font-medium uppercase tracking-wider text-gray-700 mb-1.5">
                  Provincia *
                </label>
                <input
                  type="text"
                  value={buyer.provincia}
                  onChange={(e) => handleBuyerChange('provincia', e.target.value)}
                  className={`input-field ${errors.provincia ? 'border-red-500' : ''}`}
                  placeholder="Madrid"
                />
                {errors.provincia && (
                  <p className="mt-1 text-xs text-red-600">{errors.provincia}</p>
                )}
              </div>
            </div>

            <label className="mt-6 flex items-center gap-2.5 text-sm text-gray-700 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={buyer.saveData}
                onChange={(e) => handleBuyerChange('saveData', e.target.checked)}
                className="w-4 h-4 accent-black"
              />
              <span>Guardar datos para futuras compras en este navegador</span>
            </label>

            <div className="mt-8 pt-6 border-t border-gray-200 flex flex-col-reverse sm:flex-row justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="btn-secondary inline-flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Volver</span>
              </button>
              <button
                type="submit"
                className="btn-primary inline-flex items-center justify-center gap-2"
              >
                <span>Continuar al pago</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ============================================================
          STEP 3: Método de pago (DEMO)
         ============================================================ */}
      {step === 3 && (
        <form onSubmit={handleConfirmPayment} className="max-w-3xl mx-auto space-y-6">
          {/* Big warning banner */}
          <div className="bg-amber-100 border-2 border-amber-500 text-amber-950 p-4 sm:p-5 flex items-center gap-3.5">
            <AlertTriangle className="w-6 h-6 text-amber-700 shrink-0" />
            <div>
              <p className="text-sm sm:text-base font-extrabold uppercase tracking-wide">
                ⚠️ PAGO DE DEMOSTRACIÓN — Sin cargo real
              </p>
              <p className="text-xs sm:text-sm text-amber-900 mt-0.5">
                No se realizará ningún cobro. Puedes probar el flujo completo sin introducir
                datos bancarios reales.
              </p>
            </div>
          </div>

          <div className="bg-white border border-gray-200 p-6 sm:p-8">
            <div className="flex items-center justify-between pb-4 border-b border-gray-200 mb-6">
              <h2 className="text-lg font-bold uppercase tracking-wider text-gray-900">
                Método de pago (DEMO)
              </h2>
              <span className="text-lg font-extrabold text-gray-900">
                Total: {finalTotal.toFixed(2)} €
              </span>
            </div>

            {/* 3 Radio options */}
            <div className="space-y-3">
              {(
                [
                  { id: 'card', label: '💳 Tarjeta bancaria (DEMO)' },
                  { id: 'bizum', label: '💵 Bizum (DEMO)' },
                  { id: 'transfer', label: '🏦 Transferencia (DEMO)' },
                ] as const
              ).map((option) => (
                <label
                  key={option.id}
                  className={`flex items-center gap-3 p-4 border cursor-pointer transition-colors ${
                    paymentOption === option.id
                      ? 'border-black bg-gray-50'
                      : 'border-gray-200 hover:border-gray-400'
                  }`}
                >
                  <input
                    type="radio"
                    name="demo-payment"
                    value={option.id}
                    checked={paymentOption === option.id}
                    onChange={() => setPaymentOption(option.id)}
                    className="w-4 h-4 accent-black"
                  />
                  <span className="text-sm font-semibold text-gray-900">{option.label}</span>
                </label>
              ))}
            </div>

            {/* Fake card form (UI only) */}
            {paymentOption === 'card' && (
              <div className="mt-6 p-5 bg-gray-50 border border-gray-200 space-y-4">
                <div className="flex items-center justify-between text-xs text-gray-500">
                  <span className="inline-flex items-center gap-1.5 font-medium text-gray-700">
                    <CreditCard className="w-4 h-4" />
                    Formulario de tarjeta simulado (UI)
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Lock className="w-3.5 h-3.5" />
                    Demo segura
                  </span>
                </div>

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-gray-700 mb-1">
                    Número de tarjeta
                  </label>
                  <input
                    type="text"
                    value={cardNumber}
                    onChange={(e) => setCardNumber(e.target.value)}
                    className="input-field bg-white"
                    placeholder="0000 0000 0000 0000"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-gray-700 mb-1">
                      Caducidad
                    </label>
                    <input
                      type="text"
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      className="input-field bg-white"
                      placeholder="MM/AA"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium uppercase tracking-wider text-gray-700 mb-1">
                      CVV
                    </label>
                    <input
                      type="text"
                      value={cardCvv}
                      onChange={(e) => setCardCvv(e.target.value)}
                      className="input-field bg-white"
                      placeholder="000"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium uppercase tracking-wider text-gray-700 mb-1">
                    Titular de la tarjeta
                  </label>
                  <input
                    type="text"
                    value={cardHolder || `${buyer.nombre} ${buyer.apellidos}`.trim()}
                    onChange={(e) => setCardHolder(e.target.value)}
                    className="input-field bg-white"
                    placeholder="Nombre completo"
                  />
                </div>
              </div>
            )}

            {paymentOption === 'bizum' && (
              <div className="mt-6 p-5 bg-gray-50 border border-gray-200 text-sm text-gray-700">
                Se simulará una solicitud de Bizum al número{' '}
                <strong>{buyer.telefono || '600 000 000'}</strong>. No se realizará ningún cargo.
              </div>
            )}

            {paymentOption === 'transfer' && (
              <div className="mt-6 p-5 bg-gray-50 border border-gray-200 text-sm text-gray-700 space-y-1">
                <p className="font-medium text-gray-900">Cuenta bancaria de demostración:</p>
                <p className="font-mono text-xs text-gray-600">
                  ES00 0000 0000 0000 0000 0000 (Fashion Store Demo, S.L.)
                </p>
                <p className="text-xs text-gray-500">
                  El pedido quedará confirmado inmediatamente al pulsar el botón.
                </p>
              </div>
            )}

            <div className="mt-8 pt-6 border-t border-gray-200 flex flex-col-reverse sm:flex-row justify-between gap-3">
              <button
                type="button"
                onClick={() => setStep(2)}
                disabled={isProcessing}
                className="btn-secondary inline-flex items-center justify-center gap-2"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Volver</span>
              </button>
              <button
                type="submit"
                disabled={isProcessing}
                className="btn-primary inline-flex items-center justify-center gap-2"
              >
                {isProcessing ? (
                  <>
                    <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Procesando demo...</span>
                  </>
                ) : (
                  <span>Confirmar pedido ({finalTotal.toFixed(2)} €)</span>
                )}
              </button>
            </div>
          </div>
        </form>
      )}

      {/* ============================================================
          STEP 4: Confirmación
         ============================================================ */}
      {step === 4 && confirmedOrder && (
        <div className="max-w-2xl mx-auto">
          <div className="bg-white border border-gray-200 p-6 sm:p-10 text-center">
            {/* Success animation */}
            <div className="w-20 h-20 mx-auto mb-5 bg-emerald-50 border border-emerald-200 rounded-full flex items-center justify-center animate-bounce">
              <CheckCircle2 className="w-11 h-11 text-emerald-600" />
            </div>

            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-gray-900">
              ¡Pedido confirmado!
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              Gracias por tu compra de demostración,{' '}
              <strong className="text-gray-900">{confirmedOrder.buyer.nombre}</strong>.
            </p>

            <div className="mt-5 inline-block bg-beige px-5 py-2.5 border border-gray-200">
              <span className="text-xs uppercase tracking-wider text-gray-500 block">
                Número de pedido
              </span>
              <span className="text-lg font-mono font-bold text-gray-900">
                {confirmedOrder.orderNumber}
              </span>
            </div>

            {/* Order summary */}
            <div className="mt-8 text-left border-t border-b border-gray-200 py-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500">
                Resumen de tu compra
              </h3>
              <ul className="divide-y divide-gray-100 text-sm">
                {confirmedOrder.items.map((item) => (
                  <li key={item.id} className="py-2 flex justify-between gap-4">
                    <span className="text-gray-800">
                      {item.quantity} × {item.name}{' '}
                      <span className="text-xs text-gray-500">
                        ({item.size}, {item.color})
                      </span>
                    </span>
                    <span className="font-medium text-gray-900 shrink-0">
                      {(item.price * item.quantity).toFixed(2)} €
                    </span>
                  </li>
                ))}
              </ul>

              <div className="pt-3 border-t border-gray-100 space-y-1 text-xs text-gray-600">
                <div className="flex justify-between">
                  <span>Método de pago</span>
                  <span className="font-medium text-gray-900">
                    {confirmedOrder.paymentLabel}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Envío</span>
                  <span className="font-medium text-gray-900">
                    {confirmedOrder.shippingCost === 0
                      ? 'GRATIS'
                      : `${confirmedOrder.shippingCost.toFixed(2)} €`}
                  </span>
                </div>
                {confirmedOrder.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-700">
                    <span>Descuento ({confirmedOrder.discountCode})</span>
                    <span>−{confirmedOrder.discountAmount.toFixed(2)} €</span>
                  </div>
                )}
                <div className="flex justify-between text-base font-bold text-gray-900 pt-2">
                  <span>TOTAL</span>
                  <span>{confirmedOrder.total.toFixed(2)} €</span>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={handleDownloadPDF}
                className="btn-primary inline-flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Descargar comprobante PDF</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/tienda')}
                className="btn-secondary inline-flex items-center justify-center gap-2"
              >
                <span>Volver a la tienda</span>
              </button>
            </div>

            <p className="mt-6 text-xs font-bold uppercase tracking-wider text-red-600">
              DOCUMENTO DE DEMOSTRACIÓN — SIN VALIDEZ FISCAL
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
