Add-Type -AssemblyName System.Drawing

$publicDir = Join-Path $PSScriptRoot "..\public"
if (-not (Test-Path $publicDir)) {
    New-Item -ItemType Directory -Path $publicDir -Force | Out-Null
}

function New-DynamicIslandIcon {
    param (
        [int]$Size,
        [string]$OutputPath
    )

    $bmp = New-Object System.Drawing.Bitmap($Size, $Size, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.Clear([System.Drawing.Color]::Transparent)

    # Outer rounded square badge (macOS/Win11 modern squircle style)
    $pad = [Math]::Max(1, [int]($Size * 0.08))
    $boxSize = $Size - ($pad * 2)
    $radius = [int]($boxSize * 0.26)
    $d = $radius * 2

    $bgPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $bgPath.AddArc($pad, $pad, $d, $d, 180, 90)
    $bgPath.AddArc($pad + $boxSize - $d, $pad, $d, $d, 270, 90)
    $bgPath.AddArc($pad + $boxSize - $d, $pad + $boxSize - $d, $d, $d, 0, 90)
    $bgPath.AddArc($pad, $pad + $boxSize - $d, $d, $d, 90, 90)
    $bgPath.CloseFigure()

    $gradBrush = New-Object System.Drawing.Drawing2D.LinearGradientBrush(
        (New-Object System.Drawing.Point(0, 0)),
        (New-Object System.Drawing.Point($Size, $Size)),
        [System.Drawing.Color]::FromArgb(255, 28, 28, 34),
        [System.Drawing.Color]::FromArgb(255, 10, 10, 14)
    )
    $g.FillPath($gradBrush, $bgPath)

    $borderPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(90, 255, 255, 255), [Math]::Max(1.0, [float]($Size * 0.025)))
    $g.DrawPath($borderPen, $bgPath)

    # Inner glowing Dynamic Island pill
    $pillW = [int]($Size * 0.64)
    $pillH = [int]($Size * 0.24)
    $pillX = [int](($Size - $pillW) / 2)
    $pillY = [int](($Size - $pillH) / 2)
    $pillD = $pillH

    $pillPath = New-Object System.Drawing.Drawing2D.GraphicsPath
    $pillPath.AddArc($pillX, $pillY, $pillD, $pillD, 90, 180)
    $pillPath.AddArc($pillX + $pillW - $pillD, $pillY, $pillD, $pillD, 270, 180)
    $pillPath.CloseFigure()

    $blackBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 0, 0, 0))
    $g.FillPath($blackBrush, $pillPath)

    $pillPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(140, 129, 140, 248), [Math]::Max(1.0, [float]($Size * 0.02)))
    $g.DrawPath($pillPen, $pillPath)

    # Subtle status dot + equalizer accent inside pill
    $dotR = [Math]::Max(2, [int]($pillH * 0.34))
    $dotX = $pillX + [int]($pillH * 0.36)
    $dotY = $pillY + [int](($pillH - $dotR) / 2)
    $emeraldBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 52, 211, 153))
    $g.FillEllipse($emeraldBrush, $dotX, $dotY, $dotR, $dotR)

    $accentBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 165, 180, 252))
    $barW = [Math]::Max(1, [int]($Size * 0.03))
    $barBaseX = $pillX + $pillW - [int]($pillH * 0.45) - ($barW * 3)
    for ($i = 0; $i -lt 3; $i++) {
        $ratio = if ($i -eq 1) { 0.52 } else { 0.32 }
        $bh = [Math]::Max(2, [int]($pillH * $ratio))
        $bx = $barBaseX + ($i * ($barW + [Math]::Max(1, [int]($Size * 0.02))))
        $by = $pillY + [int](($pillH - $bh) / 2)
        $g.FillRectangle($accentBrush, $bx, $by, $barW, $bh)
    }

    $bmp.Save($OutputPath, [System.Drawing.Imaging.ImageFormat]::Png)

    $accentBrush.Dispose()
    $emeraldBrush.Dispose()
    $pillPen.Dispose()
    $blackBrush.Dispose()
    $pillPath.Dispose()
    $borderPen.Dispose()
    $gradBrush.Dispose()
    $bgPath.Dispose()
    $g.Dispose()
    $bmp.Dispose()
}

New-DynamicIslandIcon -Size 256 -OutputPath (Join-Path $publicDir "icon.png")
New-DynamicIslandIcon -Size 32 -OutputPath (Join-Path $publicDir "tray-icon.png")
Write-Output "Generated public/icon.png (256x256) and public/tray-icon.png (32x32)"
