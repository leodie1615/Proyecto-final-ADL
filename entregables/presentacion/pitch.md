# Guion de la presentación final: miércoles 2/12, 5:30 pm

**Formato:** 12 minutos de presentación y 5 de preguntas. Sigue la numeración del PowerPoint colaborativo (`en-power-point.pptx`, 22 diapositivas). Las diapositivas **4, 9, 10, 12, 13, 15 y 17 están ocultas**: no salen en la presentación, y su contenido clave se dice sobre otra diapositiva. Sirven de respaldo si preguntan. La 21 y la 22 son de respaldo.

**Andrés: tu parte está en "▶ ANDRÉS · RESULTADOS", más abajo.**

**Cómo usar este guion:**
- Está escrito para decirse en voz alta, a unas 140 palabras por minuto. No hay que leerlo palabra por palabra: la rúbrica penaliza leer las diapositivas.
- Las cifras en **negrita** son las que hay que decir exactas.
- Las diapositivas marcadas **"pasar rápido"** se muestran pero no se explican: el detalle queda en las notas del orador, para las preguntas.
- Cada bloque cierra con la frase que le da paso al siguiente.

| Criterio de la rúbrica (peso) | Diapositivas | Quién | Tiempo | Acumulado |
|---|---|---|---|---|
| Problema (20 %) | 1–2 | Santi | 1:45 | 1:45 |
| Solución (25 %) | 3 (4 oculta) | Santi | 1:00 | 2:45 |
| | 5–8 y 11 (9 y 10 ocultas) | Diego | 3:45 | 6:30 |
| Resultados y análisis (25 %) | 14, 16 y 18 (13, 15 y 17 ocultas) | Andrés | 1:30 | 8:00 |
| Demostración (20 %) | 19 | Sebas | 3:20 | 11:20 |
| | 20 (conclusiones) | Sebas | 0:40 | 12:00 |
| Presentación y tiempo (10 %) | todas | todos | 12:00 | |

Diego tiene 3:45, más de lo que piden sus diapositivas, porque suele extenderse. **De la 13 a la 18 el máximo es 1:30.**

Las diapositivas 21 (crecientes) y 22 (atención del Transformer) son **de respaldo**, para las preguntas. No se presentan: Sebas termina en la 20 y no avanza.

**Si se va el tiempo, en este orden:**
1. La 3 (estado del arte) se dice en una frase; la 6 y la 7 se pasan sin parar.
2. Andrés dice la 14 en una frase: "Con estación, la LSTM llega a 0,43, pero no alcanza la meta de 0,70."
3. Sebas hace la demo con dos casos: Orinoco (funciona) y Pacífico (falla y el visor lo advierte).
4. Las conclusiones (20) se dicen solo con la frase final.

**Para que Diego no se pase:** su frase de cierre es "…95 cuencas con estación no vistas. Andrés les cuenta los resultados." Santi le marca el tiempo con una seña a los 3:00 y otra a los 3:30 de su parte.

---

## Problema (Santi, 1:45)

### 1. Título (0:15)
> Buenas tardes. Somos Santiago, Diego, Andrés y Sebastián. Nuestra pregunta es: **¿cuánta agua lleva un río que nadie ve?**

### 2. El problema (1:30)
> Colombia depende del agua y sufre sus dos extremos. Cerca del **70 %** de la electricidad viene de centrales hidráulicas. La Niña de 2010–2011 afectó a **3,2 millones** de personas y causó daños por 11,2 billones de pesos. Hoy el IDEAM da un **75 %** de probabilidad de que el El Niño que viene sea el más intenso desde 1950.
>
> Para operar un embalse o entregar una concesión de agua hace falta saber cuánta agua lleva el río, día a día. Pero el caudal solo se conoce donde hay una estación, y la mayoría de las cuencas del país no la tiene. Nuestra pregunta: **¿se puede predecir el caudal diario de una cuenca colombiana sin estación, solo con forzantes meteorológicos y atributos de la cuenca?**

---

## Solución (Santi y Diego, 4:45)

### 3. Estado del arte y propuesta (Santi, 1:00)
La diapositiva 4 (propuesta) está oculta: la propuesta y las metas se dicen aquí.

> La LSTM regional es el estándar: en Estados Unidos, India y los Grandes Lagos llega a un NSE de 0,69 a 0,75 sin estación, y en caudal diario les gana a los Transformers. Lo que falta es evidencia en el trópico, con pocas cuencas y precipitación satelital, y una validación que no haga trampa.
>
> Proponemos un solo modelo regional, una LSTM, entrenada con las cuencas con estación de todo el país, que nunca recibe el caudal observado. Lo evaluamos en cuencas con estación no vistas: cuencas medidas que sacamos del entrenamiento para simular que no tienen estación. Medimos con el **NSE**: 1 es perfecto y 0 es predecir siempre el caudal medio. Las metas, por Kratzert 2019 y con menos cuencas: **0,70 con estación y 0,50 sin estación**. Diego les cuenta los datos.

