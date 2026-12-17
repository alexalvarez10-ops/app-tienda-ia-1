import { useMemo, useState } from 'react';
import { Download, RefreshCw, RotateCcw, Search, ShoppingBag } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { showToast } from '@/components/ui/Toast';
import { useSales } from '@/hooks/useAdmin';
import { Modal } from '@/components/ui/Modal';
import { inventoryDB } from '@/lib/db/indexedDB';
import { broadcastInventoryUpdate } from '@/lib/sync/broadcastSync';
import { registerSaleReturn } from '@/lib/firebase/inventory';
import { generateTPVTicket } from '@/lib/pdf/generateTPVTicket';
import type { PaymentMethod, Sale, Ticket } from '@/types';

const money = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
});

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cash: 'Efectivo',
  card: 'Tarjeta',
  bizum: 'Bizum',
  mixed: 'Mixto',
};

function formatDate(value: string) {
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

export default function AdminOrders() {
  const { sales, tickets, loading, error, refresh } = useSales();
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [returningSale, setReturningSale] = useState<Sale | null>(null);
  const [returnQuantities, setReturnQuantities] = useState<Record<string, number>>({});
  const [isReturning, setIsReturning] = useState(false);
  const activeTab = searchParams.get('tab') === 'tickets' ? 'tickets' : 'sales';
  const ticketBySale = useMemo(
    () => new Map(tickets.map((ticket) => [ticket.saleId, ticket])),
    [tickets],
  );
  const saleById = useMemo(
    () => new Map(sales.map((sale) => [sale.id, sale])),
    [sales],
  );

  const normalizedQuery = query.trim().toLowerCase();
  const filteredSales = sales.filter((sale) => {
    const searchable = [
      sale.id,
      sale.ticketId,
      sale.staffId,
      ...sale.items.map((item) => `${item.name} ${item.size} ${item.color}`),
    ].join(' ').toLowerCase();
    return searchable.includes(normalizedQuery);
  });
  const filteredTickets = tickets.filter((ticket) => {
    const sale = saleById.get(ticket.saleId);
    const searchable = [
      ticket.id,
      ticket.saleId,
      ticket.staffName,
      ...ticket.lines.map((line) => line.description),
      ...(sale?.items.map((item) => `${item.name} ${item.size} ${item.color}`) ?? []),
    ].join(' ').toLowerCase();
    return searchable.includes(normalizedQuery);
  });

  const totalUnits = sales.reduce(
    (sum, sale) => sum + sale.items.reduce((itemSum, item) => itemSum + item.quantity, 0),
    0,
  );
  const totalRevenue = sales.reduce((sum, sale) => sum + sale.total, 0);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleReturn = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!returningSale) return;
    const items = Object.entries(returnQuantities)
      .filter(([, quantity]) => quantity > 0)
      .map(([variantId, quantity]) => ({ variantId, quantity }));
    if (items.length === 0) {
      showToast.error('Indica al menos una unidad para devolver.');
      return;
    }

    setIsReturning(true);
    try {
      const inventory = await registerSaleReturn(returningSale.id, items);
      await Promise.all(inventory.map((item) => inventoryDB.put(item)));
      broadcastInventoryUpdate(inventory);
      showToast.success('Devolución registrada; inventario e historial actualizados.');
      setReturningSale(null);
      setReturnQuantities({});
      await handleRefresh();
    } catch (error) {
      showToast.error(
        error instanceof Error ? error.message : 'No se pudo registrar la devolución.'
      );
    } finally {
      setIsReturning(false);
    }
  };

  const downloadTicket = (ticket: Ticket, sale?: Sale) => {
    try {
      generateTPVTicket(ticket, sale).download();
    } catch (downloadError) {
      console.error('[AdminOrders] Error generating ticket PDF:', downloadError);
      showToast.error('No se pudo generar el PDF del ticket.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-gray-400">
            Operaciones sincronizadas con Firebase
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-gray-950">Ventas TPV</h1>
          <p className="mt-1 text-sm text-gray-500">
            Ventas registradas desde el terminal y sus tickets.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleRefresh()}
          disabled={refreshing || loading}
          className="inline-flex items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 shadow-sm transition hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
          Actualizar
        </button>
      </div>

      <section aria-label="Resumen de ventas TPV" className="grid gap-4 sm:grid-cols-3">
        <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Compras TPV</p>
          <p className="mt-2 text-2xl font-semibold text-gray-950">{sales.length}</p>
          <p className="mt-1 text-xs text-gray-400">Ventas completadas</p>
        </article>
        <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Unidades vendidas</p>
          <p className="mt-2 text-2xl font-semibold text-gray-950">{totalUnits}</p>
          <p className="mt-1 text-xs text-gray-400">En todas las compras</p>
        </article>
        <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-sm text-gray-500">Ingresos TPV</p>
          <p className="mt-2 text-2xl font-semibold text-gray-950">{money.format(totalRevenue)}</p>
          <p className="mt-1 text-xs text-gray-400">Total de ventas registradas</p>
        </article>
      </section>

      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-gray-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex gap-1 rounded-lg bg-gray-100 p-1" aria-label="Historial">
            <button
              type="button"
              onClick={() => setSearchParams({})}
              aria-pressed={activeTab === 'sales'}
              className={`rounded-md px-3 py-2 text-sm font-medium transition ${
                activeTab === 'sales' ? 'bg-white text-gray-950 shadow-sm' : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              Ventas ({sales.length})
            </button>
            <button
              type="button"
              onClick={() => setSearchParams({ tab: 'tickets' })}
              aria-pressed={activeTab === 'tickets'}
              className={`rounded-md px-3 py-2 text-sm font-medium transition ${
                activeTab === 'tickets' ? 'bg-white text-gray-950 shadow-sm' : 'text-gray-500 hover:text-gray-900'
              }`}
            >
              Tickets ({tickets.length})
            </button>
          </div>
          <label className="relative block sm:w-72">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar ticket, producto o cajero"
              className="w-full rounded-lg border border-gray-200 py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-gray-400"
            />
          </label>
        </div>

        {error && (
          <div role="alert" className="m-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <p>{error}</p>
            <button type="button" onClick={() => void handleRefresh()} className="mt-2 font-semibold underline">
              Reintentar
            </button>
          </div>
        )}

        <div className="overflow-x-auto">
          {activeTab === 'sales' ? (
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="bg-gray-50 text-xs font-medium uppercase tracking-wide text-gray-400">
                <tr>
                  <th className="px-5 py-3">Venta / ticket</th>
                  <th className="px-5 py-3">Fecha</th>
                  <th className="px-5 py-3">Productos</th>
                  <th className="px-5 py-3">Cajero</th>
                  <th className="px-5 py-3">Pago</th>
                  <th className="px-5 py-3 text-right">Total</th>
                  <th className="px-5 py-3 text-right">Ticket</th>
                  <th className="px-5 py-3 text-right">Devolución</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr><td colSpan={8} className="px-5 py-12 text-center text-gray-500">Cargando ventas guardadas…</td></tr>
                ) : filteredSales.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-5 py-12 text-center">
                      <ShoppingBag className="mx-auto h-8 w-8 text-gray-300" />
                      <p className="mt-3 font-medium text-gray-700">
                        {sales.length === 0 ? 'Todavía no hay compras del TPV.' : 'No hay ventas que coincidan con la búsqueda.'}
                      </p>
                      {sales.length === 0 && (
                        <p className="mt-1 text-sm text-gray-500">Las ventas aparecerán aquí al completar un cobro.</p>
                      )}
                    </td>
                  </tr>
                ) : filteredSales.map((sale) => {
                  const ticket = ticketBySale.get(sale.id);
                  const units = sale.items.reduce((sum, item) => sum + item.quantity, 0);
                  return (
                    <tr key={sale.id} className="align-top hover:bg-gray-50/70">
                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-900">{sale.ticketId ?? sale.id}</p>
                        <p className="mt-1 text-xs text-gray-400">{sale.id}</p>
                      </td>
                      <td className="whitespace-nowrap px-5 py-4 text-gray-600">{formatDate(sale.createdAt)}</td>
                      <td className="px-5 py-4">
                        <p className="font-medium text-gray-700">{units} {units === 1 ? 'unidad' : 'unidades'}</p>
                        <ul className="mt-1 space-y-1 text-xs text-gray-500">
                          {sale.items.map((item, index) => (
                            <li key={`${sale.id}-${item.variantId}-${index}`}>
                              {item.quantity} × {item.name} · {item.size} / {item.color}
                            </li>
                          ))}
                        </ul>
                      </td>
                      <td className="px-5 py-4 text-gray-600">{ticket?.staffName ?? sale.staffId}</td>
                      <td className="px-5 py-4 text-gray-600">{PAYMENT_LABELS[sale.paymentMethod]}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-gray-900">{money.format(sale.total)}</td>
                      <td className="px-5 py-4 text-right">
                        {ticket ? (
                          <button
                            type="button"
                            onClick={() => downloadTicket(ticket, sale)}
                            aria-label={`Descargar ticket ${ticket.id}`}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
                          >
                            <Download className="h-3.5 w-3.5" />
                            PDF
                          </button>
                        ) : <span className="text-xs text-gray-400">Sin ticket</span>}
                      </td>
                      <td className="px-5 py-4 text-right">
                        {sale.status === 'completed' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setReturningSale(sale);
                              setReturnQuantities(
                                Object.fromEntries(
                                  sale.items.map((item) => [item.variantId, 0])
                                )
                              );
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                            Devolver
                          </button>
                        ) : (
                          <span className="text-xs text-amber-700">Pendiente</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : (
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-gray-50 text-xs font-medium uppercase tracking-wide text-gray-400">
                <tr>
                  <th className="px-5 py-3">N.º de ticket</th>
                  <th className="px-5 py-3">Fecha</th>
                  <th className="px-5 py-3">Cajero</th>
                  <th className="px-5 py-3">Productos</th>
                  <th className="px-5 py-3">Pago</th>
                  <th className="px-5 py-3 text-right">Total</th>
                  <th className="px-5 py-3 text-right">Descargar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr><td colSpan={7} className="px-5 py-12 text-center text-gray-500">Cargando tickets…</td></tr>
                ) : filteredTickets.length === 0 ? (
                  <tr><td colSpan={7} className="px-5 py-12 text-center text-gray-500">Todavía no hay tickets de ventas TPV.</td></tr>
                ) : filteredTickets.map((ticket) => {
                  const sale = saleById.get(ticket.saleId);
                  const units = ticket.lines.reduce((sum, line) => sum + line.quantity, 0);
                  return (
                    <tr key={ticket.id} className="hover:bg-gray-50/70">
                      <td className="px-5 py-4 font-medium text-gray-900">{ticket.id}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-gray-600">{formatDate(ticket.createdAt)}</td>
                      <td className="px-5 py-4 text-gray-600">{ticket.staffName}</td>
                      <td className="px-5 py-4 text-gray-600">{units} {units === 1 ? 'unidad' : 'unidades'}</td>
                      <td className="px-5 py-4 text-gray-600">{PAYMENT_LABELS[ticket.paymentMethod]}</td>
                      <td className="whitespace-nowrap px-5 py-4 text-right font-semibold text-gray-900">{money.format(ticket.total)}</td>
                      <td className="px-5 py-4 text-right">
                        <button
                          type="button"
                          onClick={() => downloadTicket(ticket, sale)}
                          aria-label={`Descargar ticket ${ticket.id}`}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-100"
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
        <div className="border-t border-gray-100 px-5 py-3 text-xs text-gray-400">
          Las devoluciones quedan registradas con una clave idempotente y un movimiento de entrada.
        </div>
      </section>

      <Modal
        isOpen={Boolean(returningSale)}
        onClose={() => {
          if (!isReturning) setReturningSale(null);
        }}
        title={`Devolución · ${returningSale?.ticketId ?? ''}`}
        maxWidthClass="max-w-xl"
      >
        {returningSale && (
          <form onSubmit={(event) => void handleReturn(event)} className="space-y-5">
            <p className="text-sm text-gray-600">
              Indica las unidades que vuelven al inventario. Firebase verificará los límites contra
              las devoluciones previas de esta venta.
            </p>
            <div className="divide-y divide-gray-100">
              {returningSale.items.map((item, index) => (
                <label
                  key={`${item.variantId}-${index}`}
                  className="flex items-center justify-between gap-4 py-3 text-sm"
                >
                  <span>
                    {item.name} · {item.size} / {item.color}
                    <span className="ml-2 text-xs text-gray-500">vendidas: {item.quantity}</span>
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={item.quantity}
                    step={1}
                    value={returnQuantities[item.variantId] ?? 0}
                    onChange={(event) =>
                      setReturnQuantities((current) => ({
                        ...current,
                        [item.variantId]: Number(event.target.value),
                      }))
                    }
                    className="w-20 rounded border border-gray-300 px-2 py-1"
                  />
                </label>
              ))}
            </div>
            <button
              type="submit"
              disabled={isReturning}
              className="btn-primary disabled:opacity-50"
            >
              {isReturning ? 'Registrando…' : 'Confirmar devolución'}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
