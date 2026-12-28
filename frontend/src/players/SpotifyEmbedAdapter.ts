import { loadExternalScript } from '../lib/loadExternalScript';
import type { PlayerAdapter, PlayerAdapterCallbacks } from './types';

interface SpotifyEmbedController {
  loadUri(uri: string): void;
  play(): void;
  pause(): void;
  resume(): void;
  seek(seconds: number): void;
  destroy(): void;
  addListener(
    event: string,
    cb: (e: { data: { isPaused?: boolean; position?: number } }) => void
  ): void;
}

interface SpotifyIFrameApi {
  createController(
    element: HTMLElement,
    options: { uri: string; width?: string | number; height?: string | number },
    callback: (controller: SpotifyEmbedController) => void
  ): void;
}

declare global {
  interface Window {
    onSpotifyIframeApiReady?: (api: SpotifyIFrameApi) => void;
    __spotifyIframeApi?: SpotifyIFrameApi;
  }
}

let spotifyApiPromise: Promise<SpotifyIFrameApi> | null = null;

function ensureSpotifyIframeApi(): Promise<SpotifyIFrameApi> {
  if (window.__spotifyIframeApi) {
    return Promise.resolve(window.__spotifyIframeApi);
  }
  if (spotifyApiPromise) {
    return spotifyApiPromise;
  }

  spotifyApiPromise = new Promise<SpotifyIFrameApi>((resolve, reject) => {
    const prev = window.onSpotifyIframeApiReady;
    window.onSpotifyIframeApiReady = (api) => {
      window.__spotifyIframeApi = api;
      prev?.(api);
      resolve(api);
    };
    loadExternalScript('https://open.spotify.com/embed/iframe-api/v1').catch(
      (err) => {
        spotifyApiPromise = null;
        reject(err);
      }
    );
  });

  return spotifyApiPromise;
}

export class SpotifyEmbedAdapter implements PlayerAdapter {
  private container: HTMLElement;
  private callbacks: PlayerAdapterCallbacks;
  private controller: SpotifyEmbedController | null = null;
  private readyPromise: Promise<void> | null = null;
  private lastPositionSec = 0;
  private isPaused = true;

  constructor(container: HTMLElement, callbacks: PlayerAdapterCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
  }

  async load(mediaId: string, startSec = 0, autoplay = false): Promise<void> {
    const api = await ensureSpotifyIframeApi();

    if (this.controller && this.readyPromise) {
      await this.readyPromise;
      this.controller.loadUri(mediaId);
      if (startSec > 0 && mediaId.startsWith('spotify:episode:')) {
        this.controller.seek(startSec);
      }
      if (autoplay) {
        this.controller.play();
      }
      return;
    }

    this.container.innerHTML = '';
    const mount = document.createElement('div');
    mount.className = 'w-full';
    this.container.appendChild(mount);

    this.readyPromise = new Promise<void>((resolve) => {
      api.createController(
        mount,
        { uri: mediaId, width: '100%', height: 352 },
        (controller) => {
          this.controller = controller;

          controller.addListener('playback_update', (e) => {
            const posSec = (e.data.position ?? 0) / 1000;
            const wasPaused = this.isPaused;
            this.isPaused = Boolean(e.data.isPaused);
            this.lastPositionSec = posSec;
            this.callbacks.onTimeUpdate?.(posSec);

            if (wasPaused && !this.isPaused) {
              this.callbacks.onPlay?.(posSec);
            } else if (!wasPaused && this.isPaused) {
              this.callbacks.onPause?.(posSec);
            }
          });

          if (startSec > 0 && mediaId.startsWith('spotify:episode:')) {
            controller.seek(startSec);
          }
          if (autoplay) {
            controller.play();
          }
          this.callbacks.onReady?.();
          resolve();
        }
      );
    });

    await this.readyPromise;
  }

  async play(): Promise<void> {
    await this.readyPromise;
    if (this.isPaused) {
      this.controller?.resume();
    } else {
      this.controller?.play();
    }
  }

  async pause(): Promise<void> {
    await this.readyPromise;
    this.controller?.pause();
  }

  async seekTo(seconds: number): Promise<void> {
    await this.readyPromise;
    try {
      this.controller?.seek(Math.max(0, seconds));
    } catch {
      // Spotify Embed only supports seeking on episodes
    }
  }

  async getCurrentTime(): Promise<number> {
    return this.lastPositionSec;
  }

  async setVolume(_volume0to100: number): Promise<void> {
    // Spotify Embed iframe does not expose a programmatic volume API
  }

  async unlockAudio(): Promise<void> {
    await this.readyPromise;
    this.controller?.play();
  }

  destroy(): void {
    try {
      this.controller?.destroy();
    } catch {
      // Ignore cleanup errors
    }
    this.controller = null;
    this.container.innerHTML = '';
  }
}
