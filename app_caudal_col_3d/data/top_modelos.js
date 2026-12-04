/* Los 2 mejores modelos por NSE del equipo en cada tipo de cuenca (4 en total).
   Valores copiados del repositorio Proyecto-final-ADL (medianas entre cuencas); no se calculan en la app.
   Aforadas (prueba 2016–2022, 183 cuencas): README.md y docs/bitacora-modelado.md (tabla de la sección 22:
     NSE, KGE y conteos de cuencas). RMSE y FHV: runs/prueba_final_1911/resumen.csv. MAE, r y β: calculados aquí (medianas por cuenca): del modelo final con exportar_final.py sobre series_final.parquet y del LSTM con
     ERA5-Land con calcular_metricas_lstm.py (3 semillas, época 3), que reproduce NSE 0,432, KGE 0,539 y RMSE 1,647 del equipo.
   No aforadas (1981–2022, 95 cuencas): docs/flujo-espacial-era5l-resumen.csv (todas las columnas).
   Campos: nse, kge, rmse y mae (mm/día), r (correlación), beta (volumen simulado / observado), fhv (% de error en el 2 % de
   caudales más altos), neg (cuencas con NSE < 0), ok5 (cuencas con NSE ≥ 0,5), ok7 (NSE ≥ 0,7). null = el repositorio no lo trae. */
window.TOP_MODELOS = {
    general: { nombre: "LSTM con ERA5-Land", nota: "ensamble de 3 semillas · está entre los 2 mejores en aforadas y en no aforadas" },
    aforadas: {
        titulo: "Cuencas aforadas",
        sub: "El modelo ya conoce la cuenca: se entrenó con ella y se prueba en años que no vio.",
        protocolo: "Prueba 2016–2022 · 183 cuencas",
        n: 183,
        meta: 0.70,
        modelos: [
            { nombre: "LSTM + LightGBM, ambos con ERA5-Land", nota: "modelo final", nse: 0.437, kge: 0.536, rmse: 1.636, mae: 1.019, r: 0.716, beta: 0.927, fhv: -29.52, neg: 17, ok5: 72, ok7: 22 },
            { nombre: "LSTM con ERA5-Land", nota: "ensamble de 3 semillas", nse: 0.432, kge: 0.539, rmse: 1.647, mae: 1.035, r: 0.717, beta: 0.929, fhv: -28.48, neg: 14, ok5: 72, ok7: 23 },
        ],
        referencia: { nombre: "Climatología diaria de la cuenca", nse: 0.18, kge: 0.21, rmse: null, mae: null, r: null, beta: null, fhv: null, neg: null, ok5: null, ok7: null },
    },
    noaforadas: {
        titulo: "Cuencas no aforadas",
        sub: "El modelo nunca vio la cuenca: se retiró del entrenamiento y se prueba como si no tuviera estación.",
        protocolo: "1981–2022 · 95 cuencas retenidas en 5 particiones",
        n: 95,
        meta: 0.50,
        modelos: [
            { nombre: "LSTM con ERA5-Land", nota: "ensamble de 3 semillas", nse: 0.300, kge: 0.453, rmse: 2.276, mae: 1.516, r: 0.692, beta: 1.021, fhv: -27.323, neg: 21, ok5: 26, ok7: 12 },
            { nombre: "Promedio LSTM + LightGBM", nota: "con ERA5-Land", nse: 0.287, kge: 0.446, rmse: 2.234, mae: 1.456, r: 0.690, beta: 1.025, fhv: -28.901, neg: 20, ok5: 27, ok7: 12 },
        ],
        referencia: { nombre: "IDW de 5 estaciones vecinas", nse: -0.114, kge: 0.288, rmse: 2.763, mae: 1.842, r: 0.582, beta: 0.856, fhv: -13.801, neg: 54, ok5: 14, ok7: 9 },
    },
    fuente: "Proyecto-final-ADL · README.md, docs/bitacora-modelado.md (sección 22) y docs/flujo-espacial-era5l-resumen.csv",
};
