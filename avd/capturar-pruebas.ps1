# Ejecuta cada prueba AVD en su propia consola (conhost) y guarda una captura PNG de la ventana
# cuando termina. Uso, desde la raíz del repositorio:
#   powershell -ExecutionPolicy Bypass -File avd/capturar-pruebas.ps1 [-Solo RF02_A3]
param([string]$Solo = "")

$ErrorActionPreference = "Stop"
$raiz = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$backend = Join-Path $raiz "backend"
$capturas = Join-Path $PSScriptRoot "capturas"
New-Item -ItemType Directory -Force $capturas | Out-Null

Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public static class Ventana {
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
    [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int alto, bool repintar);
    [DllImport("dwmapi.dll")] public static extern int DwmGetWindowAttribute(IntPtr h, int a, out RECT r, int s);
}
"@
[Ventana]::SetProcessDPIAware() | Out-Null

$clase = "Gestio.Api.Tests"
$pruebas = @(
    @{ Id = "01_RF01_A2"; Filtro = "FullyQualifiedName~$clase.ExtraccionReintentoAvdTests.RF01_A2"; Verbosidad = "minimal"; Lineas = 40 },
    @{ Id = "02_RF02_A3"; Filtro = "FullyQualifiedName~$clase.ExtraccionReintentoAvdTests.RF02_A3"; Verbosidad = "normal"; Lineas = 50 },
    @{ Id = "03_RF02_A1_RNF02"; Filtro = "FullyQualifiedName~$clase.ExtraccionReintentoAvdTests.RF02_A1_RNF02"; Verbosidad = "normal"; Lineas = 30 },
    @{ Id = "04_RF02_A2"; Filtro = "FullyQualifiedName~$clase.ExtraccionReintentoAvdTests.RF02_A2"; Verbosidad = "normal"; Lineas = 26 },
    @{ Id = "05_RF02_OriginalAusente"; Filtro = "FullyQualifiedName~$clase.ExtraccionReintentoAvdTests.RF02_OriginalAusente"; Verbosidad = "normal"; Lineas = 26 },
    @{ Id = "06_RF01_A1_RNF01"; Filtro = "FullyQualifiedName~$clase.LectorRealAvdTests.RF01_A1_RNF01"; Verbosidad = "detailed"; Lineas = 56 },
    @{ Id = "07_RF01_A3"; Filtro = "FullyQualifiedName~$clase.LectorRealAvdTests.RF01_A3"; Verbosidad = "detailed"; Lineas = 34 }
)

foreach ($p in $pruebas) {
    if ($Solo -and $p.Id -notlike "*$Solo*") { continue }
    $marca = Join-Path $env:TEMP ("avd-fin-" + [guid]::NewGuid().ToString("N"))
    $comando = "dotnet test --no-build --filter `"$($p.Filtro)`" --logger `"console;verbosity=$($p.Verbosidad)`""
    $script = @"
`$Host.UI.RawUI.WindowTitle = 'GESTIO AVD - $($p.Id)'
mode con: cols=165 lines=$($p.Lineas) | Out-Null
Set-Location '$backend\tests\Gestio.Api.Tests'
Write-Host ('PS ' + (Get-Location).Path + '> ') -NoNewline
Write-Host '$($comando.Replace("'", "''"))'
$comando
Write-Host ''
Write-Host ('Codigo de salida: ' + `$LASTEXITCODE + '   ' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'))
New-Item -ItemType File '$marca' | Out-Null
"@
    $archivo = Join-Path $env:TEMP ("avd-" + $p.Id + ".ps1")
    Set-Content -Path $archivo -Value $script -Encoding UTF8
    $proceso = Start-Process conhost.exe -ArgumentList "powershell.exe -NoExit -NoLogo -ExecutionPolicy Bypass -File `"$archivo`"" -PassThru

    while (-not (Test-Path $marca)) { Start-Sleep -Milliseconds 500 }
    Start-Sleep -Seconds 1
    # La ventana de consola figura como del proceso powershell que aloja conhost: se busca por su título.
    $consola = Get-Process powershell | Where-Object { $_.MainWindowTitle -eq "GESTIO AVD - $($p.Id)" } | Select-Object -First 1
    $h = $consola.MainWindowHandle
    [Ventana]::ShowWindow($h, 9) | Out-Null
    $previo = New-Object Ventana+RECT
    [Ventana]::GetWindowRect($h, [ref]$previo) | Out-Null
    [Ventana]::MoveWindow($h, 0, 0, $previo.Right - $previo.Left, $previo.Bottom - $previo.Top, $true) | Out-Null
    [Ventana]::SetForegroundWindow($h) | Out-Null
    Start-Sleep -Milliseconds 1200
    $r = New-Object Ventana+RECT
    [Ventana]::DwmGetWindowAttribute($h, 9, [ref]$r, 16) | Out-Null   # límites visibles, sin sombra
    $ancho = $r.Right - $r.Left; $alto = $r.Bottom - $r.Top
    $imagen = New-Object System.Drawing.Bitmap $ancho, $alto
    $g = [System.Drawing.Graphics]::FromImage($imagen)
    $g.CopyFromScreen($r.Left, $r.Top, 0, 0, $imagen.Size)
    $destino = Join-Path $capturas ($p.Id + ".png")
    $imagen.Save($destino, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $imagen.Dispose()
    Stop-Process -Id $consola.Id -Force; Stop-Process -Id $proceso.Id -Force -ErrorAction SilentlyContinue
    Remove-Item $marca, $archivo -Force
    Write-Host "Captura: $destino"
}
