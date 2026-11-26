import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title?: string;
  children: React.ReactNode;
  fullscreen?: boolean;
  maxWidthClass?: string;
  className?: string;
}

export function Modal({
  isOpen,
  onClose,
  title,
  children,
  fullscreen = false,
  maxWidthClass = 'max-w-2xl',
  className,
}: ModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.style.overflow = originalOverflow;
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs transition-opacity duration-200"
      role="dialog"
      aria-modal="true"
      aria-label={title ?? 'Modal'}
      onClick={onClose}
    >
      <div
        className={cn(
          'relative bg-white text-gray-900 shadow-2xl overflow-y-auto',
          fullscreen
            ? 'h-full w-full p-6 md:p-10'
            : cn('mx-4 max-h-[90vh] w-full p-6', maxWidthClass),
          className
        )}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between border-b border-gray-200 pb-3">
          {title ? (
            <h2 className="text-base font-semibold uppercase tracking-wider text-black">
              {title}
            </h2>
          ) : (
            <span />
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 text-gray-500 hover:bg-gray-100 hover:text-black transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
