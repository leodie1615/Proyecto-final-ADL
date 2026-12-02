# Guion de la presentación final: miércoles 2/12, 5:30 pm

**Formato:** 12 minutos de presentación y 5 de preguntas. Sigue la numeración del PowerPoint colaborativo (`en-power-point.pptx`, 22 diapositivas). Las diapositivas **4, 9, 10, 12, 13, 15 y 17 están ocultas**. No salen en la presentación. Su contenido clave se dice sobre otra diapositiva. La 4 se dice en la 3. La 9 y la 10 se dicen en la 11. La 13, la 15 y la 17 se dicen en la 14 y la 16. La 12 queda para la pregunta 4. Sirven de respaldo si preguntan. La 21 y la 22 son de respaldo.

**Andrés, tu parte está en "▶ ANDRÉS · RESULTADOS", más abajo.**

**Cómo usar este guion:**
- Está escrito para decirse en voz alta, a unas 140 palabras por minuto. No hay que leerlo palabra por palabra. La rúbrica penaliza leer las diapositivas.
- Las cifras en **negrita** son las que hay que decir exactas.
- Las diapositivas marcadas **"pasar rápido"** se muestran pero no se explican. El detalle queda en las notas del orador, para las preguntas.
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

Las diapositivas 21 y 22 son **de respaldo**, para las preguntas. No se presentan. Sebas termina en la 20 y no avanza.

**Si se va el tiempo, en este orden:**
1. La 3 (estado del arte) se dice en una frase. La 6 y la 7 se pasan sin parar.
2. Andrés dice la 14 en una frase (ver "Si vas tarde", en su parte).
3. Sebas hace la demo con dos casos. Son el Orinoco, donde funciona, y el Pacífico, donde falla y el visor advierte que la predicción no es confiable.
4. Las conclusiones (20) se dicen solo con la frase final.

**Para que Diego no se pase:** su frase de cierre es "…Andrés les cuenta los resultados." Santi le marca el tiempo con una seña a los 3:00 y otra a los 3:30 de su parte.

---

## Problema (Santi, 1:45)

### 1. Título (0:15)
> Buenas tardes. Somos Santiago, Diego, Andrés y Sebastián. Nuestra pregunta es **¿cuánta agua lleva un río que nadie ve?**

### 2. El problema (1:30)
> Colombia depende del agua y sufre sus dos extremos, las inundaciones y las sequías. Cerca del **70 %** de la electricidad viene de centrales hidráulicas. La Niña de 2010–2011, la fase del clima del Pacífico que trae más lluvias a Colombia, afectó a **3,2 millones** de personas y causó daños por 11,2 billones de pesos. Hoy el IDEAM, el Instituto de Hidrología, Meteorología y Estudios Ambientales, da un **75 %** de probabilidad de que el próximo El Niño, la fase que trae sequía, sea el más intenso desde 1950.
>
> Para operar un embalse o entregar una concesión de agua, es decir, un permiso para usar el agua de un río, hace falta conocer el caudal. El caudal es cuánta agua pasa por un punto del río cada día. Pero el caudal solo se conoce donde hay una estación, un punto que lo mide. Y la mayoría de las cuencas del país, los territorios que drenan hacia un punto del río, no tiene estación. Nuestra pregunta es **¿se puede predecir el caudal diario de una cuenca colombiana sin estación, solo con forzantes meteorológicos y atributos de la cuenca?** Los forzantes son los datos diarios del clima, como la precipitación y la temperatura. Los atributos son las características fijas de la cuenca, como el área y la pendiente.

---

## Solución (Santi y Diego, 4:45)

### 3. Estado del arte y propuesta (Santi, 1:00)
La diapositiva 4 (propuesta) está oculta. La propuesta y las metas se dicen aquí.

