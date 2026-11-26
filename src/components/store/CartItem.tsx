import { Minus, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CartItem as CartItemType } from '@/types';

interface CartItemProps {
  item: CartItemType;
  onUpdateQuantity?: (id: string, quantity: number) => void;
  onRemove?: (id: string) => void;
  readOnly?: boolean;
}

export function CartItem({
  item,
  onUpdateQuantity,
  onRemove,
  readOnly = false,
}: CartItemProps) {
  const lineTotal = item.price * item.quantity;

  return (
    <div className="flex gap-4 py-5 border-b border-gray-200 last:border-b-0">
      {/* Product image */}
      <Link
        to={`/tienda/product/${item.productId}`}
        className="w-24 h-32 sm:w-28 sm:h-36 bg-gray-100 shrink-0 overflow-hidden block"
      >
        <img
          src={item.image}
          alt={item.name}
          className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
        />
      </Link>

      {/* Details */}
      <div className="flex-1 flex flex-col justify-between min-w-0">
        <div className="flex justify-between gap-3">
          <div className="min-w-0">
            <Link
              to={`/tienda/product/${item.productId}`}
              className="text-sm sm:text-base font-medium text-gray-900 hover:underline line-clamp-2"
            >
              {item.name}
            </Link>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
              <span>
                Color: <strong className="font-medium text-gray-800">{item.color}</strong>
              </span>
              <span className="text-gray-300">|</span>
              <span>
                Talla: <strong className="font-medium text-gray-800">{item.size}</strong>
              </span>
            </div>
            <p className="mt-1 text-xs text-gray-500">
              Precio unitario: {item.price.toFixed(2)} €
            </p>
          </div>

          {/* Line subtotal */}
          <div className="text-right shrink-0">
            <p className="text-sm sm:text-base font-semibold text-gray-900">
              {lineTotal.toFixed(2)} €
            </p>
          </div>
        </div>

        {/* Bottom row: qty controls & remove */}
        <div className="mt-4 flex items-center justify-between">
          {readOnly ? (
            <span className="text-xs text-gray-600">
              Cantidad: <strong className="font-semibold text-gray-900">{item.quantity}</strong>
            </span>
          ) : (
            <div className="inline-flex items-center border border-gray-300">
              <button
                type="button"
                onClick={() => onUpdateQuantity?.(item.id, item.quantity - 1)}
                aria-label="Disminuir cantidad"
                className="w-8 h-8 flex items-center justify-center text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="w-10 text-center text-sm font-medium text-gray-900 select-none">
                {item.quantity}
              </span>
              <button
                type="button"
                onClick={() => onUpdateQuantity?.(item.id, item.quantity + 1)}
                aria-label="Aumentar cantidad"
                className="w-8 h-8 flex items-center justify-center text-gray-700 hover:bg-gray-100 transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {!readOnly && onRemove && (
            <button
              type="button"
              onClick={() => onRemove(item.id)}
              className="inline-flex items-center gap-1.5 text-xs text-gray-500 hover:text-red-600 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Eliminar</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export default CartItem;
