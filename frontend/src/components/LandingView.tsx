import { useRef, useState } from 'react';
import {
  Activity,
  Clock,
  Headphones,
  Laptop,
  Lock,
  MonitorSpeaker,
  QrCode,
  Radio,
  Sliders,
  Smartphone,
  Speaker,
  Volume2,
  Wifi,
} from 'lucide-react';
import { getHttpBaseUrl } from '../lib/backendUrl';
import type { Role } from '../types/signaling';
import { AnimatedContent } from './reactbits/AnimatedContent';
import { Aurora } from './reactbits/Aurora';
import { BlurText } from './reactbits/BlurText';
import { ClickSpark } from './reactbits/ClickSpark';
import { CountUp } from './reactbits/CountUp';
import { GradientText } from './reactbits/GradientText';
import { Magnet } from './reactbits/Magnet';
import { Marquee } from './reactbits/Marquee';
import { Particles } from './reactbits/Particles';
import { SpotlightCard } from './reactbits/SpotlightCard';
import { TiltedCard } from './reactbits/TiltedCard';

interface LandingViewProps {
  onEnterRoom: (roomId: string, role: Role) => void;
}

const PLATFORMS = [
  {
    name: 'YouTube',
    badge: 'Built-in Search',
    description:
      'Search YouTube directly inside the room and broadcast any video or music stream in sync.',
    spotlight: 'rgba(239, 68, 68, 0.16)',
  },
  {
    name: 'Spotify',
    badge: 'Embed + SDK',
    description:
      'Share tracks, albums, playlists, or podcasts via Spotify Embed or optional Premium SDK.',
    spotlight: 'rgba(29, 185, 84, 0.16)',
  },
  {
    name: 'SoundCloud',
    badge: 'Widget Sync',
    description:
      'Load any SoundCloud track or set with millisecond position sync across listeners.',
    spotlight: 'rgba(249, 115, 22, 0.16)',
  },
  {
    name: 'Mixcloud',
    badge: 'DJ Sets',
    description:
      'Sync long-form DJ mixes and radio shows across multiple speakers with drift correction.',
    spotlight: 'rgba(99, 102, 241, 0.18)',
  },
  {
    name: 'Vimeo & Twitch VOD',
    badge: 'HD Video',
    description:
      'Watch and listen to Vimeo videos or Twitch VODs together with timestamp alignment.',
    spotlight: 'rgba(168, 85, 247, 0.16)',
  },
  {
    name: 'Direct Audio & Tab P2P',
    badge: 'Web Audio / WebRTC',
    description:
      'Play .mp3/.wav/.ogg/.m4a with a 0–500ms DelayNode, or stream desktop tab audio via WebRTC.',
    spotlight: 'rgba(16, 185, 129, 0.16)',
  },
];

const FEATURES = [
  {
    icon: Clock,
    title: 'Sub-Second Clock Sync',
    description:
      'Runs 6 NTP-style ping/pong round-trips on connect, discards high-RTT outliers, and re-syncs every 15 seconds.',
    spotlight: 'rgba(16, 185, 129, 0.15)',
  },
  {
    icon: Sliders,
    title: 'Per-Device Sync Nudge',
    description:
      'Fine-tune each phone or Bluetooth speaker from -500ms to +500ms in 5ms or 20ms steps, saved automatically.',
    spotlight: 'rgba(99, 102, 241, 0.15)',
  },
  {
    icon: Volume2,
    title: 'Independent Speaker Volume',
    description:
      'Balance louder and quieter phones individually while keeping playback locked to the host timeline.',
    spotlight: 'rgba(16, 185, 129, 0.15)',
  },
  {
    icon: Lock,
    title: 'Mobile Audio Unlock & Wake Lock',
    description:
      'One-tap audio unlock for iOS Safari & Android Chrome plus automatic Screen Wake Lock while synced.',
    spotlight: 'rgba(99, 102, 241, 0.15)',
  },
  {
    icon: Activity,
    title: 'Live Drift Telemetry',
    description:
      'Monitor WebSocket status, RTT ping (ms), and real-time drift (ms) from every connected listener.',
    spotlight: 'rgba(16, 185, 129, 0.15)',
  },
  {
    icon: MonitorSpeaker,
    title: 'Optional WebRTC Tab Audio',
    description:
      'Switch from Synced Media to Desktop Tab Audio (P2P WebRTC) anytime for live browser tab streaming.',
    spotlight: 'rgba(99, 102, 241, 0.15)',
  },
];

