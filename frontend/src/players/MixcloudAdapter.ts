import { loadExternalScript } from '../lib/loadExternalScript';
import type { PlayerAdapter, PlayerAdapterCallbacks } from './types';

interface MixcloudWidgetInstance {
  ready: Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  seek(seconds: number): Promise<boolean>;
  getPosition(): Promise<number>;
  setVolume?(volume0to1: number): Promise<void>;
  events: {
    play: { on(cb: () => void): void };
    pause: { on(cb: () => void): void };
    progress: { on(cb: (position: number, duration: number) => void): void };
  };
}

declare global {
  interface Window {
    Mixcloud?: {
      PlayerWidget: (iframe: HTMLIFrameElement) => MixcloudWidgetInstance;
    };
  }
}

export class MixcloudAdapter implements PlayerAdapter {
  private container: HTMLElement;
  private callbacks: PlayerAdapterCallbacks;
  private widget: MixcloudWidgetInstance | null = null;
  private lastPositionSec = 0;

  constructor(container: HTMLElement, callbacks: PlayerAdapterCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
  }

  async load(mediaId: string, startSec = 0, autoplay = false): Promise<void> {
    await loadExternalScript('https://widget.mixcloud.com/media/js/widgetApi.js');
    if (!window.Mixcloud?.PlayerWidget) {
      this.callbacks.onError?.('Mixcloud Widget API failed to load.');
      return;
    }

    // Keep Mixcloud widget visible as required by Mixcloud Widget API terms
    this.container.innerHTML = '';
    const iframe = document.createElement('iframe');
    iframe.width = '100%';
    iframe.height = '120';
    iframe.allow = 'autoplay';
    iframe.src = `https://www.mixcloud.com/widget/iframe/?hide_cover=1&autoplay=${autoplay ? '1' : '0'}&feed=${encodeURIComponent(mediaId)}`;
    iframe.className = 'w-full rounded-lg border-0';
    this.container.appendChild(iframe);

    const widget = window.Mixcloud.PlayerWidget(iframe);
    this.widget = widget;
    await widget.ready;

    widget.events.play.on(() => {
      this.callbacks.onPlay?.(this.lastPositionSec);
    });
    widget.events.pause.on(() => {
      this.callbacks.onPause?.(this.lastPositionSec);
    });
    widget.events.progress.on((position) => {
      this.lastPositionSec = position;
      this.callbacks.onTimeUpdate?.(position);
    });

    if (startSec > 0) {
      await widget.seek(startSec);
    }
    this.callbacks.onReady?.();
  }

  async play(): Promise<void> {
    if (!this.widget) return;
    await this.widget.ready;
    await this.widget.play();
  }

  async pause(): Promise<void> {
    if (!this.widget) return;
    await this.widget.ready;
    await this.widget.pause();
  }

  async seekTo(seconds: number): Promise<void> {
    if (!this.widget) return;
    await this.widget.ready;
    await this.widget.seek(Math.max(0, seconds));
  }

  async getCurrentTime(): Promise<number> {
    if (!this.widget) return 0;
    await this.widget.ready;
    return this.widget.getPosition();
  }

  async setVolume(volume0to100: number): Promise<void> {
    if (!this.widget?.setVolume) return;
    await this.widget.ready;
    await this.widget.setVolume(Math.max(0, Math.min(1, volume0to100 / 100)));
  }

  async unlockAudio(): Promise<void> {
    await this.play();
  }

  destroy(): void {
    this.widget = null;
    this.container.innerHTML = '';
  }
}
