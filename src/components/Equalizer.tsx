import React from 'react';

interface EqualizerProps {
  isPlaying: boolean;
  size?: 'sm' | 'md' | 'lg';
  accentClass?: string;
}

export const Equalizer: React.FC<EqualizerProps> = ({
  isPlaying,
  size = 'sm',
  accentClass = 'bg-white'
}) => {
  const maxHeight = size === 'sm' ? 13 : size === 'lg' ? 22 : 17;
  const barWidth = size === 'lg' ? 'w-[3px]' : size === 'sm' ? 'w-[2.5px]' : 'w-[2.5px]';
  const gapClass = size === 'lg' ? 'gap-[3px]' : 'gap-[2.5px]';

  return (
    <div
      className={`flex items-center ${gapClass} shrink-0`}
      style={{ height: `${maxHeight}px` }}
      aria-label={isPlaying ? 'Audio playing' : 'Audio paused'}
    >
      {[0, 1, 2, 3].map((idx) => (
        <span
          key={idx}
          style={{ height: `${maxHeight}px` }}
          className={`${barWidth} rounded-full ${accentClass} eq-bar ${
            isPlaying ? `eq-bar-${idx}` : 'eq-bar-paused opacity-45'
          }`}
        />
      ))}
    </div>
  );
};
