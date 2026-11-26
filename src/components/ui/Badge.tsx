import React from 'react';
import { cn } from '@/utils/cn';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: 'new' | 'sale' | 'default' | 'beige' | 'outline';
  colorHex?: string;
}

const variantClasses: Record<NonNullable<BadgeProps['variant']>, string> = {
  new: 'bg-black text-white',
  sale: 'bg-red-600 text-white',
  default: 'bg-gray-100 text-gray-900',
  beige: 'bg-beige text-black',
  outline: 'bg-white text-black border border-gray-300',
};

export function Badge({
  variant = 'default',
  colorHex,
  className,
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider leading-tight',
        variantClasses[variant],
        className
      )}
      {...props}
    >
      {colorHex && (
        <span
          className="h-2.5 w-2.5 rounded-full border border-black/20 shrink-0"
          style={{ backgroundColor: colorHex }}
        />
      )}
      {children}
    </span>
  );
}
