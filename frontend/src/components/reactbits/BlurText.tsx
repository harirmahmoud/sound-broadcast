import { useEffect, useRef, useState } from 'react';

interface BlurTextProps {
  text: string;
  className?: string;
  delayMs?: number;
}

/**
 * React Bits-style BlurText: reveals words with a smooth blur-to-sharp stagger.
 */
export function BlurText({
  text,
  className = '',
  delayMs = 55,
}: BlurTextProps) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const words = text.split(' ');

  return (
    <span ref={ref} className={`inline-flex flex-wrap gap-x-[0.28em] ${className}`}>
      {words.map((word, idx) => (
        <span
          key={`${word}-${idx}`}
          style={{ transitionDelay: `${idx * delayMs}ms` }}
          className={`inline-block transition-all duration-500 ease-out ${
            visible
              ? 'opacity-100 blur-0 translate-y-0'
              : 'opacity-0 blur-sm translate-y-2'
          }`}
        >
          {word}
        </span>
      ))}
    </span>
  );
}
