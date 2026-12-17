import { useEffect, useState, type FormEvent } from 'react';
import { v4 as uuidv4 } from 'uuid';
import { useSales } from '@/hooks/useAdmin';
import { COLLECTIONS, removeDocument, subscribeCollection, upsertDocument } from '@/lib/firebase/firestore';
import { showToast } from '@/components/ui/Toast';
import { useAuthStore } from '@/store/authStore';

interface Expense {
  id: string;
  description: string;
  category: string;
  amount: number;
  date: string;
  createdAt: string;
  createdBy: string;
}

interface ProductCost {
  id: string;
  purchasePrice: number;
}

const money = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });

function currentMonthStart(): string {
  const date = new Date();
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1)).toISOString();
}

export default function AdminReports() {
  const { sales, orders } = useSales();
  const currentUser = useAuthStore((state) => state.user);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [costByProduct, setCostByProduct] = useState<Record<string, number>>({});
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [saving, setSaving] = useState(false);
  const [expenseError, setExpenseError] = useState<string | null>(null);
  const [costError, setCostError] = useState<string | null>(null);
  const [costsLoaded, setCostsLoaded] = useState(false);

  useEffect(() => {
    const unsubscribeExpenses = subscribeCollection<Expense>(
      COLLECTIONS.expenses,
      (remote) => {
        setExpenses(remote.sort((a, b) => b.date.localeCompare(a.date)));
      },
      (subscriptionError) => {
        console.error('[AdminReports] Expense subscription failed:', subscriptionError);
        setExpenseError('No se pudieron cargar los gastos desde Firebase.');
      }
    );
    const unsubscribeCosts = subscribeCollection<ProductCost>(
      COLLECTIONS.productCosts,
      (costs) => {
        setCostByProduct(
          Object.fromEntries(costs.map((cost) => [cost.id, cost.purchasePrice]))
        );
        setCostsLoaded(true);
        setCostError(null);
      },
      (subscriptionError) => {
        console.error('[AdminReports] Product cost subscription failed:', subscriptionError);
        setCostsLoaded(false);
        setCostError('No se pudieron cargar los costes privados de producto.');
      }
    );
    return () => {
      unsubscribeExpenses();
      unsubscribeCosts();
    };
  }, []);

  const monthStart = currentMonthStart();
  const thisMonthSales = sales.filter(
    (sale) => sale.status === 'completed' && sale.createdAt >= monthStart
  );
  const thisMonthOrders = orders.filter(
    (order) =>
      ['confirmed', 'processing', 'shipped', 'delivered'].includes(order.status) &&
      order.createdAt >= monthStart
  );
  const monthlyRevenue =
    thisMonthSales.reduce((sum, sale) => sum + sale.total, 0) +
    thisMonthOrders.reduce((sum, order) => sum + order.total, 0);
  const monthlyCostOfGoods = [...thisMonthSales, ...thisMonthOrders].reduce(
      (total, transaction) =>
        total +
        transaction.items.reduce(
          (subtotal, item) =>
            subtotal + (costByProduct[item.productId] ?? 0) * item.quantity,
          0
        ),
      0
    );
  const monthlyExpenses = expenses
    .filter((expense) => expense.date >= monthStart.slice(0, 10))
    .reduce((sum, expense) => sum + expense.amount, 0);
  const estimatedProfit = monthlyRevenue - monthlyCostOfGoods - monthlyExpenses;
  const reportError = expenseError ?? costError;

  const saveExpense = async (event: FormEvent) => {
    event.preventDefault();
    const numericAmount = Number(amount);
    if (!description.trim() || !category.trim() || !Number.isFinite(numericAmount) || numericAmount <= 0) {
      showToast.error('Indica una descripción, categoría e importe positivo.');
      return;
    }

    setSaving(true);
    const now = new Date().toISOString();
    const expense: Expense = {
      id: uuidv4(),
      description: description.trim(),
      category: category.trim(),
      amount: Number(numericAmount.toFixed(2)),
      date,
      createdAt: now,
      createdBy: currentUser?.id ?? '',
    };
    try {
      const status = await upsertDocument(COLLECTIONS.expenses, expense.id, expense);
      setDescription('');
      setCategory('');
      setAmount('');
      showToast.success(
        status === 'saved'
          ? 'Gasto guardado en Firebase.'
          : 'Gasto guardado localmente; pendiente de sincronización.'
      );
    } catch (saveError) {
      showToast.error(saveError instanceof Error ? saveError.message : 'No se pudo guardar el gasto.');
    } finally {
      setSaving(false);
    }
  };

  const deleteExpense = async (expense: Expense) => {
    if (!window.confirm(`¿Eliminar el gasto «${expense.description}»?`)) return;
    try {
      await removeDocument(COLLECTIONS.expenses, expense.id);
      showToast.success('Gasto eliminado.');
    } catch (deleteError) {
      showToast.error(deleteError instanceof Error ? deleteError.message : 'No se pudo eliminar el gasto.');
    }
  };

  return (
    <div className="space-y-6">
      <section>
        <h1 className="text-2xl font-bold">Informes y gastos</h1>
        <p className="mt-1 text-sm text-gray-500">Resumen mensual calculado con operaciones confirmadas y datos de Firebase.</p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ['Ingresos del mes', money.format(monthlyRevenue)],
          ['Coste de productos', money.format(monthlyCostOfGoods)],
          ['Gastos registrados', money.format(monthlyExpenses)],
          ['Beneficio estimado', costsLoaded ? money.format(estimatedProfit) : '—'],
        ].map(([label, value]) => (
          <article key={label} className="rounded-lg border border-gray-200 bg-white p-5">
            <p className="text-sm text-gray-500">{label}</p>
            <p className="mt-2 text-2xl font-semibold">{value}</p>
          </article>
        ))}
      </section>
      <p className="text-xs text-gray-500">
        Estimación antes de impuestos y comisiones: el coste de producto usa el precio de compra actual y no reconstruye cambios históricos de coste.
      </p>

      {reportError && <p role="alert" className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-800">{reportError}</p>}

      <form onSubmit={(event) => void saveExpense(event)} className="grid gap-3 rounded-lg border border-gray-200 bg-white p-5 sm:grid-cols-2 xl:grid-cols-5">
        <h2 className="text-lg font-semibold sm:col-span-2 xl:col-span-5">Registrar gasto</h2>
        <label className="text-sm font-medium">Descripción
          <input required value={description} onChange={(event) => setDescription(event.target.value)} className="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
        </label>
        <label className="text-sm font-medium">Categoría
          <input required value={category} onChange={(event) => setCategory(event.target.value)} placeholder="Alquiler, suministros…" className="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
        </label>
        <label className="text-sm font-medium">Importe (€)
          <input required type="number" min="0.01" step="0.01" value={amount} onChange={(event) => setAmount(event.target.value)} className="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
        </label>
        <label className="text-sm font-medium">Fecha
          <input required type="date" value={date} onChange={(event) => setDate(event.target.value)} className="mt-1 w-full rounded border border-gray-300 px-3 py-2" />
        </label>
        <button type="submit" disabled={saving} className="btn-primary self-end disabled:opacity-50">{saving ? 'Guardando…' : 'Guardar gasto'}</button>
      </form>

      <section className="overflow-x-auto rounded-lg border border-gray-200 bg-white">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="border-b border-gray-200 bg-gray-50">
            <tr>
              {['Fecha', 'Descripción', 'Categoría', 'Importe', ''].map((heading) => (
                <th key={heading} className="px-4 py-3 text-left font-medium text-gray-600">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {expenses.map((expense) => (
              <tr key={expense.id}>
                <td className="px-4 py-3">{expense.date}</td>
                <td className="px-4 py-3">{expense.description}</td>
                <td className="px-4 py-3 text-gray-600">{expense.category}</td>
                <td className="px-4 py-3">{money.format(expense.amount)}</td>
                <td className="px-4 py-3 text-right">
                  <button type="button" onClick={() => void deleteExpense(expense)} className="text-xs text-red-600 hover:underline">Eliminar</button>
                </td>
              </tr>
            ))}
            {expenses.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-gray-500">No hay gastos registrados.</td></tr>}
          </tbody>
        </table>
      </section>
    </div>
  );
}
