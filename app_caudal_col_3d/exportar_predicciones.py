"""Exporta las predicciones de una corrida de NeuralHydrology para la app Caudal-COL.

Carga los pesos de una carpeta de runs/, simula las 248 cuencas en todo el calendario
(las primeras predicciones caen un año después del inicio, porque la ventana es de
365 días) y escribe archivos .js para que la app funcione con doble clic, sin servidor:

  data/lstm/<id>.js   caudal simulado diario (mm/día x 1000, entero) de cada cuenca
  data/lstm/meta.js   qué modelo es, de qué corrida, en qué cuencas y años se entrenó,
                      y las métricas (NSE, KGE, RMSE, MAE) por cuenca y período

Uso (desde cualquier carpeta):
  python exportar_predicciones.py --run ../Proyecto-final-ADL/runs/camels_col_humo_1711_162854 --epoca 2 \
      --nombre "LSTM · prueba de humo (2 épocas, 20 cuencas)"

Con los pesos del modelo final basta cambiar --run, --epoca y --nombre.
"""
from __future__ import annotations

import argparse
import json
import math
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from neuralhydrology.evaluation import get_tester
from neuralhydrology.utils.config import Config

AQUI = Path(__file__).parent
REPO = AQUI.parent if (AQUI.parent / "despliegue").exists() else AQUI.parent / "Proyecto-final-ADL"   # dentro del repo o al lado de él
SALIDA = AQUI / "data" / "lstm"
CALENDARIO = ("1981-01-01", "2022-12-31")


PERIODOS = {"train": ("1981-01-01", "2010-12-31"), "validation": ("2011-01-01", "2015-12-31"),
            "test": ("2016-01-01", "2022-12-31")}


def metricas(obs: pd.Series, sim: pd.Series) -> dict | None:
    """NSE, KGE, RMSE y MAE en los días con caudal observado y estimado (mínimo 365)."""
    m = obs.notna() & sim.notna()
    o, s = obs[m].to_numpy(), sim[m].to_numpy()
    if len(o) < 365 or o.std() == 0:
        return None
    nse = 1 - ((s - o) ** 2).sum() / ((o - o.mean()) ** 2).sum()
    r = np.corrcoef(o, s)[0, 1] if s.std() > 0 else 0.0
    kge = 1 - math.sqrt((r - 1) ** 2 + (s.std() / o.std() - 1) ** 2 + (s.mean() / o.mean() - 1) ** 2)
    return {"nse": round(float(nse), 3), "kge": round(float(kge), 3),
            "rmse": round(float(np.sqrt(((s - o) ** 2).mean())), 3),
            "mae": round(float(np.abs(s - o).mean()), 3), "n": int(m.sum())}


def leer_lista(ruta: Path) -> list[str]:
    return [l.strip() for l in ruta.read_text().splitlines() if l.strip()]


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--run", type=Path, required=True, help="carpeta de la corrida en runs/")
    p.add_argument("--epoca", type=int, required=True)
    p.add_argument("--nombre", required=True, help="texto que verá el usuario en la app")
    p.add_argument("--data-dir", type=Path, default=REPO / "data" / "processed")
    p.add_argument("--cuencas", type=Path, default=REPO / "configs" / "basins" / "todas.txt")
    p.add_argument("--dispositivo", default="cuda:0" if torch.cuda.is_available() else "cpu")
    a = p.parse_args()

    run = a.run.resolve()
    cfg = Config(run / "config.yml")
    cuencas = leer_lista(a.cuencas)
    entrenadas = leer_lista(REPO / cfg.train_basin_file) if not Path(cfg.train_basin_file).is_absolute() \
        else leer_lista(Path(cfg.train_basin_file))

    # Lista de cuencas temporal para evaluar todas, y todo el calendario como "prueba"
    tmp = SALIDA / "_cuencas.txt"
    SALIDA.mkdir(parents=True, exist_ok=True)
    tmp.write_text("\n".join(cuencas))
    cfg.update_config({
        "run_dir": run, "data_dir": a.data_dir.resolve(), "device": a.dispositivo,
        "test_basin_file": tmp, "test_start_date": pd.Timestamp(CALENDARIO[0]),
        "test_end_date": pd.Timestamp(CALENDARIO[1]), "cache_validation_data": False,
    }, dev_mode=True)

    tester = get_tester(cfg=cfg, run_dir=run, period="test", init_model=True)
    resultados = tester.evaluate(epoch=a.epoca, save_results=False, metrics=[])

    cal = pd.date_range(*CALENDARIO, freq="D")
    n_ok = 0
    mets = {}
    for gid, res in resultados.items():
        xr = res["1D"]["xr"]
        sim = xr["streamflow_sim"].isel(time_step=0) if "time_step" in xr["streamflow_sim"].dims \
            else xr["streamflow_sim"]
        s = pd.Series(sim.to_numpy(), index=pd.to_datetime(xr["date"].to_numpy())).reindex(cal)
        s = s.clip(lower=0)                     # el caudal no es negativo (igual que clip_targets_to_zero)
        obs = pd.Series(xr["streamflow_obs"].isel(time_step=0).to_numpy() if "time_step" in xr["streamflow_obs"].dims
                        else xr["streamflow_obs"].to_numpy(), index=pd.to_datetime(xr["date"].to_numpy())).reindex(cal)
        mets[gid] = {k: metricas(obs.loc[a:b], s.loc[a:b]) for k, (a, b) in PERIODOS.items()}
        q = [None if not math.isfinite(v) else int(round(v * 1000)) for v in s.to_numpy()]
        n_ok += sum(v is not None for v in q) > 0
        datos = {"id": gid, "inicio": CALENDARIO[0], "q": q}
        (SALIDA / f"{gid}.js").write_text(
            "window.CaudalCOL.sim(" + json.dumps(datos, separators=(",", ":")) + ");", encoding="utf-8")

    tmp.unlink(missing_ok=True)
    meta = {
        "nombre": a.nombre,
        "corrida": run.name,
        "epoca": a.epoca,
        "generado": pd.Timestamp.now().strftime("%Y-%m-%d"),
        "entrenamiento": [cfg.train_start_date.strftime("%Y-%m-%d"), cfg.train_end_date.strftime("%Y-%m-%d")],
        "cuencas_entrenadas": entrenadas,
        "primera_prediccion": (cal[0] + pd.Timedelta(days=cfg.seq_length)).strftime("%Y-%m-%d"),
        "metricas": mets,
    }
    (SALIDA / "meta.js").write_text("window.CAUDAL_SIM_META=" + json.dumps(meta, ensure_ascii=False, separators=(",", ":")) + ";",
                                    encoding="utf-8")
    print(f"{n_ok} cuencas con predicciones en {SALIDA}")


if __name__ == "__main__":
    main()
