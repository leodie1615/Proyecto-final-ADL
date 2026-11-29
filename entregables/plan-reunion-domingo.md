# Reunión del domingo 29/11, 10 am: cierre de la entrega

**Fechas:** presentación el miércoles 2/12 a las 5:30 pm (12 min + 5 de preguntas; el `.pptx` va al padlet). Artículo el viernes 4/12 (máximo 10 páginas, 12 con referencias).

## Qué hay listo

- **Artículo** (`articulo-latex/articulo-final/`):
  - todas las secciones redactadas: 9 páginas con referencias;
  - cada sección tiene una nota azul con quién la revisa y qué falta;
  - para subirlo a Overleaf: `articulo-final-overleaf.zip`. Si alguien ya editó en Overleaf, no lo sobrescriban: copien sección por sección.
- **Presentación** (`presentacion/presentacion-final.pptx`):
  - 12 diapositivas;
  - en las notas del orador dice quién presenta cada una y cuánto tiempo.
- **Código y resultados:** en `main` del repositorio, con la bitácora §24.
- **Transformer (B3), listo el 28/11 en la noche:** NSE mediano 0,203, peor que la LSTM en 68 de 95 cuencas; coincide con Liu 2025. Ya está en la tabla 3, la discusión, una figura de atención (Fig. 6) y la diapositiva 8.
- **Atributos de estacionalidad de la lluvia (B4):** corren el 28 y 29/11 en la madrugada. Es exploratorio, porque se juzga con las mismas 95 cuencas; no cambia el modelo final. Si sirve, se menciona en una frase de la discusión.

## Qué se decide en la reunión

1. **Quién presenta qué.** Propuesta, unos 12 minutos en total:

| Diapositivas | Quién | Tiempo |
|---|---|---|
| 1–2: problema | Santi | 2:00 |
| 3–4: propuesta y estado del arte (solución) | Santi | 1:45 |
| 5–6: datos, modelo y validación (solución) | Diego | 2:15 |
| 7–9: resultados y análisis | Andrés | 2:00 |
| 10–11: demo del visor y conclusiones | Sebas | 4:00 |

**Acordado en la reunión del 29/11:** tiempos según la rúbrica (problema 2, solución 4, resultados 2, demo 4). Las diapositivas 12 y 13 son de respaldo para preguntas. Guion en `presentacion/pitch.md`.

2. **Visor (Sebas):**
   - qué datos lee;
   - si los 15 modelos ONNX (20 MB) van al repositorio;
   - dónde se publica;
   - una captura para la diapositiva 11 y para la Fig. 4 del artículo.
3. ~~Nombre exacto de la maestría~~: Maestría en Ingeniería de la Información (MINE), ya está en la nota de autores.
4. **Revisión del artículo**, cada uno su parte:

| Sección | Revisa | Qué mirar |
|---|---|---|
| Resumen, Introducción, Estado del arte | Santi y Diego | Que cada afirmación coincida con su paper; el número de estaciones del IDEAM (opcional) |
| Propuesta, Conclusiones | Sebas | Que cada objetivo tenga su meta y su conclusión |
| Metodología: datos y preprocesamiento | Diego | La descripción de las banderas del control de calidad (`cleaning_report.csv`) |
| Metodología: herramientas y despliegue | Sebas | La descripción del visor y la captura |
| Resultados y Discusión | Andrés | Los números, contra la bitácora §22 y §24 |
| Declaración de IA | Todos | Que diga lo que cada uno usó |

5. **Ensayo cronometrado** de la presentación.

## Después de la reunión

| Cuándo | Qué |
|---|---|
| Lunes | Cada uno termina su revisión en Overleaf |
| Martes | Se aplica lo del ensayo y se sube el `.pptx` al padlet |
| Miércoles 5:30 pm | Presentación |
| Jueves | Última lectura del artículo, con las notas apagadas (`\notasfalse`) |
| Viernes | Entrega del artículo |