> El estándar es la LSTM regional. La LSTM, memoria de corto y largo plazo, es una red neuronal que lee los días anteriores en orden y guarda memoria de ellos. Regional quiere decir un solo modelo entrenado con muchas cuencas a la vez. Se mide con el NSE, la eficiencia de Nash-Sutcliffe. Vale 1 si la predicción es perfecta. Vale 0 si equivale a predecir siempre el caudal promedio. En Estados Unidos, India y los Grandes Lagos, la LSTM regional llega a un NSE de 0,69 a 0,75 sin estación. En caudal diario también les gana a los Transformers, redes neuronales basadas en atención, un mecanismo que decide cuánto pesa cada día anterior. Lo que falta es evidencia en el trópico, con pocas cuencas y precipitación satelital, estimada desde satélites. Y una validación sin fuga de información, es decir, sin que el modelo vea en el entrenamiento datos de lo que se evalúa.
>
> Proponemos un solo modelo regional, una LSTM, entrenada con las cuencas con estación de todo el país, que nunca recibe el caudal observado. Lo evaluamos en cuencas con estación no vistas. Son cuencas medidas que sacamos del entrenamiento para simular que no tienen estación. Medimos con el **NSE**. Fijamos las metas con Kratzert y colegas, de 2019. En 531 cuencas de Estados Unidos, ellos llegaron a 0,74 con estación y a 0,69 sin estación. Nuestra meta con estación es **0,70**, cerca de su valor. La meta sin estación la bajamos a **0,50**. Tenemos 248 cuencas, y el desempeño de la LSTM cae cuando hay menos cuencas para entrenar. Además usamos precipitación satelital, con la que los modelos rinden menos en montañas tropicales. Diego les cuenta los datos.

### 5. Entradas (Diego, 0:25)
> Cada día el modelo recibe **66 valores** por cuenca. Son 4 forzantes de CAMELS-COL, 15 forzantes de ERA5-Land, como la humedad del suelo, y 47 atributos. CAMELS-COL es la base de datos pública de 346 cuencas colombianas con caudal, forzantes y atributos. ERA5-Land es un reanálisis europeo. Reconstruye el clima pasado combinando observaciones con un modelo físico. **El caudal observado nunca entra al modelo. Es lo que se predice.**

### 6–7. Cómo se unen las fuentes (Diego, 0:20, pasar rápido)
> Todo se une por cuenca y fecha. La llave es el gauge_id, el código de la estación, más el día. ERA5-Land viene por hora, así que se suma al día local de Colombia. Además viene en una grilla, una cuadrícula de celdas de 0,1 grados, unos 11 km, así que cada cuenca promedia sus celdas, pesadas por la parte de la cuenca que cubre cada una. La diapositiva 7 muestra el ejemplo con la cuenca 52017080, del Pacífico, de 246 km².

### 8. Preprocesamiento (Diego, 0:30)
> El preprocesamiento tiene cuatro pasos. El control de calidad, que busca errores en los datos, descarta **98 cuencas** en las que la precipitación y el caudal no pueden corresponderse. Quedan **248**. Se recalcula la evapotranspiración, el agua que vuelve a la atmósfera desde el suelo y las plantas, que venía 2,7 veces alta. Se calcula de nuevo con la ecuación de Hargreaves, que la estima con la temperatura. Los huecos de forzantes de hasta 7 días se interpolan, es decir, se completan con una línea recta entre los días vecinos. El caudal nunca se rellena. Al rellenar esos huecos, las ventanas útiles pasan de 67,6 % a 83,4 %. Una ventana es un ejemplo de entrenamiento. Tiene 365 días de forzantes y se usa para predecir el caudal del último día. Y el caudal pasa a mm/día, dividiéndolo por el área de la cuenca, para comparar cuencas de áreas distintas.

### 11. Validación (Diego, 1:00)
Las diapositivas 9 (resumen del flujo) y 10 (particiones) están ocultas. Las particiones se explican sobre la 11.

