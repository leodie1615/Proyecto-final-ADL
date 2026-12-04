"""Exporta a la app las estimaciones del MODELO FINAL de cuencas aforadas (LSTM + LightGBM, ambos con ERA5-Land).

Lee runs/prueba_final_1911/series_final.parquet (obs y sim por cuenca en la prueba 2016-2022, 183 cuencas) y escribe
  data/lstm/<id>.js   caudal estimado diario (mm/día x 1000, entero), en los días con caudal observado
  data/lstm/meta.js   nombre del modelo, métricas por cuenca (prueba) y medianas

Uso:  python exportar_final.py
"""
from __future__ import annotations
import json, math, shutil
from pathlib import Path
import numpy as np, pandas as pd

AQUI = Path(__file__).parent
REPO = AQUI.parent if (AQUI.parent / "despliegue").exists() else AQUI.parent / "Proyecto-final-ADL"
RUN = REPO / "runs" / "prueba_final_1911"
SALIDA = AQUI / "data" / "lstm"
PRUEBA = ("2016-01-01", "2022-12-31")


def metricas(o: np.ndarray, s: np.ndarray) -> dict | None:
    if len(o) < 30 or o.std() == 0:
        return None
    nse = 1 - ((s - o) ** 2).sum() / ((o - o.mean()) ** 2).sum()
    r = np.corrcoef(o, s)[0, 1] if s.std() > 0 else 0.0
    kge = 1 - math.sqrt((r - 1) ** 2 + (s.std() / o.std() - 1) ** 2 + (s.mean() / o.mean() - 1) ** 2)
    return {"nse": round(float(nse), 3), "kge": round(float(kge), 3), "rmse": round(float(np.sqrt(((s - o) ** 2).mean())), 3),
            "mae": round(float(np.abs(s - o).mean()), 3), "r": round(float(r), 3), "beta": round(float(s.mean() / o.mean()), 3), "n": int(len(o))}


def main() -> None:
    d = pd.read_parquet(RUN / "series_final.parquet")
    d["gauge_id"] = d["gauge_id"].astype(str)
    if SALIDA.exists():
        shutil.rmtree(SALIDA)
    SALIDA.mkdir(parents=True)
    cal = pd.date_range(*PRUEBA, freq="D")
    mets, ids = {}, []
    for gid, g in d.groupby("gauge_id"):
        g = g.drop_duplicates("date").set_index("date").sort_index()
        s = g["sim"].clip(lower=0).reindex(cal)
        o = g["obs"].reindex(cal)
        m = o.notna() & s.notna()
        mets[gid] = {"train": None, "validation": None, "test": metricas(o[m].to_numpy(), s[m].to_numpy())}
        q = [None if not math.isfinite(v) else int(round(v * 1000)) for v in s.to_numpy()]
        (SALIDA / f"{gid}.js").write_text("window.CaudalCOL.sim(" + json.dumps({"id": gid, "inicio": PRUEBA[0], "q": q}, separators=(",", ":")) + ");", encoding="utf-8")
        ids.append(gid)
    meta = {"nombre": "LSTM + LightGBM con ERA5-Land · modelo final", "corrida": RUN.name, "epoca": None,
            "generado": pd.Timestamp.now().strftime("%Y-%m-%d"), "entrenamiento": ["1981-01-01", "2010-12-31"],
            "cuencas_entrenadas": ids, "primera_prediccion": PRUEBA[0], "metricas": mets}
    (SALIDA / "meta.js").write_text("window.CAUDAL_SIM_META=" + json.dumps(meta, ensure_ascii=False, separators=(",", ":")) + ";", encoding="utf-8")
    print(f"{len(ids)} cuencas escritas en {SALIDA}")
    ok = [m["test"] for m in mets.values() if m["test"]]
    for k in ("nse", "kge", "rmse", "mae", "r", "beta"):
        print(k, round(float(np.median([x[k] for x in ok])), 3))


if __name__ == "__main__":
    main()
