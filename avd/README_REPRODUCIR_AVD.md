# Reproducir las pruebas y evidencias del entregable AVD

Todas las rutas son relativas a la raíz del repositorio. Los nombres de carpeta que cita la memoria
(`evidencias/actual`, `evidencias/corpus`…) son relativos a `avd/`.

## Requisitos

- .NET SDK 10.
- Tesseract 5 (Windows: `C:\Program Files\Tesseract-OCR\tesseract.exe` o en el `PATH`). El idioma `spa`
  viene en el repositorio (`backend/src/Gestio.Api/Ocr/tessdata`); los modelos PP-OCRv5 llegan con el paquete RapidOcrNet.
- Poppler (`pdftotext`, `pdftoppm`) en el `PATH`.
- Python 3 con Matplotlib (solo para la figura 1 y las tablas).
- PostgreSQL no es necesario: las 53 pruebas `[PostgreSqlFact]` se omiten si no está configurado `GESTIO_TEST_POSTGRES`.

Sin Tesseract, las dos pruebas de `LectorRealAvdTests` aparecen como omitidas en lugar de fallar.

## Pruebas

| Clase | Casos | Qué comprueba |
|---|---|---|
| `ExtraccionReintentoAvdTests` | 138 | RF01 A2 (120 combinaciones de total), RF02 A3 (12 transiciones), RF02 A1 + RNF02 (4 fallos recuperables), RF02 A2 (usuario ajeno) y original ausente. Lector simulado y base de datos en memoria. |
| `LectorRealAvdTests` | 2 | RF01 A1 + RNF01 (corpus de 30 documentos con el lector real) y RF01 A3 (imagen en blanco). |

Ejecutar solo las pruebas AVD:

```powershell
dotnet test backend/tests/Gestio.Api.Tests --filter "FullyQualifiedName~AvdTests"
```

## Evidencias

```powershell
powershell -ExecutionPolicy Bypass -File avd/generar-evidencias.ps1
```

Ejecuta dos veces la suite con Coverlet (`--collect:"XPlat Code Coverage"`) y registro TRX:

- `evidencias/antes/`: la suite existente, sin las dos clases AVD (`ejecucion.log`, `resultados.trx`, `cobertura.xml`).
- `evidencias/actual/`: la suite ampliada (`ejecucion.log`, `resultados.trx`, `resultados.csv`, `cobertura.xml`, `ocr-real.json`).
- `evidencias/corpus/`: las 30 facturas sintéticas (10 PDF con texto, 10 PNG a 300 ppp, 10 PNG a 150 ppp girados 5°)
  y `manifiesto.json` con los cinco valores esperados de cada una. El lector nunca recibe esos valores.
- `evidencias/resumen.md`: tablas 2, 3 y 4 calculadas con `analizar_evidencias.py`.
- `evidencias/figura1.png`: duración y precisión por documento.
- `evidencias/figura2.png` (anexo C): extractos de `ejecucion.log`, de la página de ReportGenerator de `ValidadorArchivo`
  y del registro REAL-025 de `ocr-real.json`. Se genera aparte, después del informe HTML:
  `python avd/generar_figura2.py`.
- `evidencias/cobertura-html/` (y `cobertura-html-antes/`): informe de ReportGenerator para localizar las ramas sin cubrir
  (`index.html`; p. ej. `Gestio.Api_ValidadorArchivo.html`). Excluye las migraciones de EF y el código generado en `obj/`.
  Solo se genera si ReportGenerator está instalado:
  `dotnet tool install dotnet-reportgenerator-globaltool --tool-path "$env:LOCALAPPDATA\gestio-avd-tools"`.

`resultados.csv` (separador `;`) tiene el identificador estable de cada caso (`XUNIT-` y los 12 primeros dígitos
del `testId` del TRX), el requisito, la clase, el nombre, el resultado y la duración.

El corpus lo genera la propia prueba con SkiaSharp a partir de una plantilla con diez emisores (NIF con dígito de control válido),
fechas e importes variables. Por eso cada ejecución vuelve a crear las mismas facturas.

## Capturas de terminal

```powershell
powershell -ExecutionPolicy Bypass -File avd/capturar-pruebas.ps1
```

Abre una consola por método de prueba, lanza `dotnet test --no-build --filter …` y guarda la captura de la ventana
en `capturas/`. Compila antes (`dotnet build backend/Gestio.slnx`).

## Advertencias

- Los tiempos dependen de la máquina y de su carga: en una de las ejecuciones de desarrollo, 7 de las 10 imágenes a 300 ppp
  superaron los 30 s y RNF01 falló; en las demás tardaron unos 17 s.
- La cobertura de la tabla 3 se calcula del XML de Coverlet contando cada línea una vez por archivo. ReportGenerator puede
  agrupar las líneas de otra forma.
