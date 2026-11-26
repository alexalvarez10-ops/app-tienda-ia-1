import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { cn } from '@/utils/cn';

export interface HeroBannerProps {
  className?: string;
}

export function HeroBanner({ className }: HeroBannerProps) {
  return (
    <section
      className={cn(
        'relative w-full overflow-hidden bg-gradient-to-br from-black via-neutral-900 to-neutral-700 text-white',
        className
      )}
    >
      {/* Editorial geometric / gradient layers */}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/90 via-black/60 to-transparent" />
      <div className="pointer-events-none absolute -right-24 -top-24 h-96 w-96 rounded-full bg-beige/10 blur-3xl" />
      <div className="pointer-events-none absolute bottom-0 right-0 h-full w-1/2 bg-gradient-to-l from-beige/15 via-transparent to-transparent" />

      <div className="relative mx-auto flex min-h-[520px] max-w-7xl flex-col justify-between px-4 py-14 sm:min-h-[600px] sm:px-6 lg:px-8 lg:py-20">
        {/* Top editorial tag */}
        <div className="flex items-center justify-between border-b border-white/15 pb-4 text-[11px] font-medium uppercase tracking-[0.25em] text-white/75">
          <span>Editorial Lookbook</span>
          <span>F/W 2024</span>
        </div>

        {/* Main Hero Copy */}
        <div className="my-auto max-w-2xl py-10">
          <span className="inline-block bg-beige px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.2em] text-black">
            F/W 2024 · Edición Limitada
          </span>

          <h1 className="mt-5 text-4xl font-extrabold uppercase leading-[0.95] tracking-tight sm:text-6xl lg:text-7xl">
            NUEVA
            <br />
            COLECCIÓN
          </h1>

          <p className="mt-5 max-w-lg text-sm leading-relaxed text-gray-300 sm:text-base">
            Siluetas minimalistas, tejidos nobles en lana y algodón orgánico.
            Diseño atemporal pensado para el armario contemporáneo.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <Link
              to="/tienda/category/novedades"
              className="inline-flex items-center gap-3 bg-white px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.2em] text-black transition-all duration-200 hover:bg-beige"
            >
              Ver colección
              <ArrowRight className="h-4 w-4" />
            </Link>

            <Link
              to="/tienda/category/rebajas"
              className="inline-flex items-center gap-2 border border-white/40 px-7 py-3.5 text-xs font-semibold uppercase tracking-[0.2em] text-white transition-colors duration-200 hover:border-white hover:bg-white/10"
            >
              Rebajas hasta -40%
            </Link>
          </div>
        </div>

        {/* Bottom editorial strip */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-4 text-xs text-white/60">
          <span>01 / Sastrería Estructurada</span>
          <span>02 / Esenciales en Beige &amp; Negro</span>
          <span>03 / Envíos 24-48h</span>
        </div>
      </div>
    </section>
  );
}
