"""Prepara la red de ríos de cada cuenca para la animación de la app 3D.

Lee  D:/Camels col/12_CAMELS_COL_Drainage_network (una polilínea por cuenca, sin dirección)
Escribe data/rios/<id>.js  ->  window.CaudalCOL.rios({...})

La red no trae hacia dónde corre el agua. Se calcula así:
  1. Se unen todos los vértices en un grafo (tramos consecutivos + extremos sueltos
     pegados al vértice más cercano de otro tramo, a menos de 250 m).
  2. Desde el vértice más cercano a la estación (la salida) se recorre el grafo
     (Dijkstra): cada vértice queda apuntando al siguiente hacia la salida = dirección del agua.
  3. "Tamaño" del río en cada vértice = kilómetros de red aguas arriba (acumulado).
Salida: caminos orientados aguas abajo, cada uno con su tamaño (para grosor y partículas).

Uso:  python preparar_rios.py
"""
import heapq
import json
import math
from pathlib import Path

import numpy as np
import pandas as pd
import shapefile
from scipy.spatial import cKDTree
from shapely.geometry import LineString

AQUI = Path(__file__).parent
CAMELS = Path(r"D:\Camels col")
SALIDA = AQUI / "data" / "rios"
SALIDA.mkdir(parents=True, exist_ok=True)
TOL_UNION = 250.0          # m (Mercator) para pegar extremos sueltos
SIMPLIFICAR = 0.0006       # grados (~65 m) al exportar

A, E = 6378137.0, 0.0818191908426215


def merc_a_geo(x, y):
    lon = math.degrees(x / A)
    t = math.exp(-y / A)
    phi = math.pi / 2 - 2 * math.atan(t)
    for _ in range(8):
        s = E * math.sin(phi)
        phi = math.pi / 2 - 2 * math.atan(t * ((1 - s) / (1 + s)) ** (E / 2))
    return lon, math.degrees(phi)


conservadas = set(pd.read_csv(AQUI.parent.parent / "Proyecto_CAMELS-COL" / "clean_timeseries" / "cleaning_report.csv",
                              dtype={"gauge_id": str}).query("kept")["gauge_id"])
est = shapefile.Reader(str(CAMELS / "03_CAMELS_COL_Basin_boundary/03_CAMELS_COL_Basin_boundary/CAMELS_COL_GAUGING"))
estacion = {str(int(sr.record[0])): sr.shape.points[0] for sr in est.iterShapeRecords()}


def procesar(gid, shp):
    # ---- vértices y aristas
    partes = list(shp.parts) + [len(shp.points)]
    P = np.asarray(shp.points, dtype=float)
    n = len(P)
    vecinos = [[] for _ in range(n)]

    def unir(a, b):
        d = float(np.hypot(*(P[a] - P[b])))
        vecinos[a].append((b, d)); vecinos[b].append((a, d))

    tramo = np.empty(n, dtype=int)
    for k in range(len(partes) - 1):
        i0, i1 = partes[k], partes[k + 1]
        tramo[i0:i1] = k
        for i in range(i0, i1 - 1):
            unir(i, i + 1)
    arbol = cKDTree(P)
    extremos = [i for k in range(len(partes) - 1) for i in (partes[k], partes[k + 1] - 1)]
    for i in extremos:                                  # pegar extremos con otros tramos
        for j in arbol.query_ball_point(P[i], TOL_UNION):
            if tramo[j] != tramo[i]:
                unir(i, j)

    # ---- Dijkstra desde la salida
    salida = int(arbol.query(estacion[gid])[1])
    dist = np.full(n, np.inf); abajo = np.full(n, -1)
    dist[salida] = 0; cola = [(0.0, salida)]
    while cola:
        d, u = heapq.heappop(cola)
        if d > dist[u]:
            continue
        for v, w in vecinos[u]:
            if d + w < dist[v]:
                dist[v] = d + w; abajo[v] = u; heapq.heappush(cola, (dist[v], v))
    # vértices sin conexión: orientarlos hacia el extremo más cercano a la estación
    sueltos = ~np.isfinite(dist)
    if sueltos.any():
        for k in range(len(partes) - 1):
            i0, i1 = partes[k], partes[k + 1]
            if not sueltos[i0:i1].any():
                continue
            g = np.asarray(estacion[gid])
            hacia_fin = np.hypot(*(P[i1 - 1] - g)) < np.hypot(*(P[i0] - g))
            for i in range(i0, i1):
                if not sueltos[i]:
                    continue
                j = i + 1 if hacia_fin else i - 1
                abajo[i] = j if i0 <= j < i1 else -1
                dist[i] = 1e12 - (i if hacia_fin else -i)

    # ---- acumulado aguas arriba (km de red)
    acc = np.zeros(n)
    for v in np.argsort(-dist):
        u = abajo[v]
        if u >= 0:
            acc[u] += acc[v] + np.hypot(*(P[v] - P[u])) / 1000

    # ---- caminos: se sigue cada cadena de vértices "hacia abajo" sin repetir aristas
    hijos = np.bincount(abajo[abajo >= 0], minlength=n)
    usados = np.zeros(n, bool)
    caminos = []
    # empezar en cabeceras (sin hijos) y en confluencias, de más arriba a más abajo
    for v in np.argsort(-dist):
        if usados[v] or (hijos[v] == 1 and v != salida):
            continue
        cadena = [v]
        usados[v] = True
        u = abajo[v]
        while u >= 0:
            cadena.append(u)
            if usados[u] or hijos[u] != 1:
                break
            usados[u] = True
            u = abajo[u]
        if len(cadena) >= 2:
            caminos.append(cadena)

    salida_js = []
    for c in caminos:
        geo = [merc_a_geo(*P[i]) for i in c]
        ls = LineString(geo).simplify(SIMPLIFICAR, preserve_topology=False)
        coords = [[round(x, 5), round(y, 5)] for x, y in ls.coords]
        if len(coords) < 2:
            continue
        salida_js.append({"c": coords, "a": round(float(acc[c[-1]]), 1)})
    salida_js.sort(key=lambda r: r["a"])        # los grandes al final (se dibujan encima)
    return salida_js, float(acc.max())


red = shapefile.Reader(str(CAMELS / "12_CAMELS_COL_Drainage_network/12_CAMELS_COL_Drainage_network/Drainage_network"))
total = 0
for k in range(len(red)):
    gid = str(int(red.record(k)[0]))
    if gid not in conservadas or gid not in estacion:
        continue
    caminos, amax = procesar(gid, red.shape(k))
    texto = "window.CaudalCOL.rios(" + json.dumps({"id": gid, "amax": round(amax, 1), "caminos": caminos},
                                                  separators=(",", ":")) + ");"
    (SALIDA / f"{gid}.js").write_text(texto, encoding="utf-8")
    total += len(texto)
print(f"{len(list(SALIDA.glob('*.js')))} cuencas con ríos · {total / 1e6:.1f} MB")
