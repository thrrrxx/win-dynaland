import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Disc3, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { MediaInfo } from '../types/island';
import { Equalizer } from './Equalizer';
import { MarqueeText } from './MarqueeText';

interface MediaPanelProps {
  media: MediaInfo;
  onMediaControl: (action: 'playPause' | 'next' | 'prev') => void;
}

function formatDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

const SourceBadge: React.FC<{ sourceApp: string }> = ({ sourceApp }) => {
  if (!sourceApp) return null;
  const lower = sourceApp.toLowerCase();

  if (lower.includes('spotify')) {
    return (
      <span
        className="absolute -bottom-1 -right-1 w-[20px] h-[20px] rounded-full bg-[#1DB954] ring-2 ring-black flex items-center justify-center shadow-sm"
        title="Spotify"
      >
        <svg viewBox="0 0 24 24" className="w-3 h-3 fill-black" aria-hidden="true">
          <path d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12S6.2 22.5 12 22.5 22.5 17.8 22.5 12 17.8 1.5 12 1.5zm4.8 15.1c-.2.3-.6.4-.9.2-2.5-1.5-5.6-1.9-9.3-1-.4.1-.7-.1-.8-.5-.1-.4.1-.7.5-.8 4.1-.9 7.5-.5 10.3 1.2.3.2.4.6.2.9zm1.3-2.9c-.2.4-.7.5-1.1.3-2.9-1.8-7.2-2.3-10.6-1.2-.4.1-.9-.1-1-.5-.1-.4.1-.9.5-1 3.9-1.2 8.7-.6 12 1.4.4.2.5.7.2 1zm.1-3c-3.4-2-9.1-2.2-12.4-1.2-.5.2-1.1-.1-1.2-.6-.2-.5.1-1.1.6-1.2 3.8-1.2 10-1 14 1.4.5.3.6.9.3 1.3-.3.5-.9.6-1.3.3z" />
        </svg>
      </span>
    );
  }

  return (
    <span
      className="absolute -bottom-1 -right-1 px-1.5 py-[1px] rounded-full bg-zinc-800 ring-2 ring-black text-[8.5px] font-semibold text-zinc-200 shadow-sm"
      title={sourceApp}
    >
      {sourceApp.slice(0, 6)}
    </span>
  );
};

export const MediaPanel: React.FC<MediaPanelProps> = ({ media, onMediaControl }) => {
  const [livePosition, setLivePosition] = useState<number>(media.position);

  useEffect(() => {
    setLivePosition(media.position);
    if (!media.isPlaying || media.duration <= 0) return;

    const timer = window.setInterval(() => {
      setLivePosition((prev) => Math.min(media.duration, prev + 0.5));
    }, 500);

    return () => window.clearInterval(timer);
  }, [media.position, media.duration, media.isPlaying, media.title]);

  const hasTimeline = media.hasMedia && media.duration > 0;
  const clampedPos = hasTimeline ? Math.max(0, Math.min(media.duration, livePosition)) : 0;
  const progressPct = hasTimeline ? (clampedPos / media.duration) * 100 : 0;
  const remainingSec = hasTimeline ? Math.max(0, media.duration - clampedPos) : 0;

  const subtitle = media.hasMedia
    ? media.album && media.artist
      ? `${media.artist} - ${media.album}`
      : media.artist || media.sourceApp || 'Unknown Artist'
    : 'Play music on Spotify, Chrome, or Edge';

  return (
    <div className="relative flex items-center gap-3.5 h-[104px] w-full pt-1">
      {/* Subtle ambient glow sourced directly from album cover */}
      {media.hasMedia && media.thumbnail && (
        <img
          src={media.thumbnail}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute top-1 left-0 w-24 h-24 rounded-full object-cover blur-2xl opacity-30"
          draggable={false}
        />
      )}

      {/* Left: Square Rounded Album Cover + Corner App Badge */}
      <div className="relative z-10 shrink-0">
        <div className="w-[74px] h-[74px] rounded-[16px] overflow-hidden bg-zinc-900 ring-1 ring-white/10 flex items-center justify-center">
          {media.hasMedia && media.thumbnail ? (
            <img
              src={media.thumbnail}
              alt={media.title}
              className="w-full h-full object-cover"
              draggable={false}
            />
          ) : (
            <Disc3
              className={`w-7 h-7 text-zinc-500 ${media.isPlaying ? 'animate-spin' : ''}`}
              style={{ animationDuration: '6s' }}
            />
          )}
        </div>
        {media.hasMedia && <SourceBadge sourceApp={media.sourceApp} />}
      </div>

      {/* Center: Title, Artist/Album, Playback Scrubber + Timestamps, Transport Buttons */}
      <div className="relative z-10 flex-1 min-w-0 flex flex-col justify-between h-[76px]">
        <div className="min-w-0">
          <MarqueeText
            text={media.hasMedia ? media.title : 'Nothing Playing'}
            className="text-[13.5px] font-semibold text-white tracking-tight leading-tight"
          />
          <p className="text-[11px] text-zinc-400 truncate mt-0.5 leading-tight">{subtitle}</p>
        </div>

        {/* Playback Progress Bar + Elapsed / Remaining Timestamps */}
        <div className="flex items-center gap-2 w-full">
          <span className="text-[9.5px] font-medium tabular-nums text-zinc-400 w-[30px] shrink-0">
            {hasTimeline ? formatDuration(clampedPos) : '--:--'}
          </span>
          <div className="relative flex-1 h-[3.5px] rounded-full bg-white/15 overflow-hidden">
            <div
              className="h-full rounded-full bg-white transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
          <span className="text-[9.5px] font-medium tabular-nums text-zinc-400 w-[34px] text-right shrink-0">
            {hasTimeline ? `-${formatDuration(remainingSec)}` : '--:--'}
          </span>
        </div>

        {/* Clean White Transport Icons */}
        <div className="flex items-center justify-center gap-4 pt-0.5">
          <motion.button
            type="button"
            whileHover={{ scale: 1.12 }}
            whileTap={{ scale: 0.88 }}
            onClick={() => onMediaControl('prev')}
            className="w-6 h-6 rounded-full flex items-center justify-center text-zinc-200 hover:text-white transition-colors"
            title="Previous Track"
          >
            <SkipBack className="w-4 h-4 fill-current" />
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.12 }}
            whileTap={{ scale: 0.88 }}
            onClick={() => onMediaControl('playPause')}
            className="w-7 h-7 rounded-full flex items-center justify-center text-white hover:bg-white/10 transition-colors"
            title={media.isPlaying ? 'Pause' : 'Play'}
          >
            {media.isPlaying ? (
              <Pause className="w-[18px] h-[18px] fill-current" />
            ) : (
              <Play className="w-[18px] h-[18px] fill-current ml-0.5" />
            )}
          </motion.button>

          <motion.button
            type="button"
            whileHover={{ scale: 1.12 }}
            whileTap={{ scale: 0.88 }}
            onClick={() => onMediaControl('next')}
            className="w-6 h-6 rounded-full flex items-center justify-center text-zinc-200 hover:text-white transition-colors"
            title="Next Track"
          >
            <SkipForward className="w-4 h-4 fill-current" />
          </motion.button>
        </div>
      </div>

      {/* Right: Bold Dynamic Island Audio Spectrum */}
      <div className="relative z-10 pr-1 flex items-center justify-center shrink-0">
        <Equalizer
          isPlaying={media.isPlaying}
          size="lg"
          accentClass={media.isPlaying ? 'bg-white' : 'bg-zinc-600'}
        />
      </div>
    </div>
  );
};