> Evaluamos en dos etapas. En la etapa 1 escondemos años, no cuencas. El modelo entrena con las 248 cuencas en 1981–2010. Elige su configuración con 2011–2015. Y se prueba en **2016–2022**. La prueba usa 183 cuencas, las que tienen caudal observado en esos años. Es decir, son cuencas con estación que el modelo ya vio, en años que no vio.
>
> En la etapa 2 escondemos cuencas completas, en todos sus años, de 1981 a 2022. Aquí hay un riesgo de fuga. **229 de las 248 cuencas están anidadas**, es decir, tienen otra cuenca aguas arriba o aguas abajo. Si retenemos una cuenca y entrenamos con la de aguas abajo, el modelo ya conoce su caudal. Por eso retenemos sistemas de ríos completos. Un sistema de ríos son todas las cuencas conectadas entre sí, aguas arriba o aguas abajo. Los dos sistemas más grandes, Magdalena-Cauca y Orinoco, quedan siempre en el entrenamiento. Los demás se reparten en 5 particiones, grupos de 19 cuencas que se retienen por turnos mientras el modelo entrena con las otras 229. En total son **95 cuencas con estación no vistas**. Tienen estación, pero el modelo nunca recibió su caudal. Es la misma situación de una cuenca sin estación, donde el modelo tampoco tiene caudal observado. Y comparamos contra lo que se hace hoy, que es copiar el caudal de la estación vecina. Andrés les cuenta los resultados.

La 12 (técnicas de entrenamiento) se oculta. Nadie la presenta. Si preguntan por el entrenamiento, ver la pregunta 4. Ojo si se vuelve a mostrar. Dice "hasta 14 épocas", "early stopping" (parada temprana) y "lote 64 o 256". El lote es el número de ventanas que se usan en cada ajuste. Los modelos finales usan 3 épocas fijas, sin parada temprana y con lote de 256. La pregunta 4 define época y parada temprana.

---

## ▶ ANDRÉS · RESULTADOS · 1:30

**Entras cuando Diego dice:** "…Andrés les cuenta los resultados."

**Clics:** 14 → 16 → 18. La 15 y la 17 están ocultas. Un solo clic pasa de la 14 a la 16 y de la 16 a la 18.

**Cifras clave:** 0,43 (con estación, años no vistos, meta de 0,70) y 0,30 (sin estación, simulada con cuencas no vistas, meta de 0,50).

**Cómo leerlo:** cada frase va seguida de su porqué (la línea que empieza con ↳). Las dos se dicen en voz alta. Con los porqués y las definiciones dura unos 3:51. Sin los porqués, dura unos 2:05. El reparto te da 1:30.

---

### ① DIAPOSITIVA 14 · Con estación

Primero, con estación, en los años 2016 a 2022.

La LSTM con ERA5-Land llega a un NSE mediano de **0,43**, pero no alcanza la meta de 0,70. Mediano quiere decir que la mitad de las cuencas queda por encima.
↳ Probablemente porque en varias cuencas la relación entre precipitación y caudal cambió entre el entrenamiento y la prueba.

El Orinoco y el Amazonas sí alcanzan la meta de 0,70.
↳ Porque tienen un ciclo anual de precipitación marcado y poca intervención humana.

Magdalena-Cauca y el Caribe se quedan en 0,38.
↳ Posiblemente por embalses, captaciones y cambios en el uso del suelo, que no están en las entradas del modelo.

*[clic →]*

---

### ② DIAPOSITIVA 16 · Sin estación, el resultado central

Ahora, sin estación, en las 95 cuencas no vistas.

La LSTM con ERA5-Land llega a un NSE mediano de **0,30**, pero no alcanza la meta de 0,50.
↳ Hay tres explicaciones posibles. Primera, solo hay 229 cuencas para entrenar. Segunda, la precipitación satelital tiene error. Tercera, el caudal observado tiene problemas de calidad. 98 cuencas no pasaron el control de calidad.

La LSTM sin ERA5-Land llega a 0,28.
↳ Porque ERA5-Land aporta 15 forzantes más, como la humedad del suelo, y con ellos el NSE sube 0,02.

LightGBM, un modelo de árboles de decisión sin memoria, llega a 0,26. Se entrenó solo con los datos de CAMELS-COL. Empata con la LSTM con ERA5-Land, que le gana en 51 de 95 cuencas, una diferencia no significativa.
↳ Porque con pocas cuencas para entrenar, la LSTM pierde su ventaja sobre los árboles de decisión.

