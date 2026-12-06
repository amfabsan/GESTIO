"""Figura 2 del anexo C: extractos sin procesar del registro de xUnit, del informe de ramas de ReportGenerator
(ValidadorArchivo) y de ocr-real.json (REAL-025). Solo copia texto de esos archivos.

Uso: python avd/generar_figura2.py [avd/evidencias]
"""
import json
import re
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

EV = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent / "evidencias")
FUENTES = Path("C:/Windows/Fonts")


def fuente(nombre, tam):
    return ImageFont.truetype(str(FUENTES / nombre), tam)


TITULO, MONO, SERIF, SERIF_B = fuente("verdanab.ttf", 30), fuente("consola.ttf", 24), fuente("times.ttf", 26), fuente("timesbd.ttf", 26)

# xUnit: el bloque final de recuento de ejecucion.log
log = (EV / "actual" / "ejecucion.log").read_text(encoding="utf-8-sig", errors="replace").splitlines()
inicio = max(i for i, l in enumerate(log) if l.startswith("Pruebas totales:"))
bloque_xunit = [l.rstrip() for l in log[inicio:inicio + 4]]

# ReportGenerator: tabla de ramas de la página de ValidadorArchivo
html = (EV / "cobertura-html" / "Gestio.Api_ValidadorArchivo.html").read_text(encoding="utf-8")
def celda(clave):
    return re.search(re.escape(clave) + r":</th>\s*<td[^>]*>([^<]*)", html).group(1).strip()
ramas = [("Covered branches:", celda("Covered branches")), ("Total branches:", celda("Total branches")),
         ("Branch coverage:", celda("Branch coverage"))]

# Lector: el registro de REAL-025 tal como está en ocr-real.json
ocr = json.loads((EV / "actual" / "ocr-real.json").read_text(encoding="utf-8"))
real025 = next(d for d in ocr if d["Id"] == "REAL-025")
lineas_ocr = json.dumps(real025, indent=2, ensure_ascii=False).splitlines()[1:-1]
lineas_ocr = [l[2:] for l in lineas_ocr]

ANCHO, M = 1800, 20
img = Image.new("RGB", (ANCHO, 2000), "white")
d = ImageDraw.Draw(img)
y = M
def titulo(texto):
    global y
    d.text((M, y), texto, font=TITULO, fill="#1f2d3d")
    y += 48
titulo("xUnit  |  ejecucion.log")
for l in bloque_xunit:
    d.text((M, y), l, font=MONO, fill="#333333")
    y += 30
y += 26
titulo("ReportGenerator  |  ValidadorArchivo")
for k, v in ramas:
    d.text((M + 10, y), k, font=SERIF_B, fill="black")
    d.text((M + 230, y), v, font=SERIF, fill="black")
    y += 34
y += 26
titulo("Salida OCR  |  ocr-real.json")
for l in lineas_ocr:
    d.text((M, y), l, font=MONO, fill="#333333")
    y += 30
img = img.crop((0, 0, ANCHO, y + M))
destino = EV / "figura2.png"
img.save(destino)
print(destino, img.size)
