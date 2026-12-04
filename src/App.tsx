import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Battery,
  BatteryCharging,
  Disc3,
  FolderKanban,
  Music2,
  Pin,
  Sun,
  Volume1,
  Volume2,
  VolumeX,
  Zap
} from 'lucide-react';
import {
  AppSettings,
  IslandMode,
  SystemState,
  ToastPayload
} from './types/island';
import { Equalizer } from './components/Equalizer';
import { MediaPanel } from './components/MediaPanel';
import { FileShelf } from './components/FileShelf';

const ISLAND_SPRING = {
  type: 'spring' as const,
  stiffness: 400,
  damping: 30
};

const MODE_DIMENSIONS: Record<IslandMode, { width: number; height: number }> = {
  idle: { width: 130, height: 32 },
  toast: { width: 260, height: 38 },
  expanded: { width: 380, height: 155 }
};

const INITIAL_SYSTEM_STATE: SystemState = {
  volume: 50,
  muted: false,
  acPlugged: true,
  batteryPercent: 100,
  hasBattery: false,
  brightness: -1,
  media: {
    hasMedia: false,
    isPlaying: false,
    title: '',
    artist: '',
    sourceApp: '',
    thumbnail: ''
  }
};

const INITIAL_SETTINGS: AppSettings = {
  visible: true,
  offsetX: 0,
  offsetY: 0,
  startWithWindows: false,
  pinnedFiles: []
};

function formatClock(date: Date): string {
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false
  });
}

