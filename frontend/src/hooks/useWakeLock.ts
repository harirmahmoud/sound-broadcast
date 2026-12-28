import { useEffect, useRef, useState } from 'react';

interface WakeLockSentinelLike {
  released: boolean;
  release(): Promise<void>;
}

export function useWakeLock(enabled: boolean): boolean {
  const [active, setActive] = useState(false);
  const sentinelRef = useRef<WakeLockSentinelLike | null>(null);

  useEffect(() => {
    if (!enabled) {
      void sentinelRef.current?.release();
      sentinelRef.current = null;
      setActive(false);
      return;
    }

    let cancelled = false;

    const acquire = async () => {
      const nav = navigator as Navigator & {
        wakeLock?: { request(type: 'screen'): Promise<WakeLockSentinelLike> };
      };
      if (!nav.wakeLock || cancelled) return;
      try {
        const sentinel = await nav.wakeLock.request('screen');
        if (cancelled) {
          await sentinel.release();
          return;
        }
        sentinelRef.current = sentinel;
        setActive(true);
      } catch {
        setActive(false);
      }
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible' && enabled) {
        void acquire();
      }
    };

    void acquire();
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      void sentinelRef.current?.release();
      sentinelRef.current = null;
      setActive(false);
    };
  }, [enabled]);

  return active;
}
