"""Genera, a partir de las salidas sin procesar de avd/evidencias, el CSV de resultados, las tablas 2-4
del entregable (resumen.md) y la figura 1. Solo lee lo que han escrito xUnit, Coverlet y el lector.

Uso: python avd/analizar_evidencias.py [avd/evidencias]
"""
import csv
import json
import math
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path

EVIDENCIAS = Path(sys.argv[1] if len(sys.argv) > 1 else Path(__file__).parent / "evidencias")
CLASES_AVD = ("ExtraccionReintentoAvdTests", "LectorRealAvdTests")
ARCHIVOS_TABLA3 = [
    "DocumentosService.cs", "ExtractorCampos.cs", "ExtractorCampos.Disposicion.cs", "ExtractorCampos.Impuestos.cs",
    "LectorDocumentoLocal.cs", "PreprocesadorDocumento.cs", "MotorOcrLatin.cs", "DisposicionDocumento.cs",
    "ValidadorArchivo.cs",
]
GRUPOS = [("pdf_texto", "PDF con texto"), ("imagen_300ppp", "Imagen 300 ppp"), ("imagen_150ppp_giro", "Imagen 150 ppp y giro")]
NS = {"t": "http://microsoft.com/schemas/VisualStudio/TeamTest/2010"}


def pct(a, b):
    return f"{100 * a / b:.2f} %".replace(".", ",") if b else "—"


def num(x, d=2):
    return f"{x:.{d}f}".replace(".", ",")


# ---------------------------------------------------------------- TRX -> CSV y tabla 2
def leer_trx(ruta):
    raiz = ET.parse(ruta).getroot()
    filas = []
    for r in raiz.iterfind(".//t:Results/t:UnitTestResult", NS):
        nombre = r.get("testName")
        metodo = re.sub(r"\(.*$", "", nombre)
        clase = metodo.split(".")[-2] if "." in metodo else ""
        if clase in CLASES_AVD:
            ids = re.findall(r"(RN?F0\d)(?:_(A\d))?", metodo.split(".")[-1])
            requisito = " + ".join(f"{r} {a}".strip() for r, a in ids)
        else:
            requisito = "suite existente"
        h, m, s = r.get("duration", "0:0:0").split(":")
        filas.append({
            "Id": "XUNIT-" + r.get("testId").replace("-", "")[:12],
            "Requisito": requisito,
            "Clase": clase,
            "Prueba": nombre,
            "Resultado": r.get("outcome"),
            "DuracionMs": num((int(h) * 3600 + int(m) * 60 + float(s)) * 1000, 1),
        })
    contadores = raiz.find(".//t:ResultSummary/t:Counters", NS)
    return filas, contadores


def recuento(contadores):
    total = int(contadores.get("total"))
    passed = int(contadores.get("passed"))
    failed = int(contadores.get("failed"))
    return total, passed, failed, total - passed - failed


# ---------------------------------------------------------------- Cobertura (tabla 3)
def cobertura(ruta):
    """Líneas y ramas por archivo; una línea que aparece en varias clases generadas se cuenta una vez."""
    lineas = {}
    for clase in ET.parse(ruta).getroot().iterfind(".//class"):
        archivo = Path(clase.get("filename").replace("\\", "/")).name
        for l in clase.iterfind("./lines/line"):
            clave = (archivo, int(l.get("number")))
            hits = int(l.get("hits"))
            cub, tot = 0, 0
            if l.get("branch") == "True":
                m = re.search(r"\((\d+)/(\d+)\)", l.get("condition-coverage", ""))
                if m:
                    cub, tot = int(m.group(1)), int(m.group(2))
            previo = lineas.get(clave, (0, 0, 0))
            lineas[clave] = (max(previo[0], hits), max(previo[1], cub), max(previo[2], tot))
    por_archivo = {}
    for (archivo, _), (hits, cub, tot) in lineas.items():
        a = por_archivo.setdefault(archivo, [0, 0, 0, 0])
        a[0] += hits > 0
        a[1] += 1
        a[2] += cub
        a[3] += tot
    return por_archivo


