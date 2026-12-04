import React, { useCallback } from 'react';
import { motion } from 'framer-motion';
import {
  Disc3,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume1,
  Volume2,
  VolumeX
} from 'lucide-react';
import { MediaInfo } from '../types/island';
import { Equalizer } from './Equalizer';
import { MarqueeText } from './MarqueeText';

interface MediaPanelProps {
  media: MediaInfo;
  volume: number;
  muted: boolean;
  onMediaControl: (action: 'playPause' | 'next' | 'prev') => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
}

export const MediaPanel: React.FC<MediaPanelProps> = ({
  media,
  volume,
  muted,
  onMediaControl,
  onVolumeChange,
  onToggleMute
}) => {
  const effectiveVolume = muted ? 0 : volume;

  const handleSliderPointer = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
      onVolumeChange(Math.round(ratio * 100));
    },
    [onVolumeChange]
  );

  const handleSliderDrag = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      if (e.buttons !== 1) return;
      handleSliderPointer(e);
    },
    [handleSliderPointer]
  );

  const VolumeIcon = muted || volume === 0 ? VolumeX : volume < 50 ? Volume1 : Volume2;

  return (
    <div className="relative flex flex-col justify-between h-[102px] w-full">
      {/* Subtle album-art ambient glow (MacBook Dynamic Island / NotchNook style) */}
      {media.hasMedia && media.thumbnail && (
        <img
          src={media.thumbnail}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -top-2 -left-2 w-24 h-24 rounded-full object-cover blur-2xl opacity-30 scale-110"
          draggable={false}
        />
      )}

      {/* Track Artwork + Metadata + Live Equalizer */}
      <div className="relative z-10 flex items-center gap-3 h-[58px]">
        <div className="relative w-[56px] h-[56px] rounded-[13px] overflow-hidden shrink-0 bg-gradient-to-br from-zinc-800 via-zinc-900 to-black ring-1 ring-white/15 flex items-center justify-center shadow-sm">
          {media.hasMedia && media.thumbnail ? (
            <img
              src={media.thumbnail}
              alt={media.title}
              className="w-full h-full object-cover"
              draggable={false}
            />
          ) : (
            <Disc3
              className={`w-6 h-6 text-emerald-400/80 ${media.isPlaying ? 'animate-spin' : ''}`}
              style={{ animationDuration: '6s' }}
            />
          )}
        </div>

        <div className="flex-1 min-w-0">
          <MarqueeText
            text={media.hasMedia ? media.title : 'Nothing Playing'}
            className="text-[13.5px] font-semibold text-white tracking-tight leading-snug"
          />
          <div className="flex items-center gap-1.5 mt-0.5 text-[11px] text-zinc-400 truncate">
            <span className="truncate">
              {media.hasMedia
                ? media.artist || 'Unknown Artist'
                : 'Play media in Spotify, Chrome, or Edge'}
            </span>
            {media.hasMedia && media.sourceApp && (
              <>
                <span className="text-zinc-600">•</span>
                <span className="px-1.5 py-[1px] rounded-md bg-white/[0.08] text-[9.5px] font-medium text-zinc-300 shrink-0">
                  {media.sourceApp}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="pl-1 pr-0.5 shrink-0">
          <Equalizer
            isPlaying={media.isPlaying}
            size="md"
            accentClass={media.isPlaying ? 'bg-emerald-400' : 'bg-zinc-600'}
          />
        </div>
      </div>

      {/* Transport Buttons + Real-Time System Volume Bar */}
      <div className="relative z-10 flex items-center justify-between gap-3 h-[34px] pt-1">
        <div className="flex items-center gap-1">
          <motion.button
            type="button"
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => onMediaControl('prev')}
            className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
            title="Previous Track"
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.07 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => onMediaControl('playPause')}
            className="w-9 h-8 rounded-full bg-white text-black flex items-center justify-center shadow-sm hover:bg-zinc-100 transition-colors"
            title={media.isPlaying ? 'Pause' : 'Play'}
          >
            {media.isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.08 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => onMediaControl('next')}
            className="w-8 h-8 rounded-full flex items-center justify-center text-zinc-300 hover:text-white hover:bg-white/10 transition-colors"
            title="Next Track"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </motion.button>
        </div>

        {/* Interactive Master Volume Control */}
        <div className="flex items-center gap-2 w-[156px] bg-white/[0.06] rounded-full px-2.5 py-1.5 border border-white/[0.06]">
          <button
            type="button"
            onClick={onToggleMute}
            className="text-zinc-300 hover:text-white transition-colors shrink-0"
            title={muted ? 'Unmute' : 'Mute'}
          >
            <VolumeIcon className="w-3.5 h-3.5" />
          </button>

          <div
            onMouseDown={handleSliderPointer}
            onMouseMove={handleSliderDrag}
            className="relative flex-1 h-1.5 rounded-full bg-white/15 cursor-pointer overflow-hidden"
            title={`System Volume: ${effectiveVolume}%`}
          >
            <motion.div
              className="absolute inset-y-0 left-0 rounded-full bg-white"
              initial={false}
              animate={{ width: `${effectiveVolume}%` }}
              transition={{ type: 'spring', stiffness: 450, damping: 35 }}
            />
          </div>

          <span className="text-[10px] font-medium tabular-nums text-zinc-300 w-[26px] text-right shrink-0">
            {effectiveVolume}%
          </span>
        </div>
      </div>
    </div>
  );
};
