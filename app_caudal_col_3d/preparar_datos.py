"""Prepara los datos de la app Caudal-COL (carpeta data/).

Lee:
  - D:/Camels col                         (polígonos, estaciones, atributos)
  - ../../Proyecto_CAMELS-COL/clean_timeseries (series limpias y cleaning_report.csv)

Escribe archivos .js (no .json) para que la app funcione abriendo index.html
con doble clic, sin servidor:
  - data/cuencas.js        polígonos simplificados + ficha y métricas de cada cuenca
  - data/series/<id>.js    serie diaria observada y climatología de cada cuenca

Uso:  python preparar_datos.py
"""
import json
import math
from pathlib import Path

import numpy as np
import pandas as pd
import shapefile                      # pyshp
from shapely.geometry import shape, mapping
from shapely.ops import transform

AQUI = Path(__file__).parent
CAMELS = Path(r"D:\Camels col")
LIMPIAS = AQUI.parent.parent / "Proyecto_CAMELS-COL" / "clean_timeseries"
SALIDA = AQUI / "data"
(SALIDA / "series").mkdir(parents=True, exist_ok=True)

TRAIN = ("1981-01-01", "2010-12-31")
VALID = ("2011-01-01", "2015-12-31")
TEST = ("2016-01-01", "2022-12-31")

# ---------------------------------------------------------------- proyección
# Los shapefiles y las coordenadas de las estaciones están en World Mercator
# (EPSG:3395, elipsoidal). Inversa con iteración para la latitud.
A, E = 6378137.0, 0.0818191908426215


def merc_a_geo(x, y):
    lon = math.degrees(x / A)
    t = math.exp(-y / A)
    phi = math.pi / 2 - 2 * math.atan(t)
    for _ in range(8):
        s = E * math.sin(phi)
        phi = math.pi / 2 - 2 * math.atan(t * ((1 - s) / (1 + s)) ** (E / 2))
    return lon, math.degrees(phi)


def proyectar(x, y, z=None):
    xs, ys = zip(*(merc_a_geo(a, b) for a, b in zip(np.atleast_1d(x), np.atleast_1d(y))))
    return xs, ys


def leer_csv(path):
    primera = path.open(encoding="latin-1").readline()
    df = pd.read_csv(path, sep=";" if ";" in primera else ",", encoding="latin-1", dtype={"gauge_id": str})
    df.columns = [c.strip() for c in df.columns]
    return df.set_index("gauge_id")


# ---------------------------------------------------------------- fichas
reporte = pd.read_csv(LIMPIAS / "cleaning_report.csv", dtype={"gauge_id": str}).set_index("gauge_id")
info = leer_csv(CAMELS / "02_CAMELS_COL_Catchment_information.csv")
fisio = leer_csv(CAMELS / "10_CAMELS_COL_Physiograpic_characteristics.csv")
firmas = leer_csv(CAMELS / "09_CAMELS_COL_Hydrological_signatures.csv")

# estaciones (punto de aforo)
est = shapefile.Reader(str(CAMELS / "03_CAMELS_COL_Basin_boundary/03_CAMELS_COL_Basin_boundary/CAMELS_COL_GAUGING"))
punto = {}
for sr in est.iterShapeRecords():
    gid = str(int(sr.record[0]))
    punto[gid] = [round(v, 5) for v in merc_a_geo(*sr.shape.points[0])]


def metricas(obs, sim):
    m = ~np.isnan(obs) & ~np.isnan(sim)
    o, s = obs[m], sim[m]
    if len(o) < 365 or o.std() == 0:
        return None
    nse = 1 - ((s - o) ** 2).sum() / ((o - o.mean()) ** 2).sum()
    r = np.corrcoef(o, s)[0, 1] if s.std() > 0 else 0.0
    kge = 1 - math.sqrt((r - 1) ** 2 + (s.std() / o.std() - 1) ** 2 + (s.mean() / o.mean() - 1) ** 2)
    return {"nse": nse, "kge": kge, "rmse": float(np.sqrt(((s - o) ** 2).mean())),
            "mae": float(np.abs(s - o).mean()), "n": int(m.sum())}


def redondear(v, d=3):
    return None if v is None or (isinstance(v, float) and not math.isfinite(v)) else round(float(v), d)