export function LandingView({ onEnterRoom }: LandingViewProps) {
  const [slots, setSlots] = useState<string[]>(['', '', '', '', '', '']);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showQrTip, setShowQrTip] = useState(false);
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  const joinCode = slots.join('');
  const isCodeComplete = joinCode.length === 6;

  const handleCreateRoom = async () => {
    setCreating(true);
    setError(null);
    try {
      const res = await fetch(`${getHttpBaseUrl()}/api/rooms`, {
        method: 'POST',
      });
      if (!res.ok) {
        throw new Error(`Server returned ${res.status}`);
      }
      const data = (await res.json()) as { room_id: string };
      onEnterRoom(data.room_id, 'host');
    } catch (err) {
      setError(
        err instanceof Error
          ? `Could not create room: ${err.message}`
          : 'Could not reach backend server.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleSlotChange = (index: number, rawValue: string) => {
    const cleaned = rawValue.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (!cleaned) {
      const next = [...slots];
      next[index] = '';
      setSlots(next);
      return;
    }

    if (cleaned.length > 1) {
      const chars = cleaned.slice(0, 6 - index).split('');
      const next = [...slots];
      chars.forEach((ch, offset) => {
        next[index + offset] = ch;
      });
      setSlots(next);
      const nextFocus = Math.min(5, index + chars.length);
      inputRefs.current[nextFocus]?.focus();
      return;
    }

    const next = [...slots];
    next[index] = cleaned;
    setSlots(next);
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleSlotKeyDown = (
    index: number,
    e: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (e.key === 'Backspace') {
      if (slots[index]) {
        const next = [...slots];
        next[index] = '';
        setSlots(next);
      } else if (index > 0) {
        const next = [...slots];
        next[index - 1] = '';
        setSlots(next);
        inputRefs.current[index - 1]?.focus();
      }
      e.preventDefault();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleSlotPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData
      .getData('text')
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
      .slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setSlots(next);
    inputRefs.current[Math.min(5, pasted.length)]?.focus();
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!isCodeComplete) {
      setError('Please enter all 6 characters of the room code.');
      return;
    }
    setError(null);
    onEnterRoom(joinCode, 'listener');
  };

  return (
    <ClickSpark sparkColor="#34d399" sparkCount={8}>
      <div className="min-h-screen bg-[#09090B] text-zinc-100 relative overflow-x-hidden">
        <Aurora />
        <Particles count={38} />
        {/* Radial-masked dot grid background */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0"
        style={{
          backgroundImage:
            'radial-gradient(rgba(255, 255, 255, 0.08) 1px, transparent 1px)',
          backgroundSize: '24px 24px',
          WebkitMaskImage:
            'radial-gradient(ellipse at top, black 30%, transparent 78%)',
          maskImage:
            'radial-gradient(ellipse at top, black 30%, transparent 78%)',
        }}
      />

      {/* Ambient glow blobs */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-32 -left-32 h-96 w-96 rounded-full bg-indigo-500/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-32 -right-32 h-96 w-96 rounded-full bg-emerald-500/15 blur-3xl"
      />

      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-20 border-b border-white/5 bg-[#09090B]/80 backdrop-blur-md">
        <div className="mx-auto max-w-5xl px-4 py-3.5 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <img
              src="/soundsync-logo.png"
              alt="SoundSync logo"
              className="h-9 w-9 object-contain"
            />
            <span className="text-lg font-bold tracking-tight text-white">
              Sound<span className="text-emerald-400">Sync</span>
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-6 text-xs font-medium text-zinc-400">
            <a href="#platforms" className="hover:text-white transition">
              Platforms
            </a>
            <a href="#features" className="hover:text-white transition">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-white transition">
              How it works
            </a>
          </nav>

          <button
            type="button"
            onClick={handleCreateRoom}
            disabled={creating}
            className="rounded-full border border-emerald-500/30 bg-emerald-500/10 hover:bg-emerald-500/20 px-3.5 py-1.5 text-xs font-semibold text-emerald-300 transition cursor-pointer"
          >
            {creating ? 'Creating...' : 'Create Room →'}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6">
        {/* Hero Section */}
        <section className="py-10 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Column */}
            <div className="lg:col-span-6 space-y-6 order-1">
              <div className="space-y-3">
                <h1 className="text-3xl sm:text-4xl lg:text-[2.85rem] font-extrabold tracking-tight text-white leading-[1.1]">
                  <BlurText text="Turn every device into" />{' '}
                  <GradientText>one synced speaker.</GradientText>
                </h1>
                <p className="text-sm sm:text-base text-zinc-400 max-w-lg">
                  Stream YouTube, Spotify, SoundCloud, Mixcloud, Vimeo, or live
                  tab audio across phones and laptops with sub-second clock
                  sync.
                </p>
              </div>

              {/* Decorative CSS graphic: 3 overlapping device cards pulsing soundwave rings */}
              <TiltedCard className="hidden lg:block">
                <div className="flex items-center justify-center relative h-44 rounded-2xl border border-white/10 bg-zinc-900/40 overflow-hidden">
                  <div className="absolute h-28 w-28 rounded-full border border-emerald-400/30 animate-soundwave" />
                  <div className="absolute h-28 w-28 rounded-full border border-indigo-400/25 animate-soundwave-delayed" />

                  <div className="relative flex items-center -space-x-4">
                    <div className="h-24 w-20 -rotate-6 rounded-xl border border-white/10 bg-zinc-900/90 p-2.5 shadow-xl flex flex-col justify-between">
                      <Smartphone className="w-4 h-4 text-indigo-400" />
                      <div className="space-y-1">
                        <div className="h-1.5 w-10 rounded-full bg-white/20" />
                        <div className="h-1.5 w-7 rounded-full bg-indigo-400/50" />
                      </div>
                    </div>

                    <div className="z-10 h-28 w-24 rounded-xl border border-emerald-400/30 bg-zinc-900 p-3 shadow-2xl flex flex-col justify-between">
                      <Laptop className="w-5 h-5 text-emerald-400" />
                      <div className="space-y-1.5">
                        <div className="h-1.5 w-14 rounded-full bg-white/25" />
                        <div className="h-1.5 w-10 rounded-full bg-emerald-400/70" />
                      </div>
                    </div>

                    <div className="h-24 w-20 rotate-6 rounded-xl border border-white/10 bg-zinc-900/90 p-2.5 shadow-xl flex flex-col justify-between">
                      <Speaker className="w-4 h-4 text-emerald-300" />
                      <div className="space-y-1">
                        <div className="h-1.5 w-10 rounded-full bg-white/20" />
                        <div className="h-1.5 w-8 rounded-full bg-emerald-400/50" />
                      </div>
                    </div>
                  </div>
                </div>
              </TiltedCard>

              {/* Desktop Platform Pills */}
              <div className="hidden lg:flex flex-wrap gap-2">
                {PLATFORMS.map((p) => (
                  <span
                    key={p.name}
                    className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs font-medium text-zinc-400"
                  >
                    {p.name}
                  </span>
                ))}
              </div>
            </div>

            {/* Right Column: Frosted Action Card */}
            <div className="lg:col-span-6 order-2">
              {error && (
                <div className="mb-3 rounded-xl border border-red-500/30 bg-red-950/40 px-4 py-2.5 text-xs text-red-200">
                  {error}
                </div>
              )}

              <div className="rounded-2xl border border-white/10 bg-zinc-900/70 backdrop-blur-xl p-6 shadow-2xl space-y-6">
                {/* Host a Session */}
                <div className="space-y-3">
                  <div className="flex items-start gap-3">
                    <span className="rounded-xl bg-emerald-500/10 p-2.5 text-emerald-400 shrink-0">
                      <Radio className="w-5 h-5" />
                    </span>
                    <div>
                      <h2 className="text-sm font-semibold text-white">
                        Host a Session
                      </h2>
                      <p className="text-xs text-zinc-400 mt-0.5">
                        Control playback and share a 6-character room code or
                        QR.
                      </p>
                    </div>
                  </div>

                  <Magnet>
                    <button
                      type="button"
                      onClick={handleCreateRoom}
                      disabled={creating}
                      className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 px-4 py-3 text-sm font-semibold text-zinc-950 transition-all shadow-lg shadow-emerald-500/15 cursor-pointer"
                    >
                      {creating ? 'Creating Room...' : 'Create Room →'}
                    </button>
                  </Magnet>
                </div>

                {/* Hairline Divider */}
                <div className="relative flex items-center">
                  <div className="flex-grow border-t border-white/10" />
                  <span className="mx-3 text-[11px] font-semibold uppercase tracking-widest text-zinc-500">
                    OR
                  </span>
                  <div className="flex-grow border-t border-white/10" />
                </div>

                {/* Join as Listener */}
                <form onSubmit={handleJoinSubmit} className="space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <span className="rounded-xl bg-indigo-500/10 p-2.5 text-indigo-400 shrink-0">
                        <Headphones className="w-5 h-5" />
                      </span>
                      <div>
                        <h2 className="text-sm font-semibold text-white">
                          Join as Listener
                        </h2>
                        <p className="text-xs text-zinc-400 mt-0.5">
                          Enter the 6-character code from the host.
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowQrTip((v) => !v)}
                      title="Scan QR with phone camera"
                      className="rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 p-2 text-zinc-400 hover:text-zinc-200 transition cursor-pointer"
                    >
                      <QrCode className="w-4 h-4" />
                    </button>
                  </div>

                  {showQrTip && (
                    <p className="rounded-lg border border-indigo-500/20 bg-indigo-500/10 px-3 py-2 text-[11px] text-indigo-200">
                      Point your phone camera at the host&apos;s QR code to join
                      automatically.
                    </p>
                  )}

                  {/* 6-slot OTP-style room code input */}
                  <div className="grid grid-cols-6 gap-2">
                    {slots.map((char, idx) => (
                      <input
                        key={idx}
                        ref={(el) => {
                          inputRefs.current[idx] = el;
                        }}
                        type="text"
                        inputMode="text"
                        autoCapitalize="characters"
                        maxLength={6}
                        value={char}
                        onChange={(e) => handleSlotChange(idx, e.target.value)}
                        onKeyDown={(e) => handleSlotKeyDown(idx, e)}
                        onPaste={handleSlotPaste}
                        aria-label={`Room code character ${idx + 1}`}
                        className="h-12 w-full rounded-xl border border-white/10 bg-zinc-950/80 text-center font-mono text-lg font-semibold uppercase text-white placeholder:text-zinc-700 focus:border-indigo-400 focus:ring-2 focus:ring-indigo-500/30 focus:outline-none transition"
                        placeholder="·"
                      />
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={!isCodeComplete}
                    className={`w-full rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
                      isCodeComplete
                        ? 'bg-indigo-500 hover:bg-indigo-400 text-white cursor-pointer'
                        : 'bg-zinc-800/80 text-zinc-500 border border-white/5 cursor-not-allowed'
                    }`}
                  >
                    Join
                  </button>
                </form>
              </div>
            </div>

            {/* Mobile Platform Pills */}
            <div className="flex lg:hidden flex-wrap justify-center gap-2 order-3">
              {PLATFORMS.map((p) => (
                <span
                  key={p.name}
                  className="rounded-full border border-white/10 bg-white/[0.03] px-3 py-1 text-xs font-medium text-zinc-400"
                >
                  {p.name}
                </span>
              ))}
            </div>
          </div>

          {/* Infinite Platform Marquee (LogoLoop) */}
          <Marquee
            className="mt-8"
            items={[
              'YouTube',
              'Spotify',
              'SoundCloud',
              'Mixcloud',
              'Vimeo',
              'Twitch VODs',
              'Direct Audio (MP3/WAV/OGG)',
              'WebRTC Tab Audio',
            ]}
          />

          {/* Live CountUp Metrics Strip */}
          <AnimatedContent delayMs={80} className="mt-10">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 rounded-2xl border border-white/10 bg-zinc-900/50 p-4 text-center">
              <div>
                <div className="font-mono text-2xl font-bold text-white">
                  <CountUp to={7} />
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  Media Platforms
                </div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold text-emerald-400">
                  <CountUp to={15} suffix="s" />
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  Auto Clock Re-sync
                </div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold text-indigo-400">
                  <CountUp to={500} prefix="±" suffix="ms" />
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  Per-Device Nudge
                </div>
              </div>
              <div>
                <div className="font-mono text-2xl font-bold text-white">
                  <CountUp to={6} />
                </div>
                <div className="text-[11px] text-zinc-400 mt-0.5">
                  P2P Listeners / Room
                </div>
              </div>
            </div>
          </AnimatedContent>

          {/* 3-step micro-strip */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs text-zinc-500">
            <span>1. Create a room</span>
            <span aria-hidden="true" className="text-zinc-700">
              →
            </span>
            <span>2. Share code or QR</span>
            <span aria-hidden="true" className="text-zinc-700">
              →
            </span>
            <span>3. Play in sync</span>
          </div>
        </section>

        {/* Supported Platforms Section */}
        <section id="platforms" className="py-12 border-t border-white/5 space-y-6">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
              Supported Platforms
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              One room, every audio source.
            </h2>
            <p className="text-sm text-zinc-400 max-w-2xl">
              Search YouTube directly inside the app, paste links from your
              favorite streaming platforms, or stream live browser tab audio.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {PLATFORMS.map((platform, idx) => (
              <AnimatedContent key={platform.name} delayMs={idx * 60}>
                <SpotlightCard
                  className="h-full"
                  spotlightColor={platform.spotlight}
                >
                  <div className="flex items-center justify-between gap-2 mb-2.5">
                    <h3 className="text-sm font-semibold text-white">
                      {platform.name}
                    </h3>
                    <span className="rounded-full border border-white/10 bg-white/5 px-2.5 py-0.5 text-[11px] font-medium text-zinc-300">
                      {platform.badge}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {platform.description}
                  </p>
                </SpotlightCard>
              </AnimatedContent>
            ))}
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="py-12 border-t border-white/5 space-y-6">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-indigo-400">
              Engineered for Sync
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Built for real phones on real Wi-Fi.
            </h2>
            <p className="text-sm text-zinc-400 max-w-2xl">
              No app store downloads, no accounts required, and automatic drift
              protection so devices stay locked together.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {FEATURES.map((feat, idx) => {
              const Icon = feat.icon;
              return (
                <AnimatedContent key={feat.title} delayMs={idx * 60}>
                  <SpotlightCard
                    className="h-full"
                    spotlightColor={feat.spotlight}
                  >
                    <div className="mb-3 inline-flex rounded-xl bg-white/5 border border-white/10 p-2.5 text-emerald-400">
                      <Icon className="w-4 h-4" />
                    </div>
                    <h3 className="text-sm font-semibold text-white mb-1.5">
                      {feat.title}
                    </h3>
                    <p className="text-xs text-zinc-400 leading-relaxed">
                      {feat.description}
                    </p>
                  </SpotlightCard>
                </AnimatedContent>
              );
            })}
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="py-12 border-t border-white/5 space-y-6">
          <div className="space-y-1.5">
            <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
              How It Works
            </p>
            <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Three steps to multi-room sound.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <SpotlightCard>
              <span className="font-mono text-xs font-bold text-emerald-400">
                01
              </span>
              <h3 className="text-sm font-semibold text-white mt-2 mb-1">
                Create a Room
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Click Create Room to generate a unique 6-character code and
                instant WebSocket sync channel.
              </p>
            </SpotlightCard>

            <SpotlightCard spotlightColor="rgba(99, 102, 241, 0.16)">
              <span className="font-mono text-xs font-bold text-indigo-400">
                02
              </span>
              <h3 className="text-sm font-semibold text-white mt-2 mb-1">
                Scan QR or Enter Code
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Friends scan your QR code with their phone camera or type the
                6-character room code.
              </p>
            </SpotlightCard>

            <SpotlightCard>
              <span className="font-mono text-xs font-bold text-emerald-400">
                03
              </span>
              <h3 className="text-sm font-semibold text-white mt-2 mb-1">
                Play &amp; Fine-Tune
              </h3>
              <p className="text-xs text-zinc-400 leading-relaxed">
                Search YouTube or pick a platform. Listeners tap once to unlock
                audio and nudge ±ms if needed.
              </p>
            </SpotlightCard>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="relative z-10 border-t border-white/5 py-6">
        <div className="mx-auto max-w-5xl px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
          <div className="flex items-center gap-2">
            <img
              src="/soundsync-logo.png"
              alt="SoundSync"
              className="h-5 w-5 object-contain"
            />
            <span className="font-semibold text-zinc-300">SoundSync</span>
            <span>· Multi-Device Audio Sync</span>
          </div>
          <span className="inline-flex items-center gap-1.5">
            <Wifi className="w-3.5 h-3.5 text-emerald-400" />
            Works on Wi-Fi &amp; Tailscale
          </span>
        </div>
      </footer>
      </div>
    </ClickSpark>
  );
}
