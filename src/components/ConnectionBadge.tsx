import React from 'react';
import { Wifi, WifiOff, RefreshCw } from 'lucide-react';
import type { WsStatus } from '../hooks/useAvalonSocket';

interface ConnectionBadgeProps {
  status: WsStatus;
  compact?: boolean;
}

export const ConnectionBadge: React.FC<ConnectionBadgeProps> = ({ status, compact = false }) => {
  const isOk = status === 'connected';
  const isReconnecting = status === 'reconnecting' || status === 'connecting';

  return (
    <div
      title={
        isOk
          ? 'Conexión en tiempo real activa'
          : isReconnecting
            ? 'Reconectando con la partida...'
            : 'Sin conexión'
      }
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium select-none ${
        isOk
          ? 'border-emerald-500/25 bg-emerald-950/40 text-emerald-300'
          : isReconnecting
            ? 'border-amber-500/35 bg-amber-950/50 text-amber-300'
            : 'border-rose-500/35 bg-rose-950/50 text-rose-300'
      }`}
    >
      {isOk ? (
        <Wifi className="w-3.5 h-3.5" />
      ) : isReconnecting ? (
        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
      ) : (
        <WifiOff className="w-3.5 h-3.5" />
      )}
      {!compact && (
        <span className="whitespace-nowrap">
          {isOk ? 'En línea' : isReconnecting ? 'Reconectando…' : 'Desconectado'}
        </span>
      )}
    </div>
  );
};