def main():
    actual, antes = EVIDENCIAS / "actual", EVIDENCIAS / "antes"
    filas, cont_actual = leer_trx(actual / "resultados.trx")
    _, cont_antes = leer_trx(antes / "resultados.trx")

    with open(actual / "resultados.csv", "w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=list(filas[0].keys()), delimiter=";")
        w.writeheader()
        w.writerows(sorted(filas, key=lambda x: (x["Requisito"] == "suite existente", x["Requisito"], x["Prueba"])))

    md = ["# Resumen de evidencias AVD", "", "Generado por `avd/analizar_evidencias.py` a partir de las salidas sin procesar.", ""]

    md += ["## Tabla 2. Pruebas ejecutadas antes y después de la ampliación", "",
           "| Ejecución | Pruebas xUnit | Superadas | Fallidas | Omitidas |", "|---|---|---|---|---|"]
    for etiqueta, c in (("Suite existente", cont_antes), ("Suite ampliada", cont_actual)):
        t, p, fa, o = recuento(c)
        md.append(f"| {etiqueta} | {t} | {p} | {fa} | {o} |")
    avd = [x for x in filas if x["Requisito"] != "suite existente"]
    md += ["", f"Casos AVD nuevos: {len(avd)} ({sum(x['Resultado'] == 'Passed' for x in avd)} superados). Desglose:", ""]
    for req in sorted({x["Requisito"] for x in avd}):
        casos = [x for x in avd if x["Requisito"] == req]
        md.append(f"- {req}: {len(casos)} casos, {sum(x['Resultado'] == 'Passed' for x in casos)} superados")

    cob_antes, cob_actual = cobertura(antes / "cobertura.xml"), cobertura(actual / "cobertura.xml")
    md += ["", "## Tabla 3. Cobertura por archivo antes y después de ampliar las pruebas", "",
           "| Archivo | Líneas antes | Líneas después | Ramas antes | Ramas después |", "|---|---|---|---|---|"]
    tot = [0] * 8
    for archivo in ARCHIVOS_TABLA3:
        a, d = cob_antes.get(archivo, [0, 0, 0, 0]), cob_actual.get(archivo, [0, 0, 0, 0])
        for i, v in enumerate(a + d):
            tot[i] += v
        md.append(f"| {archivo} | {a[0]}/{a[1]} ({pct(a[0], a[1])}) | {d[0]}/{d[1]} ({pct(d[0], d[1])}) | "
                  f"{a[2]}/{a[3]} ({pct(a[2], a[3])}) | {d[2]}/{d[3]} ({pct(d[2], d[3])}) |")
    md.append(f"| **Total seleccionado** | **{tot[0]}/{tot[1]} ({pct(tot[0], tot[1])})** | **{tot[4]}/{tot[5]} ({pct(tot[4], tot[5])})** | "
              f"**{tot[2]}/{tot[3]} ({pct(tot[2], tot[3])})** | **{tot[6]}/{tot[7]} ({pct(tot[6], tot[7])})** |")

    ocr = json.loads((actual / "ocr-real.json").read_text(encoding="utf-8"))
    md += ["", "## Tabla 4. Precisión y duración por tipo de documento", "",
           "| Grupo | n | Campos correctos | Media s | p95 s | Menos de 30 s |", "|---|---|---|---|---|---|"]
    resumen_grupos = []
    for clave, nombre in GRUPOS:
        docs = [d for d in ocr if d["Grupo"] == clave]
        tiempos = sorted(d["Segundos"] for d in docs)
        cor, comp = sum(d["Correctos"] for d in docs), sum(d["Comparados"] for d in docs)
        p95 = tiempos[math.ceil(0.95 * len(tiempos)) - 1]
        media = sum(tiempos) / len(tiempos)
        rap = sum(t < 30 for t in tiempos)
        resumen_grupos.append((nombre, docs, cor, comp))
        md.append(f"| {nombre} | {len(docs)} | {cor}/{comp} ({pct(cor, comp)}) | {num(media)} | {num(p95)} | {rap}/{len(docs)} |")
    md += ["", "Diferencias de campo registradas:", ""]
    for d in ocr:
        for e in d["ErroresCampos"]:
            md.append(f"- {d['Id']} ({d['Archivo']}): {e}")
        if d["Error"]:
            md.append(f"- {d['Id']} ({d['Archivo']}): ERROR {d['Error']}")

    figura(ocr, resumen_grupos, EVIDENCIAS / "figura1.png")
    md += ["", "Figura 1: `evidencias/figura1.png`. CSV de resultados: `evidencias/actual/resultados.csv`."]
    (EVIDENCIAS / "resumen.md").write_text("\n".join(md) + "\n", encoding="utf-8")
    print("\n".join(md))


def figura(ocr, grupos, destino):
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    colores = ["#2b5f8e", "#23826f", "#b06a28"]
    fig, (izq, der) = plt.subplots(1, 2, figsize=(12, 4.6))
    for i, (nombre, docs, _, _) in enumerate(grupos):
        n = len(docs)
        xs = [i + (j - (n - 1) / 2) * 0.03 for j in range(n)]
        izq.scatter(xs, [d["Segundos"] for d in docs], color=colores[i], s=22, zorder=3)
    izq.axhline(30, color="#b22222", linestyle="--", linewidth=1, label="Objetivo grupo legible: 30 s")
    izq.set_xticks(range(len(grupos)), [g[0].replace(" y giro", "\ny giro") for g in grupos])
    izq.set_ylabel("Segundos por documento")
    izq.set_ylim(0, max(32, max(d["Segundos"] for d in ocr) * 1.1))
    izq.set_title("Duración de lectura y extracción")
    izq.legend(loc="upper left", fontsize=8, frameon=False)

    porcentajes = [100 * cor / comp for _, _, cor, comp in grupos]
    barras = der.bar(range(len(grupos)), porcentajes, color=colores, width=0.6)
    for b, (_, _, cor, comp), p in zip(barras, grupos, porcentajes):
        der.text(b.get_x() + b.get_width() / 2, p + 1.5, f"{cor}/{comp} ({p:.0f} %)", ha="center", fontsize=9)
    der.set_xticks(range(len(grupos)), [g[0].replace(" y giro", "\ny giro") for g in grupos])
    der.set_ylim(0, 110)
    der.set_ylabel("Campos correctos (%)")
    der.set_title("Coincidencia con el valor de referencia")
    for eje in (izq, der):
        eje.spines[["top", "right"]].set_visible(False)
        eje.grid(axis="y", alpha=0.25)
    fig.tight_layout()
    fig.savefig(destino, dpi=150)


if __name__ == "__main__":
    main()
