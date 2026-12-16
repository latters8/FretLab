# scripts/make_og_image.ps1
#
# Собирает картинку для превью в поиске и соцсетях — public/hero.png.
#
# Размер 1200×630 (стандарт Open Graph). Смысл: из результата поиска должен
# быть виден знак FretLab и понятно, чем сайт занимается.
#
# Палитра — как у знака (public/favicon.svg):
#   #141719 и #090B0C — фон, #DFFFA8 и #B7E66F — акцент,
#   #5C8A2B — тень акцента, #F8FFEC — светлый текст.
#
# Запуск из корня репозитория:
#   powershell -ExecutionPolicy Bypass -File scripts/make_og_image.ps1

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$outPath = Join-Path $root 'public\hero.png'
$markPath = Join-Path $root 'public\icon-512.png'

$width = 1200
$height = 630

$bitmap = New-Object System.Drawing.Bitmap $width, $height
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
$graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic

# ── Фон: диагональный градиент ─────────────────────────────────────────────
$background = New-Object System.Drawing.Drawing2D.LinearGradientBrush (
    (New-Object System.Drawing.Point 0, 0),
    (New-Object System.Drawing.Point $width, $height),
    [System.Drawing.Color]::FromArgb(255, 22, 27, 29),
    [System.Drawing.Color]::FromArgb(255, 7, 9, 10)
)
$graphics.FillRectangle($background, 0, 0, $width, $height)

# ── Мягкое свечение лаймового цвета под знаком ─────────────────────────────
$glowPath = New-Object System.Drawing.Drawing2D.GraphicsPath
$glowPath.AddEllipse(-260, -260, 520, 520)
$glow = New-Object System.Drawing.Drawing2D.PathGradientBrush $glowPath
$glow.CenterPoint = New-Object System.Drawing.Point 0, 0
$glow.CenterColor = [System.Drawing.Color]::FromArgb(56, 183, 230, 111)
$glow.SurroundColors = @([System.Drawing.Color]::FromArgb(0, 183, 230, 111))
$graphics.TranslateTransform(230, 268)
$graphics.FillEllipse($glow, -260, -260, 520, 520)
$graphics.ResetTransform()

# ── Знак ────────────────────────────────────────────────────────────────────
if (Test-Path $markPath) {
    $mark = [System.Drawing.Image]::FromFile($markPath)
    $graphics.DrawImage($mark, 110, 148, 240, 240)
    $mark.Dispose()
}

# ── Текст ──────────────────────────────────────────────────────────────────
$titleFont = New-Object System.Drawing.Font 'Segoe UI Black', 92, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
$leadFont = New-Object System.Drawing.Font 'Segoe UI', 36, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
$subFont = New-Object System.Drawing.Font 'Segoe UI', 26, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)

$white = [System.Drawing.Color]::FromArgb(255, 248, 255, 236)
$lead = [System.Drawing.Color]::FromArgb(255, 199, 208, 216)
$muted = [System.Drawing.Color]::FromArgb(255, 138, 148, 158)
$lime = [System.Drawing.Color]::FromArgb(255, 223, 255, 168)

$graphics.DrawString('FretLab', $titleFont, (New-Object System.Drawing.SolidBrush $white), 420, 168)
$graphics.FillRectangle((New-Object System.Drawing.SolidBrush $lime), 424, 286, 118, 8)
$graphics.DrawString('Интерактивная гитарная платформа', $leadFont, (New-Object System.Drawing.SolidBrush $lead), 420, 322)
$graphics.DrawString('Гриф · Аккорды · AI-соло · Тюнер · Тренажёр слуха', $subFont, (New-Object System.Drawing.SolidBrush $muted), 422, 380)

# ── Гитарный гриф внизу: струны, лады и ноты ────────────────────────────────
$stringsColor = [System.Drawing.Color]::FromArgb(255, 36, 43, 47)
$fretColor = [System.Drawing.Color]::FromArgb(255, 26, 32, 36)
$noteColor = [System.Drawing.Color]::FromArgb(255, 223, 255, 168)
$noteGlow = [System.Drawing.Color]::FromArgb(70, 183, 230, 111)

$top = 478
$step = 26
for ($i = 0; $i -lt 6; $i++) {
    $y = $top + $i * $step
    $graphics.DrawLine((New-Object System.Drawing.Pen $stringsColor, 2), 70, $y, 1130, $y)
}
for ($x = 130; $x -lt 1130; $x += 88) {
    $graphics.DrawLine((New-Object System.Drawing.Pen $fretColor, 1), $x, $top - 8, $x, $top + 5 * $step + 8)
}
$notes = @(
    @(162, 0), @(250, 2), @(338, 1), @(514, 4), @(602, 3), @(778, 5), @(866, 2), @(954, 1)
)
foreach ($note in $notes) {
    $x = $note[0]
    $y = $top + $note[1] * $step
    $graphics.FillEllipse((New-Object System.Drawing.SolidBrush $noteGlow), $x - 13, $y - 13, 26, 26)
    $graphics.FillEllipse((New-Object System.Drawing.SolidBrush $noteColor), $x - 7, $y - 7, 14, 14)
}

$bitmap.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)

$graphics.Dispose()
$background.Dispose()
$glow.Dispose()
$glowPath.Dispose()
$bitmap.Dispose()

Write-Output "hero.png готов: $outPath"
