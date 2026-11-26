import { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, X, ArrowRight } from 'lucide-react';
import { useProducts } from '@/hooks/useProducts';
import { PriceDisplay } from '@/components/ui/PriceDisplay';
import { cn } from '@/utils/cn';

export interface SearchBarProps {
  isOpen: boolean;
  onClose: () => void;
  className?: string;
}

export function SearchBar({ isOpen, onClose, className }: SearchBarProps) {
  const [query, setQuery] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();

  const { products } = useProducts({ search: query });
  const previewResults = query.trim().length > 0 ? products.slice(0, 6) : [];

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 60);
    } else {
      setQuery('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    navigate(`/tienda/search?q=${encodeURIComponent(query.trim())}`);
    onClose();
  };

  return (
    <div
      className={cn(
        'border-b border-gray-200 bg-white/98 backdrop-blur-md shadow-lg transition-all duration-200',
        className
      )}
    >
      <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
        <form onSubmit={handleSubmit} className="relative flex items-center">
          <Search className="h-5 w-5 text-gray-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar prendas, colecciones, colores..."
            className="w-full bg-transparent px-4 py-2 text-sm sm:text-base text-black placeholder:text-gray-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpiar"
              className="p-1.5 text-gray-400 hover:text-black"
            >
              <X className="h-4 w-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar buscador"
            className="ml-2 border-l border-gray-200 pl-3 text-xs font-medium uppercase tracking-wider text-gray-600 hover:text-black"
          >
            Cerrar
          </button>
        </form>

        {/* Live results dropdown */}
        {query.trim().length > 0 && (
          <div className="mt-4 border-t border-gray-100 pt-4">
            {previewResults.length === 0 ? (
              <p className="py-4 text-center text-sm text-gray-500">
                No se encontraron productos para &ldquo;{query}&rdquo;
              </p>
            ) : (
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <span className="text-xs font-semibold uppercase tracking-wider text-gray-500">
                    Resultados ({products.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigate(`/tienda/search?q=${encodeURIComponent(query.trim())}`);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-black hover:underline"
                  >
                    Ver todos <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {previewResults.map((product) => (
                    <Link
                      key={product.id}
                      to={`/tienda/product/${product.id}`}
                      onClick={onClose}
                      className="flex items-center gap-3 p-2 hover:bg-gray-50 transition-colors"
                    >
                      <img
                        src={product.images[0]}
                        alt={product.name}
                        className="h-16 w-12 object-cover bg-gray-100 shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-gray-900">
                          {product.name}
                        </p>
                        <PriceDisplay
                          price={product.price}
                          salePrice={product.salePrice}
                          onSale={product.onSale}
                          size="sm"
                        />
                      </div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
