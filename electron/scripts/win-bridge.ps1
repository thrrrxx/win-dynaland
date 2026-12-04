# Win-Dynaland Native System Bridge
# Persistent single-process daemon for Windows 10/11 SMTC, CoreAudio, Brightness & Power.
# Communicates with Electron Main via UTF-8 newline-delimited JSON over stdin/stdout.

[Console]::InputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$ErrorActionPreference = 'SilentlyContinue'

Add-Type -AssemblyName System.Runtime.WindowsRuntime
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties, Windows.Media.Control, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IRandomAccessStreamWithContentType, Windows.Storage.Streams, ContentType = WindowsRuntime]
$null = [Windows.Storage.Streams.IInputStream, Windows.Storage.Streams, ContentType = WindowsRuntime]

$asTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsTask' -and
    $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
})[0]

# Pre-resolve AsStreamForRead(IInputStream) so System.__ComObject WinRT streams work reliably in PS 5.1
$asStreamForReadMethod = [System.IO.WindowsRuntimeStreamExtensions].GetMethods() | Where-Object {
    $_.Name -eq 'AsStreamForRead' -and
    $_.GetParameters().Count -eq 1 -and
    $_.GetParameters()[0].ParameterType.Name -eq 'IInputStream'
} | Select-Object -First 1

if (-not $asStreamForReadMethod) {
    $asStreamForReadMethod = [System.IO.WindowsRuntimeStreamExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsStreamForRead' -and $_.GetParameters().Count -eq 1
    } | Select-Object -First 1
}

function Await-WinRT {
    param($WinRtOp, [Type]$ResultType)
    if ($null -eq $WinRtOp) { return $null }
    try {
        $asTask = $asTaskGeneric.MakeGenericMethod($ResultType)
        $netTask = $asTask.Invoke($null, @($WinRtOp))
        if ($netTask.Wait(1500)) {
            return $netTask.Result
        }
    } catch { }
    return $null
}

function Get-ImageMimeType {
    param([byte[]]$Bytes)
    if ($null -ne $Bytes -and $Bytes.Length -ge 12) {
        if ($Bytes[0] -eq 0xFF -and $Bytes[1] -eq 0xD8 -and $Bytes[2] -eq 0xFF) {
            return "image/jpeg"
        }
        if ($Bytes[0] -eq 0x89 -and $Bytes[1] -eq 0x50 -and $Bytes[2] -eq 0x4E -and $Bytes[3] -eq 0x47) {
            return "image/png"
        }
        if ($Bytes[0] -eq 0x47 -and $Bytes[1] -eq 0x49 -and $Bytes[2] -eq 0x46) {
            return "image/gif"
        }
        if ($Bytes[0] -eq 0x52 -and $Bytes[1] -eq 0x49 -and $Bytes[2] -eq 0x46 -and $Bytes[3] -eq 0x46 -and
            $Bytes[8] -eq 0x57 -and $Bytes[9] -eq 0x45 -and $Bytes[10] -eq 0x42 -and $Bytes[11] -eq 0x50) {
            return "image/webp"
        }
        if ($Bytes[0] -eq 0x42 -and $Bytes[1] -eq 0x4D) {
            return "image/bmp"
        }
    }
    return "image/png"
}

function Read-ThumbnailDataUrl {
    param($ThumbRef)
    if ($null -eq $ThumbRef -or $null -eq $asStreamForReadMethod) { return "" }
    $ras = Await-WinRT ($ThumbRef.OpenReadAsync()) ([Windows.Storage.Streams.IRandomAccessStreamWithContentType])
    if ($null -eq $ras) { return "" }

    $netStream = $null
    $ms = $null
    try {
        $netStream = $asStreamForReadMethod.Invoke($null, @($ras))
        $ms = New-Object System.IO.MemoryStream
        $netStream.CopyTo($ms)
        $bytes = $ms.ToArray()

        if ($null -ne $bytes -and $bytes.Length -gt 0 -and $bytes.Length -lt 4194304) {
            $mime = Get-ImageMimeType -Bytes $bytes
            return "data:$mime;base64," + [Convert]::ToBase64String($bytes)
        }
    } catch {
    } finally {
        if ($null -ne $ms) { $ms.Dispose() }
        if ($null -ne $netStream) { $netStream.Dispose() }
        try { [System.Runtime.InteropServices.Marshal]::FinalReleaseComObject($ras) | Out-Null } catch { }
    }
    return ""
}

Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;