### 5. Entradas (Diego, 0:25)
> Cada día el modelo recibe **66 valores** por cuenca: 4 forzantes de CAMELS-COL, 15 de ERA5-Land, como la humedad del suelo, y 47 atributos fijos de la cuenca. **El caudal observado nunca entra: es lo que se predice.**

### 6–7. Cómo se unen las fuentes (Diego, 0:20, pasar rápido)
> Todo se une por cuenca y fecha. ERA5-Land viene en una grilla, así que cada cuenca promedia sus celdas, pesadas por la parte de la cuenca que cubre cada una. Aquí está el ejemplo con una cuenca del Pacífico.

### 8. Preprocesamiento (Diego, 0:30)
> El preprocesamiento tiene cuatro pasos. El control de calidad descarta **98 cuencas** en las que la lluvia y el caudal no pueden corresponderse; quedan **248**. Se recalcula la evapotranspiración, que venía 2,7 veces alta. Los huecos de forzantes de hasta 7 días se interpolan; el caudal nunca se rellena. Y el caudal pasa a mm/día, para comparar cuencas de áreas distintas.

### 11. Validación (Diego, 1:00)
Las diapositivas 9 (resumen del flujo) y 10 (particiones) están ocultas: las particiones se explican sobre la 11.

> Evaluamos en dos etapas. En la etapa 1 escondemos años: el modelo entrena con 1981–2010 y se prueba en **2016–2022**.
>
> En la etapa 2 escondemos cuencas. Aquí hay una trampa: **229 de las 248 cuencas están anidadas**. Si retenemos una cuenca y entrenamos con la de aguas abajo, el modelo ya conoce su caudal. Por eso retenemos sistemas de ríos completos: 5 particiones de 19, **95 cuencas con estación no vistas**. Y comparamos contra lo que se hace hoy: copiar el caudal de la estación vecina. Andrés les cuenta los resultados.

La 12 (técnicas de entrenamiento) se oculta: nadie la presenta. Si preguntan por el entrenamiento, ver la pregunta 4. Ojo si se vuelve a mostrar: dice "hasta 14 épocas", "early stopping" y "lote 64 o 256", y los modelos finales usan 3 épocas fijas, sin parada temprana y lote de 256.

---

## ▶ ANDRÉS · RESULTADOS · 1:30

**Entras cuando Diego dice:** "…Andrés les cuenta los resultados."

**Clics:** 14 → 16 → 18. La 15 y la 17 están ocultas: un solo clic pasa de la 14 a la 16 y de la 16 a la 18.

**Cifras clave:** 0,43 (con estación, meta de 0,70) y 0,30 (sin estación, meta de 0,50).

**Cómo leerlo:** cada frase va seguida de su porqué (la línea que empieza con ↳). Las dos se dicen en voz alta. Con los porqués dura unos 3:10, más que los 1:30 del reparto.

---

### ① DIAPOSITIVA 14 · Con estación

Esta es la prueba con estación: los años 2016 a 2022, que el modelo no vio.
↳ Porque esos años se apartaron antes de entrenar y solo se usaron al final, para medir el modelo elegido.

La LSTM con ERA5-Land llega a un NSE mediano de **0,43**, pero no alcanza la meta de 0,70.
↳ Probablemente porque en varias cuencas la relación entre precipitación y caudal cambió entre el entrenamiento y la prueba.

El Orinoco y el Amazonas sí alcanzan la meta de 0,70.
↳ Porque tienen un ciclo anual de precipitación marcado y poca intervención humana, como embalses o captaciones.

Magdalena-Cauca y el Caribe se quedan en 0,38.
↳ Posiblemente por embalses, captaciones y cambios en el uso del suelo, que no están en las entradas del modelo.

*[clic →]*

---

### ② DIAPOSITIVA 16 · Sin estación, el resultado central

Ahora, la pregunta del proyecto: 95 cuencas con estación que el modelo no vio.
↳ Se usan cuencas con estación porque así se puede medir el error contra el caudal observado.

La LSTM llega a un NSE mediano de **0,30**, pero no alcanza la meta de 0,50.
↳ Hay tres explicaciones posibles: solo 229 cuencas para entrenar, error en la precipitación satelital y la calidad del caudal observado.

Copiar el vecino, IDW y la climatología de donantes dan un NSE negativo: peor que predecir siempre el caudal promedio.
↳ Porque el caudal de otra cuenca responde a la precipitación de esa otra cuenca, no a la de esta.

