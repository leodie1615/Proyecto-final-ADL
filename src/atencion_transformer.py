"""Mejora B3, parte interpretativa (laboratorio 7 del curso): qué días de la ventana mira el Transformer.

Uso, desde la raíz del repositorio:  python src/atencion_transformer.py

Para tres cuencas retenidas (las de los hidrogramas de la variante era5l), con el Transformer de la partición que
no las vio, se guarda la atención de la última capa del codificador desde el día que se predice (la última fila de
la matriz, promediada entre cabezas) hacia los 365 días de la ventana. Se resume de dos formas:
- el perfil medio por rezago (días antes del día predicho) en su año más completo, frente a la atención uniforme
  (1/365), y la fracción de la atención en los últimos 7, 30 y 90 días;
- el día de mayor caudal observado de ese año: la atención sobre los 90 días previos, junto con la lluvia.
El caudal observado solo se usa para escoger el día del ejemplo, nunca como entrada.

Escribe `docs/figuras/espacial-transformer-atencion.png` y `docs/flujo-espacial-transformer-atencion.csv`.
"""
import sys
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
import torch  # noqa: E402
import xarray as xr  # noqa: E402
from neuralhydrology.utils.config import Config  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))
from exportar_modelo import Envoltura, entradas_cuenca  # noqa: E402
from flujo_espacial import corrida  # noqa: E402

CUENCAS = {"47077010": "Amazonas", "16027100": "Caribe", "37027010": "Orinoco"}
COLORES = ["#257de0", "#f47230", "#00b894"]
TRAMOS = (7, 30, 90)


def con_atencion(env: Envoltura) -> list[torch.Tensor]:
    """Hace que la última capa del codificador guarde la atención del último día de la ventana."""
    guardadas: list[torch.Tensor] = []
    attn = env.modelo.encoder.layers[-1].self_attn
    original = attn.forward

    def forward(*args, **kwargs):
        kwargs.update(need_weights=True, average_attn_weights=True)
        salida, pesos = original(*args, **kwargs)
        guardadas.append(pesos[:, -1, :].detach().cpu())      # [lote, 365]: del día predicho a cada día
        return salida, pesos

    attn.forward = forward
    return guardadas


def atencion_cuenca(gauge_id: str, particion: int) -> tuple[pd.DataFrame, pd.Series, pd.Series, np.ndarray]:
    """Atención (días × 365) de la cuenca en su año más completo, con su lluvia y su caudal observado."""
    run_dir = corrida(f"espacial_transformer_p{particion}_s42")
    env = Envoltura(run_dir)
    guardadas = con_atencion(env)
    forz, attr = entradas_cuenca(run_dir, gauge_id, env)
    cfg = Config(run_dir / "config.yml")
    with xr.open_dataset(Path(cfg.data_dir) / "time_series" / f"{gauge_id}.nc") as ds:
        q = ds["streamflow"].to_series()
    x = forz.to_numpy(np.float32)
    fechas = forz.index
    # días con la ventana de 365 días completa; de ellos, el año con más días de caudal observado
    todas = np.lib.stride_tricks.sliding_window_view(x, env.seq_length, axis=0).transpose(0, 2, 1)
    validos = np.where(np.isfinite(todas).all(axis=(1, 2)))[0] + env.seq_length - 1
    con_q = validos[q.reindex(fechas[validos]).notna().to_numpy()]
    anio = pd.Series(fechas[con_q].year).value_counts().idxmax()
    objetivo = validos[fechas[validos].year == anio]
    ventanas = todas[objetivo - env.seq_length + 1]
    # con gradiente activo PyTorch no usa la ruta rápida del codificador, que no calcula la atención
    with torch.enable_grad():
        for i in range(0, len(objetivo), 64):
            xd = torch.from_numpy(np.ascontiguousarray(ventanas[i:i + 64]))
            env(xd, torch.from_numpy(np.repeat(attr[None], len(xd), axis=0)))
    pesos = torch.cat(guardadas).numpy()
    return (pd.DataFrame(pesos, index=fechas[objetivo]), forz["pr"], q, fechas[objetivo])


def main() -> None:
    """Calcula la atención de las tres cuencas, guarda el resumen y la figura."""
    particiones = pd.read_csv(ROOT / "configs" / "basins" / "particiones.csv", dtype={"gauge_id": str},
                              index_col="gauge_id")["particion"]
    fig = plt.figure(figsize=(7.2, 5.6))
    perfil_ax = fig.add_subplot(2, 1, 1)
    filas = []
    for j, (g, region) in enumerate(CUENCAS.items()):
        pesos, pr, q, dias = atencion_cuenca(g, int(particiones[g]))
        perfil = pesos.mean(axis=0).to_numpy()[::-1]                  # rezago 0 = el día predicho
        rezago = np.arange(len(perfil))
        perfil_ax.plot(rezago + 1, perfil, color=COLORES[j], lw=1.4, label=f"{g} ({region})")
        filas.append({"gauge_id": g, "region": region, "particion": int(particiones[g]), "dias": len(pesos),
                      **{f"atención últimos {t} días": float(perfil[:t].sum()) for t in TRAMOS},
                      **{f"uniforme últimos {t} días": t / len(perfil) for t in TRAMOS}})
        # ejemplo: el día de mayor caudal observado entre los días simulados
        pico = q.reindex(dias).idxmax()
        ax = fig.add_subplot(2, 3, 4 + j)
        a = pesos.loc[pico].to_numpy()[::-1][:90]
        lluvia = pr.loc[:pico].iloc[::-1].iloc[:90].to_numpy()
        ax.bar(np.arange(90), lluvia, color="#c9c9c9", width=1.0, label="Precipitación")
        ax2 = ax.twinx()
        ax2.plot(np.arange(90), a, color=COLORES[j], lw=1.4, label="Atención")
        ax.set(xlabel="Días antes del pico", title=f"{region}, pico del {pico:%d/%m/%Y}")
        ax.title.set_fontsize(8)
        ax.invert_xaxis()
        if j == 0:
            ax.set_ylabel("Precipitación (mm/día)")
        if j == 2:
            ax2.set_ylabel("Atención")
    perfil_ax.axhline(1 / 365, color="#666666", ls="--", lw=0.8, label="Uniforme (1/365)")
    perfil_ax.set(xscale="log", xlabel="Días antes del día predicho (escala logarítmica)", ylabel="Atención media",
                  title="Atención del Transformer sobre la ventana de 365 días, cuencas con estación no vistas")
    perfil_ax.title.set_fontsize(9)
    perfil_ax.legend(frameon=False, fontsize=7)
    fig.tight_layout()
    fig.savefig(ROOT / "docs" / "figuras" / "espacial-transformer-atencion.png", dpi=300)
    tabla = pd.DataFrame(filas).set_index("gauge_id").round(3)
    tabla.to_csv(ROOT / "docs" / "flujo-espacial-transformer-atencion.csv")
    pd.set_option("display.width", 200)
    print(tabla.to_string())


if __name__ == "__main__":
    main()