namespace WinDynaland {
    [StructLayout(LayoutKind.Sequential)]
    public struct SYSTEM_POWER_STATUS {
        public byte ACLineStatus;
        public byte BatteryFlag;
        public byte BatteryLifePercent;
        public byte SystemStatusFlag;
        public int BatteryLifeTime;
        public int BatteryFullLifeTime;
    }

    [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioEndpointVolume {
        int RegisterControlChangeNotify(IntPtr pNotify);
        int UnregisterControlChangeNotify(IntPtr pNotify);
        int GetChannelCount(out int pnChannelCount);
        int SetMasterVolumeLevel(float fLevelDB, Guid pguidEventContext);
        int SetMasterVolumeLevelScalar(float fLevel, Guid pguidEventContext);
        int GetMasterVolumeLevel(out float pfLevelDB);
        int GetMasterVolumeLevelScalar(out float pfLevel);
        int SetChannelVolumeLevel(uint nChannel, float fLevelDB, Guid pguidEventContext);
        int SetChannelVolumeLevelScalar(uint nChannel, float fLevel, Guid pguidEventContext);
        int GetChannelVolumeLevel(uint nChannel, out float pfLevelDB);
        int GetChannelVolumeLevelScalar(uint nChannel, out float pfLevel);
        int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, Guid pguidEventContext);
        int GetMute(out bool pbMute);
    }

    [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice {
        int Activate(ref Guid id, int clsCtx, IntPtr activationParams, [MarshalAs(UnmanagedType.IUnknown)] out object interfacePointer);
    }

    [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator {
        int NotImpl1();
        int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice endpoint);
    }

    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    class MMDeviceEnumeratorComObject { }

    public static class NativeSys {
        [DllImport("kernel32.dll")]
        public static extern bool GetSystemPowerStatus(out SYSTEM_POWER_STATUS sps);

        [DllImport("user32.dll")]
        private static extern void keybd_event(byte bVk, byte bScan, uint dwFlags, UIntPtr dwExtraInfo);

        public static void SendMediaKey(byte vk) {
            try {
                keybd_event(vk, 0, 0, UIntPtr.Zero);
                keybd_event(vk, 0, 2, UIntPtr.Zero);
            } catch { }
        }

        public static void GetAudioState(out int volume, out bool muted) {
            volume = 0;
            muted = false;
            IMMDeviceEnumerator enumerator = null;
            IMMDevice speakers = null;
            object epvObj = null;
            try {
                enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
                enumerator.GetDefaultAudioEndpoint(0, 1, out speakers);
                Guid iid = typeof(IAudioEndpointVolume).GUID;
                speakers.Activate(ref iid, 23, IntPtr.Zero, out epvObj);
                var epv = (IAudioEndpointVolume)epvObj;
                float level;
                epv.GetMasterVolumeLevelScalar(out level);
                epv.GetMute(out muted);
                volume = (int)Math.Round(level * 100.0f);
            } catch {
                volume = -1;
            } finally {
                if (epvObj != null) Marshal.ReleaseComObject(epvObj);
                if (speakers != null) Marshal.ReleaseComObject(speakers);
                if (enumerator != null) Marshal.ReleaseComObject(enumerator);
            }
        }

        public static void SetMasterVolume(int percent) {
            IMMDeviceEnumerator enumerator = null;
            IMMDevice speakers = null;
            object epvObj = null;
            try {
                float clamped = Math.Max(0f, Math.Min(100f, (float)percent)) / 100.0f;
                enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
                enumerator.GetDefaultAudioEndpoint(0, 1, out speakers);
                Guid iid = typeof(IAudioEndpointVolume).GUID;
                speakers.Activate(ref iid, 23, IntPtr.Zero, out epvObj);
                var epv = (IAudioEndpointVolume)epvObj;
                epv.SetMasterVolumeLevelScalar(clamped, Guid.Empty);
                if (percent > 0) {
                    epv.SetMute(false, Guid.Empty);
                }
            } catch {
            } finally {
                if (epvObj != null) Marshal.ReleaseComObject(epvObj);
                if (speakers != null) Marshal.ReleaseComObject(speakers);
                if (enumerator != null) Marshal.ReleaseComObject(enumerator);
            }
        }

        public static void ToggleMute() {
            IMMDeviceEnumerator enumerator = null;
            IMMDevice speakers = null;
            object epvObj = null;
            try {
                enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorComObject());
                enumerator.GetDefaultAudioEndpoint(0, 1, out speakers);
                Guid iid = typeof(IAudioEndpointVolume).GUID;
                speakers.Activate(ref iid, 23, IntPtr.Zero, out epvObj);
                var epv = (IAudioEndpointVolume)epvObj;
                bool currentMute;
                epv.GetMute(out currentMute);
                epv.SetMute(!currentMute, Guid.Empty);
            } catch {
            } finally {
                if (epvObj != null) Marshal.ReleaseComObject(epvObj);
                if (speakers != null) Marshal.ReleaseComObject(speakers);
                if (enumerator != null) Marshal.ReleaseComObject(enumerator);
            }
        }
    }
}
"@

