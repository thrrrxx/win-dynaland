import React from 'react';

interface EqualizerProps {
  isPlaying: boolean;
  size?: 'sm' | 'md';
  accentClass?: string;
}

export const Equalizer: React.FC<EqualizerProps> = ({
  isPlaying,
  size = 'sm',
  accentClass = 'bg-emerald-400'
}) => {
  const maxHeight = size === 'sm' ? 13 : 18;
  const barWidth = size === 'sm' ? 'w-[2.5px]' : 'w-[3px]';

  return (
    <div
      className="flex items-center gap-[2.5px] shrink-0"
      style={{ height: `${maxHeight}px` }}
      aria-label={isPlaying ? 'Audio playing' : 'Audio paused'}
    >
      {[0, 1, 2, 3].map((idx) => (
        <span
          key={idx}
          style={{ height: `${maxHeight}px` }}
          className={`${barWidth} rounded-full ${accentClass} eq-bar ${
            isPlaying ? `eq-bar-${idx}` : 'eq-bar-paused opacity-55'
          }`}
        />
      ))}
    </div>
  );
};
