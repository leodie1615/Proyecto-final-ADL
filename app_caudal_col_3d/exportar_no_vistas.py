"""Exporta a la app las predicciones de los modelos ONNX de cuenca no vista (etapa 2 del equipo).

Cada una de las 95 cuencas de las 5 particiones se simula con los 3 modelos (semillas 42, 43, 44) de la
partición en la que estuvo retenida, es decir, modelos que NUNCA la vieron en el entrenamiento. Se promedian las
3 semillas. Las otras 153 cuencas (Magdalena-Cauca y Orinoco) siempre se entrenan y no tienen modelo "no visto".

Entradas: los .onnx y .json de Proyecto-final-ADL/despliegue/modelos y la base con ERA5-Land
(`data/processed_era5land/`, que NO está en el repositorio: pídasela al equipo).

Salida:
  data/lstm_nv/<id>.js   window.CaudalCOL.simNV({id, inicio, q})   mm/día x 1000, entero
  data/lstm_nv/meta.js   window.CAUDAL_NV_META = {nombre, generado, particion por cuenca, métricas}

Uso:
  python exportar_no_vistas.py --data-dir ../Proyecto-final-ADL/data/processed_era5land
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import numpy as np
import onnxruntime as ort
import pandas as pd
import xarray as xr

from exportar_predicciones import CALENDARIO, PERIODOS, metricas

AQUI = Path(__file__).parent
REPO = AQUI.parent if (AQUI.parent / "despliegue").exists() else AQUI.parent / "Proyecto-final-ADL"   # dentro del repo o al lado de él
SALIDA = AQUI / "data" / "lstm_nv"
SEMILLAS = (42, 43, 44)


def ventanas(x: np.ndarray, largo: int) -> tuple[np.ndarray, np.ndarray]:
    """Ventanas de `largo` días que terminan en cada día; devuelve (ventanas completas, posición del último día)."""
    w = np.lib.stride_tricks.sliding_window_view(x, largo, axis=0).transpose(0, 2, 1)
    ok = np.isfinite(w).all(axis=(1, 2))
    return w[ok], np.where(ok)[0] + largo - 1


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--data-dir", type=Path, default=REPO / "data" / "processed_era5land")
    p.add_argument("--modelos", type=Path, default=REPO / "despliegue" / "modelos")
    a = p.parse_args()

    atributos = pd.read_csv(a.data_dir / "attributes" / "atributos_modelo.csv", dtype={"gauge_id": str}, index_col="gauge_id")
    cal = pd.date_range(*CALENDARIO, freq="D")
    SALIDA.mkdir(parents=True, exist_ok=True)
    mets, particion = {}, {}

    for k in range(1, 6):
        metas = [json.loads((a.modelos / f"espacial_era5l_p{k}_s{s}.json").read_text(encoding="utf-8")) for s in SEMILLAS]
        sesiones = [ort.InferenceSession(str(a.modelos / f"espacial_era5l_p{k}_s{s}.onnx"), providers=["CPUExecutionProvider"])
                    for s in SEMILLAS]
        m0 = metas[0]
        for gid in m0["cuencas_no_vistas"]:
            ds = xr.open_dataset(a.data_dir / "time_series" / f"{gid}.nc")
            df = ds[m0["forzantes"] + ["streamflow"]].to_dataframe().reindex(cal)
            w, pos = ventanas(df[m0["forzantes"]].to_numpy(np.float32), m0["dias_de_entrada"])
            attr = atributos.loc[gid, m0["atributos"]].to_numpy(np.float32)
            sim = np.full(len(cal), np.nan, dtype=np.float32)
            if len(w):
                pred = []
                for ses in sesiones:
                    y = [ses.run(None, {"forzantes": w[i:i + 512], "atributos": np.repeat(attr[None], len(w[i:i + 512]), 0)})[0]
                         for i in range(0, len(w), 512)]
                    pred.append(np.concatenate(y))
                sim[pos] = np.mean(pred, axis=0)
            s = pd.Series(sim, index=cal)
            obs = df["streamflow"]
            mets[gid] = {n: metricas(obs.loc[i:f], s.loc[i:f]) for n, (i, f) in PERIODOS.items()}
            particion[gid] = k
            q = [None if not math.isfinite(v) else int(round(v * 1000)) for v in s.to_numpy()]
            datos = {"id": gid, "inicio": CALENDARIO[0], "q": q}
            (SALIDA / f"{gid}.js").write_text("window.CaudalCOL.simNV(" + json.dumps(datos, separators=(",", ":")) + ");",
                                              encoding="utf-8")
            print(f"p{k} {gid}: NSE prueba {mets[gid]['test'] and mets[gid]['test']['nse']}", flush=True)

    meta = {"nombre": "LSTM · cuenca no vista (ERA5-Land, ensamble de 3 semillas)",
            "generado": pd.Timestamp.now().strftime("%Y-%m-%d"), "particion": particion, "metricas": mets}
    (SALIDA / "meta.js").write_text("window.CAUDAL_NV_META=" + json.dumps(meta, ensure_ascii=False, separators=(",", ":")) + ";",
                                    encoding="utf-8")
    print(f"{len(particion)} cuencas en {SALIDA}")


if __name__ == "__main__":
    main()