El Transformer llega a 0,20. Con la misma semilla, la LSTM con ERA5-Land le gana en 68 de 95 cuencas.
↳ Porque el Transformer debe aprender a resumir los días anteriores. La LSTM lo hace por construcción, con su memoria.

El vecino más cercano copia el caudal de la estación más cercana. IDW promedia el caudal de las 5 estaciones más cercanas, con más peso a las más cercanas. La climatología de donantes repite el caudal promedio de cada día del año de 5 cuencas parecidas. Los tres dan un NSE negativo. Un NSE negativo es peor que predecir siempre el caudal promedio.
↳ Porque el caudal de otra cuenca responde a la precipitación de esa otra cuenca, no a la de esta.

*[clic →]*

---

### ③ DIAPOSITIVA 18 · Dónde falla

En las cuencas no vistas, el desempeño de la LSTM depende de la región. Llega a 0,72 en el Orinoco y a 0,16 en el Pacífico.
↳ El Orinoco tiene un ciclo anual de precipitación marcado y poca intervención humana. Por eso también alcanzó la meta en la etapa 1. El Pacífico es montaña muy lluviosa.

Las cruces del mapa son cuencas con NSE negativo, en montaña y en cuencas pequeñas.
↳ En montaña, la precipitación satelital probablemente tiene más error, como en el Pacífico. En una cuenca pequeña caen pocas celdas del satélite, y su error no se compensa al promediar.

La LSTM acierta el volumen total de agua, pero detecta solo el 15 % de las crecientes de 2 años. Una creciente de 2 años es un caudal que se supera, en promedio, una vez cada 2 años.
↳ Porque la LSTM suaviza los picos, es decir, predice crecientes más bajas que las observadas. Con un margen de dos días acierta pocas crecientes. Con un margen de quince días acierta la temporada de crecientes.

**Le pasas a Sebas:** "Sebastián se los muestra."

---

### Si vas tarde
- **Lo primero que se recorta son los porqués (↳):** sin ellos, tu parte dura unos 2:05.
- **Al llegar a la 18 ya pasó 1:10:** di solo dos frases de la 18. "En las cuencas no vistas, el desempeño de la LSTM depende de la región." Y "La LSTM acierta el volumen total de agua, pero detecta solo el 15 % de las crecientes de 2 años."
- **Diego se pasó mucho:** di la 14 en una frase. "Con estación, en años no vistos, la LSTM llega a 0,43, pero no alcanza la meta de 0,70."

---

### NO SE LEE · Respaldo para preguntas (Andrés)

**Diapositiva 14**
| Dato | Por qué |
|---|---|
| Climatología 0,18 | Repetir el caudal promedio de cada día del año ya supera a predecir siempre el caudal promedio |
| ERA5-Land +0,024, p = 10⁻⁷ | p es la probabilidad de ver una mejora de ese tamaño si ERA5-Land no ayudara. Aporta forzantes como la humedad del suelo. La mejora en la prueba es la misma que en validación (2011–2015, los años usados para elegir el modelo), así que no fue sobreajuste, es decir, aprender detalles del entrenamiento que no se repiten |
| Orinoco 0,71 y Amazonas 0,70 | Ciclo anual de precipitación marcado y poca intervención humana |
| Magdalena-Cauca y Caribe 0,38 | Posiblemente embalses, captaciones y cambios en el uso del suelo, que no están en las entradas. Magdalena-Cauca tiene 108 de las 183 cuencas |