function Format-SourceApp {
    param([string]$RawId)
    if ([string]::IsNullOrWhiteSpace($RawId)) { return "" }
    $lower = $RawId.ToLowerInvariant()
    if ($lower -match "spotify") { return "Spotify" }
    if ($lower -match "msedge" -or $lower -match "edge") { return "Edge" }
    if ($lower -match "chrome") { return "Chrome" }
    if ($lower -match "firefox" -or $lower -match "308046b0af4a39cb") { return "Firefox" }
    if ($lower -match "applemusic" -or $lower -match "itunes") { return "Apple Music" }
    if ($lower -match "vlc") { return "VLC" }
    if ($lower -match "zune" -or $lower -match "mediaplayer") { return "Media Player" }
    if ($lower -match "brave") { return "Brave" }
    if ($lower -match "opera") { return "Opera" }
    $cleaned = ($RawId -replace '\.exe$', '') -replace '^.*!', ''
    if ($cleaned.Length -gt 18) { return "Media" }
    return $cleaned
}

$sessionManager = Await-WinRT ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])

# Probe WMI monitor brightness support once so unsupported desktops/dGPU setups pay zero WMI overhead
$brightnessSupported = $false
$brightnessSearcher = $null
$cachedBrightness = -1
try {
    $brightnessSearcher = New-Object System.Management.ManagementObjectSearcher("root\WMI", "SELECT CurrentBrightness FROM WmiMonitorBrightness")
    $col = $brightnessSearcher.Get()
    foreach ($item in $col) {
        $cachedBrightness = [int]$item.CurrentBrightness
        $brightnessSupported = $true
        break
    }
    if ($null -ne $col) { $col.Dispose() }
} catch {
    $brightnessSupported = $false
}

function Get-PreferredSession {
    if ($null -eq $sessionManager) {
        $script:sessionManager = Await-WinRT ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager]::RequestAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager])
    }
    if ($null -eq $sessionManager) { return $null }
    try {
        $sessions = $sessionManager.GetSessions()
        if ($null -ne $sessions -and $sessions.Count -gt 0) {
            foreach ($s in $sessions) {
                $pb = $s.GetPlaybackInfo()
                if ($null -ne $pb -and $pb.PlaybackStatus.ToString() -eq "Playing") {
                    return $s
                }
            }
        }
        return $sessionManager.GetCurrentSession()
    } catch {
        return $null
    }
}

$lastTrackKey = ""
$cachedThumbnail = ""
$thumbAttempts = 0
$lastSignature = ""
$forceEmit = $true
$tickCount = 0

