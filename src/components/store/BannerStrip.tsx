import { cn } from '@/utils/cn';

export interface BannerStripProps {
  className?: string;
}

export function BannerStrip({ className }: BannerStripProps) {
  return (
    <div
      className={cn(
        'w-full bg-black text-white py-2 px-4 text-center text-[11px] sm:text-xs font-medium tracking-wider uppercase',
        className
      )}
    >
      <p className="truncate">
        Envío gratis en pedidos +50€ &nbsp;|&nbsp; Devoluciones gratis &nbsp;|&nbsp; Nueva colección disponible
      </p>
    </div>
  );
}