**Diapositiva 16**
| Dato | Por qué |
|---|---|
| 0,30 frente a 0,50 | Hay tres explicaciones posibles, que no se pueden separar. Son las 229 cuencas de entrenamiento, el error de la precipitación satelital y la calidad del caudal observado |
| Vecino, IDW y climatología negativos | El caudal de otra cuenca responde a la precipitación de esa otra cuenca, no a la de esta |
| Si preguntan: empate con LightGBM (51 de 95, p = 0,65) | La LSTM gana en 51 de 95 cuencas. Es una diferencia no significativa. Con pocas cuencas, la LSTM pierde su ventaja (Gauch et al., 2021) |
| Transformer 0,20 | Debe aprender a resumir los días anteriores. La LSTM lo hace por construcción, con su memoria |
| Si preguntan: −0,14 por no ver la cuenca | Es una diferencia de NSE. En las mismas 62 cuencas, el modelo que las vio da 0,48 y el que no, 0,24. El −0,14 es la mediana de lo que pierde cada cuenca |

**Diapositiva 18**
| Dato | Por qué |
|---|---|
| Orinoco 0,72 | Llanuras con un ciclo anual de precipitación marcado |
| Pacífico 0,16 | Montaña muy lluviosa, donde la precipitación satelital probablemente tiene más error |
| Montaña y cuencas pequeñas | En una cuenca pequeña caen pocas celdas del satélite, y su error no se compensa al promediar |
| β = 1,02 y 15 % de las crecientes | β es el volumen predicho dividido por el observado. Con 1,02, el volumen total queda 2 % por encima. El 15 % son crecientes de periodo de retorno de 2 años detectadas con ±2 días. Con ±15 días acierta la temporada de crecientes |

---

## Demostración (Sebas, 4:00)

### 19. Demo del visor (3:20)
**Antes de empezar:** el visor abierto en https://caudal-col.vercel.app/#mapa, en la pestaña del mapa, y el video de respaldo listo por si falla la red.

> Este es Caudal-COL, el visor web del modelo. Imaginen que son un funcionario de una corporación autónoma regional, la autoridad ambiental de su región, y les piden una concesión en una cuenca sin estación.

**Caso 1: Orinoco, Guaviare (32107010), ~60 s**
> Escojo en el mapa la cuenca 32107010, en el Guaviare. El visor la predice con el modelo que **no la vio**. Es una cuenca con estación no vista, la misma situación de una cuenca sin estación. Aquí está la serie predicha y la observada. La predicción sigue las temporadas húmedas y los caudales bajos. Aquí el NSE es **0,77**, y copiar la estación vecina habría dado 0,25. La confianza de la región es alta.

**Caso 2: Caribe, Norte de Santander (16027100), ~60 s**
> Este es un caso típico. Su NSE, 0,30, es igual a la mediana de las 95 cuencas. El modelo acierta la temporada húmeda y la seca, pero suaviza los picos. Para planear una concesión, con los meses secos, sirve. Para una alerta temprana, no. Una alerta temprana avisa de una creciente antes de que llegue, y para eso hay que acertar el día.

**Caso 3: Pacífico, Cauca (52027010), ~60 s**
> Y aquí el modelo falla. El NSE es negativo. El visor advierte que la predicción no es confiable, con la confianza baja de la región y el aviso de uso. Con ese aviso, un usuario no especialista sabe cuándo no confiar en la predicción.

[Si queda tiempo, mostrar el panel de escenarios. Bajar la precipitación de los últimos días en la cuenca del Orinoco (32107010) y mostrar cómo cambia el caudal predicho. Aclarar que mide la sensibilidad del modelo, no es un pronóstico.]

**Cómo funciona por dentro, ~20 s**
> Por dentro son **15 modelos**, uno por partición y semilla. La semilla es el número que fija el azar del entrenamiento. Están exportados a ONNX, un formato abierto para guardar redes neuronales, y verificados contra PyTorch, la librería con que se entrenaron. El visor no necesita PyTorch. Corre en cualquier servidor.

### 20. Conclusiones (0:40)
> En resumen, los datos quedaron listos y sin fuga. Con estación, en años no vistos, la LSTM llegó a 0,43 frente a la meta de 0,70. No se cumplió. Sin estación, simulada con cuencas no vistas, llegó a 0,30 frente a 0,50. Tampoco se cumplió, pero es mejor que copiar el caudal de la estación vecina. Y el visor funciona, y muestra la confianza de cada región.
>
> El mensaje final es este. **En Colombia, para una cuenca sin estación, una LSTM regional predice el caudal mejor que copiar el de la estación vecina.** Sirve para conocer el régimen, es decir, cómo se comporta el caudal a lo largo del año. No sirve para alertas tempranas. Muchas gracias.

