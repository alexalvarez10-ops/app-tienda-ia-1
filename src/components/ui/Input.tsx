import React from 'react';
import { Search, X } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  isSearch?: boolean;
  onClear?: () => void;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      className,
      label,
      error,
      leftIcon,
      isSearch = false,
      onClear,
      value,
      id,
      ...props
    },
    ref
  ) => {
    const inputId = id ?? (label ? label.toLowerCase().replace(/\s+/g, '-') : undefined);
    const hasLeftIcon = isSearch || Boolean(leftIcon);
    const showClear = Boolean(onClear && value && String(value).length > 0);

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-gray-700"
          >
            {label}
          </label>
        )}
        <div className="relative flex items-center">
          {hasLeftIcon && (
            <span className="pointer-events-none absolute left-3.5 text-gray-400">
              {leftIcon ?? <Search className="h-4 w-4" />}
            </span>
          )}
          <input
            ref={ref}
            id={inputId}
            value={value}
            className={cn(
              'w-full border border-gray-300 bg-white py-2.5 text-sm text-gray-900 placeholder:text-gray-400 transition-colors duration-200 focus:border-black focus:outline-none',
              hasLeftIcon ? 'pl-10' : 'pl-3.5',
              showClear ? 'pr-9' : 'pr-3.5',
              error && 'border-red-600 focus:border-red-600',
              className
            )}
            {...props}
          />
          {showClear && (
            <button
              type="button"
              onClick={onClear}
              aria-label="Limpiar búsqueda"
              className="absolute right-3 text-gray-400 hover:text-black transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {error && <p className="mt-1 text-xs text-red-600">{error}</p>}
      </div>
    );
  }
);

Input.displayName = 'Input';
