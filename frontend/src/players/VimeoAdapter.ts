import VimeoPlayer from '@vimeo/player';
import type { PlayerAdapter, PlayerAdapterCallbacks } from './types';

export class VimeoAdapter implements PlayerAdapter {
  private container: HTMLElement;
  private callbacks: PlayerAdapterCallbacks;
  private player: VimeoPlayer | null = null;

  constructor(container: HTMLElement, callbacks: PlayerAdapterCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
  }

  async load(mediaId: string, startSec = 0, autoplay = false): Promise<void> {
    const numericId = Number(mediaId);
    if (Number.isNaN(numericId)) {
      this.callbacks.onError?.('Invalid Vimeo video ID.');
      return;
    }

    if (this.player) {
      await this.player.loadVideo(numericId);
      if (startSec > 0) {
        await this.player.setCurrentTime(startSec);
      }
      if (autoplay) {
        await this.player.play();
      }
      return;
    }

    this.container.innerHTML = '';
    const mount = document.createElement('div');
    mount.className = 'w-full';
    this.container.appendChild(mount);

    this.player = new VimeoPlayer(mount, {
      id: numericId,
      responsive: true,
      autoplay,
    });

    this.player.on('loaded', () => {
      this.callbacks.onReady?.();
    });
    this.player.on('play', (data) => {
      this.callbacks.onPlay?.(data.seconds ?? 0);
    });
    this.player.on('pause', (data) => {
      this.callbacks.onPause?.(data.seconds ?? 0);
    });
    this.player.on('seeked', (data) => {
      this.callbacks.onSeek?.(data.seconds ?? 0);
    });
    this.player.on('error', (err) => {
      this.callbacks.onError?.(err.message || 'Vimeo player error.');
    });

    await this.player.ready();
    if (startSec > 0) {
      await this.player.setCurrentTime(startSec);
    }
  }

  async play(): Promise<void> {
    await this.player?.play();
  }

  async pause(): Promise<void> {
    await this.player?.pause();
  }

  async seekTo(seconds: number): Promise<void> {
    await this.player?.setCurrentTime(Math.max(0, seconds));
  }

  async getCurrentTime(): Promise<number> {
    if (!this.player) return 0;
    return this.player.getCurrentTime();
  }

  async setVolume(volume0to100: number): Promise<void> {
    await this.player?.setVolume(Math.max(0, Math.min(1, volume0to100 / 100)));
  }

  async unlockAudio(): Promise<void> {
    await this.player?.play();
  }

  destroy(): void {
    void this.player?.destroy();
    this.player = null;
    this.container.innerHTML = '';
  }
}