export const App: React.FC = () => {
  const [sysState, setSysState] = useState<SystemState>(INITIAL_SYSTEM_STATE);
  const [settings, setSettings] = useState<AppSettings>(INITIAL_SETTINGS);
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false);
  const [activeTab, setActiveTab] = useState<'media' | 'shelf'>('media');
  const [toast, setToast] = useState<ToastPayload | null>(null);
  const [clockText, setClockText] = useState<string>(() => formatClock(new Date()));

  const pillRef = useRef<HTMLDivElement | null>(null);
  const currentlyIgnoringRef = useRef<boolean>(true);
  const isDraggingOverRef = useRef<boolean>(false);
  const hasHydratedRef = useRef<boolean>(false);
  const prevStateRef = useRef<SystemState>(INITIAL_SYSTEM_STATE);
  const toastTimerRef = useRef<number | null>(null);
  const dragDepthRef = useRef<number>(0);

  const syncIgnoreMouse = useCallback((ignore: boolean) => {
    if (currentlyIgnoringRef.current === ignore) return;
    currentlyIgnoringRef.current = ignore;
    window.electronAPI?.setIgnoreMouseEvents(ignore);
  }, []);

  const triggerToast = useCallback((payload: Omit<ToastPayload, 'id'>) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({
      ...payload,
      id: Date.now()
    });
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2500);
  }, []);

  // Clock ticker for compact idle display
  useEffect(() => {
    const interval = window.setInterval(() => {
      setClockText(formatClock(new Date()));
    }, 10000);
    return () => window.clearInterval(interval);
  }, []);

  // Hydrate & subscribe to Electron IPC streams
  useEffect(() => {
    const api = window.electronAPI;
    if (!api) return;

    api.getInitialData().then(({ state, settings: loadedSettings }) => {
      if (loadedSettings) setSettings(loadedSettings);
      if (state) {
        prevStateRef.current = state;
        hasHydratedRef.current = true;
        setSysState(state);
      }
    });

    const unsubState = api.onSystemState((incoming: SystemState) => {
      if (!hasHydratedRef.current) {
        prevStateRef.current = incoming;
        hasHydratedRef.current = true;
        setSysState(incoming);
        return;
      }

      const prev = prevStateRef.current;

      // 1. Charger plugged in or unplugged
      if (incoming.hasBattery && incoming.acPlugged !== prev.acPlugged) {
        triggerToast({
          kind: 'power',
          title: incoming.acPlugged ? 'Charging' : 'On Battery',
          value: incoming.batteryPercent,
          acPlugged: incoming.acPlugged
        });
      }
      // 2. System volume or mute changed
      else if (incoming.volume !== prev.volume || incoming.muted !== prev.muted) {
        triggerToast({
          kind: 'volume',
          title: incoming.muted ? 'Muted' : 'Volume',
          value: incoming.muted ? 0 : incoming.volume,
          muted: incoming.muted
        });
      }
      // 3. System brightness changed
      else if (
        incoming.brightness >= 0 &&
        prev.brightness >= 0 &&
        incoming.brightness !== prev.brightness
      ) {
        triggerToast({
          kind: 'brightness',
          title: 'Brightness',
          value: incoming.brightness
        });
      }
      // 4. New song started playing (or album art just arrived for active toast)
      else {
        const prevTrackKey = `${prev.media.sourceApp}|${prev.media.title}|${prev.media.artist}`;
        const nextTrackKey = `${incoming.media.sourceApp}|${incoming.media.title}|${incoming.media.artist}`;
        const thumbArrived = !prev.media.thumbnail && Boolean(incoming.media.thumbnail);

        if (
          incoming.media.hasMedia &&
          incoming.media.isPlaying &&
          (nextTrackKey !== prevTrackKey || !prev.media.isPlaying)
        ) {
          triggerToast({
            kind: 'song',
            title: incoming.media.title,
            subtitle: incoming.media.artist || incoming.media.sourceApp,
            thumbnail: incoming.media.thumbnail
          });
        } else if (thumbArrived && incoming.media.isPlaying) {
          setToast((current) =>
            current && current.kind === 'song' && current.title === incoming.media.title
              ? { ...current, thumbnail: incoming.media.thumbnail }
              : current
          );
        }
      }

      prevStateRef.current = incoming;
      setSysState(incoming);
    });

    const unsubSettings = api.onSettingsChanged((updated) => {
      setSettings(updated);
    });

    const unsubCollapse = api.onForceCollapse(() => {
      currentlyIgnoringRef.current = true;
      isDraggingOverRef.current = false;
      dragDepthRef.current = 0;
      setIsDraggingOver(false);
      setIsExpanded(false);
    });

    return () => {
      unsubState();
      unsubSettings();
      unsubCollapse();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, [triggerToast]);

  // Precision Smart Click-Through hit-testing against live animated notch bounds
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      const el = pillRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const pad = 2;
      const insidePill =
        e.clientX >= rect.left - pad &&
        e.clientX <= rect.right + pad &&
        e.clientY >= rect.top - pad &&
        e.clientY <= rect.bottom + pad;

      if (insidePill) {
        syncIgnoreMouse(false);
        setIsExpanded(true);
      } else if (!isDraggingOverRef.current) {
        setIsExpanded(false);
        syncIgnoreMouse(true);
      }
    };

    const handleDocumentLeave = () => {
      if (!isDraggingOverRef.current) {
        setIsExpanded(false);
        syncIgnoreMouse(true);
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', handleDocumentLeave);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      document.documentElement.removeEventListener('mouseleave', handleDocumentLeave);
    };
  }, [syncIgnoreMouse]);

  const mode: IslandMode =
    isExpanded || isDraggingOver ? 'expanded' : toast ? 'toast' : 'idle';
  const targetSize = MODE_DIMENSIONS[mode];

  // Drag & Drop handlers for NotchNook Quick File Drop Shelf
  const handleDragEnter = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!Array.from(e.dataTransfer.types).includes('Files')) return;
    dragDepthRef.current += 1;
    isDraggingOverRef.current = true;
    syncIgnoreMouse(false);
    setIsDraggingOver(true);
    setIsExpanded(true);
    setActiveTab('shelf');
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (Array.from(e.dataTransfer.types).includes('Files')) {
      e.dataTransfer.dropEffect = 'copy';
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
    if (dragDepthRef.current === 0) {
      isDraggingOverRef.current = false;
      setIsDraggingOver(false);
    }
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    dragDepthRef.current = 0;
    isDraggingOverRef.current = false;
    setIsDraggingOver(false);

    const droppedFiles = Array.from(e.dataTransfer.files);
    if (droppedFiles.length === 0 || !window.electronAPI) return;

    const paths = droppedFiles
      .map((file) => window.electronAPI.getFilePath(file))
      .filter((p): p is string => Boolean(p));

    if (paths.length > 0) {
      const updated = await window.electronAPI.addShelfFiles(paths);
      setSettings((prev) => ({ ...prev, pinnedFiles: updated }));
      setActiveTab('shelf');
    }
  };

  const handleMediaControl = useCallback((action: 'playPause' | 'next' | 'prev') => {
    window.electronAPI?.mediaControl(action);
  }, []);

  const handleVolumeChange = useCallback((vol: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(vol)));
    setSysState((prev) => ({ ...prev, volume: clamped, muted: clamped === 0 ? prev.muted : false }));
    window.electronAPI?.setVolume(clamped);
  }, []);

  const handleToggleMute = useCallback(() => {
    window.electronAPI?.toggleMute();
  }, []);

  const handleHeaderVolumeWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const step = e.deltaY < 0 ? 4 : -4;
    handleVolumeChange(sysState.volume + step);
  };

  const isFlushTop = settings.offsetY === 0;
  const cornerClass =
    mode === 'expanded'
      ? isFlushTop
        ? 'rounded-b-[24px] rounded-t-none'
        : 'rounded-[24px]'
      : isFlushTop
        ? 'rounded-b-[15px] rounded-t-none'
        : 'rounded-2xl';

  // Tight, realistic MacBook notch elevation shadow (no distant bloom)
  const shadowClass =
    mode === 'expanded'
      ? 'shadow-[0_6px_14px_rgba(0,0,0,0.5)]'
      : 'shadow-[0_2px_6px_rgba(0,0,0,0.42)]';

  if (!settings.visible) {
    return null;
  }

  const ToastVolumeIcon =
    toast?.muted || (toast?.value ?? 0) === 0
      ? VolumeX
      : (toast?.value ?? 0) < 50
        ? Volume1
        : Volume2;

  return (
    <div className="w-full h-full flex justify-center items-start bg-transparent pointer-events-none">
      <motion.div
        ref={pillRef}
        initial={false}
        animate={{
          width: targetSize.width,
          height: targetSize.height
        }}
        transition={ISLAND_SPRING}
        onMouseEnter={() => {
          syncIgnoreMouse(false);
          setIsExpanded(true);
        }}
        onClick={() => {
          syncIgnoreMouse(false);
          setIsExpanded(true);
        }}
        onDragEnter={handleDragEnter}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className="pointer-events-auto relative overflow-visible"
      >
        {/* MacBook Pro Concave Top "Ears" when flush against top screen edge */}
        {isFlushTop && (
          <>
            <svg
              width="10"
              height="10"
              viewBox="0 0 10 10"
              aria-hidden="true"
              className="pointer-events-none absolute top-0 -left-[10px]"
            >
              <path d="M10 0 L0 0 A10 10 0 0 1 10 10 Z" fill="#000000" />
            </svg>
            <svg
              width="10"
              height="10"
              viewBox="0 0 10 10"
              aria-hidden="true"
              className="pointer-events-none absolute top-0 -right-[10px]"
            >
              <path d="M0 0 L10 0 A10 10 0 0 0 0 10 Z" fill="#000000" />
            </svg>
          </>
        )}

        {/* Inner Notch Surface */}
        <div
          style={{ backgroundColor: '#000000' }}
          className={`w-full h-full relative overflow-hidden bg-black text-white ${cornerClass} ${shadowClass} ${
            mode === 'expanded'
              ? `border-x border-b border-white/[0.08] ${isFlushTop ? '' : 'border-t'}`
              : ''
          }`}
        >
          <AnimatePresence mode="wait" initial={false}>
            {/* 1. IDLE STATE (130px x 32px) */}
            {mode === 'idle' && (
              <motion.div
                key="idle"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.14 }}
                className="w-full h-full px-3 flex items-center justify-between"
              >
                {sysState.media.hasMedia ? (
                  <>
                    <div className="w-[18px] h-[18px] rounded-[5px] overflow-hidden bg-zinc-900 ring-1 ring-white/15 flex items-center justify-center shrink-0">
                      {sysState.media.thumbnail ? (
                        <img
                          src={sysState.media.thumbnail}
                          alt=""
                          className={`w-full h-full object-cover ${
                            sysState.media.isPlaying ? '' : 'opacity-65'
                          }`}
                          draggable={false}
                        />
                      ) : (
                        <Disc3 className="w-3 h-3 text-emerald-400" />
                      )}
                    </div>
                    <Equalizer
                      isPlaying={sysState.media.isPlaying}
                      size="sm"
                      accentClass={sysState.media.isPlaying ? 'bg-emerald-400' : 'bg-zinc-500'}
                    />
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-[7px] h-[7px] rounded-full ${
                          sysState.hasBattery && sysState.acPlugged
                            ? 'bg-emerald-400 shadow-[0_0_5px_rgba(52,211,153,0.75)]'
                            : settings.pinnedFiles.length > 0
                              ? 'bg-indigo-400 shadow-[0_0_5px_rgba(129,140,248,0.75)]'
                              : 'bg-zinc-600'
                        }`}
                      />
                      {settings.pinnedFiles.length > 0 && (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-medium text-indigo-300">
                          <Pin className="w-2.5 h-2.5" />
                          {settings.pinnedFiles.length}
                        </span>
                      )}
                    </div>

                    <span className="text-[11px] font-medium tracking-tight text-zinc-200 tabular-nums">
                      {clockText}
                    </span>
                  </>
                )}
              </motion.div>
            )}

            {/* 2. LIVE ACTIVITY / TOAST STATE (260px x 38px for 2.5s) */}
            {mode === 'toast' && toast && (
              <motion.div
                key={`toast-${toast.kind}`}
                initial={{ opacity: 0, y: -3 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.15 }}
                className="w-full h-full px-3 flex items-center justify-between gap-2.5"
              >
                {toast.kind === 'song' && (
                  <>
                    <div className="w-6 h-6 rounded-[6px] overflow-hidden bg-zinc-900 ring-1 ring-white/15 flex items-center justify-center shrink-0">
                      {toast.thumbnail ? (
                        <img
                          src={toast.thumbnail}
                          alt=""
                          className="w-full h-full object-cover"
                          draggable={false}
                        />
                      ) : (
                        <Disc3 className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-[11.5px] font-semibold text-white truncate leading-tight">
                        {toast.title}
                      </p>
                      {toast.subtitle && (
                        <p className="text-[9.5px] text-zinc-400 truncate leading-tight">
                          {toast.subtitle}
                        </p>
                      )}
                    </div>
                    <Equalizer isPlaying={true} size="sm" accentClass="bg-emerald-400" />
                  </>
                )}

                {toast.kind === 'volume' && (
                  <>
                    <ToastVolumeIcon className="w-4 h-4 text-white shrink-0" />
                    <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                      <motion.div
                        className="h-full rounded-full bg-white"
                        initial={false}
                        animate={{ width: `${toast.value ?? 0}%` }}
                        transition={ISLAND_SPRING}
                      />
                    </div>
                    <span className="text-[11px] font-semibold tabular-nums text-zinc-200 w-[34px] text-right shrink-0">
                      {toast.muted ? 'Mute' : `${toast.value ?? 0}%`}
                    </span>
                  </>
                )}

                {toast.kind === 'brightness' && (
                  <>
                    <Sun className="w-4 h-4 text-amber-300 shrink-0" />
                    <div className="flex-1 h-1.5 rounded-full bg-white/15 overflow-hidden">
                      <motion.div
                        className="h-full rounded-full bg-amber-300"
                        initial={false}
                        animate={{ width: `${toast.value ?? 0}%` }}
                        transition={ISLAND_SPRING}
                      />
                    </div>
                    <span className="text-[11px] font-semibold tabular-nums text-amber-200 w-[34px] text-right shrink-0">
                      {toast.value ?? 0}%
                    </span>
                  </>
                )}

                {toast.kind === 'power' && (
                  <>
                    {toast.acPlugged ? (
                      <BatteryCharging className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Battery className="w-4 h-4 text-amber-400 shrink-0" />
                    )}
                    <div className="flex-1 flex flex-col gap-1 min-w-0">
                      <div className="flex items-center justify-between text-[10px] leading-none">
                        <span
                          className={
                            toast.acPlugged
                              ? 'text-emerald-300 font-medium'
                              : 'text-amber-300 font-medium'
                          }
                        >
                          {toast.title}
                        </span>
                        <span className="tabular-nums font-semibold text-zinc-200">
                          {toast.value ?? 100}%
                        </span>
                      </div>
                      <div className="w-full h-1.5 rounded-full bg-white/15 overflow-hidden">
                        <motion.div
                          className={`h-full rounded-full ${
                            toast.acPlugged ? 'bg-emerald-400' : 'bg-amber-400'
                          }`}
                          initial={false}
                          animate={{ width: `${toast.value ?? 100}%` }}
                          transition={ISLAND_SPRING}
                        />
                      </div>
                    </div>
                  </>
                )}
              </motion.div>
            )}

            {/* 3. HOVER / EXPANDED STATE (380px x 155px) */}
            {mode === 'expanded' && (
              <motion.div
                key="expanded"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.14 }}
                className="w-full h-full px-3.5 pt-2.5 pb-3 flex flex-col justify-between"
              >
                {/* Top Navigation & System Status HUD Strip */}
                <div className="relative z-10 flex items-center justify-between h-[24px]">
                  <div className="flex items-center gap-1 bg-white/[0.07] p-0.5 rounded-full border border-white/[0.05]">
                    <button
                      type="button"
                      onClick={() => setActiveTab('media')}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-medium transition-colors ${
                        activeTab === 'media'
                          ? 'bg-white text-black shadow-sm'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <Music2 className="w-3 h-3" />
                      Now Playing
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('shelf')}
                      className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-medium transition-colors ${
                        activeTab === 'shelf'
                          ? 'bg-white text-black shadow-sm'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      <FolderKanban className="w-3 h-3" />
                      Tray
                      {settings.pinnedFiles.length > 0 && (
                        <span
                          className={`px-1 rounded-full text-[9px] font-bold ${
                            activeTab === 'shelf'
                              ? 'bg-black/15 text-black'
                              : 'bg-indigo-500/30 text-indigo-300'
                          }`}
                        >
                          {settings.pinnedFiles.length}
                        </span>
                      )}
                    </button>
                  </div>

                  {/* Live Battery & Quick Brightness HUD */}
                  <div
                    onWheel={handleHeaderVolumeWheel}
                    className="flex items-center gap-2 text-[10.5px] text-zinc-300"
                  >
                    {sysState.brightness >= 0 && (
                      <span
                        className="inline-flex items-center gap-1 text-zinc-400 tabular-nums"
                        title={`Brightness: ${sysState.brightness}%`}
                      >
                        <Sun className="w-3 h-3 text-amber-300/80" />
                        {sysState.brightness}%
                      </span>
                    )}

                    {sysState.hasBattery ? (
                      <div
                        className="inline-flex items-center gap-1.5 bg-white/[0.06] px-2 py-0.5 rounded-full border border-white/[0.05]"
                        title={
                          sysState.acPlugged
                            ? `Charging (${sysState.batteryPercent}%)`
                            : `Battery (${sysState.batteryPercent}%)`
                        }
                      >
                        {sysState.acPlugged && (
                          <Zap className="w-3 h-3 text-emerald-400 fill-emerald-400" />
                        )}
                        <div className="w-5 h-2 rounded-[3px] border border-zinc-500 p-[1px] flex items-center">
                          <div
                            className={`h-full rounded-[1px] transition-all ${
                              sysState.acPlugged
                                ? 'bg-emerald-400'
                                : sysState.batteryPercent <= 20
                                  ? 'bg-red-400'
                                  : 'bg-zinc-200'
                            }`}
                            style={{ width: `${Math.max(8, sysState.batteryPercent)}%` }}
                          />
                        </div>
                        <span className="tabular-nums font-medium text-[10px]">
                          {sysState.batteryPercent}%
                        </span>
                      </div>
                    ) : (
                      <span className="inline-flex items-center gap-1 bg-white/[0.06] px-2 py-0.5 rounded-full text-[10px] text-emerald-300">
                        <Zap className="w-2.5 h-2.5 fill-current" />
                        AC
                      </span>
                    )}
                  </div>
                </div>

                {/* Active Panel Body */}
                {activeTab === 'media' ? (
                  <MediaPanel
                    media={sysState.media}
                    volume={sysState.volume}
                    muted={sysState.muted}
                    onMediaControl={handleMediaControl}
                    onVolumeChange={handleVolumeChange}
                    onToggleMute={handleToggleMute}
                  />
                ) : (
                  <FileShelf
                    files={settings.pinnedFiles}
                    isDraggingOver={isDraggingOver}
                    onPickFiles={async () => {
                      const updated = await window.electronAPI.pickShelfFiles();
                      setSettings((prev) => ({ ...prev, pinnedFiles: updated }));
                    }}
                    onRemoveFile={async (filePath) => {
                      const updated = await window.electronAPI.removeShelfFile(filePath);
                      setSettings((prev) => ({ ...prev, pinnedFiles: updated }));
                    }}
                    onClearFiles={async () => {
                      const updated = await window.electronAPI.clearShelfFiles();
                      setSettings((prev) => ({ ...prev, pinnedFiles: updated }));
                    }}
                    onOpenFile={(filePath) => window.electronAPI.openShelfFile(filePath)}
                    onRevealFile={(filePath) => window.electronAPI.revealShelfFile(filePath)}
                    onStartNativeDrag={(filePath) => window.electronAPI.startFileDrag(filePath)}
                  />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
};

export default App;
