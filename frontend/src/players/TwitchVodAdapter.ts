import { loadExternalScript } from '../lib/loadExternalScript';
import type { PlayerAdapter, PlayerAdapterCallbacks } from './types';

interface TwitchPlayerInstance {
  play(): void;
  pause(): void;
  seek(timestampSec: number): void;
  getCurrentTime(): number;
  setVolume(volume0to1: number): void;
}

interface TwitchEmbedInstance {
  addEventListener(event: string, cb: () => void): void;
  getPlayer(): TwitchPlayerInstance;
}

declare global {
  interface Window {
    Twitch?: {
      Embed: (new (
        element: HTMLElement,
        options: {
          width: string | number;
          height: string | number;
          video: string;
          parent: string[];
          autoplay?: boolean;
          muted?: boolean;
        }
      ) => TwitchEmbedInstance) & {
        VIDEO_READY: string;
        VIDEO_PLAY: string;
        VIDEO_PAUSE: string;
      };
    };
  }
}

export class TwitchVodAdapter implements PlayerAdapter {
  private container: HTMLElement;
  private callbacks: PlayerAdapterCallbacks;
  private player: TwitchPlayerInstance | null = null;
  private readyPromise: Promise<void> | null = null;

  constructor(container: HTMLElement, callbacks: PlayerAdapterCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
  }

  async load(mediaId: string, startSec = 0, autoplay = false): Promise<void> {
    await loadExternalScript('https://embed.twitch.tv/embed/v1.js');
    if (!window.Twitch?.Embed) {
      this.callbacks.onError?.('Twitch Embed SDK failed to load.');
      return;
    }

    this.container.innerHTML = '';
    const mount = document.createElement('div');
    mount.className = 'w-full';
    this.container.appendChild(mount);

    const EmbedCtor = window.Twitch.Embed;
    const embed = new EmbedCtor(mount, {
      width: '100%',
      height: 360,
      video: mediaId,
      parent: [window.location.hostname],
      autoplay,
    });

    this.readyPromise = new Promise<void>((resolve) => {
      embed.addEventListener(EmbedCtor.VIDEO_READY, () => {
        this.player = embed.getPlayer();
        if (startSec > 0) {
          this.player.seek(startSec);
        }
        this.callbacks.onReady?.();
        resolve();
      });
    });

    embed.addEventListener(EmbedCtor.VIDEO_PLAY, () => {
      this.callbacks.onPlay?.(this.player?.getCurrentTime() ?? 0);
    });
    embed.addEventListener(EmbedCtor.VIDEO_PAUSE, () => {
      this.callbacks.onPause?.(this.player?.getCurrentTime() ?? 0);
    });

    await this.readyPromise;
  }

  async play(): Promise<void> {
    await this.readyPromise;
    this.player?.play();
  }

  async pause(): Promise<void> {
    await this.readyPromise;
    this.player?.pause();
  }

  async seekTo(seconds: number): Promise<void> {
    await this.readyPromise;
    this.player?.seek(Math.max(0, seconds));
  }

  async getCurrentTime(): Promise<number> {
    await this.readyPromise;
    return this.player?.getCurrentTime() ?? 0;
  }

  async setVolume(volume0to100: number): Promise<void> {
    await this.readyPromise;
    this.player?.setVolume(Math.max(0, Math.min(1, volume0to100 / 100)));
  }

  async unlockAudio(): Promise<void> {
    await this.readyPromise;
    this.player?.play();
  }

  destroy(): void {
    this.player = null;
    this.container.innerHTML = '';
  }
}
