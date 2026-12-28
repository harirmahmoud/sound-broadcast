interface GradientTextProps {
  children: React.ReactNode;
  className?: string;
}

/**
 * React Bits-style GradientText: smoothly animated multi-stop gradient text.
 */
export function GradientText({ children, className = '' }: GradientTextProps) {
  return (
    <span
      className={`inline-block bg-clip-text text-transparent animate-gradient-text ${className}`}
      style={{
        backgroundImage:
          'linear-gradient(90deg, #34d399, #22d3ee, #818cf8, #34d399)',
      }}
    >
      {children}
    </span>
  );
}
