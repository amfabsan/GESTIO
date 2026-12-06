# Genera las evidencias del entregable AVD en avd/evidencias:
#   antes/   suite existente (sin las clases AVD): ejecucion.log, resultados.trx, cobertura.xml
#   actual/  suite ampliada: ejecucion.log, resultados.trx, resultados.csv, cobertura.xml, ocr-real.json
#   corpus/  las 30 facturas sintéticas y manifiesto.json con los valores esperados
#   resumen.md (tablas 2, 3 y 4) y figura1.png
# Uso, desde la raíz del repositorio:
#   powershell -ExecutionPolicy Bypass -File avd/generar-evidencias.ps1
$ErrorActionPreference = "Stop"
$avd = $PSScriptRoot
$raiz = (Resolve-Path (Join-Path $avd "..")).Path
$pruebas = Join-Path $raiz "backend\tests\Gestio.Api.Tests"
$evidencias = Join-Path $avd "evidencias"

function Invoke-Ejecucion([string]$nombre, [string]$filtro) {
    $carpeta = Join-Path $evidencias $nombre
    if (Test-Path $carpeta) { Remove-Item -Recurse -Force $carpeta }
    New-Item -ItemType Directory -Force $carpeta | Out-Null
    $argumentos = @("test", $pruebas, "--no-build",
        "--results-directory", $carpeta,
        "--logger", "trx;LogFileName=resultados.trx",
        "--logger", "console;verbosity=normal",
        "--collect:XPlat Code Coverage")
    if ($filtro) { $argumentos += @("--filter", $filtro) }
    $cabecera = "PS> dotnet " + ($argumentos -join " ")
    Write-Host $cabecera
    & dotnet @argumentos | Tee-Object -Variable salida | Out-Host
    $codigo = $LASTEXITCODE
    (@($cabecera) + $salida + @("", "Codigo de salida: $codigo   $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')")) |
        Out-File -FilePath (Join-Path $carpeta "ejecucion.log") -Encoding utf8
    $xml = Get-ChildItem $carpeta -Recurse -Filter coverage.cobertura.xml | Select-Object -First 1
    if (-not $xml) { throw "Coverlet no generó coverage.cobertura.xml en $carpeta" }
    Copy-Item $xml.FullName (Join-Path $carpeta "cobertura.xml")
    Remove-Item -Recurse -Force $xml.Directory.FullName
    # Carpeta de despliegue que deja el registrador TRX: no es evidencia.
    Get-ChildItem $carpeta -Directory | Remove-Item -Recurse -Force
    return $codigo
}

New-Item -ItemType Directory -Force $evidencias | Out-Null
& dotnet build $pruebas | Out-Host
if ($LASTEXITCODE -ne 0) { throw "La compilación ha fallado." }

$env:GESTIO_AVD_EVIDENCIAS = $null
$codigoAntes = Invoke-Ejecucion "antes" "FullyQualifiedName!~ExtraccionReintentoAvdTests&FullyQualifiedName!~LectorRealAvdTests"

$env:GESTIO_AVD_EVIDENCIAS = $evidencias
$codigoActual = Invoke-Ejecucion "actual" ""
$env:GESTIO_AVD_EVIDENCIAS = $null

& python (Join-Path $avd "analizar_evidencias.py") $evidencias
if ($LASTEXITCODE -ne 0) { throw "El análisis de evidencias ha fallado." }

# Informe HTML de ReportGenerator (para localizar las ramas sin cubrir). Se excluyen las migraciones de EF
# y el código de los generadores de código fuente (obj/). Instalación, fuera del proyecto:
#   dotnet tool install dotnet-reportgenerator-globaltool --tool-path "$env:LOCALAPPDATA\gestio-avd-tools"
$reportGenerator = Join-Path $env:LOCALAPPDATA "gestio-avd-tools\reportgenerator.exe"
if (-not (Test-Path $reportGenerator)) { $reportGenerator = (Get-Command reportgenerator -ErrorAction SilentlyContinue).Source }
if ($reportGenerator) {
    foreach ($par in @(@("antes", "cobertura-html-antes"), @("actual", "cobertura-html"))) {
        $destino = Join-Path $evidencias $par[1]
        if (Test-Path $destino) { Remove-Item -Recurse -Force $destino }
        & $reportGenerator "-reports:$(Join-Path $evidencias "$($par[0])\cobertura.xml")" "-targetdir:$destino" `
            "-reporttypes:Html;TextSummary" "-filefilters:-*\obj\*;-*\Migrations\*" "-verbosity:Warning" | Out-Host
    }
} else { Write-Host "ReportGenerator no está instalado: se omite el informe HTML de cobertura." }

Write-Host ""
Write-Host "Suite existente: codigo $codigoAntes. Suite ampliada: codigo $codigoActual."
if ($codigoAntes -ne 0 -or $codigoActual -ne 0) { exit 1 }
