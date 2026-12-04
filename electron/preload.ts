import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type { AppSettings, PinnedFileItem, SystemState } from './types';

const electronAPI = {
  getInitialData: (): Promise<{ state: SystemState; settings: AppSettings }> =>
    ipcRenderer.invoke('island:get-initial-data'),

  setIgnoreMouseEvents: (ignore: boolean): void => {
    ipcRenderer.send('window:set-ignore-mouse', ignore);
  },

  mediaControl: (action: 'playPause' | 'next' | 'prev'): void => {
    ipcRenderer.send('media:control', action);
  },

  setVolume: (volume: number): void => {
    ipcRenderer.send('audio:set-volume', volume);
  },

  toggleMute: (): void => {
    ipcRenderer.send('audio:toggle-mute');
  },

  getFilePath: (file: File): string => {
    try {
      return webUtils.getPathForFile(file);
    } catch {
      return '';
    }
  },

  addShelfFiles: (filePaths: string[]): Promise<PinnedFileItem[]> =>
    ipcRenderer.invoke('shelf:add-files', filePaths),

  pickShelfFiles: (): Promise<PinnedFileItem[]> =>
    ipcRenderer.invoke('shelf:pick-files'),

  removeShelfFile: (filePath: string): Promise<PinnedFileItem[]> =>
    ipcRenderer.invoke('shelf:remove-file', filePath),

  clearShelfFiles: (): Promise<PinnedFileItem[]> =>
    ipcRenderer.invoke('shelf:clear-files'),

  openShelfFile: (filePath: string): void => {
    ipcRenderer.send('shelf:open-file', filePath);
  },

  revealShelfFile: (filePath: string): void => {
    ipcRenderer.send('shelf:reveal-file', filePath);
  },

  startFileDrag: (filePath: string): void => {
    ipcRenderer.send('shelf:start-drag', filePath);
  },

  onSystemState: (callback: (state: SystemState) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, state: SystemState) => callback(state);
    ipcRenderer.on('system:state', handler);
    return () => ipcRenderer.removeListener('system:state', handler);
  },

  onSettingsChanged: (callback: (settings: AppSettings) => void): (() => void) => {
    const handler = (_event: Electron.IpcRendererEvent, settings: AppSettings) => callback(settings);
    ipcRenderer.on('settings:updated', handler);
    return () => ipcRenderer.removeListener('settings:updated', handler);
  },

  onForceCollapse: (callback: () => void): (() => void) => {
    const handler = () => callback();
    ipcRenderer.on('window:force-collapse', handler);
    return () => ipcRenderer.removeListener('window:force-collapse', handler);
  }
};

contextBridge.exposeInMainWorld('electronAPI', electronAPI);