---

## Preguntas probables (5 min)

Las responde quien presentó el tema. Las respuestas deben durar 30 segundos o menos.

**1. ¿Por qué no llegaron a 0,50 sin estación?** (Andrés)
> Hay tres razones. Primera, hay pocas cuencas. Son 229 de entrenamiento, frente a 531 en Estados Unidos. Segunda, probablemente la precipitación satelital tiene más error en montaña y en cuencas pequeñas. El NSE va de 0,06 en las de menos de 300 km² a 0,50 en las de más de 3000. Tercera, la calidad del caudal observado. 98 cuencas no pasaron el control de calidad.

**2. Si LightGBM empata, ¿para qué la LSTM?** (Andrés)
> Con pocas cuencas empatan, como encontraron Gauch y colegas en 2021. La LSTM tiene memoria propia. A LightGBM hay que darle a mano los promedios de la precipitación anterior. Gauch y colegas muestran que, con más cuencas, la LSTM se distancia.

**3. ¿Por qué el Transformer salió peor?** (Andrés, con la diapositiva 22 de respaldo)
> Para el caudal diario basta resumir la precipitación reciente y la humedad acumulada, que la LSTM hace por construcción. La atención del Transformer confirma que basta con resumir los días recientes. Da más peso a los últimos 2 a 5 días. El Transformer se entrenó con una sola semilla, pero perdió contra la LSTM en 68 de 95 cuencas.

**4. ¿Cuántas épocas y con qué parada?** (Andrés)
> Tres épocas fijas. Una época es una pasada completa por los datos de entrenamiento. Sin parada temprana, que es detener el entrenamiento cuando la validación deja de mejorar. Y con la tasa de aprendizaje, el tamaño de cada ajuste, constante. Más épocas no mejoraban la validación. Con un número fijo de épocas, la etapa 2 no necesita un periodo de validación propio para decidir cuándo parar.

**5. ¿Cómo saben que no hubo fuga de información?** (Diego)
> Hay tres controles. No hay caudal ni firmas hidrológicas en la entrada. Las firmas son índices calculados del caudal observado, como el caudal promedio. Se retienen sistemas de ríos completos. Y la estandarización, restar la media y dividir por la desviación estándar, se calculó solo con las cuencas y años de entrenamiento.

**6. ¿Sirve para alertas tempranas?** (Sebas, con la diapositiva 21 de respaldo)
> No. Detecta el 15 % de las crecientes de 2 años con un margen de dos días. Acierta la temporada, no el día. Sirve para planear. Por ejemplo, concesiones, estudios de prefactibilidad de proyectos y meses secos. Por eso el visor tiene un aviso de uso.

**7. ¿Y Magdalena-Cauca?** (Diego)
> Es la principal limitación de la etapa 2. El sistema de ríos más grande de Magdalena-Cauca tiene 130 cuencas. Retenerlo quitaría más de la mitad del entrenamiento. Por eso siempre queda en el entrenamiento, y en la etapa 2 solo se evaluaron 6 cuencas de esa región.

**8. ¿Cómo usaron la IA generativa?** (cualquiera)
> Usamos IA generativa, inteligencia artificial que produce texto y código, para la documentación, el preprocesamiento y el modelado. Todo resultado se verificó al final contra los archivos que genera el código, y cada cita contra el artículo original.

**9. ¿Qué harían con más tiempo?** (Sebas)
> Preentrenar, es decir, entrenar primero con miles de cuencas de Caravan, una colección mundial de cuencas, y luego con las colombianas. Usar otra fuente de precipitación, como MSWEP, que combina estaciones, satélites y reanálisis. Usar el caudal de una cuenca donante muy parecida. Y representar los embalses.
