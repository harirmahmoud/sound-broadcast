interface MarqueeProps {
  items: string[];
  className?: string;
}

/**
 * React Bits-style LogoLoop / Marquee: infinite smooth horizontal strip.
 */
export function Marquee({ items, className = '' }: MarqueeProps) {
  const doubled = [...items, ...items];

  return (
    <div
      className={`relative overflow-hidden py-3 ${className}`}
      style={{
        WebkitMaskImage:
          'linear-gradient(to right, transparent, black 12%, black 88%, transparent)',
        maskImage:
          'linear-gradient(to right, transparent, black 12%, black 88%, transparent)',
      }}
    >
      <div className="flex w-max gap-3 animate-marquee hover:[animation-play-state:paused]">
        {doubled.map((item, idx) => (
          <span
            key={`${item}-${idx}`}
            className="shrink-0 rounded-full border border-white/10 bg-zinc-900/80 px-4 py-1.5 text-xs font-medium text-zinc-300"
          >
            {item}
          </span>
        ))}
      </div>
    </div>
  );
}
