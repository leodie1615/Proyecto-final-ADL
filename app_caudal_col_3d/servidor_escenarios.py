"""Servidor local de escenarios: "¿qué caudal daría el modelo si cambiara la lluvia, la ETP o la temperatura?"

Modelos reales del equipo: cuencas aforadas = LSTM con ERA5-Land (3 semillas, corridas confirmacion_era5l_*);
cuencas no aforadas = los ONNX espaciales de la partición en la que la cuenca estuvo retenida (3 semillas).

Para una cuenca aforada y un día, toma los 365 días de forzantes observados que terminan en ese día, cambia las
variables que el usuario pida en los últimos N días (P, ETP, Tmin, Tmax) y corre el LSTM con y sin el cambio.
El caudal observado no entra al modelo.

Solo usa la biblioteca estándar más lo que ya hay en el entorno (torch, NeuralHydrology). La app (index.html)
llama a http://127.0.0.1:8765, así que sigue abriéndose con doble clic; solo el panel de escenarios necesita
que este servidor esté encendido.

Uso (un solo comando: sirve la app y la API en http://127.0.0.1:8765/index.html):
  python servidor_escenarios.py --abrir
  python servidor_escenarios.py --epoca 3

  GET  /estado   -> {nombre, cuencas, variables, ...}
  POST /estimar  -> {"id": "42067010", "fecha": "2018-05-10", "dias": 7,
                     "cambios": {"pr": {"factor": 1.5}, "t_max": {"suma": 2}, "poten_evapo": {"valor": 3}}}
"""
from __future__ import annotations

import argparse
import json
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import numpy as np
import pandas as pd
import onnxruntime as ort
import torch
import xarray as xr
from neuralhydrology.datautils.utils import load_scaler
from neuralhydrology.modelzoo import get_model
from neuralhydrology.utils.config import Config

AQUI = Path(__file__).parent
REPO = AQUI.parent if (AQUI.parent / "despliegue").exists() else AQUI.parent / "Proyecto-final-ADL"
VARIABLES = {"pr": "Precipitación (mm/día)", "poten_evapo": "Evapotranspiración potencial (mm/día)",
             "t_min": "Temperatura mínima (°C)", "t_max": "Temperatura máxima (°C)"}
LIMITES = {"pr": (0, 500), "poten_evapo": (0, 20), "t_min": (-10, 35), "t_max": (-5, 45)}


class Base:
    """Lógica común: ventana de 365 días, cambios del usuario y comparación con/sin cambio."""
    largo = 365

    def describir(self, gid: str) -> str:
        return self.nombre

    def estimar(self, gid: str, fecha: str, dias: int, cambios: dict) -> dict:
        if gid not in self.cuencas:
            raise ValueError(f"La cuenca {gid} no está entre las que este modelo aprendió ({len(self.cuencas)}).")
        if not 1 <= dias <= 30:
            raise ValueError("«dias» debe estar entre 1 y 30.")
        df = self.forzantes(gid)
        fin = pd.Timestamp(fecha)
        ini = fin - pd.Timedelta(days=self.largo + dias - 2)          # para que haya `dias` ventanas
        tramo = df.loc[ini:fin]
        if len(tramo) < self.largo + dias - 1 or tramo[self.dinamicas].isna().any().any():
            raise ValueError("Esa fecha no tiene 365 días completos de forzantes antes (hay huecos o es muy temprana).")
        x0 = tramo[self.dinamicas].to_numpy(np.float64)
        x1 = x0.copy()
        for var, c in cambios.items():
            if var not in VARIABLES:
                raise ValueError(f"Variable desconocida: {var}")
            j = self.dinamicas.index(var)
            h = x1[-dias:, j]
            if "factor" in c:
                h = h * float(c["factor"])
            if "suma" in c:
                h = h + float(c["suma"])
            if "valor" in c:
                h = np.full_like(h, float(c["valor"]))
            lo, hi = LIMITES[var]
            x1[-dias:, j] = np.clip(h, lo, hi)
        if (x1[:, self.dinamicas.index("t_min")] > x1[:, self.dinamicas.index("t_max")]).any():
            raise ValueError("La temperatura mínima no puede superar a la máxima.")

        def correr(x: np.ndarray) -> np.ndarray:
            v = np.lib.stride_tricks.sliding_window_view(x, self.largo, axis=0).transpose(0, 2, 1)[-dias:]
            return self.simular(np.ascontiguousarray(v), gid)

        sim0, sim1 = correr(x0), correr(x1)
        dias_f = tramo.index[-dias:]
        obs = tramo["streamflow"].iloc[-dias:].to_numpy()
        redondea = lambda a: [None if not np.isfinite(v) else round(float(v), 4) for v in a]  # noqa: E731
        return {"id": gid, "modelo": self.describir(gid), "fechas": [d.strftime("%Y-%m-%d") for d in dias_f], "unidad": "mm/día",
                "observado": redondea(obs), "base": redondea(sim0), "escenario": redondea(sim1),
                "forzantes_base": {v: redondea(x0[-dias:, i]) for i, v in enumerate(self.dinamicas)},
                "forzantes_escenario": {v: redondea(x1[-dias:, i]) for i, v in enumerate(self.dinamicas)}}