La LSTM le gana al vecino en 82 de 95 cuencas, aunque el vecino usa caudal observado.
↳ Porque la LSTM usa los forzantes y los atributos de la propia cuenca, no el caudal de otra.

LightGBM empata con la LSTM.
↳ Porque con pocas cuencas, la LSTM pierde su ventaja sobre los árboles, como encontraron Gauch y colegas en 2021.

Quitar la estación le cuesta a la LSTM 0,14 de NSE.
↳ Porque sin caudal observado de esa cuenca, el modelo no aprende cómo responde esa cuenca a la precipitación.

*[clic →]*

---

### ③ DIAPOSITIVA 18 · Dónde falla

El desempeño de la LSTM depende de la región: 0,72 en el Orinoco y 0,16 en el Pacífico.
↳ Porque el Orinoco son llanuras con un ciclo anual marcado, y el Pacífico es montaña muy lluviosa.

Las cruces del mapa son cuencas con NSE negativo, en montaña y en cuencas pequeñas.
↳ Probablemente porque en montaña la precipitación satelital tiene más error, y en una cuenca pequeña no se compensa.

La LSTM acierta el volumen total, pero detecta solo el 15 % de las crecientes de 2 años.
↳ Porque suaviza los picos: con un margen de dos días acierta pocas crecientes; con quince días acierta la temporada.

Por eso **no sirve para alertas tempranas.**
↳ Porque una alerta temprana necesita anticipar el día de la creciente, no solo la temporada.

**Le pasas a Sebas:** "Sebastián se los muestra."

---

### Si vas tarde
- **Lo primero que se recorta son los porqués (↳):** sin ellos, tu parte dura 1:30.
- **Al llegar a la 18 ya pasó 1:10:** di solo la primera y la última frase de la 18.
- **Diego se pasó mucho:** la 14 en una frase: "Con estación, la LSTM llega a 0,43, pero no alcanza la meta de 0,70."

---

### NO SE LEE · Respaldo para preguntas (Andrés)

**Diapositiva 14**
| En la diapositiva | Por qué |
|---|---|
| Climatología 0,18 | Repetir el caudal promedio de cada día del año ya supera a predecir siempre el caudal promedio |
| ERA5-Land +0,024, p = 10⁻⁷ | Aporta forzantes como la humedad del suelo; la mejora en la prueba es la misma que en validación, así que no fue sobreajuste |
| Orinoco 0,71 y Amazonas 0,70 | Ciclo anual de precipitación marcado y poca intervención humana |
| Magdalena-Cauca y Caribe 0,38 | Posiblemente embalses, captaciones y cambios en el uso del suelo, que no están en las entradas; Magdalena-Cauca tiene 108 de las 183 cuencas |

**Diapositiva 16**
| En la diapositiva | Por qué |
|---|---|
| 0,30 frente a 0,50 | Tres explicaciones posibles, que no se pueden separar: 229 cuencas de entrenamiento, error de la precipitación satelital y calidad del caudal observado |
| Vecino, IDW y climatología negativos | El caudal de otra cuenca responde a la precipitación de esa otra cuenca, no a la de esta |
| Empate con LightGBM (51 de 95, p = 0,65) | La LSTM gana en 51 de 95 cuencas, una diferencia no significativa; con pocas cuencas la LSTM pierde su ventaja (Gauch et al., 2021) |
| Transformer 0,20 | Debe aprender a resumir los días anteriores; la LSTM lo hace por construcción con su memoria |
| −0,14 | En las mismas 62 cuencas, el modelo que las vio da 0,48 y el que no, 0,24; es la mediana de lo que pierde cada cuenca |

**Diapositiva 18**
| En la diapositiva | Por qué |
|---|---|
| Orinoco 0,72 | Llanuras con un ciclo anual de precipitación marcado |
| Pacífico 0,16 | Montaña muy lluviosa, donde la precipitación satelital probablemente tiene más error |
| Montaña y cuencas pequeñas | En una cuenca pequeña caen pocas celdas del satélite, y su error no se compensa al promediar |
| β = 1,02 y 15 % de las crecientes | β = 1,02: el volumen total queda 2 % por encima. 15 %: crecientes de periodo de retorno de 2 años detectadas con ±2 días; con ±15 días acierta la temporada |

---

## Demostración (Sebas, 4:00)

### 19. Demo del visor (3:20)
**Antes de empezar:** el visor abierto en https://caudal-col.vercel.app/#mapa, en la pestaña del mapa, y el video de respaldo listo por si falla la red.

> Este es Caudal-COL, el visor. Imaginen que son un funcionario de una corporación autónoma y les piden una concesión en una cuenca sin estación.

