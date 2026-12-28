import { loadExternalScript } from '../lib/loadExternalScript';
import { getStoredSpotifyToken } from '../lib/spotifyAuth';
import type { PlayerAdapter, PlayerAdapterCallbacks } from './types';

interface SpotifySdkPlayer {
  connect(): Promise<boolean>;
  disconnect(): void;
  activateElement?(): Promise<void>;
  setVolume(volume0to1: number): Promise<void>;
  getCurrentState(): Promise<{ position: number; paused: boolean } | null>;
  addListener(event: string, cb: (payload: unknown) => void): void;
}

declare global {
  interface Window {
    Spotify?: {
      Player: new (options: {
        name: string;
        getOAuthToken: (cb: (token: string) => void) => void;
        volume?: number;
      }) => SpotifySdkPlayer;
    };
    onSpotifyWebPlaybackSDKReady?: () => void;
  }
}

let sdkReadyPromise: Promise<void> | null = null;

function ensureSpotifySdk(): Promise<void> {
  if (window.Spotify?.Player) {
    return Promise.resolve();
  }
  if (sdkReadyPromise) {
    return sdkReadyPromise;
  }
  sdkReadyPromise = new Promise<void>((resolve, reject) => {
    const prev = window.onSpotifyWebPlaybackSDKReady;
    window.onSpotifyWebPlaybackSDKReady = () => {
      prev?.();
      resolve();
    };
    loadExternalScript('https://sdk.scdn.co/spotify-player.js').catch((err) => {
      sdkReadyPromise = null;
      reject(err);
    });
  });
  return sdkReadyPromise;
}

export class SpotifySdkAdapter implements PlayerAdapter {
  private container: HTMLElement;
  private callbacks: PlayerAdapterCallbacks;
  private player: SpotifySdkPlayer | null = null;
  private deviceId: string | null = null;
  private readyPromise: Promise<void> | null = null;
  private currentUri = '';

  constructor(container: HTMLElement, callbacks: PlayerAdapterCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    this.container.innerHTML =
      '<div class="rounded-lg border border-emerald-500/30 bg-emerald-950/30 p-3 text-xs text-emerald-200">Spotify Web Playback SDK Active</div>';
  }

  private async ensureConnected(): Promise<void> {
    if (this.readyPromise) {
      await this.readyPromise;
      return;
    }

    const token = getStoredSpotifyToken();
    if (!token) {
      throw new Error('Connect Spotify Premium first to use Spotify SDK.');
    }

    await ensureSpotifySdk();
    if (!window.Spotify?.Player) {
      throw new Error('Spotify Web Playback SDK failed to initialize.');
    }

    this.readyPromise = new Promise<void>((resolve, reject) => {
      const player = new window.Spotify!.Player({
        name: 'SoundSync Multi-Device Player',
        getOAuthToken: (cb) => {
          const latest = getStoredSpotifyToken();
          if (latest) cb(latest);
        },
        volume: 0.9,
      });

      player.addListener('ready', (data) => {
        this.deviceId = (data as { device_id: string }).device_id;
        this.callbacks.onReady?.();
        resolve();
      });
      player.addListener('initialization_error', (err) => {
        reject(new Error((err as { message: string }).message));
      });
      player.addListener('authentication_error', (err) => {
        reject(new Error((err as { message: string }).message));
      });
      player.addListener('account_error', (err) => {
        this.callbacks.onError?.(
          (err as { message: string }).message || 'Spotify Premium required.'
        );
      });

      this.player = player;
      void player.connect();
    });

    await this.readyPromise;
  }

  private async spotifyApi(path: string, method: string, body?: unknown): Promise<void> {
    const token = getStoredSpotifyToken();
    if (!token || !this.deviceId) return;
    const sep = path.includes('?') ? '&' : '?';
    await fetch(`https://api.spotify.com/v1${path}${sep}device_id=${this.deviceId}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
    });
  }

  async load(mediaId: string, startSec = 0, autoplay = false): Promise<void> {
    this.currentUri = mediaId;
    await this.ensureConnected();
    if (autoplay) {
      const isTrack = mediaId.startsWith('spotify:track:');
      await this.spotifyApi('/me/player/play', 'PUT', {
        ...(isTrack ? { uris: [mediaId] } : { context_uri: mediaId }),
        position_ms: Math.floor(startSec * 1000),
      });
    }
  }

  async play(): Promise<void> {
    await this.ensureConnected();
    if (this.currentUri) {
      const isTrack = this.currentUri.startsWith('spotify:track:');
      await this.spotifyApi('/me/player/play', 'PUT', {
        ...(isTrack ? { uris: [this.currentUri] } : { context_uri: this.currentUri }),
      });
    }
  }

  async pause(): Promise<void> {
    await this.spotifyApi('/me/player/pause', 'PUT');
  }

  async seekTo(seconds: number): Promise<void> {
    await this.spotifyApi(
      `/me/player/seek?position_ms=${Math.floor(Math.max(0, seconds) * 1000)}`,
      'PUT'
    );
  }

  async getCurrentTime(): Promise<number> {
    const state = await this.player?.getCurrentState();
    return state ? state.position / 1000 : 0;
  }

  async setVolume(volume0to100: number): Promise<void> {
    await this.player?.setVolume(Math.max(0, Math.min(1, volume0to100 / 100)));
  }

  async unlockAudio(): Promise<void> {
    await this.ensureConnected();
    await this.player?.activateElement?.();
  }

  destroy(): void {
    this.player?.disconnect();
    this.player = null;
    this.deviceId = null;
    this.container.innerHTML = '';
  }
}
