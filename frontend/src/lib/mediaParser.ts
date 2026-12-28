import type { MediaProvider } from '../types/signaling';

export interface ParsedMedia {
  provider: MediaProvider;
  mediaId: string;
  isSpotify?: boolean;
  notice?: string;
}

export type ParseMediaResult =
  | { ok: true; media: ParsedMedia }
  | { ok: false; error: string };

const DIRECT_AUDIO_EXT_RE = /\.(mp3|wav|ogg|m4a)(?:$|[?#])/i;
const SPOTIFY_URI_RE = /^spotify:(track|album|playlist|episode|show):([a-zA-Z0-9]+)$/;
const SPOTIFY_URL_RE =
  /^\/(?:intl-[a-z-]+\/)?(track|album|playlist|episode|show)\/([a-zA-Z0-9]+)/;

export function parseMediaUrl(
  rawInput: string,
  options?: { preferSpotifySdk?: boolean }
): ParseMediaResult {
  const trimmed = rawInput.trim();
  if (!trimmed) {
    return { ok: false, error: 'Please paste a media URL or Spotify URI.' };
  }

  // Spotify URI: spotify:track:xxxx
  const spotifyUriMatch = trimmed.match(SPOTIFY_URI_RE);
  if (spotifyUriMatch) {
    const [, kind, id] = spotifyUriMatch;
    return {
      ok: true,
      media: {
        provider: options?.preferSpotifySdk ? 'spotify_sdk' : 'spotify_embed',
        mediaId: `spotify:${kind}:${id}`,
        isSpotify: true,
      },
    };
  }

  let url: URL;
  try {
    url = new URL(trimmed);
  } catch {
    return { ok: false, error: 'Invalid URL. Please enter a valid http(s) URL or Spotify URI.' };
  }

  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  const path = url.pathname;

  // 1. YouTube
  if (
    host === 'youtube.com' ||
    host === 'm.youtube.com' ||
    host === 'music.youtube.com' ||
    host === 'youtube-nocookie.com'
  ) {
    const vParam = url.searchParams.get('v');
    if (vParam) {
      return { ok: true, media: { provider: 'youtube', mediaId: vParam } };
    }
    const segMatch = path.match(/^\/(shorts|embed|live)\/([^/?#]+)/);
    if (segMatch) {
      return { ok: true, media: { provider: 'youtube', mediaId: segMatch[2] } };
    }
    return { ok: false, error: 'Could not extract a YouTube video ID from this URL.' };
  }

  if (host === 'youtu.be') {
    const id = path.replace(/^\/+/, '').split('/')[0];
    if (id) {
      return { ok: true, media: { provider: 'youtube', mediaId: id } };
    }
    return { ok: false, error: 'Could not extract a YouTube video ID from this short URL.' };
  }

  // 2. Spotify
  if (host === 'open.spotify.com') {
    const match = path.match(SPOTIFY_URL_RE);
    if (match) {
      const [, kind, id] = match;
      return {
        ok: true,
        media: {
          provider: options?.preferSpotifySdk ? 'spotify_sdk' : 'spotify_embed',
          mediaId: `spotify:${kind}:${id}`,
          isSpotify: true,
        },
      };
    }
    return { ok: false, error: 'Unsupported Spotify URL. Use a track, album, playlist, or episode link.' };
  }

  // 3. SoundCloud
  if (host === 'soundcloud.com' || host === 'm.soundcloud.com' || host === 'on.soundcloud.com') {
    if (path.length <= 1) {
      return { ok: false, error: 'Please paste a specific SoundCloud track or set URL.' };
    }
    return {
      ok: true,
      media: {
        provider: 'soundcloud',
        mediaId: url.origin + url.pathname,
      },
    };
  }

  // 4. Mixcloud
  if (host === 'mixcloud.com' || host === 'm.mixcloud.com') {
    const segments = path.split('/').filter(Boolean);
    if (segments.length >= 2) {
      const cloudcastKey = `/${segments[0]}/${segments[1]}/`;
      return {
        ok: true,
        media: {
          provider: 'mixcloud',
          mediaId: cloudcastKey,
        },
      };
    }
    return { ok: false, error: 'Please paste a specific Mixcloud show URL (mixcloud.com/user/show/).' };
  }

  // 5. Vimeo
  if (host === 'vimeo.com' || host === 'player.vimeo.com') {
    const vimeoMatch = path.match(/(?:\/video)?\/(\d+)/);
    if (vimeoMatch) {
      return {
        ok: true,
        media: {
          provider: 'vimeo',
          mediaId: vimeoMatch[1],
        },
      };
    }
    return { ok: false, error: 'Could not extract a Vimeo video ID from this URL.' };
  }

  // 6. Twitch VOD vs Live
  if (host === 'twitch.tv' || host === 'm.twitch.tv') {
    const vodMatch = path.match(/^\/videos\/(\d+)/);
    if (vodMatch) {
      return {
        ok: true,
        media: {
          provider: 'twitch_vod',
          mediaId: vodMatch[1],
          notice: 'Twitch VOD loaded. Note: Live Twitch streams cannot be timestamp-synced, only VODs.',
        },
      };
    }
    return {
      ok: false,
      error:
        'Live Twitch streams cannot be timestamp-synced across devices. Please paste a Twitch VOD URL (twitch.tv/videos/...).',
    };
  }

  // 7. Direct Audio
  if (DIRECT_AUDIO_EXT_RE.test(trimmed)) {
    return {
      ok: true,
      media: {
        provider: 'direct_audio',
        mediaId: trimmed,
      },
    };
  }

  return {
    ok: false,
    error:
      'Unsupported URL. Supported: YouTube, Spotify, SoundCloud, Mixcloud, Vimeo, Twitch VODs, and Direct Audio (.mp3, .wav, .ogg, .m4a).',
  };
}