class Modelo(Base):
    """LSTM de una corrida de NeuralHydrology con la normalización incluida (entradas crudas, caudal en mm/día)."""

    def __init__(self, run: Path, epoca: int, data_dir: Path, nombre: str, dispositivo: str):
        cfg = Config(run / "config.yml")
        self.nombre, self.run, self.epoca = nombre, run.name, epoca
        self.dinamicas = list(cfg.dynamic_inputs)
        self.estaticas = sorted(cfg.static_attributes)       # NeuralHydrology ordena los atributos alfabéticamente
        self.largo = cfg.seq_length
        self.dev = torch.device(dispositivo)
        self.red = get_model(cfg).eval().to(self.dev)
        self.red.load_state_dict(torch.load(run / f"model_epoch{epoca:03d}.pt", map_location=self.dev, weights_only=True))
        esc = load_scaler(run)
        c, e = esc["xarray_feature_center"], esc["xarray_feature_scale"]
        t = lambda v: torch.tensor(np.asarray(v, dtype=np.float32), device=self.dev)  # noqa: E731
        self.d_c = t([c[v].item() for v in self.dinamicas])
        self.d_e = t([e[v].item() for v in self.dinamicas])
        self.s_m = t(esc["attribute_means"][self.estaticas].to_numpy())
        self.s_d = t(esc["attribute_stds"][self.estaticas].to_numpy())
        y = cfg.target_variables[0]
        self.y_c, self.y_e = t(c[y].item()), t(e[y].item())
        self.data_dir = data_dir
        self.atributos = pd.read_csv(data_dir / "attributes" / "atributos_modelo.csv", dtype={"gauge_id": str}, index_col="gauge_id")
        lista = Path(cfg.train_basin_file)
        lista = lista if lista.is_absolute() else REPO / lista
        self.cuencas = [l.strip() for l in lista.read_text().splitlines() if l.strip()]
        self._cache: dict[str, pd.DataFrame] = {}

    def forzantes(self, gid: str) -> pd.DataFrame:
        if gid not in self._cache:
            ds = xr.open_dataset(self.data_dir / "time_series" / f"{gid}.nc")
            self._cache[gid] = ds[self.dinamicas + ["streamflow"]].to_dataframe()
        return self._cache[gid]

    @torch.no_grad()
    def simular(self, x: np.ndarray, gid: str) -> np.ndarray:
        """x: [n ventanas, 365, n variables] crudas → caudal [n] en mm/día (recortado en 0)."""
        xd = (torch.from_numpy(x.astype(np.float32)).to(self.dev) - self.d_c) / self.d_e
        a = torch.tensor(self.atributos.loc[gid, self.estaticas].to_numpy(np.float32), device=self.dev)
        xs = ((a - self.s_m) / self.s_d).repeat(len(x), 1)
        datos = {"x_d": {v: xd[:, :, i:i + 1] for i, v in enumerate(self.dinamicas)}, "x_s": xs}
        y = self.red(datos)["y_hat"][:, -1, 0] * self.y_e + self.y_c
        return torch.clamp(y, min=0).cpu().numpy()




