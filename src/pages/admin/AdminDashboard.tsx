import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownRight,
  ArrowUpRight,
  Banknote,
  Box,
  CircleAlert,
  ExternalLink,
  PackagePlus,
  Search,
  ShoppingBag,
} from 'lucide-react';
import { useInventory, useProducts, useSales } from '@/hooks/useAdmin';
import type { Sale } from '@/types';

type Period = 7 | 30;

const money = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
});

function dateKey(date: Date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

function paymentLabel(method: Sale['paymentMethod']) {
  return {
    cash: 'Efectivo',
    card: 'Tarjeta',
    bizum: 'Bizum',
    mixed: 'Mixto',
  }[method];
}

function MetricCard({
  label,
  value,
  detail,
  icon: Icon,
  tone,
  trend,
}: {
  label: string;
  value: string;
  detail: string;
  icon: typeof Banknote;
  tone: 'green' | 'blue' | 'amber' | 'violet';
  trend?: 'up' | 'down';
}) {
  const tones = {
    green: 'bg-emerald-50 text-emerald-700',
    blue: 'bg-sky-50 text-sky-700',
    amber: 'bg-amber-50 text-amber-700',
    violet: 'bg-violet-50 text-violet-700',
  };

  return (
    <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-gray-500">{label}</p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-gray-950">{value}</p>
        </div>
        <span className={`grid h-10 w-10 place-items-center rounded-xl ${tones[tone]}`}>
          <Icon className="h-5 w-5" />
        </span>
      </div>
      <div className="mt-4 flex items-center gap-1.5 text-xs text-gray-500">
        {trend === 'up' && <ArrowUpRight className="h-3.5 w-3.5 text-emerald-600" />}
        {trend === 'down' && <ArrowDownRight className="h-3.5 w-3.5 text-rose-600" />}
        <span>{detail}</span>
      </div>
    </article>
  );
}

export default function AdminDashboard() {
  const { sales, orders, loading } = useSales();
  const { products, categories } = useProducts();
  const { rows: inventory } = useInventory();
  const [period, setPeriod] = useState<Period>(7);
  const [query, setQuery] = useState('');
  const [now] = useState(() => new Date());

  const todayKey = dateKey(now);
  const transactions = useMemo(
    () => [
      ...sales.map((sale) => ({
        id: sale.id,
        date: sale.createdAt,
        items: sale.items,
        total: sale.total,
        paymentMethod: sale.paymentMethod,
        channel: 'TPV' as const,
        status: 'Completada',
      })),
      ...orders.map((order) => ({
        id: order.id,
        date: order.createdAt,
        items: order.items,
        total: order.total,
        paymentMethod: order.paymentMethod,
        channel: 'Online' as const,
        status: order.status,
      })),
    ].sort((a, b) => b.date.localeCompare(a.date)),
    [sales, orders],
  );

  const periodStart = new Date(now);
  periodStart.setHours(0, 0, 0, 0);
  periodStart.setDate(periodStart.getDate() - (period - 1));

  const periodTransactions = transactions.filter(
    (transaction) => new Date(transaction.date) >= periodStart,
  );
  const todayTransactions = transactions.filter(
    (transaction) => dateKey(new Date(transaction.date)) === todayKey,
  );
  const periodRevenue = periodTransactions.reduce((sum, transaction) => sum + transaction.total, 0);
  const todayRevenue = todayTransactions.reduce((sum, transaction) => sum + transaction.total, 0);
  const lowStock = inventory.filter((item) => item.stock <= item.minStock);
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));
  const productById = new Map(products.map((product) => [product.id, product]));

  const chartDays = Array.from({ length: period }, (_, index) => {
    const date = new Date(periodStart);
    date.setDate(periodStart.getDate() + index);
    const revenue = transactions
      .filter((transaction) => dateKey(new Date(transaction.date)) === dateKey(date))
      .reduce((sum, transaction) => sum + transaction.total, 0);

    return {
      date,
      revenue,
      label: period === 7
        ? new Intl.DateTimeFormat('es-ES', { weekday: 'short' }).format(date)
        : String(date.getDate()),
    };
  });
  const maxRevenue = Math.max(...chartDays.map((day) => day.revenue), 1);
  const topProducts = useMemo(() => {
    const totals = new Map<string, { name: string; sold: number; revenue: number }>();
    for (const transaction of transactions) {
      for (const item of transaction.items) {
        const existing = totals.get(item.productId) ?? {
          name: item.name,
          sold: 0,
          revenue: 0,
        };
        existing.sold += item.quantity;
        existing.revenue += item.price * item.quantity;
        totals.set(item.productId, existing);
      }
    }
    return [...totals.entries()]
      .map(([productId, totals]) => ({ productId, ...totals }))
      .sort((a, b) => b.sold - a.sold)
      .slice(0, 5);
  }, [transactions]);

  const filteredTransactions = transactions
    .filter((transaction) => {
      const searchable = `${transaction.id} ${transaction.channel} ${transaction.status}`.toLowerCase();
      return searchable.includes(query.trim().toLowerCase());
    })
    .slice(0, 6);

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.18em] text-gray-400">
            Panel de administración
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-gray-950">Dashboard</h1>
          <p className="mt-1 text-sm text-gray-500">
            Resumen de ventas, catálogo e inventario de demostración.
          </p>
        </div>
        <Link
          to="/admin/products"
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gray-950 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-gray-800"
        >
          <PackagePlus className="h-4 w-4" />
          Añadir producto
        </Link>
      </div>

      <section aria-label="Indicadores principales" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard
          label={`Ingresos · ${period} días`}
          value={money.format(periodRevenue)}
          detail={`${money.format(todayRevenue)} hoy`}
          icon={Banknote}
          tone="green"
          trend="up"
        />
        <MetricCard
          label="Operaciones hoy"
          value={String(todayTransactions.length)}
          detail={`${todayTransactions.filter((transaction) => transaction.channel === 'Online').length} pedidos online`}
          icon={ShoppingBag}
          tone="blue"
        />
        <MetricCard
          label="Productos activos"
          value={String(products.length)}
          detail={`${products.reduce((sum, product) => sum + product.variants.length, 0)} variantes`}
          icon={Box}
          tone="violet"
        />
        <MetricCard
          label="Variantes con stock bajo"
          value={String(lowStock.length)}
          detail="En o por debajo del mínimo configurado"
          icon={CircleAlert}
          tone="amber"
          trend={lowStock.length > 0 ? 'down' : undefined}
        />
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold text-gray-950">Ingresos</h2>
              <p className="mt-1 text-sm text-gray-500">
                {money.format(periodRevenue)} en los últimos {period} días
              </p>
            </div>
            <div className="flex rounded-lg border border-gray-200 p-1" aria-label="Periodo del gráfico">
              {([7, 30] as const).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setPeriod(days)}
                  aria-pressed={period === days}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
                    period === days ? 'bg-gray-950 text-white' : 'text-gray-500 hover:bg-gray-100'
                  }`}
                >
                  {days === 7 ? '7 días' : '30 días'}
                </button>
              ))}
            </div>
          </div>
          <div className="mt-6">
            <div className="mb-2 flex justify-between text-xs text-gray-400">
              <span>{money.format(maxRevenue)}</span>
              <span>Ventas registradas</span>
            </div>
            <div
              className="flex h-44 items-end gap-1.5 border-b border-gray-100 px-1 sm:gap-2"
              role="img"
              aria-label={`Gráfico de ingresos de los últimos ${period} días`}
            >
              {chartDays.map((day, index) => {
                const showLabel = period === 7 || index % 5 === 0 || index === period - 1;
                const height = day.revenue > 0 ? Math.max((day.revenue / maxRevenue) * 100, 5) : 2;
                return (
                  <div key={dateKey(day.date)} className="flex h-full min-w-0 flex-1 flex-col justify-end">
                    <div className="group relative flex h-full items-end justify-center">
                      <div
                        title={`${day.date.toLocaleDateString('es-ES')}: ${money.format(day.revenue)}`}
                        className={`w-full max-w-9 rounded-t-md transition-colors ${
                          day.revenue > 0 ? 'bg-emerald-500 group-hover:bg-emerald-600' : 'bg-gray-100'
                        }`}
                        style={{ height: `${height}%` }}
                      />
                    </div>
                    <span className="h-6 pt-2 text-center text-[10px] capitalize text-gray-400">
                      {showLabel ? day.label : ''}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </article>

        <article className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold text-gray-950">Productos más vendidos</h2>
              <p className="mt-1 text-sm text-gray-500">Unidades en todas las operaciones</p>
            </div>
            <Link to="/admin/products" aria-label="Ver todos los productos" className="text-gray-400 hover:text-gray-900">
              <ExternalLink className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-5 divide-y divide-gray-100">
            {topProducts.length === 0 ? (
              <p className="py-8 text-center text-sm text-gray-500">Aún no hay ventas registradas.</p>
            ) : topProducts.map((item, index) => {
              const product = productById.get(item.productId);
              return (
                <div key={item.productId} className="flex items-center gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="w-5 text-xs font-medium text-gray-400">0{index + 1}</span>
                  <img
                    src={product?.images[0] ?? ''}
                    alt=""
                    className="h-12 w-10 rounded-lg bg-gray-100 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-gray-800">{item.name}</p>
                    <p className="mt-0.5 text-xs text-gray-400">
                      {categoryNames.get(product?.categoryId ?? '') ?? 'Moda'}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm font-semibold text-gray-800">{item.sold} uds.</p>
                    <p className="text-xs text-gray-400">{money.format(item.revenue)}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </article>
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <article className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-gray-100 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-gray-950">Operaciones recientes</h2>
              <p className="mt-1 text-sm text-gray-500">Ventas del TPV y pedidos online</p>
            </div>
            <label className="relative block sm:w-56">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Buscar operaciones"
                className="w-full rounded-lg border border-gray-200 py-2 pl-9 pr-3 text-sm outline-none transition focus:border-gray-400"
              />
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-sm">
              <thead className="bg-gray-50 text-xs font-medium uppercase tracking-wide text-gray-400">
                <tr>
                  <th className="px-5 py-3">Operación</th>
                  <th className="px-5 py-3">Fecha</th>
                  <th className="px-5 py-3">Canal</th>
                  <th className="px-5 py-3">Pago</th>
                  <th className="px-5 py-3 text-right">Importe</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {loading ? (
                  <tr><td colSpan={5} className="px-5 py-10 text-center text-gray-500">Cargando operaciones…</td></tr>
                ) : filteredTransactions.length === 0 ? (
                  <tr><td colSpan={5} className="px-5 py-10 text-center text-gray-500">No se encontraron operaciones.</td></tr>
                ) : filteredTransactions.map((transaction) => (
                  <tr key={transaction.id} className="hover:bg-gray-50/70">
                    <td className="px-5 py-3.5 font-medium text-gray-800">{transaction.id.slice(0, 12)}</td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-gray-500">{formatDate(transaction.date)}</td>
                    <td className="px-5 py-3.5">
                      <span className={`rounded-full px-2.5 py-1 text-xs ${
                        transaction.channel === 'TPV' ? 'bg-gray-100 text-gray-700' : 'bg-blue-50 text-blue-700'
                      }`}>{transaction.channel}</span>
                    </td>
                    <td className="px-5 py-3.5 text-gray-500">{paymentLabel(transaction.paymentMethod)}</td>
                    <td className="whitespace-nowrap px-5 py-3.5 text-right font-medium text-gray-800">{money.format(transaction.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="border-t border-gray-100 px-5 py-3 text-right">
            <Link to="/admin/orders" className="text-sm font-medium text-gray-700 hover:text-black">
              Ver todas las ventas
            </Link>
          </div>
        </article>

        <article className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="flex items-center justify-between border-b border-gray-100 p-5">
            <div>
              <h2 className="font-semibold text-gray-950">Alertas de inventario</h2>
              <p className="mt-1 text-sm text-gray-500">Variantes con stock bajo</p>
            </div>
            <Link to="/admin/inventory" className="text-sm font-medium text-gray-600 hover:text-black">
              Ver todo
            </Link>
          </div>
          <div className="divide-y divide-gray-100">
            {lowStock.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-gray-500">No hay alertas de stock.</p>
            ) : lowStock.slice(0, 5).map((item) => (
              <div key={item.variantId} className="flex items-center gap-3 px-5 py-3">
                <CircleAlert className="h-4 w-4 shrink-0 text-amber-500" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-gray-800">{item.productName}</p>
                  <p className="text-xs text-gray-400">{item.sku} · Talla {item.size}</p>
                </div>
                <span className="whitespace-nowrap rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-700">
                  {item.stock} uds.
                </span>
              </div>
            ))}
          </div>
        </article>
      </section>
    </div>
  );
}