**Caso 1: Orinoco, Guaviare (32107010), ~60 s**
> Escojo la cuenca en el mapa. El visor la predice con el modelo que **no la vio**: es una cuenca con estación no vista, la misma situación de una cuenca sin estación. Aquí está la serie predicha y la observada: sigue las temporadas húmedas y los caudales bajos. Aquí el NSE es **0,77**, y copiar la estación vecina habría dado 0,25. La confianza de la región es alta.

**Caso 2: Caribe, Norte de Santander (16027100), ~60 s**
> Este es el caso típico, con NSE de 0,30. El modelo acierta la temporada húmeda y la seca, pero suaviza los picos. Para planear una concesión, con los meses secos, sirve; para una alerta temprana, no.

**Caso 3: Pacífico, Cauca (52027010), ~60 s**
> Y aquí el modelo falla: el NSE es negativo. El visor lo advierte con la confianza baja de la región y el aviso de uso. Un usuario no especialista sabe así cuándo no confiar en la predicción.

[Si queda tiempo: el panel de escenarios. Bajar la precipitación de los últimos días en el caso 1 y mostrar cómo cambia el caudal predicho. Aclarar que mide la sensibilidad del modelo, no es un pronóstico.]

**Cómo funciona por dentro, ~20 s**
> Por dentro son **15 modelos** exportados a ONNX, uno por partición y semilla, verificados contra PyTorch. No necesita la librería de entrenamiento: corre en cualquier servidor.

### 20. Conclusiones (0:40)
> En resumen: los datos quedaron listos y sin fuga. Con estación, 0,43 frente a 0,70: no se cumplió. Sin estación, 0,30 frente a 0,50, pero mejor que lo que se hace hoy. Y el visor funciona, con su confianza.
>
> El mensaje: **en Colombia, para una cuenca sin estación, una LSTM regional predice el caudal mejor que copiar el de la estación vecina.** Sirve para el régimen, no para alertas tempranas. Muchas gracias.

---

## Preguntas probables (5 min)

Las responde quien presentó el tema. Las respuestas deben durar 30 segundos o menos.

**1. ¿Por qué no llegaron a 0,50 sin estación?** (Andrés)
> Hay tres razones. Primera, hay pocas cuencas: 229 de entrenamiento frente a 531 en Estados Unidos. Segunda, la precipitación satelital falla en montaña y en cuencas pequeñas: el NSE va de 0,06 en las de menos de 300 km² a 0,50 en las de más de 3000. Tercera, la calidad del caudal: 98 cuencas no pasaron el control.

**2. Si LightGBM empata, ¿para qué la LSTM?** (Andrés)
> Con pocas cuencas empatan, como predice Gauch 2021. La LSTM tiene memoria propia; a LightGBM hay que darle a mano los promedios de la precipitación anterior. Con más cuencas la literatura muestra que la LSTM se distancia.

**3. ¿Por qué el Transformer salió peor?** (Andrés; diapositiva 22 de respaldo)
> Para el caudal diario basta resumir la precipitación reciente y la humedad acumulada, que la LSTM hace por construcción. Su atención lo confirma: mira sobre todo los últimos 2 a 5 días. Es una sola semilla, pero perdió en 68 de 95 cuencas.

**4. ¿Cuántas épocas y con qué parada?** (Andrés)
> Tres épocas fijas, sin parada temprana y con la tasa de aprendizaje constante. Más épocas no mejoraban la validación, y así la etapa 2 no necesita un periodo de validación propio.

**5. ¿Cómo saben que no hubo fuga de información?** (Diego)
> Hay tres controles: no hay caudal ni firmas hidrológicas en la entrada; se retienen sistemas de ríos completos; y la estandarización se calculó solo con las cuencas y años de entrenamiento.

**6. ¿Sirve para alertas tempranas?** (Sebas; diapositiva 21 de respaldo)
> No. Detecta el 15 % de las crecientes en el día correcto; acierta la temporada, no el día. Sirve para planear: concesiones, prefactibilidad, meses secos. Por eso el visor tiene un aviso de uso.

**7. ¿Y Magdalena-Cauca?** (Diego)
> Es la limitación principal: su sistema principal siempre queda en el entrenamiento, así que en la etapa 2 solo se evaluaron 6 cuencas de esa región.

**8. ¿Cómo usaron la IA generativa?** (cualquiera)
> Para la documentación, el preprocesamiento y el modelado. Todo resultado se verificó al final contra los archivos que genera el código, y cada cita contra el artículo original.

**9. ¿Qué harían con más tiempo?** (Sebas)
> Preentrenar con miles de cuencas de Caravan, usar otra fuente de precipitación, como MSWEP, usar el caudal de una donante muy parecida y representar los embalses.