fichas = {}
for gid in reporte.index:
    r = reporte.loc[gid]
    area = float(fisio.at[gid, "area"])
    f = {
        "id": gid, "region": r["region"], "kept": bool(r["kept"]),
        "flags": [] if pd.isna(r["drop_flags"]) else [x.strip() for x in r["drop_flags"].split(",")],
        "depto": str(info.at[gid, "gauge_department"]).strip(),
        "nombre": (lambda n: " ".join(n.rsplit("[", 1)[0].split()))(str(info.at[gid, "gauge_name"])) if "gauge_name" in info.columns else None,
        "elev": redondear(info.at[gid, "gauge_elev"], 0),
        "area": round(area, 1),
        "pt": punto.get(gid),
        "runoff": redondear(firmas.at[gid, "runoff_ratio"], 2),
        "pct_ok_antes": redondear(r["valid_q_pct_before"], 1),
    }
    if not f["kept"]:
        fichas[gid] = f
        continue

    df = pd.read_csv(LIMPIAS / f"Hydromet_data_{gid}.txt", sep="\t")
    df.index = pd.to_datetime(df.pop("Fecha"), format="%d/%m/%Y")
    q_mm = (df["Caudal"] * 86.4 / area).where(df["Caudal_estado"] == "ok")
    p = df["Precipitacion"]

    # Línea base: climatología diaria del período de entrenamiento (media por día del año,
    # suavizada con ventana circular de 31 días). Es la referencia que el LSTM debe superar.
    tr = q_mm.loc[TRAIN[0]:TRAIN[1]]
    doy = np.minimum(tr.index.day_of_year, 365)
    clim = tr.groupby(doy).mean().reindex(range(1, 366))
    if clim.notna().sum() < 300:                     # sin entrenamiento suficiente: todo el registro
        doy_all = np.minimum(q_mm.index.day_of_year, 365)
        clim = q_mm.groupby(doy_all).mean().reindex(range(1, 366))
    c = clim.interpolate(limit_direction="both").to_numpy()
    c = np.convolve(np.r_[c[-15:], c, c[:15]], np.ones(31) / 31, mode="valid")
    base = pd.Series(c[np.minimum(q_mm.index.day_of_year, 365) - 1], index=q_mm.index)

    umbral = float(np.nanpercentile(tr if tr.notna().sum() > 365 else q_mm, 95))
    te = slice(*TEST)
    mt = metricas(q_mm.loc[te].to_numpy(), base.loc[te].to_numpy())
    obs_te, base_te = q_mm.loc[te], base.loc[te]
    altos = obs_te > umbral
    recall = float((base_te[altos] > umbral).mean()) if altos.sum() > 0 else None

    estado = df["Caudal_estado"].value_counts()
    f.update({
        "inicio": df.index[0].strftime("%Y-%m-%d"), "fin": df.index[-1].strftime("%Y-%m-%d"),
        "dias": len(df), "faltantes": int((df["Caudal_estado"] != "ok").sum()),
        "pct_ok": round(100 * float((df["Caudal_estado"] == "ok").mean()), 1),
        "spike": int(estado.get("spike", 0)), "frozen": int(estado.get("frozen", 0)),
        "q_media_m3s": redondear(df["Caudal"].mean(), 2), "q_media_mm": redondear(q_mm.mean(), 3),
        "p_media": redondear(p.mean(), 2),
        "dias_test": int(obs_te.notna().sum()),
        "umbral_mm": round(umbral, 3),
        "base": None if mt is None else {k: redondear(v, 3) for k, v in mt.items()} | {"recall": redondear(recall, 3)},
    })
    fichas[gid] = f

    # Serie diaria (enteros para que pese poco): caudal mm/día ×1000, lluvia mm ×10
    serie = {
        "id": gid, "inicio": f["inicio"], "area": area,
        "q": [None if math.isnan(v) else int(round(v * 1000)) for v in q_mm.to_numpy()],
        "p": [None if math.isnan(v) else int(round(v * 10)) for v in p.to_numpy()],
        "clim": [int(round(v * 1000)) for v in c],
    }
    (SALIDA / "series" / f"{gid}.js").write_text(
        "window.CaudalCOL.serie(" + json.dumps(serie, separators=(",", ":")) + ");", encoding="utf-8")

# ---------------------------------------------------------------- polígonos
cuencas = shapefile.Reader(str(CAMELS / "03_CAMELS_COL_Basin_boundary/03_CAMELS_COL_Basin_boundary/CAMELS_COL_catchments_boundaries"))
features = []
for sr in cuencas.iterShapeRecords():
    gid = sr.record[0].strip()
    geom = transform(proyectar, shape(sr.shape.__geo_interface__))
    geom = geom.simplify(0.004, preserve_topology=True)
    gj = json.loads(json.dumps(mapping(geom)), parse_float=lambda s: round(float(s), 4))
    features.append({"type": "Feature", "id": int(gid), "properties": {"id": gid, "area": fichas[gid]["area"]}, "geometry": gj})
# las grandes primero: las pequeñas (anidadas) quedan encima y se pueden seleccionar
features.sort(key=lambda f: -f["properties"]["area"])

datos = {
    "generado": pd.Timestamp.now().strftime("%Y-%m-%d"),
    "periodos": {"train": TRAIN, "validation": VALID, "test": TEST},
    "fichas": fichas,
    "geo": {"type": "FeatureCollection", "features": features},
}
(SALIDA / "cuencas.js").write_text("window.CAUDAL_DATOS=" + json.dumps(datos, separators=(",", ":"), ensure_ascii=False) + ";",
                                   encoding="utf-8")

ok = [f for f in fichas.values() if f["kept"] and f.get("base")]
print(f"{len(fichas)} cuencas, {sum(f['kept'] for f in fichas.values())} conservadas, {len(ok)} con métricas en prueba")
print("Línea base, mediana NSE:", round(float(np.median([f["base"]["nse"] for f in ok])), 3),
      "KGE:", round(float(np.median([f["base"]["kge"] for f in ok])), 3))
print(f"cuencas.js: {(SALIDA / 'cuencas.js').stat().st_size / 1e6:.1f} MB")
