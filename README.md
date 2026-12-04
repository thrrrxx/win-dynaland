# Win-Dynaland

A lightweight Windows 10/11 Dynamic Island & NotchNook utility built with **Electron**, **React**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, and a persistent headless **WinRT / CoreAudio / Win32 PowerShell + C# bridge**.

## Features

- **Top-Center Flush Island:** Frameless, transparent, `alwaysOnTop` (`screen-saver` level), hidden from the Windows Taskbar (`skipTaskbar: true`).
- **Smart Click-Through:** Transparent bounding box uses `setIgnoreMouseEvents(true, { forward: true })` plus a main-process cursor safety watchdog so browser tabs and top-bar controls are never blocked.
- **Fluid Spring Morphing (`stiffness: 400, damping: 30`):**
  - **Idle (`130px × 32px`):** Pure `#000000` pill with live clock/status dot or mini album art + animated equalizer.
  - **Live Activity / Toast (`260px × 38px`, 2.5s):** Triggers on new song playback, system volume/mute changes, brightness changes, and AC charger plug/unplug events.
  - **Expanded (`380px × 155px`):** Smoothly expands on hover/click and collapses when the cursor leaves.
- **System Media Transport Controls (SMTC):** Reads track metadata, album art thumbnails, and playback status from Spotify, Chrome, Edge, YouTube, Apple Music, VLC, etc., with working Previous / Play-Pause / Next controls.
- **NotchNook Quick File Drop Shelf:** Drag and drop files onto the island to pin them, then drag cards directly out into Explorer, Discord, Slack, or browsers using native OS `startDrag`.
- **System Tray Integration:** Toggle visibility, adjust horizontal/vertical webcam-bezel offsets, toggle **Start with Windows**, or quit cleanly.

## Quick Start

```powershell
# Install dependencies
npm install

# Generate 256x256 app icon & 32x32 tray icon
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\generate-icons.ps1

# Run in development mode
npm run dev

# Build production bundles
npm run build

# Package standalone Windows NSIS .exe installer into release/
npm run dist
```
