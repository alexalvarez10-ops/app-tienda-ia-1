import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface BreadcrumbItem {
  label: string;
  to?: string;
}

export interface BreadcrumbProps {
  items: BreadcrumbItem[];
  className?: string;
}

export function Breadcrumb({ items, className }: BreadcrumbProps) {
  return (
    <nav
      aria-label="Breadcrumb"
      className={cn('flex items-center flex-wrap gap-1.5 text-xs text-gray-500', className)}
    >
      <Link to="/tienda" className="hover:text-black transition-colors uppercase tracking-wider">
        Inicio
      </Link>
      {items.map((item, idx) => {
        const isLast = idx === items.length - 1;
        return (
          <span key={`${item.label}-${idx}`} className="inline-flex items-center gap-1.5">
            <ChevronRight className="h-3.5 w-3.5 text-gray-400" />
            {item.to && !isLast ? (
              <Link
                to={item.to}
                className="hover:text-black transition-colors uppercase tracking-wider"
              >
                {item.label}
              </Link>
            ) : (
              <span className="font-medium text-black uppercase tracking-wider">
                {item.label}
              </span>
            )}
          </span>
        );
      })}
    </nav>
  );
}
