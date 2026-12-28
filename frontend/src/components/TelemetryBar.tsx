import { Activity, Lock, Wifi, WifiOff } from 'lucide-react';
import type { ConnectionStatus } from '../hooks/useRoomSync';

interface TelemetryBarProps {
  status: ConnectionStatus;
  rttMs: number | null;
  driftMs: number | null;
  wakeLockActive: boolean;
  hostConnected: boolean;
  isDark?: boolean;
}

export function TelemetryBar({
  status,
  rttMs,
  driftMs,
  wakeLockActive,
  hostConnected,
  isDark = false,
}: TelemetryBarProps) {
  const statusStyles: Record<ConnectionStatus, string> = isDark
    ? {
        connected: 'border-emerald-500/30 bg-emerald-500/15 text-emerald-300',
        connecting: 'border-amber-500/30 bg-amber-500/15 text-amber-300',
        disconnected: 'border-white/10 bg-white/5 text-zinc-300',
        error: 'border-red-500/30 bg-red-500/15 text-red-300',
      }
    : {
        connected: 'border-emerald-200 bg-emerald-50 text-emerald-700',
        connecting: 'border-amber-200 bg-amber-50 text-amber-700',
        disconnected: 'border-zinc-200 bg-zinc-100 text-zinc-600',
        error: 'border-red-200 bg-red-50 text-red-700',
      };

  const neutralPill = isDark
    ? 'border-white/10 bg-white/5 text-zinc-300'
    : 'border-zinc-200 bg-zinc-50 text-zinc-700';

  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-medium ${statusStyles[status]}`}
      >
        {status === 'connected' ? (
          <Wifi className="w-3 h-3" />
        ) : (
          <WifiOff className="w-3 h-3" />
        )}
        {status}
      </span>

      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 ${neutralPill}`}
      >
        <Activity className="w-3 h-3 opacity-70" />
        {rttMs !== null ? `${rttMs}ms` : '—'}
      </span>

      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 ${neutralPill}`}
      >
        Drift: {driftMs !== null ? `${driftMs > 0 ? '+' : ''}${driftMs}ms` : '—'}
      </span>

      <span
        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 ${
          hostConnected
            ? isDark
              ? 'border-white/20 bg-white text-zinc-900 font-medium'
              : 'border-zinc-300 bg-zinc-900 text-white font-medium'
            : neutralPill
        }`}
      >
        Host: {hostConnected ? 'Online' : 'Waiting'}
      </span>

      {wakeLockActive && (
        <span
          className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 ${
            isDark
              ? 'border-amber-500/30 bg-amber-500/15 text-amber-300'
              : 'border-amber-200 bg-amber-50 text-amber-700'
          }`}
        >
          <Lock className="w-3 h-3" />
          Wake Lock
        </span>
      )}
    </div>
  );
}
