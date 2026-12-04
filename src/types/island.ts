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

export type IslandMode = 'idle' | 'toast' | 'expanded';

export type ToastKind = 'song' | 'volume' | 'brightness' | 'power';

export interface ToastPayload {
  id: number;
  kind: ToastKind;
  title: string;
  subtitle?: string;
  value?: number;
  muted?: boolean;
  acPlugged?: boolean;
  thumbnail?: string;
}

export interface ElectronAPI {
  getInitialData: () => Promise<{ state: SystemState | null; settings: AppSettings }>;
  setIgnoreMouseEvents: (ignore: boolean) => void;
  mediaControl: (action: 'playPause' | 'next' | 'prev') => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  getFilePath: (file: File) => string;
  addShelfFiles: (filePaths: string[]) => Promise<PinnedFileItem[]>;
  pickShelfFiles: () => Promise<PinnedFileItem[]>;
  removeShelfFile: (filePath: string) => Promise<PinnedFileItem[]>;
  clearShelfFiles: () => Promise<PinnedFileItem[]>;
  openShelfFile: (filePath: string) => void;
  revealShelfFile: (filePath: string) => void;
  startFileDrag: (filePath: string) => void;
  onSystemState: (callback: (state: SystemState) => void) => () => void;
  onSettingsChanged: (callback: (settings: AppSettings) => void) => () => void;
  onForceCollapse: (callback: () => void) => () => void;
}

declare global {
  interface Window {
    electronAPI: ElectronAPI;
  }
}
