# Caudal-COL · visor 3D

Visor web estático de las 248 cuencas de CAMELS-COL: mapa 3D con relieve y ríos animados, caudal medio diario, métricas (NSE, KGE, recall de crecientes), calendario de días y comparación de los 2 mejores modelos de cuencas aforadas y de no aforadas.

## Ver la app

Es HTML, JavaScript y datos en archivos `.js`; no necesita compilar nada.

- **Vercel:** importa este repositorio, deja *Framework Preset* en **Other** y pon **Root Directory** = `app_caudal_col_3d`. No hay comando de build.
- **Local:** `python -m http.server 8000` dentro de esta carpeta y abre `http://127.0.0.1:8000/index.html`.
- **Con el panel de escenarios (API local):** `iniciar_app.bat` (Windows) o `python servidor_escenarios.py --abrir`. El panel solo funciona con el servidor local; en Vercel aparece apagado.

## Estado

- **Aforadas:** el hidrograma y las tarjetas usan el modelo final (LSTM + LightGBM con ERA5-Land), serie de `runs/prueba_final_1911/series_final.parquet` (prueba 2016–2022, días con caudal medido). `exportar_final.py` la regenera.
- **No aforadas:** serie de los 15 ONNX espaciales (3 semillas de la partición que no vio la cuenca). `exportar_no_vistas.py` la regenera con `data/processed_era5land`.
- **Tabla de comparación:** métricas medianas del equipo; MAE, r y β calculadas con `exportar_final.py` y `calcular_metricas_lstm.py`.
- **Panel de escenarios:** necesita `servidor_escenarios.py` (modelos reales con ERA5-Land). En Vercel aparece apagado.

## Datos y atribución

Series y atributos derivados de **CAMELS-COL**, la base de cuencas de Colombia. Cítese la publicación original y respétese su licencia. `data/` contiene datos derivados y procesados por el equipo; los ríos y cuencas vienen de CAMELS-COL. El proyecto es del curso Análisis con Deep Learning, Universidad de los Andes.

## Archivos

- `index.html`, `css/`, `js/`: la app.
- `data/`: cuencas, series diarias, ríos, top de modelos y tipo de cuenca.
- `preparar_datos.py`, `preparar_rios.py`: regeneran `data/` desde las series limpias.
- `exportar_predicciones.py`, `exportar_no_vistas.py`, `servidor_escenarios.py`: usan los modelos del equipo (necesitan ERA5-Land).
