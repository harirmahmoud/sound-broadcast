import type { PlayerAdapter, PlayerAdapterCallbacks } from './types';

export class DirectAudioAdapter implements PlayerAdapter {
  private container: HTMLElement;
  private callbacks: PlayerAdapterCallbacks;
  private audio: HTMLAudioElement;
  private audioCtx: AudioContext | null = null;
  private delayNode: DelayNode | null = null;
  private gainNode: GainNode | null = null;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private volume0to100 = 100;
  private delayMs = 0;

  constructor(container: HTMLElement, callbacks: PlayerAdapterCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;

    this.container.innerHTML = '';
    this.audio = document.createElement('audio');
    this.audio.controls = true;
    this.audio.preload = 'auto';
    this.audio.crossOrigin = 'anonymous';
    this.audio.className = 'w-full mt-2';
    this.container.appendChild(this.audio);

    this.audio.addEventListener('canplay', () => {
      this.callbacks.onReady?.();
    });
    this.audio.addEventListener('play', () => {
      this.callbacks.onPlay?.(this.audio.currentTime || 0);
    });
    this.audio.addEventListener('pause', () => {
      this.callbacks.onPause?.(this.audio.currentTime || 0);
    });
    this.audio.addEventListener('seeked', () => {
      this.callbacks.onSeek?.(this.audio.currentTime || 0);
    });
    this.audio.addEventListener('error', () => {
      this.callbacks.onError?.('Failed to load direct audio URL.');
    });
  }

  private ensureAudioGraph(): void {
    if (this.audioCtx) return;
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;

    this.audioCtx = new AudioCtx();
    this.delayNode = this.audioCtx.createDelay(0.5);
    this.delayNode.delayTime.value = this.delayMs / 1000;
    this.gainNode = this.audioCtx.createGain();
    this.gainNode.gain.value = this.volume0to100 / 100;

    try {
      this.sourceNode = this.audioCtx.createMediaElementSource(this.audio);
      this.sourceNode
        .connect(this.delayNode)
        .connect(this.gainNode)
        .connect(this.audioCtx.destination);
    } catch {
      // Fallback to native HTMLAudioElement volume if CORS blocks WebAudio graph
      this.audio.volume = this.volume0to100 / 100;
    }
  }

  async load(mediaId: string, startSec = 0, autoplay = false): Promise<void> {
    this.audio.src = mediaId;
    this.audio.load();
    if (startSec > 0) {
      this.audio.currentTime = startSec;
    }
    if (autoplay) {
      await this.play();
    }
  }

  async play(): Promise<void> {
    this.ensureAudioGraph();
    if (this.audioCtx?.state === 'suspended') {
      await this.audioCtx.resume();
    }
    await this.audio.play();
  }

  async pause(): Promise<void> {
    this.audio.pause();
  }

  async seekTo(seconds: number): Promise<void> {
    this.audio.currentTime = Math.max(0, seconds);
  }

  async getCurrentTime(): Promise<number> {
    return this.audio.currentTime || 0;
  }

  async setVolume(volume0to100: number): Promise<void> {
    this.volume0to100 = Math.max(0, Math.min(100, volume0to100));
    if (this.gainNode) {
      this.gainNode.gain.value = this.volume0to100 / 100;
    } else {
      this.audio.volume = this.volume0to100 / 100;
    }
  }

  setDelayMs(delayMs: number): void {
    this.delayMs = Math.max(0, Math.min(500, delayMs));
    if (this.delayNode) {
      this.delayNode.delayTime.value = this.delayMs / 1000;
    }
  }

  setPlaybackRate(rate: number): void {
    this.audio.playbackRate = Math.max(0.5, Math.min(2.0, rate));
  }

  async unlockAudio(): Promise<void> {
    this.ensureAudioGraph();
    if (this.audioCtx?.state === 'suspended') {
      await this.audioCtx.resume();
    }
  }

  destroy(): void {
    this.audio.pause();
    this.audio.src = '';
    try {
      this.sourceNode?.disconnect();
      this.delayNode?.disconnect();
      this.gainNode?.disconnect();
      void this.audioCtx?.close();
    } catch {
      // Ignore cleanup errors
    }
    this.container.innerHTML = '';
  }
}
