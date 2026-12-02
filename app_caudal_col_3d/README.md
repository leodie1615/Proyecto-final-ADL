# Caudal-COL · visor 3D

Visor web estático de las 248 cuencas de CAMELS-COL: mapa 3D con relieve y ríos animados, caudal medio diario, métricas (NSE, KGE, recall de crecientes), calendario de días y comparación de los 2 mejores modelos de cuencas aforadas y de no aforadas.

## Ver la app

Es HTML, JavaScript y datos en archivos `.js`; no necesita compilar nada.

- **Vercel:** importa este repositorio, deja *Framework Preset* en **Other** y pon **Root Directory** = `app_caudal_col_3d`. No hay comando de build.
- **Local:** `python -m http.server 8000` dentro de esta carpeta y abre `http://127.0.0.1:8000/index.html`.
- **Con el panel de escenarios (API local):** `iniciar_app.bat` (Windows) o `python servidor_escenarios.py --abrir`. El panel solo funciona con el servidor local; en Vercel aparece apagado.

## Estado

- Los 4 modelos del selector muestran **métricas medianas del equipo** (README y bitácora del repositorio). Todavía no hay serie diaria por cuenca con esos modelos: el hidrograma usa la línea base o un modelo provisional de prueba.
- El panel de escenarios necesita la base con ERA5-Land (`data/processed_era5land`) y los modelos finales de las cuencas aforadas; mientras tanto usa un modelo de prueba.

## Datos y atribución

Series y atributos derivados de **CAMELS-COL**, la base de cuencas de Colombia. Cítese la publicación original y respétese su licencia. `data/` contiene datos derivados y procesados por el equipo; los ríos y cuencas vienen de CAMELS-COL. El proyecto es del curso Análisis con Deep Learning, Universidad de los Andes.

## Archivos

- `index.html`, `css/`, `js/`: la app.
- `data/`: cuencas, series diarias, ríos, top de modelos y tipo de cuenca.
- `preparar_datos.py`, `preparar_rios.py`: regeneran `data/` desde las series limpias.
- `exportar_predicciones.py`, `exportar_no_vistas.py`, `servidor_escenarios.py`: usan los modelos del equipo (necesitan ERA5-Land).
