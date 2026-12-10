import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, Cloud, CloudOff, LayoutDashboard, Monitor, Store, UserCheck } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import { useTPVStore } from '@/store/tpvStore';

export default function TPVHeader() {
  const user = useAuthStore((s) => s.user);
  const inventorySynced = useTPVStore((s) => s.inventorySynced);
  const syncStatusMessage = useTPVStore((s) => s.syncStatusMessage);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const formattedDate = now.toLocaleDateString('es-ES', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const formattedTime = now.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  const cashierName = user?.name || 'Cajero Demo';

  return (
    <header className="bg-black text-white border-b border-gray-800 px-4 lg:px-6 h-14 flex items-center justify-between gap-3 shrink-0">
      {/* Left: Brand & Mode badge */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2">
          <Monitor className="w-5 h-5 text-white shrink-0" />
          <span className="font-bold text-sm sm:text-base tracking-wider uppercase truncate">
            FASHION STORE — TPV
          </span>
        </div>
        <span className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 uppercase">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
          MODO PUNTO DE VENTA
        </span>
        <span
          title={
            inventorySynced
              ? 'Stock sincronizado en tiempo real entre todos los TPV y dispositivos vía Firebase'
              : syncStatusMessage ?? 'Sincronización instantánea entre pestañas activas'
          }
          className={`hidden xl:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium border ${
            inventorySynced
              ? 'bg-sky-500/15 text-sky-300 border-sky-500/30'
              : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
          }`}
        >
          {inventorySynced ? (
            <Cloud className="w-3 h-3" />
          ) : (
            <CloudOff className="w-3 h-3" />
          )}
          <span>
            {inventorySynced
              ? 'Stock compartido'
              : syncStatusMessage?.includes('VITE_FIREBASE_DATABASE_URL')
              ? 'Configura Firebase'
              : 'Sync local'}
          </span>
        </span>
      </div>

      {/* Center: Live Date & Time */}
      <div className="hidden sm:flex items-center gap-2 text-xs text-gray-300 bg-gray-900 px-3 py-1.5 rounded-md border border-gray-800 tabular-nums">
        <Clock className="w-3.5 h-3.5 text-gray-400" />
        <span className="capitalize">{formattedDate}</span>
        <span className="text-gray-600">|</span>
        <span className="font-semibold text-white">{formattedTime}</span>
      </div>

      {/* Right: Cashier & navigation */}
      <div className="flex items-center gap-2 shrink-0">
        <div className="hidden lg:flex items-center gap-1.5 text-xs text-gray-300">
          <UserCheck className="w-4 h-4 text-gray-400" />
          <span className="text-gray-400">Cajero:</span>
          <span className="font-medium text-white">{cashierName}</span>
        </div>

        <Link
          to="/admin"
          className="inline-flex items-center gap-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-md transition-colors border border-white/15"
        >
          <LayoutDashboard className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Administración</span>
          <span className="sm:hidden">Admin</span>
        </Link>
        <Link
          to="/tienda"
          className="inline-flex items-center gap-1.5 text-xs font-medium bg-white/10 hover:bg-white/20 text-white px-3 py-1.5 rounded-md transition-colors border border-white/15"
        >
          <Store className="w-3.5 h-3.5" />
          <span>Tienda</span>
        </Link>
      </div>
    </header>
  );
}
