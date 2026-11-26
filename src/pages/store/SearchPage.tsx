import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Breadcrumb } from '@/components/store/Breadcrumb';
import { ProductGrid } from '@/components/store/ProductGrid';
import { Input } from '@/components/ui/Input';
import { useProducts } from '@/hooks/useProducts';

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') ?? '';
  const [query, setQuery] = useState(initialQuery);

  const { products } = useProducts({ search: query });

  const handleQueryChange = (val: string) => {
    setQuery(val);
    const next = new URLSearchParams(searchParams);
    if (val.trim()) {
      next.set('q', val);
    } else {
      next.delete('q');
    }
    setSearchParams(next, { replace: true });
  };

  const titleText = useMemo(
    () =>
      query.trim()
        ? `Resultados para "${query.trim()}"`
        : 'Buscar en el catálogo',
    [query]
  );

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumb items={[{ label: 'Buscar' }]} className="mb-6" />

      <div className="mb-8 space-y-4 border-b border-gray-200 pb-6">
        <h1 className="text-2xl font-extrabold uppercase tracking-tight text-black sm:text-3xl">
          {titleText}
        </h1>
        <div className="max-w-lg">
          <Input
            isSearch
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            onClear={() => handleQueryChange('')}
            placeholder="Buscar prendas, marcas, colores..."
          />
        </div>
        <p className="text-xs font-medium uppercase tracking-wider text-gray-500">
          {products.length} {products.length === 1 ? 'resultado' : 'resultados'}
        </p>
      </div>

      <ProductGrid
        products={products}
        emptyMessage="No encontramos prendas que coincidan con tu búsqueda."
      />
    </div>
  );
}