class Onnx:
    """Un modelo ONNX del equipo (entradas crudas: forzantes [lote,365,19] y atributos [lote,47]; salida en mm/día)."""

    def __init__(self, onnx: Path, dispositivo: str = "cpu"):
        meta = json.loads(onnx.with_suffix(".json").read_text(encoding="utf-8"))
        self.dinamicas, self.estaticas = list(meta["forzantes"]), list(meta["atributos"])
        self.no_vistas = [str(c) for c in meta["cuencas_no_vistas"]]
        self.particion = int(meta["particion"])
        prov = ["CUDAExecutionProvider", "CPUExecutionProvider"] if dispositivo != "cpu" else ["CPUExecutionProvider"]
        self.sesion = ort.InferenceSession(str(onnx), providers=[p for p in prov if p in ort.get_available_providers()])
        self.atributos: pd.DataFrame | None = None

    def simular(self, x: np.ndarray, gid: str) -> np.ndarray:
        a = self.atributos.loc[gid, self.estaticas].to_numpy(np.float32)
        y = self.sesion.run(["caudal"], {"forzantes": x.astype(np.float32), "atributos": np.tile(a, (len(x), 1))})[0]
        return np.clip(np.asarray(y, dtype=np.float64).reshape(-1), 0, None)


class Conjunto(Base):
    """Modelos del equipo con ERA5-Land: aforadas → LSTM (3 semillas); no aforadas → ONNX de su partición (3 semillas)."""

    def __init__(self, aforadas: list, onnx: list, data_dir: Path):
        self.aforadas, self.por_particion, self.no_vistas = aforadas, {}, {}
        for o in onnx:
            self.por_particion.setdefault(o.particion, []).append(o)
            for c in o.no_vistas:
                self.no_vistas[c] = o.particion
        self.dinamicas = onnx[0].dinamicas
        self.data_dir = data_dir
        atr = pd.read_csv(data_dir / "attributes" / "atributos_modelo.csv", dtype={"gauge_id": str}, index_col="gauge_id")
        for o in onnx:
            o.atributos = atr
        ok = {p.stem for p in (data_dir / "time_series").glob("*.nc")}
        propias = set(aforadas[0].cuencas) - set(self.no_vistas)
        self.cuencas = sorted((propias | set(self.no_vistas)) & ok)
        self.nombre = "LSTM con ERA5-Land del equipo"
        self.run, self.epoca = "confirmacion_era5l + espacial_era5l", aforadas[0].epoca
        self._cache: dict[str, pd.DataFrame] = {}

    def describir(self, gid: str) -> str:
        if gid in self.no_vistas:
            return f"LSTM con ERA5-Land · cuenca no aforada (3 semillas de la partición {self.no_vistas[gid]}, que no la vieron)"
        return f"LSTM con ERA5-Land · cuenca aforada (3 semillas, época {self.epoca})"

    def forzantes(self, gid: str) -> pd.DataFrame:
        if gid not in self._cache:
            ds = xr.open_dataset(self.data_dir / "time_series" / f"{gid}.nc")
            self._cache[gid] = ds[self.dinamicas + ["streamflow"]].to_dataframe()
        return self._cache[gid]

    def simular(self, x: np.ndarray, gid: str) -> np.ndarray:
        if gid in self.no_vistas:
            return np.mean([o.simular(x, gid) for o in self.por_particion[self.no_vistas[gid]]], axis=0)
        sal = []
        for m in self.aforadas:
            idx = [self.dinamicas.index(v) for v in m.dinamicas]
            sal.append(m.simular(np.ascontiguousarray(x[:, :, idx]), gid))
        return np.mean(sal, axis=0)


