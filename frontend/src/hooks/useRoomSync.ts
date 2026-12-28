import { useCallback, useEffect, useRef, useState } from 'react';
import { getWsBaseUrl } from '../lib/backendUrl';
import type {
  MediaCommandAction,
  MediaProvider,
  MediaState,
  Role,
  ServerMessage,
} from '../types/signaling';

export type ConnectionStatus = 'connecting' | 'connected' | 'disconnected' | 'error';

interface ClockSample {
  rtt: number;
  offset: number;
}

interface UseRoomSyncOptions {
  roomId: string;
  role: Role;
  onWebRtcMessage?: (msg: ServerMessage) => void;
}

export function useRoomSync({ roomId, role, onWebRtcMessage }: UseRoomSyncOptions) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [clientId, setClientId] = useState<string | null>(null);
  const [hostConnected, setHostConnected] = useState<boolean>(role === 'host');
  const [mediaState, setMediaState] = useState<MediaState | null>(null);
  const [rttMs, setRttMs] = useState<number | null>(null);
  const [clockOffsetMs, setClockOffsetMs] = useState<number>(0);

  const wsRef = useRef<WebSocket | null>(null);
  const clockOffsetRef = useRef<number>(0);
  const latestRevisionRef = useRef<number>(0);
  const samplesRef = useRef<ClockSample[]>([]);
  const onWebRtcMessageRef = useRef(onWebRtcMessage);
  onWebRtcMessageRef.current = onWebRtcMessage;

  const sendJson = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const runClockSyncBurst = useCallback(() => {
    samplesRef.current = [];
    for (let i = 0; i < 6; i++) {
      window.setTimeout(() => {
        sendJson({ type: 'ping_sync', client_time: Date.now() });
      }, i * 120);
    }
  }, [sendJson]);

  const sendMediaCommand = useCallback(
    (
      action: MediaCommandAction,
      payload?: {
        provider?: MediaProvider;
        media_id?: string;
        is_playing?: boolean;
        position_sec?: number;
        playback_rate?: number;
      }
    ) => {
      sendJson({
        type: 'media_command',
        action,
        ...payload,
      });
    },
    [sendJson]
  );

  const computeTargetSec = useCallback(
    (state: MediaState, userNudgeMs: number): number => {
      const nudgeSec = userNudgeMs / 1000;
      if (!state.is_playing) {
        return Math.max(0, state.position_sec + nudgeSec);
      }
      const serverNowMs = Date.now() + clockOffsetRef.current;
      const elapsedSec = Math.max(0, (serverNowMs - state.server_time_ms) / 1000);
      return Math.max(
        0,
        state.position_sec + elapsedSec * state.playback_rate + nudgeSec
      );
    },
    []
  );

  useEffect(() => {
    const wsUrl = `${getWsBaseUrl()}/ws/${encodeURIComponent(roomId)}/${role}`;
    setStatus('connecting');
    setErrorMessage(null);
    latestRevisionRef.current = 0;

    let disposed = false;
    let ws: WebSocket | null = null;
    let resyncInterval: number | null = null;

    // Defer WebSocket creation by 1 tick so React StrictMode's immediate
    // mount->cleanup->remount cycle cancels cleanly without opening a doomed socket.
    const connectTimer = window.setTimeout(() => {
      if (disposed) return;

      ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (disposed) {
          ws?.close();
          return;
        }
        setStatus('connected');
        runClockSyncBurst();
        resyncInterval = window.setInterval(() => {
          runClockSyncBurst();
        }, 15_000);
      };

      ws.onmessage = (event) => {
        if (disposed) return;
        let msg: ServerMessage;
        try {
          msg = JSON.parse(event.data as string) as ServerMessage;
        } catch {
          return;
        }

        switch (msg.type) {
          case 'welcome':
            setClientId(msg.client_id);
            setHostConnected(msg.host_connected);
            if (
              msg.media_state &&
              msg.media_state.revision > latestRevisionRef.current
            ) {
              latestRevisionRef.current = msg.media_state.revision;
              setMediaState(msg.media_state);
            }
            break;

          case 'host_connected':
            setHostConnected(true);
            break;

          case 'host_disconnected':
            setHostConnected(false);
            onWebRtcMessageRef.current?.(msg);
            break;

          case 'client_joined':
          case 'existing_clients':
            setHostConnected(true);
            onWebRtcMessageRef.current?.(msg);
            break;

          case 'pong_sync': {
            const receiveTime = Date.now();
            const rtt = Math.max(0, receiveTime - msg.client_time);
            const offset = msg.server_time + rtt / 2 - receiveTime;
            samplesRef.current.push({ rtt, offset });

            // Keep lowest 60% RTT samples to discard network jitter outliers
            const sorted = [...samplesRef.current].sort((a, b) => a.rtt - b.rtt);
            const keepCount = Math.max(1, Math.ceil(sorted.length * 0.6));
            const best = sorted.slice(0, keepCount);
            const avgOffset =
              best.reduce((acc, s) => acc + s.offset, 0) / best.length;
            const avgRtt =
              best.reduce((acc, s) => acc + s.rtt, 0) / best.length;

            clockOffsetRef.current = avgOffset;
            setClockOffsetMs(Math.round(avgOffset));
            setRttMs(Math.round(avgRtt));
            break;
          }

          case 'media_state_update':
            if (msg.state.revision > latestRevisionRef.current) {
              latestRevisionRef.current = msg.state.revision;
              setMediaState(msg.state);
              if (role === 'listener') {
                setHostConnected(true);
              }
            }
            break;

          case 'error':
            setErrorMessage(
              typeof msg.detail === 'string'
                ? msg.detail
                : JSON.stringify(msg.detail)
            );
            break;

          default:
            onWebRtcMessageRef.current?.(msg);
            break;
        }
      };

      ws.onclose = (event) => {
        if (resyncInterval !== null) {
          window.clearInterval(resyncInterval);
        }
        if (disposed) return;
        if (event.code >= 4000) {
          setStatus('error');
          setErrorMessage(event.reason || `Connection closed (${event.code})`);
        } else {
          setStatus('disconnected');
        }
      };

      ws.onerror = () => {
        if (disposed) return;
        setStatus('error');
        setErrorMessage(
          'WebSocket connection error. Make sure the FastAPI backend is running on port 8000.'
        );
      };
    }, 0);

    return () => {
      disposed = true;
      window.clearTimeout(connectTimer);
      if (resyncInterval !== null) {
        window.clearInterval(resyncInterval);
      }
      if (ws) {
        if (ws.readyState === WebSocket.OPEN) {
          ws.close();
        } else if (ws.readyState === WebSocket.CONNECTING) {
          ws.onopen = () => ws?.close();
        }
      }
      wsRef.current = null;
    };
  }, [roomId, role, runClockSyncBurst]);

  return {
    status,
    errorMessage,
    clientId,
    hostConnected,
    mediaState,
    rttMs,
    clockOffsetMs,
    sendJson,
    sendMediaCommand,
    computeTargetSec,
  };
}
