"""Mejora B4 del plan: atributos de estacionalidad de la lluvia, calculados con los forzantes (nunca con el caudal).

Uso, desde la raíz del repositorio:  python src/atributos_estacionales.py

Con la lluvia diaria de CHIRPS (`pr`) de 1981–2010 de cada cuenca se calcula su climatología mensual (mm/mes) y,
de ella, 9 atributos que existen también en una cuenca sin estación:
- `pr_estacionalidad`: índice de Walsh y Lawler (0 = lluvia pareja todo el año; mayor = más estacional);
- `pr_concentracion` y `pr_momento_cos`/`pr_momento_sin`: la lluvia como vector en el círculo del año (Markham);
  su largo es la concentración y su dirección, el momento medio del año (en seno y coseno, porque es circular);
- `pr_bimodalidad`: prominencia del segundo pico mensual sobre el rango anual (0 si hay un solo pico). Distingue el régimen bimodal andino del monomodal de la Orinoquia;
- `pr_frac_dic_feb`, `pr_frac_mar_may`, `pr_frac_jun_ago`, `pr_frac_sep_nov`: fracción de la lluvia anual en cada
  trimestre.
Son las mismas variables de la sección 6.4 del notebook (en LightGBM no aportaron en el flujo temporal, donde los
atributos solo distinguen cuencas ya vistas), más la bimodalidad y las fracciones; aquí se prueban en cuencas no
vistas, donde la literatura dice que los atributos pesan más (*Better data or architecture?*, 2026).

Escribe `data/processed_era5land_estacional/`: `attributes/atributos_modelo.csv` (los 48 atributos de siempre más
los 9 nuevos) y `time_series/`, un enlace a la carpeta de `data/processed_era5land/` (las series no cambian).
"""
from pathlib import Path

import numpy as np
import pandas as pd
import xarray as xr

ROOT = Path(__file__).resolve().parents[1]
ORIGEN = ROOT / "data" / "processed_era5land"
DESTINO = ROOT / "data" / "processed_era5land_estacional"
INICIO, FIN = "1981-01-01", "2010-12-31"      # periodo de entrenamiento: nada de los años de prueba
ATRIBUTOS = ["pr_estacionalidad", "pr_concentracion", "pr_momento_cos", "pr_momento_sin", "pr_bimodalidad",
             "pr_frac_dic_feb", "pr_frac_mar_may", "pr_frac_jun_ago", "pr_frac_sep_nov"]
TRIMESTRES = {"pr_frac_dic_feb": [12, 1, 2], "pr_frac_mar_may": [3, 4, 5], "pr_frac_jun_ago": [6, 7, 8],
              "pr_frac_sep_nov": [9, 10, 11]}


def bimodalidad(m: np.ndarray) -> float:
    """Prominencia del segundo pico mensual (los 12 meses en círculo) sobre el rango anual: cuánto baja la lluvia
    entre los dos picos más altos, medido desde el más bajo de ellos. 0 si hay un solo pico; un saltico en una
    meseta de lluvias da casi 0, y el régimen andino de dos temporadas, un valor alto."""
    picos = [i for i in range(12) if m[i] > m[i - 1] and m[i] >= m[(i + 1) % 12]]
    if len(picos) < 2:
        return 0.0
    a, b = sorted(sorted(picos, key=lambda i: m[i], reverse=True)[:2])
    valle = max(m[a:b + 1].min(), np.concatenate([m[b:], m[:a + 1]]).min())   # el collado más alto entre los dos
    return float((min(m[a], m[b]) - valle) / (m.max() - m.min()))


def atributos(pr: pd.Series) -> dict[str, float]:
    """Los 9 atributos de una cuenca a partir de su lluvia diaria de 1981–2010."""
    m = pr.groupby(pr.index.month).mean().reindex(range(1, 13)).to_numpy() * 30.44     # mm por mes
    anual = m.sum()
    ang = 2 * np.pi * (np.arange(1, 13) - 0.5) / 12
    cx, sy = (m * np.cos(ang)).sum() / anual, (m * np.sin(ang)).sum() / anual
    conc = float(np.hypot(cx, sy))
    a = {"pr_estacionalidad": float(np.abs(m - anual / 12).sum() / anual), "pr_concentracion": conc,
         "pr_momento_cos": float(cx / conc), "pr_momento_sin": float(sy / conc), "pr_bimodalidad": bimodalidad(m)}
    a.update({k: float(m[[x - 1 for x in meses]].sum() / anual) for k, meses in TRIMESTRES.items()})
    return a


def main() -> None:
    """Calcula los atributos de las 248 cuencas y escribe la base de la variante `estacional`."""
    base = pd.read_csv(ORIGEN / "attributes" / "atributos_modelo.csv", dtype={"gauge_id": str}, index_col="gauge_id")
    filas = {}
    for g in base.index:
        with xr.open_dataset(ORIGEN / "time_series" / f"{g}.nc") as ds:
            pr = ds["pr"].sel(date=slice(INICIO, FIN)).to_series().dropna()
        filas[g] = atributos(pr)
    nuevos = pd.DataFrame.from_dict(filas, orient="index")[ATRIBUTOS]
    assert nuevos.notna().all().all(), "hay atributos vacíos"
    (DESTINO / "attributes").mkdir(parents=True, exist_ok=True)
    base.join(nuevos).rename_axis("gauge_id").to_csv(DESTINO / "attributes" / "atributos_modelo.csv")
    enlace = DESTINO / "time_series"
    if not enlace.exists():
        enlace.symlink_to(ORIGEN / "time_series", target_is_directory=True)
    print(nuevos.describe().round(3).to_string())
    print(f"\nCuencas bimodales (prominencia del segundo pico ≥ 0,2): {(nuevos['pr_bimodalidad'] >= 0.2).sum()} de {len(nuevos)}")
    print("Base escrita en", DESTINO.relative_to(ROOT))


if __name__ == "__main__":
    main()
