import { loadExternalScript } from '../lib/loadExternalScript';
import type { PlayerAdapter, PlayerAdapterCallbacks } from './types';

interface YTPlayerInstance {
  loadVideoById(options: { videoId: string; startSeconds?: number }): void;
  cueVideoById(options: { videoId: string; startSeconds?: number }): void;
  playVideo(): void;
  pauseVideo(): void;
  seekTo(seconds: number, allowSeekAhead: boolean): void;
  getCurrentTime(): number;
  setVolume(volume: number): void;
  destroy(): void;
}

interface YTGlobal {
  Player: new (
    element: HTMLElement | string,
    options: {
      height?: string | number;
      width?: string | number;
      videoId?: string;
      playerVars?: Record<string, string | number>;
      events?: {
        onReady?: () => void;
        onStateChange?: (event: { data: number }) => void;
        onError?: (event: { data: number }) => void;
      };
    }
  ) => YTPlayerInstance;
  PlayerState: {
    PLAYING: number;
    PAUSED: number;
    ENDED: number;
    BUFFERING: number;
  };
}

declare global {
  interface Window {
    YT?: YTGlobal;
    onYouTubeIframeAPIReady?: () => void;
  }
}

let ytApiPromise: Promise<YTGlobal> | null = null;

function ensureYouTubeApi(): Promise<YTGlobal> {
  if (window.YT?.Player) {
    return Promise.resolve(window.YT);
  }
  if (ytApiPromise) {
    return ytApiPromise;
  }

  ytApiPromise = new Promise<YTGlobal>((resolve, reject) => {
    const prevCallback = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prevCallback?.();
      if (window.YT) {
        resolve(window.YT);
      } else {
        reject(new Error('YouTube IFrame API failed to initialize.'));
      }
    };
    loadExternalScript('https://www.youtube.com/iframe_api').catch((err) => {
      ytApiPromise = null;
      reject(err);
    });
  });

  return ytApiPromise;
}

export class YouTubeAdapter implements PlayerAdapter {
  private container: HTMLElement;
  private callbacks: PlayerAdapterCallbacks;
  private player: YTPlayerInstance | null = null;
  private readyPromise: Promise<void> | null = null;
  private destroyed = false;

  constructor(container: HTMLElement, callbacks: PlayerAdapterCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
  }

  async load(mediaId: string, startSec = 0, autoplay = false): Promise<void> {
    const YT = await ensureYouTubeApi();
    if (this.destroyed) return;

    if (this.player && this.readyPromise) {
      await this.readyPromise;
      if (autoplay) {
        this.player.loadVideoById({ videoId: mediaId, startSeconds: startSec });
      } else {
        this.player.cueVideoById({ videoId: mediaId, startSeconds: startSec });
      }
      return;
    }

    this.container.innerHTML = '';
    const mount = document.createElement('div');
    mount.className = 'w-full aspect-video min-h-[260px]';
    this.container.appendChild(mount);

    this.readyPromise = new Promise<void>((resolve) => {
      this.player = new YT.Player(mount, {
        width: '100%',
        height: '100%',
        videoId: mediaId,
        playerVars: {
          autoplay: autoplay ? 1 : 0,
          start: Math.floor(startSec),
          controls: 1,
          fs: 1,
          playsinline: 1,
          rel: 0,
          origin: window.location.origin,
        },
        events: {
          onReady: () => {
            this.callbacks.onReady?.();
            resolve();
          },
          onStateChange: (event) => {
            const pos = this.player?.getCurrentTime() ?? 0;
            if (event.data === YT.PlayerState.PLAYING) {
              this.callbacks.onPlay?.(pos);
            } else if (event.data === YT.PlayerState.PAUSED) {
              this.callbacks.onPause?.(pos);
            }
          },
          onError: (event) => {
            this.callbacks.onError?.(`YouTube player error (code ${event.data}).`);
          },
        },
      });
    });

    await this.readyPromise;
  }

  async play(): Promise<void> {
    await this.readyPromise;
    this.player?.playVideo();
  }

  async pause(): Promise<void> {
    await this.readyPromise;
    this.player?.pauseVideo();
  }

  async seekTo(seconds: number): Promise<void> {
    await this.readyPromise;
    this.player?.seekTo(Math.max(0, seconds), true);
  }

  async getCurrentTime(): Promise<number> {
    await this.readyPromise;
    return this.player?.getCurrentTime() ?? 0;
  }

  async setVolume(volume0to100: number): Promise<void> {
    await this.readyPromise;
    this.player?.setVolume(Math.max(0, Math.min(100, volume0to100)));
  }

  async unlockAudio(): Promise<void> {
    await this.readyPromise;
    this.player?.playVideo();
  }

  destroy(): void {
    this.destroyed = true;
    try {
      this.player?.destroy();
    } catch {
      // Ignore cleanup errors
    }
    this.player = null;
    this.container.innerHTML = '';
  }
}