# Use unwrapped StreamReader on raw StandardInput stream so ReadLineAsync() is genuinely non-blocking in .NET 4.x
$stdinStream = [Console]::OpenStandardInput()
$stdinReader = New-Object System.IO.StreamReader($stdinStream, [System.Text.Encoding]::UTF8)
$readTask = $stdinReader.ReadLineAsync()

while ($true) {
    # 1. Process all pending stdin JSON commands without blocking
    while ($readTask.IsCompleted) {
        if ($readTask.IsFaulted -or $readTask.IsCanceled) { exit 0 }
        $line = $readTask.Result
        if ($null -eq $line) {
            # Parent Electron process closed stdin pipe; exit cleanly to prevent orphan daemon
            exit 0
        }
        $readTask = $stdinReader.ReadLineAsync()

        if (-not [string]::IsNullOrWhiteSpace($line)) {
            try {
                $cmdObj = $line | ConvertFrom-Json
                $activeSession = Get-PreferredSession
                switch ($cmdObj.cmd) {
                    "playPause" {
                        $handled = $false
                        if ($null -ne $activeSession) {
                            $res = Await-WinRT ($activeSession.TryTogglePlayPauseAsync()) ([bool])
                            if ($res -eq $true) { $handled = $true }
                        }
                        if (-not $handled) { [WinDynaland.NativeSys]::SendMediaKey(0xB3) }
                        Start-Sleep -Milliseconds 60
                        $forceEmit = $true
                    }
                    "next" {
                        $handled = $false
                        if ($null -ne $activeSession) {
                            $res = Await-WinRT ($activeSession.TrySkipNextAsync()) ([bool])
                            if ($res -eq $true) { $handled = $true }
                        }
                        if (-not $handled) { [WinDynaland.NativeSys]::SendMediaKey(0xB0) }
                        Start-Sleep -Milliseconds 90
                        $forceEmit = $true
                    }
                    "prev" {
                        $handled = $false
                        if ($null -ne $activeSession) {
                            $res = Await-WinRT ($activeSession.TrySkipPreviousAsync()) ([bool])
                            if ($res -eq $true) { $handled = $true }
                        }
                        if (-not $handled) { [WinDynaland.NativeSys]::SendMediaKey(0xB1) }
                        Start-Sleep -Milliseconds 90
                        $forceEmit = $true
                    }
                    "setVolume" {
                        [WinDynaland.NativeSys]::SetMasterVolume([int]$cmdObj.value)
                        $forceEmit = $true
                    }
                    "toggleMute" {
                        [WinDynaland.NativeSys]::ToggleMute()
                        $forceEmit = $true
                    }
                    "refresh" {
                        $forceEmit = $true
                    }
                }
            } catch { }
        }
    }

    # 2. Sample CoreAudio volume & mute
    $vol = 0
    $muted = $false
    [WinDynaland.NativeSys]::GetAudioState([ref]$vol, [ref]$muted)

    # 3. Sample Power & Battery
    $sps = New-Object WinDynaland.SYSTEM_POWER_STATUS
    [WinDynaland.NativeSys]::GetSystemPowerStatus([ref]$sps) | Out-Null
    $acPlugged = ($sps.ACLineStatus -eq 1)
    $hasBattery = ($sps.BatteryFlag -ne 128 -and $sps.BatteryLifePercent -le 100)
    $batteryPercent = if ($hasBattery) { [int]$sps.BatteryLifePercent } else { 100 }

    # 4. Sample Brightness every 3rd tick (~750ms) when supported
    if ($brightnessSupported -and ($tickCount % 3 -eq 0)) {
        try {
            $col = $brightnessSearcher.Get()
            foreach ($item in $col) {
                $cachedBrightness = [int]$item.CurrentBrightness
                break
            }
            if ($null -ne $col) { $col.Dispose() }
        } catch { }
    }

    # 5. Sample SMTC Media Session + Timeline
    $session = Get-PreferredSession
    $mediaPlaying = $false
    $hasMedia = $false
    $title = ""
    $artist = ""
    $albumTitle = ""
    $sourceApp = ""
    $posSec = 0.0
    $durSec = 0.0
    $lastUpdatedMs = [DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()

    if ($null -ne $session) {
        try {
            $rawApp = $session.SourceAppUserModelId
            $sourceApp = Format-SourceApp -RawId $rawApp
            $pb = $session.GetPlaybackInfo()
            if ($null -ne $pb) {
                $statusStr = $pb.PlaybackStatus.ToString()
                $mediaPlaying = ($statusStr -eq "Playing")
            }

            $props = Await-WinRT ($session.TryGetMediaPropertiesAsync()) ([Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties])
            if ($null -ne $props -and (-not [string]::IsNullOrWhiteSpace($props.Title))) {
                $hasMedia = $true
                $title = $props.Title
                $artist = if ($props.Artist) { $props.Artist } else { $sourceApp }
                $albumTitle = if ($props.AlbumTitle) { $props.AlbumTitle } else { "" }

                $tl = $session.GetTimelineProperties()
                if ($null -ne $tl) {
                    $rawDur = ($tl.EndTime - $tl.StartTime).TotalSeconds
                    $rawPos = ($tl.Position - $tl.StartTime).TotalSeconds
                    if ($rawDur -gt 0 -and $rawDur -lt 86400) {
                        $durSec = [Math]::Round($rawDur, 1)
                        $posSec = [Math]::Max(0.0, [Math]::Min($durSec, [Math]::Round($rawPos, 1)))
                        if ($tl.LastUpdatedTime.Year -gt 2000) {
                            $lastUpdatedMs = $tl.LastUpdatedTime.ToUnixTimeMilliseconds()
                        }
                    }
                }

                $trackKey = "$rawApp|$title|$artist"
                if ($trackKey -ne $lastTrackKey) {
                    $lastTrackKey = $trackKey
                    $cachedThumbnail = ""
                    $thumbAttempts = 0
                }

                # Retry fetching thumbnail up to 16 ticks (~4s) because Spotify attaches cover art asynchronously
                if ([string]::IsNullOrEmpty($cachedThumbnail) -and $thumbAttempts -lt 16) {
                    $thumbAttempts++
                    if ($null -ne $props.Thumbnail) {
                        $cachedThumbnail = Read-ThumbnailDataUrl -ThumbRef $props.Thumbnail
                    }
                }
            }
        } catch { }
    }

    if (-not $hasMedia) {
        $lastTrackKey = ""
        $cachedThumbnail = ""
        $thumbAttempts = 0
    }

    $thumbFlag = if ($cachedThumbnail.Length -gt 0) { $cachedThumbnail.Length } else { 0 }
    # Quantize position bucket so signature changes on seek/timeline updates without spamming identical ticks
    $posSig = [Math]::Round($posSec, 0)
    $sig = "$vol|$muted|$acPlugged|$batteryPercent|$hasBattery|$cachedBrightness|$hasMedia|$mediaPlaying|$title|$artist|$albumTitle|$sourceApp|$durSec|$posSig|$thumbFlag"

    if ($forceEmit -or ($sig -ne $lastSignature)) {
        $lastSignature = $sig
        $forceEmit = $false

        $payload = @{
            volume = $vol
            muted = $muted
            acPlugged = $acPlugged
            batteryPercent = $batteryPercent
            hasBattery = $hasBattery
            brightness = $cachedBrightness
            media = @{
                hasMedia = $hasMedia
                isPlaying = $mediaPlaying
                title = $title
                artist = $artist
                album = $albumTitle
                sourceApp = $sourceApp
                thumbnail = $cachedThumbnail
                position = $posSec
                duration = $durSec
                lastUpdatedMs = $lastUpdatedMs
            }
        } | ConvertTo-Json -Compress

        [Console]::Out.WriteLine($payload)
        [Console]::Out.Flush()
    }

    $tickCount++
    Start-Sleep -Milliseconds 250
}
