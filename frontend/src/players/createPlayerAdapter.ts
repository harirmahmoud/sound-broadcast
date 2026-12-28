import type { MediaProvider } from '../types/signaling';
import { DirectAudioAdapter } from './DirectAudioAdapter';
import { MixcloudAdapter } from './MixcloudAdapter';
import { SoundCloudAdapter } from './SoundCloudAdapter';
import { SpotifyEmbedAdapter } from './SpotifyEmbedAdapter';
import { SpotifySdkAdapter } from './SpotifySdkAdapter';
import { TwitchVodAdapter } from './TwitchVodAdapter';
import type { PlayerAdapter, PlayerAdapterCallbacks } from './types';
import { VimeoAdapter } from './VimeoAdapter';
import { YouTubeAdapter } from './YouTubeAdapter';

export function createPlayerAdapter(
  provider: MediaProvider,
  container: HTMLElement,
  callbacks: PlayerAdapterCallbacks = {}
): PlayerAdapter {
  switch (provider) {
    case 'youtube':
      return new YouTubeAdapter(container, callbacks);
    case 'soundcloud':
      return new SoundCloudAdapter(container, callbacks);
    case 'mixcloud':
      return new MixcloudAdapter(container, callbacks);
    case 'vimeo':
      return new VimeoAdapter(container, callbacks);
    case 'twitch_vod':
      return new TwitchVodAdapter(container, callbacks);
    case 'direct_audio':
      return new DirectAudioAdapter(container, callbacks);
    case 'spotify_embed':
      return new SpotifyEmbedAdapter(container, callbacks);
    case 'spotify_sdk':
      return new SpotifySdkAdapter(container, callbacks);
  }
}
