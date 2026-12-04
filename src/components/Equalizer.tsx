import React from 'react';
import { motion } from 'framer-motion';

interface EqualizerProps {
  isPlaying: boolean;
  size?: 'sm' | 'md';
  accentClass?: string;
}

const BAR_KEYFRAMES = [
  [0.28, 0.92, 0.42, 0.78, 0.28],
  [0.65, 0.3, 1.0, 0.48, 0.65],
  [0.36, 0.85, 0.26, 0.95, 0.36],
  [0.75, 0.38, 0.82, 0.32, 0.75]
];

const BAR_DURATIONS = [1.05, 0.88, 1.18, 0.95];

export const Equalizer: React.FC<EqualizerProps> = ({
  isPlaying,
  size = 'sm',
  accentClass = 'bg-indigo-400'
}) => {
  const maxHeight = size === 'sm' ? 13 : 18;
  const barWidth = size === 'sm' ? 'w-[2.5px]' : 'w-[3px]';

  return (
    <div
      className="flex items-center gap-[2.5px] shrink-0"
      style={{ height: `${maxHeight}px` }}
      aria-label={isPlaying ? 'Audio playing' : 'Audio paused'}
    >
      {BAR_KEYFRAMES.map((frames, idx) => (
        <motion.span
          key={idx}
          className={`${barWidth} rounded-full ${accentClass}`}
          initial={false}
          animate={
            isPlaying
              ? {
                  height: frames.map((ratio) => Math.max(3, Math.round(ratio * maxHeight)))
                }
              : {
                  height: 3
                }
          }
          transition={
            isPlaying
              ? {
                  duration: BAR_DURATIONS[idx],
                  repeat: Infinity,
                  ease: 'easeInOut'
                }
              : {
                  duration: 0.25
                }
          }
        />
      ))}
    </div>
  );
};
