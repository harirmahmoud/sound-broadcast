import { loadExternalScript } from '../lib/loadExternalScript';
import type { PlayerAdapter, PlayerAdapterCallbacks } from './types';

interface SCWidgetInstance {
  bind(event: string, listener: (data?: unknown) => void): void;
  load(url: string, options?: Record<string, unknown>): void;
  play(): void;
  pause(): void;
  seekTo(milliseconds: number): void;
  getPosition(callback: (ms: number) => void): void;
  setVolume(volume: number): void;
}

declare global {
  interface Window {
    SC?: {
      Widget: ((iframe: HTMLIFrameElement) => SCWidgetInstance) & {
        Events: {
          READY: string;
          PLAY: string;
          PAUSE: string;
          SEEK: string;
          ERROR: string;
        };
      };
    };
  }
}

export class SoundCloudAdapter implements PlayerAdapter {
  private container: HTMLElement;
  private callbacks: PlayerAdapterCallbacks;
  private widget: SCWidgetInstance | null = null;
  private readyPromise: Promise<void> | null = null;

  constructor(container: HTMLElement, callbacks: PlayerAdapterCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
  }

  async load(mediaId: string, startSec = 0, autoplay = false): Promise<void> {
    await loadExternalScript('https://w.soundcloud.com/player/api.js');
    if (!window.SC?.Widget) {
      this.callbacks.onError?.('SoundCloud Widget API failed to load.');
      return;
    }

    if (this.widget && this.readyPromise) {
      await this.readyPromise;
      this.widget.load(mediaId, {
        auto_play: autoplay,
        visual: true,
        callback: () => {
          if (startSec > 0) {
            this.widget?.seekTo(startSec * 1000);
          }
        },
      });
      return;
    }

    this.container.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.width = '100%';
    iframe.height = '300';
    iframe.allow = 'autoplay';
    iframe.src = `https://w.soundcloud.com/player/?url=${encodeURIComponent(mediaId)}&auto_play=${autoplay ? 'true' : 'false'}&visual=true`;
    iframe.className = 'w-full rounded-lg border-0';
    this.container.appendChild(iframe);

    const widget = window.SC.Widget(iframe);
    this.widget = widget;

    const events = window.SC.Widget.Events;
    this.readyPromise = new Promise<void>((resolve) => {
      widget.bind(events.READY, () => {
        if (startSec > 0) {
          widget.seekTo(startSec * 1000);
        }
        this.callbacks.onReady?.();
        resolve();
      });
    });

    widget.bind(events.PLAY, () => {
      void this.getCurrentTime().then((pos) => this.callbacks.onPlay?.(pos));
    });
    widget.bind(events.PAUSE, () => {
      void this.getCurrentTime().then((pos) => this.callbacks.onPause?.(pos));
    });
    widget.bind(events.SEEK, () => {
      void this.getCurrentTime().then((pos) => this.callbacks.onSeek?.(pos));
    });
    widget.bind(events.ERROR, () => {
      this.callbacks.onError?.('SoundCloud playback error.');
    });

    await this.readyPromise;
  }

  async play(): Promise<void> {
    await this.readyPromise;
    this.widget?.play();
  }

  async pause(): Promise<void> {
    await this.readyPromise;
    this.widget?.pause();
  }

  async seekTo(seconds: number): Promise<void> {
    await this.readyPromise;
    this.widget?.seekTo(Math.max(0, seconds) * 1000);
  }

  async getCurrentTime(): Promise<number> {
    await this.readyPromise;
    return new Promise<number>((resolve) => {
      if (!this.widget) {
        resolve(0);
        return;
      }
      this.widget.getPosition((ms) => resolve((ms || 0) / 1000));
    });
  }

  async setVolume(volume0to100: number): Promise<void> {
    await this.readyPromise;
    this.widget?.setVolume(Math.max(0, Math.min(100, volume0to100)));
  }

  async unlockAudio(): Promise<void> {
    await this.readyPromise;
    this.widget?.play();
  }

  destroy(): void {
    this.widget = null;
    this.container.innerHTML = '';
  }
}
