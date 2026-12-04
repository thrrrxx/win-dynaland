import { spawn, ChildProcessWithoutNullStreams } from 'child_process';
import * as path from 'path';
import * as readline from 'readline';
import { app } from 'electron';
import { BridgeCommand, SystemState } from './types';

const DEFAULT_STATE: SystemState = {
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
    album: '',
    sourceApp: '',
    thumbnail: '',
    position: 0,
    duration: 0,
    lastUpdatedMs: 0
  }
};

export class WindowsSystemBridge {
  private proc: ChildProcessWithoutNullStreams | null = null;
  private rl: readline.Interface | null = null;
  private disposed = false;
  private restartTimer: NodeJS.Timeout | null = null;
  private latestState: SystemState = DEFAULT_STATE;
  private readonly onUpdate: (state: SystemState) => void;

  constructor(onUpdate: (state: SystemState) => void) {
    this.onUpdate = onUpdate;
  }

  public start(): void {
    if (this.disposed || this.proc) return;

    const scriptPath = app.isPackaged
      ? path.join(process.resourcesPath, 'scripts', 'win-bridge.ps1')
      : path.join(__dirname, '..', 'electron', 'scripts', 'win-bridge.ps1');

    const child = spawn(
      'powershell.exe',
      [
        '-NoLogo',
        '-NoProfile',
        '-NonInteractive',
        '-ExecutionPolicy',
        'Bypass',
        '-File',
        scriptPath
      ],
      {
        windowsHide: true,
        stdio: ['pipe', 'pipe', 'pipe']
      }
    );

    this.proc = child;

    this.rl = readline.createInterface({
      input: child.stdout,
      crlfDelay: Infinity
    });

    this.rl.on('line', (line: string) => {
      const trimmed = line.trim();
      if (!trimmed.startsWith('{')) return;
      try {
        const parsed = JSON.parse(trimmed) as Partial<SystemState>;
        this.latestState = {
          volume: typeof parsed.volume === 'number' && parsed.volume >= 0 ? parsed.volume : this.latestState.volume,
          muted: Boolean(parsed.muted),
          acPlugged: Boolean(parsed.acPlugged),
          batteryPercent: typeof parsed.batteryPercent === 'number' ? parsed.batteryPercent : 100,
          hasBattery: Boolean(parsed.hasBattery),
          brightness: typeof parsed.brightness === 'number' ? parsed.brightness : -1,
          media: {
            hasMedia: Boolean(parsed.media?.hasMedia),
            isPlaying: Boolean(parsed.media?.isPlaying),
            title: parsed.media?.title ?? '',
            artist: parsed.media?.artist ?? '',
            album: parsed.media?.album ?? '',
            sourceApp: parsed.media?.sourceApp ?? '',
            thumbnail: parsed.media?.thumbnail ?? '',
            position: typeof parsed.media?.position === 'number' ? parsed.media.position : 0,
            duration: typeof parsed.media?.duration === 'number' ? parsed.media.duration : 0,
            lastUpdatedMs: typeof parsed.media?.lastUpdatedMs === 'number' ? parsed.media.lastUpdatedMs : 0
          }
        };
        this.onUpdate(this.latestState);
      } catch {
        // Ignore malformed stdout lines
      }
    });

    child.on('exit', () => {
      this.cleanupProcess();
      if (!this.disposed) {
        this.restartTimer = setTimeout(() => this.start(), 2000);
      }
    });

    child.on('error', () => {
      this.cleanupProcess();
      if (!this.disposed) {
        this.restartTimer = setTimeout(() => this.start(), 3000);
      }
    });
  }

  public getLatestState(): SystemState {
    return this.latestState;
  }

  public sendCommand(command: BridgeCommand): void {
    if (!this.proc || !this.proc.stdin.writable) return;
    try {
      this.proc.stdin.write(JSON.stringify(command) + '\n', 'utf8');
    } catch {
      // Ignore write failures during shutdown
    }
  }

  public dispose(): void {
    this.disposed = true;
    if (this.restartTimer) {
      clearTimeout(this.restartTimer);
      this.restartTimer = null;
    }
    if (this.proc) {
      try {
        this.proc.stdin.end();
      } catch {
        // Ignore stdin close errors
      }
      try {
        this.proc.kill();
      } catch {
        // Ignore process kill errors
      }
    }
    this.cleanupProcess();
  }

  private cleanupProcess(): void {
    if (this.rl) {
      this.rl.removeAllListeners();
      this.rl.close();
      this.rl = null;
    }
    this.proc = null;
  }
}