def hacer_manejador(m: Base):
    class H(SimpleHTTPRequestHandler):
        """Sirve la app (archivos de esta carpeta) y la API de escenarios en el mismo puerto."""

        def __init__(self, *args, **kw):
            super().__init__(*args, directory=str(AQUI), **kw)

        def end_headers(self):
            self.send_header("Cache-Control", "no-store")     # al recargar siempre se ven los cambios
            super().end_headers()

        def _enviar(self, codigo: int, cuerpo: dict) -> None:
            b = json.dumps(cuerpo, ensure_ascii=False).encode("utf-8")
            self.send_response(codigo)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Access-Control-Allow-Origin", "*")    # la app se abre desde file://
            self.send_header("Content-Length", str(len(b)))
            self.end_headers()
            self.wfile.write(b)

        def do_OPTIONS(self):
            self.send_response(204)
            for k, v in (("Access-Control-Allow-Origin", "*"), ("Access-Control-Allow-Methods", "GET, POST, OPTIONS"),
                         ("Access-Control-Allow-Headers", "Content-Type")):
                self.send_header(k, v)
            self.end_headers()

        def do_GET(self):
            if self.path.rstrip("/") == "/estado":
                self._enviar(200, {"nombre": m.nombre, "corrida": m.run, "epoca": m.epoca, "cuencas": m.cuencas,
                                   "variables": VARIABLES, "limites": LIMITES, "dias_entrada": m.largo,
                                   "no_aforadas": sorted(getattr(m, "no_vistas", {}))})
            else:
                super().do_GET()                                  # index.html, js, css, data...

        def do_POST(self):
            if self.path.rstrip("/") != "/estimar":
                return self._enviar(404, {"error": "ruta desconocida"})
            try:
                p = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))) or b"{}")
                self._enviar(200, m.estimar(str(p["id"]), p["fecha"], int(p.get("dias", 7)), p.get("cambios", {})))
            except (ValueError, KeyError) as e:
                self._enviar(400, {"error": str(e)})
            except Exception as e:                                   # noqa: BLE001
                self._enviar(500, {"error": f"{type(e).__name__}: {e}"})

        def log_message(self, *a):
            pass

    return H


def main() -> None:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--epoca", type=int, default=3, help="época de las corridas confirmacion_era5l_* (aforadas)")
    p.add_argument("--data-dir", type=Path, default=REPO / "data" / "processed_era5land")
    p.add_argument("--puerto", type=int, default=8765)
    p.add_argument("--dispositivo", default="cpu", help="cpu (basta: son modelos pequeños) o cuda")
    p.add_argument("--abrir", action="store_true", help="abre la app en el navegador")
    a = p.parse_args()
    data = a.data_dir.resolve()
    runs = sorted((REPO / "runs").glob("confirmacion_era5l_s4[234]_*"))
    if len(runs) != 3:
        raise SystemExit(f"Faltan las 3 corridas confirmacion_era5l_s42/43/44 en {REPO / 'runs'}")
    nh = [Modelo(r, a.epoca, data, "LSTM con ERA5-Land", a.dispositivo) for r in runs]
    onnx = [Onnx(f, a.dispositivo) for f in sorted((REPO / "despliegue" / "modelos").glob("espacial_era5l_p*_s*.onnx"))]
    m = Conjunto(nh, onnx, data)
    url = f"http://127.0.0.1:{a.puerto}/index.html"
    print(f"Modelo «{m.nombre}» listo ({len(m.cuencas)} cuencas). Abre la app en {url}  (Ctrl+C para apagar)", flush=True)
    if a.abrir:
        import webbrowser
        webbrowser.open(url)
    ThreadingHTTPServer(("127.0.0.1", a.puerto), hacer_manejador(m)).serve_forever()


if __name__ == "__main__":
    main()
