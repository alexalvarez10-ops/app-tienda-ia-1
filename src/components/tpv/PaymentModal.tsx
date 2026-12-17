import { useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CreditCard,
  Download,
  Loader2,
  Smartphone,
  X,
} from 'lucide-react';
import { useTPVStore } from '@/store/tpvStore';
import { useAuthStore } from '@/store/authStore';
import { generateTPVTicket, type GeneratedTPVTicket } from '@/lib/pdf/generateTPVTicket';

interface PaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccessSale?: (syncStatus: 'saved' | 'queued') => void;
}

export default function PaymentModal({
  isOpen,
  onClose,
  onSuccessSale,
}: PaymentModalProps) {
  const total = useTPVStore((s) => s.total);
  const paymentMethod = useTPVStore((s) => s.paymentMethod);
  const setPaymentMethod = useTPVStore((s) => s.setPaymentMethod);
  const cashGiven = useTPVStore((s) => s.cashGiven);
  const setCashGiven = useTPVStore((s) => s.setCashGiven);
  const change = useTPVStore((s) => s.change);
  const completeSale = useTPVStore((s) => s.completeSale);
  const resetLastSale = useTPVStore((s) => s.resetLastSale);
  const user = useAuthStore((s) => s.user);

  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completedTicket, setCompletedTicket] = useState<GeneratedTPVTicket | null>(null);
  const [ticketId, setTicketId] = useState<string>('');
  const [syncQueued, setSyncQueued] = useState(false);

  if (!isOpen) return null;

  const staffId = user?.id ?? '';
  const staffName = user?.name ?? '';

  const isCash = paymentMethod === 'cash';
  const canConfirmCash = isCash ? cashGiven >= total : true;

  const handleConfirmPayment = async () => {
    setErrorMessage(null);
    setIsProcessing(true);

    try {
      if (!user || user.active !== true || !['admin', 'staff'].includes(user.role)) {
        throw new Error('Inicia sesión con una cuenta de personal activa para vender.');
      }

      const { sale, ticket, syncStatus } = await completeSale(staffId, staffName);
      const generated = generateTPVTicket(ticket, sale);

      setCompletedTicket(generated);
      setTicketId(ticket.id);
      setSyncQueued(syncStatus === 'queued');
      setIsProcessing(false);
      onSuccessSale?.(syncStatus);
    } catch (err: unknown) {
      setIsProcessing(false);
      const msg = err instanceof Error ? err.message : 'Error al procesar la venta';
      setErrorMessage(msg);
    }
  };

  const handleClose = () => {
    if (isProcessing) return;
    if (completedTicket) {
      resetLastSale();
      setCompletedTicket(null);
      setTicketId('');
      setSyncQueued(false);
    }
    setErrorMessage(null);
    onClose();
  };

  const quickCashOptions = [
    Math.ceil(total),
    Math.ceil(total / 5) * 5,
    Math.ceil(total / 10) * 10,
    50,
  ].filter((v, idx, arr) => v >= total && arr.indexOf(v) === idx).slice(0, 4);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white rounded-xl shadow-2xl max-w-md w-full overflow-hidden border border-gray-100 flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-gray-900">
              {completedTicket
                ? syncQueued
                  ? 'Venta pendiente de sincronización'
                  : '¡Cobro completado!'
                : 'Procesar Cobro'}
            </h3>
            <p className="text-xs text-gray-500">
              {completedTicket ? `Ticket ${ticketId}` : 'Terminal Punto de Venta'}
            </p>
          </div>
          {!isProcessing && (
            <button
              type="button"
              onClick={handleClose}
              className="text-gray-400 hover:text-gray-600 p-1 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>

        {/* Banner Demostración */}
        <div className="bg-amber-50 border-y border-amber-200/60 px-4 py-2 flex items-center gap-2 text-amber-800 text-xs">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
          <span className="font-semibold tracking-wide">
            PAGO DE DEMOSTRACIÓN — SIN COBRO REAL
          </span>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {!completedTicket ? (
            <>
              {/* Total Card */}
              <div className="bg-gray-50 rounded-lg p-3 text-center border border-gray-200">
                <span className="text-xs font-semibold text-gray-500 uppercase tracking-wider">
                  Total a pagar
                </span>
                <div className="text-3xl font-extrabold text-black mt-0.5 tabular-nums">
                  €{total.toFixed(2)}
                </div>
              </div>

              {/* Payment Method Selector */}
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1.5 uppercase tracking-wider">
                  Método de pago
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod('cash')}
                    className={`flex flex-col items-center justify-center p-2.5 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                      paymentMethod === 'cash'
                        ? 'border-black bg-black text-white'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                    }`}
                  >
                    <Banknote className="w-5 h-5 mb-1" />
                    <span>Efectivo</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('card')}
                    className={`flex flex-col items-center justify-center p-2.5 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                      paymentMethod === 'card'
                        ? 'border-black bg-black text-white'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                    }`}
                  >
                    <CreditCard className="w-5 h-5 mb-1" />
                    <span>Tarjeta</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod('bizum')}
                    className={`flex flex-col items-center justify-center p-2.5 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                      paymentMethod === 'bizum'
                        ? 'border-black bg-black text-white'
                        : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300'
                    }`}
                  >
                    <Smartphone className="w-5 h-5 mb-1" />
                    <span>Bizum</span>
                  </button>
                </div>
              </div>

              {/* Cash Controls */}
              {isCash && (
                <div className="space-y-3 bg-gray-50 p-3.5 rounded-lg border border-gray-200">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">
                      Importe entregado (€)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={cashGiven === 0 ? '' : cashGiven}
                      onChange={(e) => setCashGiven(parseFloat(e.target.value) || 0)}
                      placeholder="0.00"
                      className="w-full px-3 py-2 text-base font-bold bg-white border border-gray-300 rounded-md focus:outline-none focus:border-black tabular-nums"
                    />
                  </div>

                  {/* Quick cash pills */}
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[11px] text-gray-500 font-medium">
                      Rápido:
                    </span>
                    {quickCashOptions.map((amount) => (
                      <button
                        key={amount}
                        type="button"
                        onClick={() => setCashGiven(amount)}
                        className="px-2.5 py-1 text-xs font-semibold rounded bg-white border border-gray-300 text-gray-800 hover:bg-gray-100 cursor-pointer tabular-nums"
                      >
                        {amount} €
                      </button>
                    ))}
                  </div>

                  {/* Change calculated */}
                  <div className="flex items-center justify-between pt-2 border-t border-gray-200">
                    <span className="text-xs font-semibold text-gray-700">
                      Cambio a devolver:
                    </span>
                    <span
                      className={`text-lg font-extrabold tabular-nums ${
                        cashGiven >= total ? 'text-emerald-600' : 'text-gray-400'
                      }`}
                    >
                      €{change.toFixed(2)}
                    </span>
                  </div>
                </div>
              )}

              {/* Simulated Card / Bizum Animation Info */}
              {(paymentMethod === 'card' || paymentMethod === 'bizum') && (
                <div className="bg-gray-50 p-3.5 rounded-lg border border-gray-200 text-center space-y-1">
                  <p className="text-xs font-semibold text-gray-800">
                    {paymentMethod === 'card'
                      ? 'Simulador de Datafono TPV'
                      : 'Simulador de Pasarela Bizum'}
                  </p>
                  <p className="text-[11px] text-gray-500">
                    Al confirmar, el sistema simulará la autorización bancaria automática y generará el ticket de venta.
                  </p>
                </div>
              )}

              {errorMessage && (
                <div className="p-2.5 rounded-md bg-red-50 border border-red-200 text-red-700 text-xs font-medium">
                  {errorMessage}
                </div>
              )}
            </>
          ) : (
            /* Success State */
            <div className="text-center py-4 space-y-4">
              <div
                className={`w-14 h-14 rounded-full flex items-center justify-center mx-auto ${
                  syncQueued
                    ? 'bg-amber-100 text-amber-700'
                    : 'bg-emerald-100 text-emerald-600'
                }`}
              >
                {syncQueued ? (
                  <AlertTriangle className="w-8 h-8" />
                ) : (
                  <CheckCircle2 className="w-8 h-8" />
                )}
              </div>

              <div>
                <h4 className="text-lg font-bold text-gray-900">
                  {syncQueued ? 'Venta guardada localmente' : 'Venta registrada con éxito'}
                </h4>
                <p className="text-xs text-gray-500 mt-1">
                  {syncQueued
                    ? 'Se sincronizará con Firebase al recuperar la conexión. El stock global se confirmará entonces.'
                    : 'Inventario actualizado y ticket registrado en Firebase.'}
                </p>
              </div>

              <div className="bg-gray-50 border border-gray-200 rounded-lg p-3 text-xs text-left space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-gray-500">Nº Ticket:</span>
                  <span className="font-semibold font-mono text-gray-900">
                    {ticketId}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-500">Método de pago:</span>
                  <span className="font-medium capitalize text-gray-900">
                    {paymentMethod === 'cash'
                      ? 'Efectivo'
                      : paymentMethod === 'card'
                      ? 'Tarjeta'
                      : 'Bizum'}
                  </span>
                </div>
                {paymentMethod === 'cash' && (
                  <div className="flex justify-between font-medium text-emerald-700">
                    <span>Cambio entregado:</span>
                    <span className="tabular-nums">€{change.toFixed(2)}</span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => completedTicket.download()}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold uppercase tracking-wider transition-colors cursor-pointer shadow-xs"
              >
                <Download className="w-4 h-4" />
                <span>Descargar Ticket (PDF)</span>
              </button>
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-5 py-3.5 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-2">
          {!completedTicket ? (
            <>
              <button
                type="button"
                onClick={handleClose}
                disabled={isProcessing}
                className="px-4 py-2 text-xs font-semibold text-gray-700 hover:bg-gray-200 rounded-md transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>

              <button
                type="button"
                onClick={handleConfirmPayment}
                disabled={isProcessing || !canConfirmCash}
                className="inline-flex items-center justify-center gap-2 px-5 py-2 text-xs font-bold text-white bg-black hover:bg-gray-800 rounded-md transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed shadow-xs"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Procesando...</span>
                  </>
                ) : (
                  <span>Confirmar pago</span>
                )}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleClose}
              className="w-full py-2.5 text-xs font-bold text-white bg-black hover:bg-gray-800 rounded-md transition-colors cursor-pointer uppercase tracking-wider"
            >
              Nueva venta
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
