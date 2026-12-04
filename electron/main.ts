import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  shell,
  Tray
} from 'electron';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import { AppSettings, PinnedFileItem, SystemState } from './types';
import { WindowsSystemBridge } from './winBridge';

// Optimize background Chromium footprint
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');
app.commandLine.appendSwitch('enable-gpu-rasterization');

const WINDOW_WIDTH = 420;
const WINDOW_HEIGHT = 200;

// Fallback 16x16 dark pill PNG data URL in case icon asset is ever moved
const FALLBACK_ICON_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAAOUlEQVQ4T2NkYGD4z0ABYBw1gGE0DBhGw4BhWIQZwGg0DBgGQ5gBjEbDgGEwhBnAaDQMGAZDmAEATB4QEf7f6b4AAAAASUVORK5CYII=';

let mainWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let sysBridge: WindowsSystemBridge | null = null;
let cursorWatchInterval: NodeJS.Timeout | null = null;
let isMouseInteractive = false;
let isModalOpen = false;

const DEFAULT_SETTINGS: AppSettings = {
  visible: true,
  offsetX: 0,
  offsetY: 0,
  startWithWindows: false,
  pinnedFiles: []
};

let settings: AppSettings = { ...DEFAULT_SETTINGS };

function getSettingsPath(): string {
  return path.join(app.getPath('userData'), 'win-dynaland-settings.json');
}

function loadSettings(): AppSettings {
  try {
    const file = getSettingsPath();
    if (fs.existsSync(file)) {
      const raw = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<AppSettings>;
      const validFiles = Array.isArray(raw.pinnedFiles)
        ? raw.pinnedFiles.filter((f) => f && typeof f.path === 'string' && fs.existsSync(f.path))
        : [];
      const loginStatus = app.isPackaged ? app.getLoginItemSettings().openAtLogin : Boolean(raw.startWithWindows);
      return {
        visible: typeof raw.visible === 'boolean' ? raw.visible : true,
        offsetX: typeof raw.offsetX === 'number' ? raw.offsetX : 0,
        offsetY: typeof raw.offsetY === 'number' ? Math.max(0, raw.offsetY) : 0,
        startWithWindows: loginStatus,
        pinnedFiles: validFiles
      };
    }
  } catch {
    // Fall back to default settings
  }
  return { ...DEFAULT_SETTINGS };
}

function saveSettings(): void {
  try {
    fs.writeFileSync(getSettingsPath(), JSON.stringify(settings, null, 2), 'utf8');
  } catch {
    // Ignore disk write errors
  }
}

function broadcastSettings(): void {
  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send('settings:updated', settings);
  }
}

function getTrayImage(): Electron.NativeImage {
  const candidates = app.isPackaged
    ? [path.join(__dirname, '..', 'dist', 'tray-icon.png'), path.join(__dirname, '..', 'dist', 'icon.png')]
    : [path.join(__dirname, '..', 'public', 'tray-icon.png'), path.join(__dirname, '..', 'public', 'icon.png')];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      const img = nativeImage.createFromPath(candidate);
      if (!img.isEmpty()) {
        return img.resize({ width: 16, height: 16 });
      }
    }
  }
  return nativeImage.createFromDataURL(FALLBACK_ICON_DATA_URL);
}

function positionIslandWindow(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  const primary = screen.getPrimaryDisplay();
  const { x, y, width } = primary.bounds;
  const targetX = Math.round(x + (width - WINDOW_WIDTH) / 2) + settings.offsetX;
  const targetY = y + Math.max(0, settings.offsetY);
  mainWindow.setBounds({
    x: targetX,
    y: targetY,
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT
  });
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
}

function setWindowClickThrough(ignore: boolean): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (ignore) {
    isMouseInteractive = false;
    mainWindow.setIgnoreMouseEvents(true, { forward: true });
  } else {
    isMouseInteractive = true;
    mainWindow.setIgnoreMouseEvents(false);
    mainWindow.setAlwaysOnTop(true, 'screen-saver');
  }
}

function startCursorSafetyWatchdog(): void {
  if (cursorWatchInterval) clearInterval(cursorWatchInterval);
  cursorWatchInterval = setInterval(() => {
    if (!isMouseInteractive || isModalOpen || !mainWindow || mainWindow.isDestroyed()) return;
    if (!mainWindow.isVisible()) return;

    const cursor = screen.getCursorScreenPoint();
    const bounds = mainWindow.getBounds();
    const insideWindow =
      cursor.x >= bounds.x &&
      cursor.x <= bounds.x + bounds.width &&
      cursor.y >= bounds.y &&
      cursor.y <= bounds.y + bounds.height;

    if (!insideWindow) {
      setWindowClickThrough(true);
      mainWindow.webContents.send('window:force-collapse');
    }
  }, 120);
}

