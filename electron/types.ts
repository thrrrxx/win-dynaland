export interface MediaInfo {
  hasMedia: boolean;
  isPlaying: boolean;
  title: string;
  artist: string;
  album: string;
  sourceApp: string;
  thumbnail: string;
  position: number;
  duration: number;
  lastUpdatedMs: number;
}

export interface SystemState {
  volume: number;
  muted: boolean;
  acPlugged: boolean;
  batteryPercent: number;
  hasBattery: boolean;
  brightness: number;
  media: MediaInfo;
}

export interface PinnedFileItem {
  id: string;
  name: string;
  path: string;
  size: number;
  ext: string;
  iconDataUrl: string;
  addedAt: number;
}

export interface AppSettings {
  visible: boolean;
  offsetX: number;
  offsetY: number;
  startWithWindows: boolean;
  pinnedFiles: PinnedFileItem[];
}

export type BridgeCommand =
  | { cmd: 'playPause' | 'next' | 'prev' | 'toggleMute' | 'refresh' }
  | { cmd: 'setVolume'; value: number };
