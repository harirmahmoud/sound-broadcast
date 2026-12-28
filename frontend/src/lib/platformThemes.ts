import type { PlatformTabId } from './platformCatalog';

export interface PlatformTheme {
  brandName: string;
  accentBg: string;
  accentHoverBg: string;
  accentText: string;
  pillActive: string;
  borderFocus: string;
  playBadge: string;
  darkPageBg: string;
  darkCardBg: string;
  darkSubBg: string;
  darkBorder: string;
  lightPageBg: string;
}

export const PLATFORM_THEMES: Record<PlatformTabId, PlatformTheme> = {
  youtube: {
    brandName: 'YouTube',
    accentBg: 'bg-[#FF0000]',
    accentHoverBg: 'hover:bg-[#CC0000]',
    accentText: 'text-[#FF0000]',
    pillActive: 'bg-[#FF0000] text-white border-[#FF0000]',
    borderFocus: 'focus:border-[#065FD4]',
    playBadge: 'bg-[#FF0000] text-white',
    darkPageBg: 'bg-[#0F0F0F]',
    darkCardBg: 'bg-[#181818]',
    darkSubBg: 'bg-[#272727]',
    darkBorder: 'border-[#303030]',
    lightPageBg: 'bg-[#F9F9F9]',
  },
  spotify: {
    brandName: 'Spotify',
    accentBg: 'bg-[#1DB954]',
    accentHoverBg: 'hover:bg-[#1AA34A]',
    accentText: 'text-[#1DB954]',
    pillActive: 'bg-[#1DB954] text-black font-semibold border-[#1DB954]',
    borderFocus: 'focus:border-[#1DB954]',
    playBadge: 'bg-[#1DB954] text-black font-semibold',
    darkPageBg: 'bg-[#121212]',
    darkCardBg: 'bg-[#181818]',
    darkSubBg: 'bg-[#282828]',
    darkBorder: 'border-[#2A2A2A]',
    lightPageBg: 'bg-[#F9F9F9]',
  },
  soundcloud: {
    brandName: 'SoundCloud',
    accentBg: 'bg-[#FF5500]',
    accentHoverBg: 'hover:bg-[#E04B00]',
    accentText: 'text-[#FF5500]',
    pillActive: 'bg-[#FF5500] text-white border-[#FF5500]',
    borderFocus: 'focus:border-[#FF5500]',
    playBadge: 'bg-[#FF5500] text-white',
    darkPageBg: 'bg-[#111111]',
    darkCardBg: 'bg-[#1A1A1A]',
    darkSubBg: 'bg-[#262626]',
    darkBorder: 'border-[#2E2E2E]',
    lightPageBg: 'bg-[#F9F9F9]',
  },
  mixcloud: {
    brandName: 'Mixcloud',
    accentBg: 'bg-[#5000FF]',
    accentHoverBg: 'hover:bg-[#4100D1]',
    accentText: 'text-[#5000FF]',
    pillActive: 'bg-[#5000FF] text-white border-[#5000FF]',
    borderFocus: 'focus:border-[#5000FF]',
    playBadge: 'bg-[#5000FF] text-white',
    darkPageBg: 'bg-[#0D1117]',
    darkCardBg: 'bg-[#161B22]',
    darkSubBg: 'bg-[#21262D]',
    darkBorder: 'border-[#30363D]',
    lightPageBg: 'bg-[#F9F9F9]',
  },
  vimeo: {
    brandName: 'Vimeo',
    accentBg: 'bg-[#1AB7EA]',
    accentHoverBg: 'hover:bg-[#149AC7]',
    accentText: 'text-[#1AB7EA]',
    pillActive: 'bg-[#1AB7EA] text-white border-[#1AB7EA]',
    borderFocus: 'focus:border-[#1AB7EA]',
    playBadge: 'bg-[#1AB7EA] text-white',
    darkPageBg: 'bg-[#0F1419]',
    darkCardBg: 'bg-[#1A222A]',
    darkSubBg: 'bg-[#242F3A]',
    darkBorder: 'border-[#2D3A47]',
    lightPageBg: 'bg-[#F9F9F9]',
  },
  twitch_vod: {
    brandName: 'Twitch',
    accentBg: 'bg-[#9146FF]',
    accentHoverBg: 'hover:bg-[#772CE8]',
    accentText: 'text-[#9146FF]',
    pillActive: 'bg-[#9146FF] text-white border-[#9146FF]',
    borderFocus: 'focus:border-[#9146FF]',
    playBadge: 'bg-[#9146FF] text-white',
    darkPageBg: 'bg-[#0E0E10]',
    darkCardBg: 'bg-[#18181B]',
    darkSubBg: 'bg-[#26262C]',
    darkBorder: 'border-[#2F2F35]',
    lightPageBg: 'bg-[#F9F9F9]',
  },
  direct_audio: {
    brandName: 'Audio Player',
    accentBg: 'bg-emerald-500',
    accentHoverBg: 'hover:bg-emerald-400',
    accentText: 'text-emerald-500',
    pillActive: 'bg-emerald-500 text-zinc-950 font-semibold border-emerald-500',
    borderFocus: 'focus:border-emerald-500',
    playBadge: 'bg-emerald-500 text-zinc-950 font-semibold',
    darkPageBg: 'bg-[#09090B]',
    darkCardBg: 'bg-zinc-900',
    darkSubBg: 'bg-zinc-800',
    darkBorder: 'border-zinc-800',
    lightPageBg: 'bg-[#F9F9F9]',
  },
};
