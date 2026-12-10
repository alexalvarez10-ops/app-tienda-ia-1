import { useInventory } from '@/hooks/useAdmin';

export default function AdminInventory() {
  const { rows, syncError } = useInventory();
  const lowStock = rows.filter((v) => v.stock < v.minStock);

  return (
    <div className="p-8">
      <h1 className="text-2xl font-bold mb-2">Inventario</h1>
      {syncError && (
        <div role="alert" className="mb-6 rounded border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          {syncError}
        </div>
      )}
      {lowStock.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded px-4 py-3 mb-6 text-sm text-amber-800">
          ⚠️ {lowStock.length} variantes con stock bajo (&lt;5 unidades)
        </div>
      )}
      <div className="bg-white border border-gray-200 rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead className="bg-gray-50 border-b border-gray-200">
            <tr>
              {['Producto', 'SKU', 'Talla', 'Color', 'Stock'].map(h => (
                <th key={h} className="text-left px-4 py-3 font-medium text-gray-600">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {rows.map(v => (
              <tr key={v.variantId} className={v.stock < v.minStock ? 'bg-amber-50' : 'hover:bg-gray-50'}>
                <td className="px-4 py-2 font-medium">{v.productName}</td>
                <td className="px-4 py-2 text-gray-500 font-mono text-xs">{v.sku}</td>
                <td className="px-4 py-2">{v.size}</td>
                <td className="px-4 py-2 flex items-center gap-2">
                  {v.colorHex && (
                    <span className="w-3 h-3 rounded-full border border-gray-200 inline-block" style={{ backgroundColor: v.colorHex }} />
                  )}
                  {v.color}
                </td>
                <td className="px-4 py-2">
                  <span className={`font-bold ${v.stock < v.minStock ? 'text-amber-600' : 'text-green-600'}`}>
                    {v.stock}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
