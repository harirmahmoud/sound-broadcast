import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Link2,
  LogOut,
  MonitorSpeaker,
  Moon,
  Pause,
  Play,
  QrCode,
  RotateCcw,
  RotateCw,
  Search,
  Sun,
  Volume2,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useRoomSync } from '../hooks/useRoomSync';
import { useWakeLock } from '../hooks/useWakeLock';
import { useWebRtcP2P } from '../hooks/useWebRtcP2P';
import { getHttpBaseUrl } from '../lib/backendUrl';
import { parseMediaUrl } from '../lib/mediaParser';
import {
  PLATFORM_CATALOG,
  type PlatformTabId,
  resolveProviderForTab,
} from '../lib/platformCatalog';
import { PLATFORM_THEMES } from '../lib/platformThemes';
import {
  getStoredSpotifyToken,
  isSpotifySdkConfigured,
  startSpotifyPkceLogin,
} from '../lib/spotifyAuth';
import { createPlayerAdapter } from '../players/createPlayerAdapter';
import type { PlayerAdapter } from '../players/types';
import type { MediaProvider, Role, ServerMessage } from '../types/signaling';
import { TelemetryBar } from './TelemetryBar';

const NUDGE_STORAGE_KEY = 'sound_sync_nudge_ms';
const THEME_STORAGE_KEY = 'sound_sync_theme';

interface YouTubeSearchItem {
  video_id: string;
  title: string;
  channel: string;
  duration: string;
  thumbnail: string;
}

interface RoomViewProps {
  roomId: string;
  role: Role;
  onLeave: () => void;
}

function providerToTab(provider: MediaProvider | undefined): PlatformTabId {
  if (!provider) return 'youtube';
  if (provider === 'spotify_embed' || provider === 'spotify_sdk') return 'spotify';
  return provider;
}