function createIslandWindow(): void {
  mainWindow = new BrowserWindow({
    width: WINDOW_WIDTH,
    height: WINDOW_HEIGHT,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    movable: false,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false
    }
  });

  positionIslandWindow();
  mainWindow.setAlwaysOnTop(true, 'screen-saver');
  mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  setWindowClickThrough(true);

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow) return;
    positionIslandWindow();
    if (settings.visible) {
      mainWindow.showInactive();
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function applyVisibility(visible: boolean): void {
  settings.visible = visible;
  saveSettings();
  if (mainWindow && !mainWindow.isDestroyed()) {
    if (visible) {
      positionIslandWindow();
      mainWindow.showInactive();
      mainWindow.setAlwaysOnTop(true, 'screen-saver');
      setWindowClickThrough(true);
    } else {
      setWindowClickThrough(true);
      mainWindow.hide();
    }
  }
  rebuildTrayMenu();
  broadcastSettings();
}

function updateOffsets(offsetX: number, offsetY: number): void {
  settings.offsetX = Math.max(-600, Math.min(600, Math.round(offsetX)));
  settings.offsetY = Math.max(0, Math.min(200, Math.round(offsetY)));
  saveSettings();
  positionIslandWindow();
  rebuildTrayMenu();
  broadcastSettings();
}

function toggleAutoLaunch(enabled: boolean): void {
  settings.startWithWindows = enabled;
  try {
    app.setLoginItemSettings({
      openAtLogin: enabled,
      path: app.getPath('exe')
    });
  } catch {
    // Ignore login item registration errors in unpacked dev mode
  }
  saveSettings();
  rebuildTrayMenu();
  broadcastSettings();
}

function rebuildTrayMenu(): void {
  if (!tray) return;

  const horizontalPresets = [-120, -60, -30, -15, 0, 15, 30, 60, 120];
  const verticalPresets = [0, 4, 8, 14, 22, 32, 44];

  const contextMenu = Menu.buildFromTemplate([
    {
      label: `Win-Dynaland (${settings.visible ? 'Visible' : 'Hidden'})`,
      enabled: false
    },
    { type: 'separator' },
    {
      label: 'Toggle Visibility',
      type: 'checkbox',
      checked: settings.visible,
      click: () => applyVisibility(!settings.visible)
    },
    {
      label: `Adjust Position Offset (X: ${settings.offsetX}px, Y: ${settings.offsetY}px)`,
      submenu: [
        { label: 'Horizontal Offset', enabled: false },
        ...horizontalPresets.map((xVal) => ({
          label: xVal === 0 ? '0px (Screen Center)' : `${xVal > 0 ? '+' : ''}${xVal}px`,
          type: 'radio' as const,
          checked: settings.offsetX === xVal,
          click: () => updateOffsets(xVal, settings.offsetY)
        })),
        { type: 'separator' as const },
        {
          label: 'Nudge Left (-10px)',
          click: () => updateOffsets(settings.offsetX - 10, settings.offsetY)
        },
        {
          label: 'Nudge Right (+10px)',
          click: () => updateOffsets(settings.offsetX + 10, settings.offsetY)
        },
        { type: 'separator' as const },
        { label: 'Vertical Offset (Webcam Bezel)', enabled: false },
        ...verticalPresets.map((yVal) => ({
          label: yVal === 0 ? '0px (Flush with Top Edge)' : `+${yVal}px`,
          type: 'radio' as const,
          checked: settings.offsetY === yVal,
          click: () => updateOffsets(settings.offsetX, yVal)
        })),
        { type: 'separator' as const },
        {
          label: 'Nudge Up (-4px)',
          click: () => updateOffsets(settings.offsetX, settings.offsetY - 4)
        },
        {
          label: 'Nudge Down (+4px)',
          click: () => updateOffsets(settings.offsetX, settings.offsetY + 4)
        },
        { type: 'separator' as const },
        {
          label: 'Reset Offsets to Default (0, 0)',
          click: () => updateOffsets(0, 0)
        }
      ]
    },
    {
      label: 'Start with Windows',
      type: 'checkbox',
      checked: settings.startWithWindows,
      click: (menuItem) => toggleAutoLaunch(menuItem.checked)
    },
    { type: 'separator' },
    {
      label: 'Quit',
      click: () => {
        if (sysBridge) sysBridge.dispose();
        app.quit();
      }
    }
  ]);

  tray.setToolTip('Win-Dynaland — Dynamic Island for Windows');
  tray.setContextMenu(contextMenu);
}

function createSystemTray(): void {
  tray = new Tray(getTrayImage());
  tray.on('double-click', () => {
    applyVisibility(!settings.visible);
  });
  rebuildTrayMenu();
}

async function buildPinnedFileItems(filePaths: string[]): Promise<PinnedFileItem[]> {
  const existingByPath = new Map<string, PinnedFileItem>(
    settings.pinnedFiles.map((item) => [item.path.toLowerCase(), item])
  );

  for (const rawPath of filePaths) {
    if (!rawPath || typeof rawPath !== 'string') continue;
    const normalized = path.resolve(rawPath);
    const key = normalized.toLowerCase();
    if (existingByPath.has(key)) continue;

    try {
      if (!fs.existsSync(normalized)) continue;
      const stat = fs.statSync(normalized);
      let iconDataUrl = FALLBACK_ICON_DATA_URL;
      try {
        const icon = await app.getFileIcon(normalized, { size: 'normal' });
        if (!icon.isEmpty()) {
          iconDataUrl = icon.toDataURL();
        }
      } catch {
        // Keep fallback icon
      }

      const ext = stat.isDirectory()
        ? 'FOLDER'
        : path.extname(normalized).replace(/^\./, '').toUpperCase() || 'FILE';

      existingByPath.set(key, {
        id: crypto.randomUUID(),
        name: path.basename(normalized),
        path: normalized,
        size: stat.isDirectory() ? 0 : stat.size,
        ext,
        iconDataUrl,
        addedAt: Date.now()
      });
    } catch {
      // Skip inaccessible paths
    }
  }

  settings.pinnedFiles = Array.from(existingByPath.values()).slice(-24);
  saveSettings();
  broadcastSettings();
  return settings.pinnedFiles;
}

function registerIpcHandlers(): void {
  ipcMain.handle('island:get-initial-data', () => {
    return {
      state: sysBridge ? sysBridge.getLatestState() : null,
      settings
    };
  });

  ipcMain.on('window:set-ignore-mouse', (_event, ignore: boolean) => {
    setWindowClickThrough(Boolean(ignore));
  });

  ipcMain.on('media:control', (_event, action: 'playPause' | 'next' | 'prev') => {
    if (!sysBridge) return;
    if (action === 'playPause' || action === 'next' || action === 'prev') {
      sysBridge.sendCommand({ cmd: action });
    }
  });

  ipcMain.on('audio:set-volume', (_event, volume: number) => {
    if (!sysBridge || typeof volume !== 'number') return;
    sysBridge.sendCommand({ cmd: 'setVolume', value: Math.round(volume) });
  });

  ipcMain.on('audio:toggle-mute', () => {
    if (!sysBridge) return;
    sysBridge.sendCommand({ cmd: 'toggleMute' });
  });

  ipcMain.handle('shelf:add-files', async (_event, filePaths: string[]) => {
    if (!Array.isArray(filePaths)) return settings.pinnedFiles;
    return buildPinnedFileItems(filePaths);
  });

  ipcMain.handle('shelf:pick-files', async () => {
    if (!mainWindow) return settings.pinnedFiles;
    isModalOpen = true;
    try {
      const result = await dialog.showOpenDialog(mainWindow, {
        title: 'Pin Files to Win-Dynaland Shelf',
        properties: ['openFile', 'multiSelections']
      });
      if (result.canceled || result.filePaths.length === 0) {
        return settings.pinnedFiles;
      }
      return await buildPinnedFileItems(result.filePaths);
    } finally {
      isModalOpen = false;
    }
  });

  ipcMain.handle('shelf:remove-file', (_event, filePath: string) => {
    settings.pinnedFiles = settings.pinnedFiles.filter(
      (item) => item.path.toLowerCase() !== String(filePath).toLowerCase()
    );
    saveSettings();
    broadcastSettings();
    return settings.pinnedFiles;
  });

  ipcMain.handle('shelf:clear-files', () => {
    settings.pinnedFiles = [];
    saveSettings();
    broadcastSettings();
    return settings.pinnedFiles;
  });

  ipcMain.on('shelf:open-file', (_event, filePath: string) => {
    if (filePath && fs.existsSync(filePath)) {
      shell.openPath(filePath);
    }
  });

  ipcMain.on('shelf:reveal-file', (_event, filePath: string) => {
    if (filePath && fs.existsSync(filePath)) {
      shell.showItemInFolder(filePath);
    }
  });

  ipcMain.on('shelf:start-drag', (event, filePath: string) => {
    if (!filePath || !fs.existsSync(filePath)) return;
    const pinned = settings.pinnedFiles.find(
      (f) => f.path.toLowerCase() === filePath.toLowerCase()
    );
    let dragIcon = pinned?.iconDataUrl
      ? nativeImage.createFromDataURL(pinned.iconDataUrl)
      : nativeImage.createEmpty();
    if (dragIcon.isEmpty()) {
      dragIcon = getTrayImage();
    }
    event.sender.startDrag({
      file: filePath,
      icon: dragIcon
    });
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    applyVisibility(true);
  });

  app.whenReady().then(() => {
    settings = loadSettings();
    registerIpcHandlers();
    createIslandWindow();
    createSystemTray();
    startCursorSafetyWatchdog();

    sysBridge = new WindowsSystemBridge((state: SystemState) => {
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('system:state', state);
      }
    });
    sysBridge.start();

    screen.on('display-metrics-changed', () => positionIslandWindow());
    screen.on('display-added', () => positionIslandWindow());
    screen.on('display-removed', () => positionIslandWindow());
  });
}

app.on('window-all-closed', () => {
  // Keep running in System Tray until user selects Quit
});

app.on('before-quit', () => {
  if (cursorWatchInterval) {
    clearInterval(cursorWatchInterval);
    cursorWatchInterval = null;
  }
  if (sysBridge) {
    sysBridge.dispose();
    sysBridge = null;
  }
});
