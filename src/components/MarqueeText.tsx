import React, { useEffect, useRef, useState } from 'react';

interface MarqueeTextProps {
  text: string;
  className?: string;
}

export const MarqueeText: React.FC<MarqueeTextProps> = ({ text, className = '' }) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const textRef = useRef<HTMLSpanElement | null>(null);
  const [overflowPx, setOverflowPx] = useState<number>(0);

  useEffect(() => {
    const measure = () => {
      if (!containerRef.current || !textRef.current) return;
      const diff = textRef.current.scrollWidth - containerRef.current.clientWidth;
      setOverflowPx(diff > 4 ? diff : 0);
    };

    measure();
    const observer = new ResizeObserver(measure);
    if (containerRef.current) observer.observe(containerRef.current);
    return () => observer.disconnect();
  }, [text]);

  const durationSec = Math.max(6, Math.min(18, overflowPx / 18 + 5));

  return (
    <div
      ref={containerRef}
      className={`overflow-hidden whitespace-nowrap relative ${className}`}
      style={
        overflowPx > 0
          ? {
              maskImage: 'linear-gradient(to right, black 88%, transparent 100%)',
              WebkitMaskImage: 'linear-gradient(to right, black 88%, transparent 100%)'
            }
          : undefined
      }
    >
      <span
        ref={textRef}
        className={`inline-block ${overflowPx > 0 ? 'animate-marquee-smooth pr-4' : ''}`}
        style={
          overflowPx > 0
            ? ({
                '--marquee-offset': `-${overflowPx + 8}px`,
                '--marquee-duration': `${durationSec.toFixed(1)}s`
              } as React.CSSProperties)
            : undefined
        }
      >
        {text}
      </span>
    </div>
  );
};
