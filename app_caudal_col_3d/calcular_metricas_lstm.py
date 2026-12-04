"""Métricas (RMSE, MAE, r, β, NSE, KGE) del LSTM con ERA5-Land, ensamble de 3 semillas, en la prueba 2016-2022.

Corre las corridas runs/confirmacion_era5l_s42/43/44 (época 3) en las 183 cuencas del modelo final
(las de runs/prueba_final_1911/series_final.parquet) y promedia las 3 semillas.
Son los valores que la tabla de comparación no traía. Imprime las medianas entre cuencas.

Uso:  python calcular_metricas_lstm.py [--epoca 3]
"""
from __future__ import annotations

import argparse
import math
from pathlib import Path

import numpy as np
import pandas as pd

from servidor_escenarios import REPO, Modelo

PRUEBA = ("2016-01-01", "2022-12-31")


def metricas(o: np.ndarray, s: np.ndarray) -> dict | None:
    if len(o) < 30 or o.std() == 0:
        return None
    nse = 1 - ((s - o) ** 2).sum() / ((o - o.mean()) ** 2).sum()
    r = np.corrcoef(o, s)[0, 1] if s.std() > 0 else 0.0
    kge = 1 - math.sqrt((r - 1) ** 2 + (s.std() / o.std() - 1) ** 2 + (s.mean() / o.mean() - 1) ** 2)
    return {"nse": nse, "kge": kge, "rmse": float(np.sqrt(((s - o) ** 2).mean())), "mae": float(np.abs(s - o).mean()),
            "r": r, "beta": float(s.mean() / o.mean())}


def main() -> None:
    p = argparse.ArgumentParser()
    p.add_argument("--epoca", type=int, default=3)
    a = p.parse_args()
    data = REPO / "data" / "processed_era5land"
    runs = sorted((REPO / "runs").glob("confirmacion_era5l_s4[234]_*"))
    ms = [Modelo(r, a.epoca, data, "LSTM con ERA5-Land", "cpu") for r in runs]
    ids = sorted(pd.read_parquet(REPO / "runs" / "prueba_final_1911" / "series_final.parquet")["gauge_id"].astype(str).unique())
    ini = pd.Timestamp(PRUEBA[0]) - pd.Timedelta(days=364)
    filas = {}
    for k, gid in enumerate(ids, 1):
        df = ms[0].forzantes(gid).loc[ini:PRUEBA[1]]
        dias = pd.date_range(*PRUEBA, freq="D")
        x = df.reindex(pd.date_range(ini, PRUEBA[1], freq="D"))
        v = np.lib.stride_tricks.sliding_window_view(x[ms[0].dinamicas].to_numpy(np.float64), 365, axis=0).transpose(0, 2, 1)
        ok = ~np.isnan(v).any(axis=(1, 2))
        sim = np.full(len(dias), np.nan)
        if ok.any():
            w = np.ascontiguousarray(v[ok])
            sim[ok] = np.mean([np.concatenate([m.simular(w[i:i + 512], gid) for i in range(0, len(w), 512)]) for m in ms], axis=0)
        obs = x["streamflow"].reindex(dias).to_numpy()
        m = np.isfinite(obs) & np.isfinite(sim)
        res = metricas(obs[m], sim[m])
        if res:
            filas[gid] = res
        if k % 20 == 0:
            print(f"{k}/{len(ids)}", flush=True)
    d = pd.DataFrame(filas).T
    print(f"\n{len(d)} cuencas · medianas entre cuencas (prueba 2016-2022, época {a.epoca}):")
    print(d.median().round(3).to_string())
    print("NSE<0:", int((d.nse < 0).sum()), "· NSE>=0,5:", int((d.nse >= 0.5).sum()), "· NSE>=0,7:", int((d.nse >= 0.7).sum()))


if __name__ == "__main__":
    main()
