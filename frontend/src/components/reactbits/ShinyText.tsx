interface ShinyTextProps {
  text: string;
  className?: string;
}

/**
 * React Bits-style ShinyText: subtle animated metallic sheen across text.
 */
export function ShinyText({ text, className = '' }: ShinyTextProps) {
  return (
    <span
      className={`inline-block bg-clip-text text-transparent bg-[length:200%_100%] animate-shiny ${className}`}
      style={{
        backgroundImage:
          'linear-gradient(120deg, rgba(228,228,231,0.65) 40%, rgba(255,255,255,1) 50%, rgba(228,228,231,0.65) 60%)',
      }}
    >
      {text}
    </span>
  );
}
