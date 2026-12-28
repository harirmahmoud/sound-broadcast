import type { MediaProvider } from '../types/signaling';

export type PlatformTabId =
  | 'youtube'
  | 'spotify'
  | 'soundcloud'
  | 'mixcloud'
  | 'vimeo'
  | 'twitch_vod'
  | 'direct_audio';

export interface PlatformPresetItem {
  title: string;
  subtitle: string;
  mediaId: string;
}

export interface PlatformDefinition {
  id: PlatformTabId;
  label: string;
  browseUrl?: string;
  badgeClass: string;
  activeClass: string;
  placeholder: string;
  helperText: string;
  presets: PlatformPresetItem[];
}

export const PLATFORM_CATALOG: PlatformDefinition[] = [
  {
    id: 'youtube',
    label: 'YouTube',
    browseUrl: 'https://www.youtube.com',
    badgeClass: 'bg-red-500/15 text-red-300 border-red-500/30',
    activeClass: 'border-red-500 bg-red-500/15 text-white',
    placeholder: 'Paste YouTube URL or 11-char Video ID (e.g. jfKfPfyJRdk)',
    helperText: 'Enter a YouTube link or video ID, or pick a stream below:',
    presets: [
      {
        title: 'Lofi Hip Hop Radio (Beats)',
        subtitle: 'YouTube Live / Music',
        mediaId: 'jfKfPfyJRdk',
      },
      {
        title: 'Synthwave Radio (Chill)',
        subtitle: 'YouTube Music',
        mediaId: '4xDzrJKXOOY',
      },
      {
        title: 'Ambient Space Music',
        subtitle: 'Deep Focus',
        mediaId: 'tNkZsRW7h2c',
      },
    ],
  },
  {
    id: 'spotify',
    label: 'Spotify',
    browseUrl: 'https://open.spotify.com',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    activeClass: 'border-emerald-500 bg-emerald-500/15 text-white',
    placeholder: 'Paste Spotify URL or URI (e.g. spotify:track:...)',
    helperText: 'Pick a Spotify playlist/track below or paste any Spotify link:',
    presets: [
      {
        title: 'Today’s Top Hits',
        subtitle: 'Spotify Playlist',
        mediaId: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
      },
      {
        title: 'Lo-Fi Beats',
        subtitle: 'Spotify Playlist',
        mediaId: 'spotify:playlist:37i9dQZF1DWWQRwui0ExPn',
      },
      {
        title: 'Electronic Rising',
        subtitle: 'Spotify Playlist',
        mediaId: 'spotify:playlist:37i9dQZF1DX8tZsk68tuDw',
      },
    ],
  },
  {
    id: 'soundcloud',
    label: 'SoundCloud',
    browseUrl: 'https://soundcloud.com',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    activeClass: 'border-orange-500 bg-orange-500/15 text-white',
    placeholder: 'Paste SoundCloud track or playlist URL',
    helperText: 'Pick a SoundCloud track below or paste any SoundCloud URL:',
    presets: [
      {
        title: 'SoundCloud Discovery Mix',
        subtitle: 'Electronic / Indie',
        mediaId: 'https://soundcloud.com/forss/flickermood',
      },
      {
        title: 'Chillhop Essentials',
        subtitle: 'Instrumental Beats',
        mediaId: 'https://soundcloud.com/chillhopdotcom/sets/chillhop-essentials-spring-2023',
      },
    ],
  },
  {
    id: 'mixcloud',
    label: 'Mixcloud',
    browseUrl: 'https://www.mixcloud.com',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    activeClass: 'border-sky-500 bg-sky-500/15 text-white',
    placeholder: 'Paste Mixcloud URL or /user/show/ key',
    helperText: 'Pick a Mixcloud DJ set below or paste a show URL:',
    presets: [
      {
        title: 'Spartacus — Classic DJ Mix',
        subtitle: 'Mixcloud Set',
        mediaId: '/spartacus/party-time/',
      },
      {
        title: 'NTS Radio Archive',
        subtitle: 'Mixcloud Radio',
        mediaId: '/NTSRadio/the-early-bird-show-w-maria-somerville-18th-may-2023/',
      },
    ],
  },
  {
    id: 'vimeo',
    label: 'Vimeo',
    browseUrl: 'https://vimeo.com',
    badgeClass: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
    activeClass: 'border-cyan-500 bg-cyan-500/15 text-white',
    placeholder: 'Paste Vimeo URL or numeric Video ID (e.g. 76979871)',
    helperText: 'Pick a Vimeo video below or enter a Vimeo ID/URL:',
    presets: [
      {
        title: 'The New York Times — Sound',
        subtitle: 'Vimeo HD',
        mediaId: '76979871',
      },
    ],
  },
  {
    id: 'twitch_vod',
    label: 'Twitch VOD',
    browseUrl: 'https://www.twitch.tv',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    activeClass: 'border-purple-500 bg-purple-500/15 text-white',
    placeholder: 'Paste Twitch VOD URL (twitch.tv/videos/123456) or VOD ID',
    helperText:
      'Only Twitch VODs can be timestamp-synced (live Twitch streams cannot be synced).',
    presets: [],
  },
  {
    id: 'direct_audio',
    label: 'Direct Audio',
    badgeClass: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
    activeClass: 'border-indigo-500 bg-indigo-500/15 text-white',
    placeholder: 'Paste direct .mp3 / .wav / .ogg / .m4a URL',
    helperText:
      'Supports 0–500ms Web Audio DelayNode for tight speaker sync:',
    presets: [
      {
        title: 'SoundHelix Song 1 (MP3)',
        subtitle: 'Sample Electronic Track',
        mediaId: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3',
      },
      {
        title: 'SoundHelix Song 2 (MP3)',
        subtitle: 'Sample Chill Track',
        mediaId: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-2.mp3',
      },
    ],
  },
];

export function resolveProviderForTab(
  tabId: PlatformTabId,
  preferSpotifySdk: boolean
): MediaProvider {
  if (tabId === 'spotify') {
    return preferSpotifySdk ? 'spotify_sdk' : 'spotify_embed';
  }
  return tabId;
}