export function RoomView({ roomId, role, onLeave }: RoomViewProps) {
  const [isDark, setIsDark] = useState<boolean>(() => {
    return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
  });
  const [mode, setMode] = useState<'synced_media' | 'live_webrtc'>('synced_media');
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformTabId>('youtube');
  const [urlInput, setUrlInput] = useState('');
  const [ytQuery, setYtQuery] = useState('');
  const [ytResults, setYtResults] = useState<YouTubeSearchItem[]>([]);
  const [ytSearching, setYtSearching] = useState(false);
  const [preferSpotifySdk, setPreferSpotifySdk] = useState(false);
  const [parserError, setParserError] = useState<string | null>(null);
  const [providerNotice, setProviderNotice] = useState<string | null>(null);
  const [showQr, setShowQr] = useState(false);
  const [copied, setCopied] = useState(false);

  const [audioUnlocked, setAudioUnlocked] = useState(role === 'host');
  const [volume, setVolume] = useState(100);
  const [nudgeMs, setNudgeMs] = useState<number>(() => {
    const saved = localStorage.getItem(NUDGE_STORAGE_KEY);
    const parsed = saved ? Number(saved) : 0;
    return Number.isFinite(parsed) ? Math.max(-500, Math.min(500, parsed)) : 0;
  });
  const [driftMs, setDriftMs] = useState<number | null>(null);

  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const adapterRef = useRef<PlayerAdapter | null>(null);
  const activeProviderRef = useRef<MediaProvider | null>(null);
  const activeMediaIdRef = useRef<string | null>(null);
  const lastSeekAtRef = useRef<number>(0);
  const lastPlaySyncAtRef = useRef<number>(0);
  const isLocallyPlayingRef = useRef<boolean>(false);
  const lastRemotePlayingRef = useRef<boolean | null>(null);
  const webrtcHandlerRef = useRef<((msg: ServerMessage) => void) | null>(null);

  const {
    status,
    errorMessage,
    hostConnected,
    mediaState,
    rttMs,
    sendJson,
    sendMediaCommand,
    computeTargetSec,
  } = useRoomSync({
    roomId,
    role,
    onWebRtcMessage: (msg) => webrtcHandlerRef.current?.(msg),
  });

  const webrtc = useWebRtcP2P({
    role,
    sendJson,
    volume0to100: volume,
  });
  webrtcHandlerRef.current = (msg) => {
    if (role === 'listener') {
      if (
        msg.type === 'offer' ||
        (msg.type === 'broadcast_control' && msg.action === 'stream_started')
      ) {
        setMode('live_webrtc');
      } else if (
        msg.type === 'broadcast_control' &&
        msg.action === 'stream_stopped'
      ) {
        setMode('synced_media');
      }
    }
    void webrtc.handleSignalingMessage(msg);
  };

  const wakeLockActive = useWakeLock(
    status === 'connected' && (audioUnlocked || webrtc.isStreaming)
  );

  useEffect(() => {
    localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
  }, [isDark]);

  useEffect(() => {
    localStorage.setItem(NUDGE_STORAGE_KEY, String(nudgeMs));
    if (nudgeMs >= 0) {
      adapterRef.current?.setDelayMs?.(nudgeMs);
    }
  }, [nudgeMs]);

  useEffect(() => {
    void adapterRef.current?.setVolume(volume);
  }, [volume]);

  const joinUrl = useMemo(() => {
    const publicBase =
      (import.meta.env.VITE_PUBLIC_URL as string | undefined) ||
      'https://harir.tail76d115.ts.net/';
    const url = new URL(publicBase);
    url.searchParams.set('room', roomId);
    return url.toString();
  }, [roomId]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(joinUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked on insecure origins
    }
  };

  const latestMediaStateRef = useRef(mediaState);
  latestMediaStateRef.current = mediaState;
  const latestNudgeMsRef = useRef(nudgeMs);
  latestNudgeMsRef.current = nudgeMs;
  const audioUnlockedRef = useRef(audioUnlocked);
  audioUnlockedRef.current = audioUnlocked;

  const syncListenerToState = useCallback(
    async (forceSeek = false) => {
      const state = latestMediaStateRef.current;
      if (!state || !adapterRef.current) return;
      if (role === 'listener' && !audioUnlockedRef.current) return;

      const targetSec = computeTargetSec(state, latestNudgeMsRef.current);
      const currentSec = await adapterRef.current.getCurrentTime();
      const driftSec = currentSec - targetSec;
      setDriftMs(Math.round(driftSec * 1000));

      const isDirectAudio = state.provider === 'direct_audio';
      const deadzone = isDirectAudio ? 0.05 : 0.35;
      const now = Date.now();
      const seekCooldownElapsed = now - lastSeekAtRef.current > 12_000;
      const seekLeadSec = !isDirectAudio && state.is_playing ? 0.35 : 0;

      if (isDirectAudio && adapterRef.current.setPlaybackRate) {
        if (Math.abs(driftSec) <= deadzone) {
          adapterRef.current.setPlaybackRate(state.playback_rate);
        } else if (Math.abs(driftSec) <= 0.8 && state.is_playing) {
          const rateOffset = driftSec < 0 ? 1.03 : 0.97;
          adapterRef.current.setPlaybackRate(state.playback_rate * rateOffset);
        } else if (forceSeek || seekCooldownElapsed) {
          adapterRef.current.setPlaybackRate(state.playback_rate);
          lastSeekAtRef.current = now;
          await adapterRef.current.seekTo(targetSec);
        }
      } else if (Math.abs(driftSec) > deadzone && (forceSeek || seekCooldownElapsed)) {
        lastSeekAtRef.current = now;
        await adapterRef.current.seekTo(targetSec + seekLeadSec);
      }

      const prevRemotePlaying = lastRemotePlayingRef.current;
      lastRemotePlayingRef.current = state.is_playing;

      if (state.is_playing && (!isLocallyPlayingRef.current || prevRemotePlaying === false)) {
        await adapterRef.current.play();
      } else if (!state.is_playing && (isLocallyPlayingRef.current || prevRemotePlaying === true)) {
        await adapterRef.current.pause();
      }
    },
    [computeTargetSec, role]
  );

  useEffect(() => {
    if (!mediaState || !playerContainerRef.current) return;

    const needsNewAdapter =
      activeProviderRef.current !== mediaState.provider || !adapterRef.current;
    const needsLoad =
      needsNewAdapter || activeMediaIdRef.current !== mediaState.media_id;

    if (needsNewAdapter) {
      adapterRef.current?.destroy();
      adapterRef.current = createPlayerAdapter(
        mediaState.provider,
        playerContainerRef.current,
        {
          onPlay: (posSec) => {
            isLocallyPlayingRef.current = true;
            if (role === 'host') {
              sendMediaCommand('play', { position_sec: posSec });
              return;
            }
            setAudioUnlocked(true);
            const now = Date.now();
            if (now - lastPlaySyncAtRef.current < 2500) return;
            lastPlaySyncAtRef.current = now;
            const latest = latestMediaStateRef.current;
            if (!latest) return;
            const target = computeTargetSec(latest, latestNudgeMsRef.current);
            void adapterRef.current?.getCurrentTime().then((cur) => {
              const deadzone = latest.provider === 'direct_audio' ? 0.05 : 0.35;
              const lead = latest.provider !== 'direct_audio' && latest.is_playing ? 0.35 : 0;
              if (Math.abs(cur - target) > deadzone) {
                lastSeekAtRef.current = Date.now();
                void adapterRef.current?.seekTo(target + lead);
              }
            });
          },
          onPause: (posSec) => {
            isLocallyPlayingRef.current = false;
            if (role === 'host') {
              sendMediaCommand('pause', { position_sec: posSec });
            }
          },
          onError: (msg) => setParserError(msg),
        }
      );
      activeProviderRef.current = mediaState.provider;
      activeMediaIdRef.current = null;
    }

    if (mediaState.provider === 'spotify_embed') {
      setProviderNotice(
        'Spotify Embed: Unlogged or non-Premium browsers only play short preview clips and only support seeking on episodes.'
      );
    } else if (mediaState.provider === 'twitch_vod') {
      setProviderNotice(
        'Twitch VOD mode: Live Twitch streams cannot be timestamp-synced, only VODs.'
      );
    } else {
      setProviderNotice(null);
    }

    const applyState = async () => {
      if (!adapterRef.current) return;
      await adapterRef.current.setVolume(volume);
      if (latestNudgeMsRef.current >= 0) {
        adapterRef.current.setDelayMs?.(latestNudgeMsRef.current);
      }

      if (needsLoad) {
        if (role === 'listener') {
          setMode('synced_media');
        }
        activeMediaIdRef.current = mediaState.media_id;
        isLocallyPlayingRef.current = false;
        lastRemotePlayingRef.current = mediaState.is_playing;
        const startSec =
          role === 'listener'
            ? computeTargetSec(mediaState, latestNudgeMsRef.current)
            : mediaState.position_sec;
        const autoplay =
          mediaState.is_playing && (role === 'host' || audioUnlockedRef.current);
        lastSeekAtRef.current = Date.now();
        await adapterRef.current.load(mediaState.media_id, startSec, autoplay);
        return;
      }

      if (role === 'listener') {
        await syncListenerToState();
      }
    };

    void applyState();
  }, [computeTargetSec, mediaState, role, syncListenerToState]);

  useEffect(() => {
    if (role !== 'listener' || !mediaState?.is_playing || !audioUnlocked) {
      return;
    }
    const timer = window.setInterval(() => {
      void syncListenerToState();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [audioUnlocked, mediaState?.is_playing, role, syncListenerToState]);

  useEffect(() => {
    if (role !== 'host' || !mediaState?.is_playing) return;
    const timer = window.setInterval(async () => {
      const pos = (await adapterRef.current?.getCurrentTime()) ?? mediaState.position_sec;
      sendMediaCommand('heartbeat', { position_sec: pos });
    }, 3000);
    return () => window.clearInterval(timer);
  }, [mediaState?.is_playing, mediaState?.position_sec, role, sendMediaCommand]);

  useEffect(() => {
    return () => {
      adapterRef.current?.destroy();
      adapterRef.current = null;
    };
  }, []);

  const loadDirectMedia = (
    provider: MediaProvider,
    mediaId: string,
    autoplay = true,
    notice?: string
  ) => {
    setParserError(null);
    setProviderNotice(notice ?? null);
    sendMediaCommand('load', {
      provider,
      media_id: mediaId,
      position_sec: 0,
      is_playing: autoplay,
    });
  };

  const handleYouTubeSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = ytQuery.trim();
    if (!q) return;
    setYtSearching(true);
    setParserError(null);
    try {
      const res = await fetch(
        `${getHttpBaseUrl()}/api/search/youtube?q=${encodeURIComponent(q)}`
      );
      if (!res.ok) {
        throw new Error(`Search failed (${res.status})`);
      }
      const data = (await res.json()) as YouTubeSearchItem[];
      setYtResults(data);
    } catch (err) {
      setParserError(
        err instanceof Error ? err.message : 'YouTube search failed.'
      );
    } finally {
      setYtSearching(false);
    }
  };

  const handleLoadUrl = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) {
      setParserError('Please enter a URL or ID, or pick a track below.');
      return;
    }

    if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('spotify:')) {
      const parsed = parseMediaUrl(trimmed, { preferSpotifySdk });
      if (!parsed.ok) {
        setParserError(parsed.error);
        return;
      }
      loadDirectMedia(
        parsed.media.provider,
        parsed.media.mediaId,
        true,
        parsed.media.notice
      );
      return;
    }

    const provider = resolveProviderForTab(selectedPlatform, preferSpotifySdk);
    if (
      selectedPlatform === 'youtube' ||
      selectedPlatform === 'vimeo' ||
      selectedPlatform === 'twitch_vod' ||
      selectedPlatform === 'mixcloud'
    ) {
      loadDirectMedia(provider, trimmed, true);
      return;
    }

    const parsed = parseMediaUrl(trimmed, { preferSpotifySdk });
    if (!parsed.ok) {
      setParserError(parsed.error);
      return;
    }
    loadDirectMedia(parsed.media.provider, parsed.media.mediaId, true, parsed.media.notice);
  };

  const activeTab =
    role === 'host' ? selectedPlatform : providerToTab(mediaState?.provider);
  const activePlatformDef =
    PLATFORM_CATALOG.find((p) => p.id === activeTab) ?? PLATFORM_CATALOG[0];
  const theme = PLATFORM_THEMES[activeTab];

  const handleHostPlay = async () => {
    const pos =
      (await adapterRef.current?.getCurrentTime()) ?? mediaState?.position_sec ?? 0;
    sendMediaCommand('play', { position_sec: pos });
    await adapterRef.current?.play();
  };

  const handleHostPause = async () => {
    const pos =
      (await adapterRef.current?.getCurrentTime()) ?? mediaState?.position_sec ?? 0;
    await adapterRef.current?.pause();
    sendMediaCommand('pause', { position_sec: pos });
  };

  const handleHostSeekDelta = async (deltaSec: number) => {
    const current =
      (await adapterRef.current?.getCurrentTime()) ?? mediaState?.position_sec ?? 0;
    const next = Math.max(0, current + deltaSec);
    await adapterRef.current?.seekTo(next);
    sendMediaCommand('seek', { position_sec: next });
  };

  const handleStartWebRtc = async (source: 'mic' | 'display') => {
    setParserError(null);
    try {
      await webrtc.startHostStream(source);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'NotAllowedError') {
        setParserError(
          'Audio capture permission was dismissed or blocked. Note: Browsers require HTTPS (or localhost) for tab audio capture.'
        );
      } else {
        setParserError(
          err instanceof Error
            ? err.message
            : 'Could not start WebRTC audio broadcast.'
        );
      }
    }
  };

  const handleUnlockAudio = async () => {
    setAudioUnlocked(true);
    try {
      await adapterRef.current?.unlockAudio?.();
      if (mediaState) {
        const target = computeTargetSec(mediaState, nudgeMs);
        lastSeekAtRef.current = Date.now();
        await adapterRef.current?.seekTo(target);
        if (mediaState.is_playing) {
          await adapterRef.current?.play();
        }
      }
      if (webrtc.remoteAudioRef.current?.srcObject) {
        await webrtc.remoteAudioRef.current.play();
      }
    } catch {
      // Some iframe embeds require a direct tap inside the iframe if blocked
    }
  };

  const supportsTabAudio =
    typeof navigator !== 'undefined' &&
    typeof navigator.mediaDevices?.getDisplayMedia === 'function';

  const spotifyConfigured = isSpotifySdkConfigured();
  const spotifyLoggedIn = Boolean(getStoredSpotifyToken());

  const pageBg = isDark ? theme.darkPageBg : theme.lightPageBg;
  const pageText = isDark ? 'text-[#F1F1F1]' : 'text-[#0F0F0F]';
  const cardBg = isDark ? theme.darkCardBg : 'bg-white';
  const subBg = isDark ? theme.darkSubBg : 'bg-zinc-100';
  const borderCol = isDark ? theme.darkBorder : 'border-zinc-200';
  const mutedText = isDark ? 'text-zinc-400' : 'text-zinc-500';
  const inputBg = isDark
    ? 'bg-[#121212] text-[#F1F1F1] placeholder:text-zinc-500'
    : 'bg-white text-zinc-900 placeholder:text-zinc-400';

  return (
    <div className={`min-h-screen transition-colors ${pageBg} ${pageText}`}>
      {/* Platform-styled Sticky Top Bar */}
      <header className={`sticky top-0 z-20 border-b ${cardBg} ${borderCol}`}>
        <div className="mx-auto max-w-5xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <span
                className={`inline-flex items-center justify-center w-7 h-5 rounded-md text-white text-xs font-bold ${theme.accentBg}`}
              >
                ▶
              </span>
              <span className="text-base font-bold tracking-tight">
                {theme.brandName}
              </span>
            </div>

            <div className={`h-4 w-px ${isDark ? 'bg-white/10' : 'bg-zinc-200'}`} />

            <div className="flex items-center gap-1.5">
              <span className="font-mono text-sm font-bold tracking-wider">
                {roomId}
              </span>
              <span
                className={`rounded-md border px-2 py-0.5 text-[11px] font-medium uppercase ${subBg} ${borderCol} ${mutedText}`}
              >
                {role}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Light mode' : 'Dark mode'}
              className={`inline-flex items-center justify-center rounded-full border p-1.5 cursor-pointer transition ${subBg} ${borderCol}`}
            >
              {isDark ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5 text-zinc-700" />
              )}
            </button>
            {role === 'host' && (
              <button
                type="button"
                onClick={() => setShowQr((v) => !v)}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer transition ${subBg} ${borderCol}`}
              >
                <QrCode className="w-3.5 h-3.5" />
                {showQr ? 'Hide QR' : 'Share Room'}
              </button>
            )}
            <button
              type="button"
              onClick={onLeave}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer transition ${cardBg} ${borderCol}`}
            >
              <LogOut className="w-3.5 h-3.5" />
              Leave
            </button>
          </div>
        </div>

        {/* Platform Switcher Chips (Host) */}
        {role === 'host' && mode === 'synced_media' && (
          <div className="mx-auto max-w-5xl px-4 pb-2.5 flex items-center gap-2 overflow-x-auto">
            {PLATFORM_CATALOG.map((platform) => {
              const active = platform.id === selectedPlatform;
              const pTheme = PLATFORM_THEMES[platform.id];
              return (
                <button
                  key={platform.id}
                  type="button"
                  onClick={() => {
                    setSelectedPlatform(platform.id);
                    setParserError(null);
                  }}
                  className={`shrink-0 rounded-lg border px-3 py-1 text-xs font-medium transition cursor-pointer ${
                    active
                      ? pTheme.pillActive
                      : `${subBg} ${borderCol} ${isDark ? 'text-zinc-300 hover:bg-white/10' : 'text-zinc-700 hover:bg-zinc-200'}`
                  }`}
                >
                  {platform.label}
                </button>
              );
            })}
          </div>
        )}
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5 space-y-4">
        {/* Telemetry & Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TelemetryBar
            status={status}
            rttMs={rttMs}
            driftMs={driftMs}
            wakeLockActive={wakeLockActive}
            hostConnected={hostConnected}
            isDark={isDark}
          />

          <div
            className={`inline-flex rounded-full border p-0.5 text-xs ${cardBg} ${borderCol}`}
          >
            <button
              type="button"
              onClick={() => setMode('synced_media')}
              className={`rounded-full px-3 py-1 font-medium transition cursor-pointer ${
                mode === 'synced_media'
                  ? isDark
                    ? 'bg-white text-zinc-900'
                    : 'bg-zinc-900 text-white'
                  : mutedText
              }`}
            >
              Synced Media
            </button>
            <button
              type="button"
              onClick={() => setMode('live_webrtc')}
              className={`rounded-full px-3 py-1 font-medium transition cursor-pointer ${
                mode === 'live_webrtc'
                  ? isDark
                    ? 'bg-white text-zinc-900'
                    : 'bg-zinc-900 text-white'
                  : mutedText
              }`}
            >
              Desktop Tab Audio
            </button>
          </div>
        </div>

        {errorMessage && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-500">
            {errorMessage}
          </div>
        )}

        {parserError && (
          <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-xs text-red-500">
            {parserError}
          </div>
        )}

        {/* Host Share QR Card */}
        {role === 'host' && showQr && (
          <div
            className={`rounded-2xl border p-4 flex flex-col sm:flex-row items-center gap-4 shadow-xs ${cardBg} ${borderCol}`}
          >
            <div className="rounded-xl border border-zinc-200 bg-white p-2 shrink-0">
              <QRCodeSVG value={joinUrl} size={112} />
            </div>
            <div className="flex-1 space-y-2 text-center sm:text-left">
              <h2 className="text-sm font-semibold">Invite Listeners</h2>
              <p className={`text-xs ${mutedText}`}>
                Scan the QR code or enter room code{' '}
                <span className="font-mono font-bold">{roomId}</span>.
              </p>
              <div className="flex items-center gap-2">
                <input
                  readOnly
                  value={joinUrl}
                  className={`flex-1 rounded-lg border px-3 py-1.5 text-xs ${subBg} ${borderCol}`}
                />
                <button
                  type="button"
                  onClick={handleCopyLink}
                  className={`inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-medium cursor-pointer ${subBg} ${borderCol}`}
                >
                  {copied ? (
                    <Check className="w-3.5 h-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copied ? 'Copied' : 'Copy'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Listener Tap-to-Unlock Audio Gate */}
        {role === 'listener' && !audioUnlocked && (
          <div
            className={`rounded-2xl border p-5 text-center space-y-3 ${
              isDark
                ? 'border-emerald-500/30 bg-emerald-500/10'
                : 'border-emerald-200 bg-emerald-50'
            }`}
          >
            <h2 className="text-base font-semibold">
              Tap to Join &amp; Sync Audio
            </h2>
            <p className={`text-xs ${mutedText}`}>
              Mobile browsers require one tap before synced audio can start.
            </p>
            <button
              type="button"
              onClick={handleUnlockAudio}
              className="w-full sm:w-auto rounded-full bg-emerald-500 hover:bg-emerald-400 px-6 py-2.5 text-sm font-semibold text-zinc-950 transition cursor-pointer"
            >
              Tap to Join &amp; Sync Audio
            </button>
          </div>
        )}

        {/* Synced Media Mode */}
        {mode === 'synced_media' && (
          <div className="space-y-4">
            {/* YouTube-style Pill Search Bar (when on YouTube tab) */}
            {role === 'host' && selectedPlatform === 'youtube' && (
              <form
                onSubmit={handleYouTubeSearch}
                className="flex items-center max-w-2xl mx-auto"
              >
                <input
                  type="text"
                  value={ytQuery}
                  onChange={(e) => setYtQuery(e.target.value)}
                  placeholder="Search YouTube"
                  className={`flex-1 rounded-l-full border px-4 py-2 text-sm focus:border-[#065FD4] focus:outline-none ${inputBg} ${borderCol}`}
                />
                <button
                  type="submit"
                  disabled={ytSearching}
                  aria-label="Search YouTube"
                  className={`rounded-r-full border border-l-0 disabled:opacity-50 px-5 py-2 cursor-pointer flex items-center gap-1.5 text-sm ${subBg} ${borderCol}`}
                >
                  <Search className="w-4 h-4" />
                  {ytSearching ? '...' : ''}
                </button>
              </form>
            )}

            {/* Main Theater Player Card */}
            <section
              className={`rounded-2xl border p-3 sm:p-4 space-y-3 shadow-xs ${cardBg} ${borderCol}`}
            >
              {providerNotice && (
                <div
                  className={`rounded-xl border px-3 py-2 text-xs ${
                    isDark
                      ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                      : 'border-amber-200 bg-amber-50 text-amber-800'
                  }`}
                >
                  {providerNotice}
                </div>
              )}

              <div
                ref={playerContainerRef}
                className={`min-h-[240px] rounded-xl overflow-hidden flex items-center justify-center ${
                  mediaState ? 'bg-black' : `${subBg} border ${borderCol}`
                }`}
              >
                {!mediaState && (
                  <p className={`text-xs px-4 text-center ${mutedText}`}>
                    {role === 'host'
                      ? `Search ${activePlatformDef.label} or pick a track below to start.`
                      : 'Waiting for host to play media...'}
                  </p>
                )}
              </div>

              {/* Host Transport Controls */}
              {role === 'host' && mediaState && (
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void handleHostSeekDelta(-10)}
                      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer ${subBg} ${borderCol}`}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      -10s
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleHostPlay()}
                      className={`inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white cursor-pointer ${theme.accentBg} ${theme.accentHoverBg}`}
                    >
                      <Play className="w-3.5 h-3.5" />
                      Play
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleHostPause()}
                      className={`inline-flex items-center gap-1.5 rounded-full border px-4 py-1.5 text-xs font-semibold cursor-pointer ${subBg} ${borderCol}`}
                    >
                      <Pause className="w-3.5 h-3.5" />
                      Pause
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleHostSeekDelta(10)}
                      className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium cursor-pointer ${subBg} ${borderCol}`}
                    >
                      +10s
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {activePlatformDef.browseUrl && (
                    <a
                      href={activePlatformDef.browseUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className={`text-xs font-medium underline underline-offset-2 ${mutedText}`}
                    >
                      Open {activePlatformDef.label} ↗
                    </a>
                  )}
                </div>
              )}
            </section>

            {/* Host: YouTube Video Grid OR Platform Track List + URL Fallback */}
            {role === 'host' && (
              <section
                className={`rounded-2xl border p-4 space-y-4 shadow-xs ${cardBg} ${borderCol}`}
              >
                {/* YouTube Search Results Grid (looks like YouTube) */}
                {selectedPlatform === 'youtube' && ytResults.length > 0 && (
                  <div className="space-y-2.5">
                    <h3 className="text-sm font-semibold">Search Results</h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                      {ytResults.map((item) => (
                        <button
                          key={item.video_id}
                          type="button"
                          onClick={() =>
                            loadDirectMedia('youtube', item.video_id, true)
                          }
                          className="text-left group cursor-pointer space-y-2"
                        >
                          <div
                            className={`relative aspect-video w-full overflow-hidden rounded-xl ${subBg}`}
                          >
                            {item.thumbnail && (
                              <img
                                src={item.thumbnail}
                                alt=""
                                className="h-full w-full object-cover group-hover:scale-[1.02] transition-transform"
                              />
                            )}
                            {item.duration && (
                              <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[11px] font-medium text-white">
                                {item.duration}
                              </span>
                            )}
                          </div>
                          <div>
                            <p className="text-sm font-medium line-clamp-2 leading-snug">
                              {item.title}
                            </p>
                            <p className={`text-xs mt-0.5 truncate ${mutedText}`}>
                              {item.channel}
                            </p>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Platform Quick-Pick Cards */}
                {activePlatformDef.presets.length > 0 && (
                  <div className="space-y-2">
                    <h3
                      className={`text-xs font-semibold uppercase tracking-wider ${mutedText}`}
                    >
                      {selectedPlatform === 'youtube'
                        ? 'Recommended Streams'
                        : `${activePlatformDef.label} Picks`}
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {activePlatformDef.presets.map((item) => (
                        <button
                          key={item.mediaId}
                          type="button"
                          onClick={() =>
                            loadDirectMedia(
                              resolveProviderForTab(
                                activePlatformDef.id,
                                preferSpotifySdk
                              ),
                              item.mediaId,
                              true
                            )
                          }
                          className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 text-left transition cursor-pointer ${subBg} ${borderCol} hover:opacity-90`}
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold truncate">
                              {item.title}
                            </p>
                            <p className={`text-[11px] truncate ${mutedText}`}>
                              {item.subtitle}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold ${theme.playBadge}`}
                          >
                            Play
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Optional URL / ID Input */}
                <form
                  onSubmit={handleLoadUrl}
                  className={`space-y-2 pt-2 border-t ${borderCol}`}
                >
                  <div className="flex gap-2">
                    <div className="relative flex-1">
                      <Link2 className="w-4 h-4 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={urlInput}
                        onChange={(e) => setUrlInput(e.target.value)}
                        placeholder={activePlatformDef.placeholder}
                        className={`w-full rounded-xl border pl-9 pr-3 py-2 text-sm focus:outline-none ${inputBg} ${borderCol} ${theme.borderFocus}`}
                      />
                    </div>
                    <button
                      type="submit"
                      className={`rounded-xl px-4 py-2 text-sm font-semibold text-white cursor-pointer ${theme.accentBg} ${theme.accentHoverBg}`}
                    >
                      Load
                    </button>
                  </div>

                  {spotifyConfigured && (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-2 text-xs pt-1 ${mutedText}`}
                    >
                      <label className="inline-flex items-center gap-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={preferSpotifySdk}
                          onChange={(e) => setPreferSpotifySdk(e.target.checked)}
                          className="rounded border-zinc-400"
                        />
                        Use Spotify Web Playback SDK (Premium)
                      </label>
                      {!spotifyLoggedIn && (
                        <button
                          type="button"
                          onClick={() => void startSpotifyPkceLogin()}
                          className="rounded-full bg-[#1DB954] px-3 py-1 text-xs font-semibold text-black cursor-pointer"
                        >
                          Connect Spotify Premium
                        </button>
                      )}
                    </div>
                  )}
                </form>
              </section>
            )}
          </div>
        )}

        {/* Desktop Tab Audio (WebRTC P2P) Mode */}
        {mode === 'live_webrtc' && (
          <section
            className={`rounded-2xl border p-4 space-y-4 shadow-xs ${cardBg} ${borderCol}`}
          >
            {role === 'host' ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold">
                    Desktop Tab Audio Broadcast
                  </h2>
                  <span className={`text-xs ${mutedText}`}>
                    Connected peers: {webrtc.peerCount}
                  </span>
                </div>
                {!window.isSecureContext && (
                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-500">
                    HTTPS (or localhost) is required to capture tab audio.
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  {!webrtc.isStreaming ? (
                    supportsTabAudio ? (
                      <button
                        type="button"
                        onClick={() => void handleStartWebRtc('display')}
                        className={`inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-white cursor-pointer ${theme.accentBg} ${theme.accentHoverBg}`}
                      >
                        <MonitorSpeaker className="w-4 h-4" />
                        Broadcast Tab / System Audio
                      </button>
                    ) : (
                      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-500">
                        Mobile browsers do not allow capturing audio from another
                        browser tab. Switch to{' '}
                        <button
                          type="button"
                          onClick={() => setMode('synced_media')}
                          className="underline font-semibold cursor-pointer"
                        >
                          Synced Media
                        </button>{' '}
                        to play YouTube audio directly on all devices in sync.
                      </div>
                    )
                  ) : (
                    <button
                      type="button"
                      onClick={webrtc.stopHostStream}
                      className="inline-flex items-center gap-1.5 rounded-full bg-red-600 hover:bg-red-500 px-4 py-2 text-sm font-semibold text-white cursor-pointer"
                    >
                      Stop Broadcast
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2">
                <h2 className="text-sm font-semibold">Live Audio Stream</h2>
                <p className={`text-xs ${mutedText}`}>
                  Status: {webrtc.remoteStatus}
                </p>
                <audio
                  ref={webrtc.attachRemoteAudioRef}
                  controls
                  autoPlay
                  playsInline
                  className="w-full"
                />
              </div>
            )}
          </section>
        )}

        {/* Device Volume & Sync Nudge Controls */}
        <section
          className={`rounded-2xl border p-4 space-y-4 shadow-xs ${cardBg} ${borderCol}`}
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold flex items-center gap-1.5">
                <Volume2 className={`w-4 h-4 ${mutedText}`} />
                Device Volume
              </span>
              <span className={`font-mono ${mutedText}`}>{volume}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={volume}
              onChange={(e) => setVolume(Number(e.target.value))}
              className="w-full accent-emerald-500"
            />
          </div>

          {role === 'listener' && (
            <div className={`space-y-2 pt-2 border-t ${borderCol}`}>
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold">Per-Device Sync Nudge</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void syncListenerToState(true)}
                    className={`rounded-md border px-2 py-0.5 text-[11px] font-medium cursor-pointer ${subBg} ${borderCol}`}
                  >
                    Re-sync Now
                  </button>
                  <span className="font-mono font-semibold">
                    {nudgeMs > 0 ? `+${nudgeMs}` : nudgeMs} ms
                  </span>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setNudgeMs((v) => Math.max(-500, v - 20))}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-mono cursor-pointer ${subBg} ${borderCol}`}
                >
                  -20ms
                </button>
                <input
                  type="range"
                  min={-500}
                  max={500}
                  step={5}
                  value={nudgeMs}
                  onChange={(e) => setNudgeMs(Number(e.target.value))}
                  className="flex-1 accent-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => setNudgeMs((v) => Math.min(500, v + 20))}
                  className={`rounded-lg border px-2.5 py-1.5 text-xs font-mono cursor-pointer ${subBg} ${borderCol}`}
                >
                  +20ms
                </button>
              </div>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
