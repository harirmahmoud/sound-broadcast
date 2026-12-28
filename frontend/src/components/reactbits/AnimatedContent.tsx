import { useEffect, useRef, useState } from 'react';

interface AnimatedContentProps {
  children: React.ReactNode;
  delayMs?: number;
  distancePx?: number;
  className?: string;
}

/**
 * React Bits-style AnimatedContent: scroll-triggered reveal with smooth easing.
 */
export function AnimatedContent({
  children,
  delayMs = 0,
  distancePx = 20,
  className = '',
}: AnimatedContentProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={ref}
      style={{
        transitionDelay: `${delayMs}ms`,
        transform: shown ? 'translate3d(0, 0, 0)' : `translate3d(0, ${distancePx}px, 0)`,
      }}
      className={`transition-all duration-600 ease-out ${
        shown ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    >
      {children}
    </div>
  );
}
