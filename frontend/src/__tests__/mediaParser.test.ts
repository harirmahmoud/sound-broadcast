import { describe, expect, it } from 'vitest';
import { parseMediaUrl } from '../lib/mediaParser';

describe('parseMediaUrl', () => {
  it('parses YouTube watch, short, music, and shorts URLs', () => {
    expect(parseMediaUrl('https://www.youtube.com/watch?v=jfKfPfyJRdk')).toEqual({
      ok: true,
      media: { provider: 'youtube', mediaId: 'jfKfPfyJRdk' },
    });
    expect(parseMediaUrl('https://youtu.be/4xDzrJKXOOY?t=12')).toEqual({
      ok: true,
      media: { provider: 'youtube', mediaId: '4xDzrJKXOOY' },
    });
    expect(parseMediaUrl('https://music.youtube.com/watch?v=abc123XYZ00')).toEqual({
      ok: true,
      media: { provider: 'youtube', mediaId: 'abc123XYZ00' },
    });
    expect(parseMediaUrl('https://www.youtube.com/shorts/shortId999')).toEqual({
      ok: true,
      media: { provider: 'youtube', mediaId: 'shortId999' },
    });
  });

  it('parses Spotify URLs and URIs for embed or SDK', () => {
    expect(
      parseMediaUrl('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC')
    ).toEqual({
      ok: true,
      media: {
        provider: 'spotify_embed',
        mediaId: 'spotify:track:4uLU6hMCjMI75M1A2tKUQC',
        isSpotify: true,
      },
    });
    expect(
      parseMediaUrl('spotify:playlist:37i9dQZF1DXcBWIGoYBM5M', {
        preferSpotifySdk: true,
      })
    ).toEqual({
      ok: true,
      media: {
        provider: 'spotify_sdk',
        mediaId: 'spotify:playlist:37i9dQZF1DXcBWIGoYBM5M',
        isSpotify: true,
      },
    });
  });

  it('parses SoundCloud, Mixcloud, Vimeo, and Direct Audio URLs', () => {
    expect(
      parseMediaUrl('https://soundcloud.com/forss/flickermood?in=foo')
    ).toEqual({
      ok: true,
      media: {
        provider: 'soundcloud',
        mediaId: 'https://soundcloud.com/forss/flickermood',
      },
    });
    expect(
      parseMediaUrl('https://www.mixcloud.com/spartacus/party-time/')
    ).toEqual({
      ok: true,
      media: { provider: 'mixcloud', mediaId: '/spartacus/party-time/' },
    });
    expect(parseMediaUrl('https://vimeo.com/76979871')).toEqual({
      ok: true,
      media: { provider: 'vimeo', mediaId: '76979871' },
    });
    expect(
      parseMediaUrl('https://example.com/audio/track.mp3?token=123')
    ).toEqual({
      ok: true,
      media: {
        provider: 'direct_audio',
        mediaId: 'https://example.com/audio/track.mp3?token=123',
      },
    });
  });

  it('accepts Twitch VODs and rejects live Twitch streams', () => {
    const vod = parseMediaUrl('https://www.twitch.tv/videos/123456789');
    expect(vod.ok).toBe(true);
    if (vod.ok) {
      expect(vod.media.provider).toBe('twitch_vod');
      expect(vod.media.mediaId).toBe('123456789');
    }

    const live = parseMediaUrl('https://www.twitch.tv/somechannel');
    expect(live.ok).toBe(false);
  });

  it('rejects empty or unsupported URLs', () => {
    expect(parseMediaUrl('   ').ok).toBe(false);
    expect(parseMediaUrl('https://example.com/page.html').ok).toBe(false);
  });
});
