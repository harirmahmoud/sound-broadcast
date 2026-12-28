export interface PlayerAdapterCallbacks {
  onReady?: () => void;
  onPlay?: (positionSec: number) => void;
  onPause?: (positionSec: number) => void;
  onSeek?: (positionSec: number) => void;
  onTimeUpdate?: (positionSec: number) => void;
  onError?: (message: string) => void;
}

export interface PlayerAdapter {
  load(mediaId: string, startSec?: number, autoplay?: boolean): Promise<void>;
  play(): Promise<void>;
  pause(): Promise<void>;
  seekTo(seconds: number): Promise<void>;
  getCurrentTime(): Promise<number>;
  setVolume(volume0to100: number): Promise<void>;
  setPlaybackRate?(rate: number): void;
  unlockAudio?(): Promise<void>;
  setDelayMs?(delayMs: number): void;
  destroy(): void;
}
