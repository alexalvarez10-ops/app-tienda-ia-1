import { cn } from '@/utils/cn';

export interface PriceDisplayProps {
  price: number;
  salePrice?: number;
  onSale?: boolean;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function PriceDisplay({
  price,
  salePrice,
  onSale = false,
  size = 'md',
  className,
}: PriceDisplayProps) {
  const hasDiscount = onSale && salePrice !== undefined && salePrice < price;

  const sizeClasses = {
    sm: 'text-xs',
    md: 'text-sm',
    lg: 'text-xl',
  }[size];

  const formatEuro = (val: number) => `${val.toFixed(2).replace('.', ',')} €`;

  return (
    <div className={cn('inline-flex items-baseline gap-2', sizeClasses, className)}>
      {hasDiscount ? (
        <>
          <span className="font-semibold text-red-600">
            {formatEuro(salePrice!)}
          </span>
          <span className="text-gray-400 line-through font-normal">
            {formatEuro(price)}
          </span>
        </>
      ) : (
        <span className="font-semibold text-gray-900">{formatEuro(price)}</span>
      )}
    </div>
  );
}
