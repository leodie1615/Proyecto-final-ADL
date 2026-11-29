# Guion de la presentación final: miércoles 2/12, 5:30 pm

**Formato:** 12 minutos de presentación y 5 de preguntas. El archivo es `presentacion-final.pptx`, que también va al padlet. Los tiempos son los acordados en la reunión del 29/11, alineados con la rúbrica.

**Cómo usar este guion:**
- El texto está escrito para decirse en voz alta, a unas 140 palabras por minuto. No hay que leerlo palabra por palabra: la rúbrica penaliza leer las diapositivas. Sirve para ensayar y para saber qué cabe en cada tiempo.
- Las cifras en **negrita** son las que hay que decir exactas.
- Cada bloque cierra con la frase que le da paso al siguiente.

| Criterio de la rúbrica (peso) | Diapositivas | Quién | Tiempo | Acumulado |
|---|---|---|---|---|
| Problema (20 %) | 1–2 | Santi | 2:00 | 2:00 |
| Solución (25 %) | 3–4 | Santi | 1:45 | 3:45 |
| | 5–6 | Diego | 2:15 | 6:00 |
| Resultados y análisis (25 %) | 7–9 | Andrés | 2:00 | 8:00 |
| Demostración (20 %) | 10 | Sebas | 3:20 | 11:20 |
| | 11 (conclusiones) | Sebas | 0:40 | 12:00 |
| Presentación y tiempo (10 %) | todas | todos | 12:00 | |

Las diapositivas 12 y 13 son **de respaldo**, para las preguntas: crecientes y atención del Transformer. No se presentan.

**Si se va el tiempo:** acortar la 4 (estado del arte) a una frase. La demo no se recorta: vale el 20 %.

---

## Problema (Santi, 2:00)

### 1. Título (0:15)
> Buenas tardes. Somos Santiago, Diego, Andrés y Sebastián. Nuestra pregunta es: **¿cuánta agua lleva un río que nadie mide?**

### 2. El problema (1:45)
> Colombia depende del agua y sufre sus dos extremos. Cerca del **70 %** de la electricidad viene de centrales hidráulicas. La Niña de 2010–2011 afectó a **3,2 millones** de personas y causó daños por 11,2 billones de pesos. Hoy el IDEAM da un **75 %** de probabilidad de que el El Niño que viene sea el más intenso desde 1950.
>
> Para operar un embalse, entregar una concesión de agua o planear un acueducto hace falta saber cuánta agua lleva el río, día a día. Pero el caudal solo se conoce donde hay una estación, y la mayoría de las cuencas del país no la tiene.
>
> Hay modelos de aprendizaje profundo que predicen el caudal en cuencas sin estación, pero se han evaluado en climas templados, con cientos de cuencas. En el trópico, con pocas cuencas y precipitación satelital, no sabemos qué desempeño tienen. Ese es nuestro problema: **predecir el caudal diario de una cuenca colombiana sin estación, solo con forzantes meteorológicos y atributos de la cuenca.**

---

## Solución (Santi y Diego, 4:00)

### 3. Propuesta (Santi, 1:00)
> Proponemos un solo modelo regional, una LSTM, entrenada con las cuencas con estación de todo el país. Recibe forzantes meteorológicos diarios, como la precipitación y la temperatura, y atributos estáticos de la cuenca, nunca el caudal observado. Lo evaluamos en cuencas con estación no vistas: cuencas medidas que sacamos del entrenamiento para simular que no tienen estación.
>
> Medimos con el **NSE**: 1 es perfecto, y 0 equivale a predecir siempre el caudal medio, que en una cuenca sin estación tampoco se conoce. Las metas salen de Kratzert 2019, que logró 0,74 con estación y 0,69 sin ella en Estados Unidos. Como tenemos menos de la mitad de cuencas y precipitación satelital, pusimos **0,70 con estación y 0,50 sin estación**.

### 4. Estado del arte (Santi, 0:45)
> La LSTM regional es el estándar: en Estados Unidos, India y los Grandes Lagos llega a un NSE de 0,69 a 0,75 sin estación, y en caudal diario les gana a los Transformers. Lo que falta es evidencia en el trópico y una validación que no haga trampa. Diego les cuenta cómo lo hicimos.

### 5. Datos y modelo (Diego, 1:15)
> Partimos de CAMELS-COL: **346 cuencas** del IDEAM entre 1981 y 2022. Un control de calidad descartó 98: cuencas cuyo caudal superaba su precipitación, series planas o con un ciclo anual que no correspondía a su precipitación. Quedaron **248**.
>
> Agregamos 15 forzantes diarios de ERA5-Land, como la humedad del suelo. Las elegimos con LightGBM, que es rápido, y las confirmamos con la LSTM: mejoró 145 de 195 cuencas.
>
> Y quitamos las 11 firmas hidrológicas, porque se calculan con el caudal y en una cuenca sin estación no existen. **El modelo nunca ve caudal observado.**

### 6. Validación (Diego, 1:00)
> Evaluamos en dos etapas. Primero, en las mismas cuencas pero en años que no vio, 2016 a 2022.
>
> Después, la difícil: la cuenca sin estación. Aquí hay una trampa: **229 de las 248 cuencas están anidadas**, una dentro de otra. Si retenemos una cuenca y entrenamos con la de aguas abajo, hay fuga: el modelo ya conoce su caudal. Por eso retenemos sistemas de ríos completos: **95 cuencas con estación no vistas**. Y comparamos contra lo que se hace hoy: copiar el caudal de la estación vecina. Andrés, los resultados.

---

## Resultados y análisis (Andrés, 2:00)

### 7. Con estación (0:30)
> Con estación, la LSTM llegó a **0,43**, lejos de 0,70. El Orinoco y el Amazonas sí alcanzan la meta; Magdalena-Cauca se queda en 0,38, probablemente por embalses y cambios en el uso del suelo que el modelo no conoce.

### 8. Sin estación, el resultado central (1:00)
> En las 95 cuencas con estación no vistas, el NSE fue **0,30**: no llega a la meta de 0,50. Pero lo que se hace hoy, copiar o interpolar el caudal de la estación vecina, da valores negativos. La LSTM le gana al vecino en **82 de 95 cuencas**, aunque el vecino usa caudal medido.
>
> Empata con LightGBM, como predice la literatura cuando hay pocas cuencas, y le gana al Transformer, que quedó en 0,20.

### 9. Dónde falla (0:30)
> Depende de la región: **0,72** en el Orinoco, 0,16 en el Pacífico. Falla en montaña y en cuencas pequeñas, donde la precipitación satelital tiene más error. Acierta el volumen, pero solo detecta el 15 % de las crecientes: **sirve para conocer el régimen hidrológico de la cuenca, no para alertas tempranas.** Sebastián se los muestra.

---

## Demostración (Sebas, 4:00)

### 10. Demo del visor (3:20)
**Antes de empezar:** el visor abierto en la pestaña del mapa y el video de respaldo listo por si falla la red.

> Este es Caudal-COL, el visor. Imaginen que son un funcionario de una corporación autónoma y les piden una concesión en una cuenca sin estación.

**Caso 1: Orinoco, Guaviare (32107010), ~60 s**
> Escojo la cuenca en el mapa. El visor la predice con el modelo que **no la vio**: es una cuenca con estación no vista, la misma situación de una cuenca sin estación. Aquí está la serie predicha y la observada: sigue las temporadas húmedas y los caudales bajos. Aquí el NSE es **0,77**, y copiar la estación vecina habría dado 0,25. La confianza de la región es alta.

**Caso 2: Caribe, Norte de Santander (16027100), ~60 s**
> Este es el caso típico, con NSE de 0,30. El modelo acierta la temporada húmeda y la seca, pero suaviza los picos. Para planear una concesión, con los meses secos, sirve; para una alerta temprana, no.

**Caso 3: Pacífico, Cauca (52027010), ~60 s**
> Y aquí el modelo falla: el NSE es negativo. El visor lo advierte con la confianza baja de la región y el aviso de uso. Un usuario no especialista sabe así cuándo no confiar en la predicción.

[Si el visor tiene el escenario de precipitación: mostrar un año tipo El Niño en el caso 1.]

**Cómo funciona por dentro, ~20 s**
> Por dentro son **15 modelos** exportados a ONNX, uno por partición y semilla, verificados contra PyTorch. No necesita la librería de entrenamiento: corre en cualquier servidor.

### 11. Conclusiones (0:40)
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

**3. ¿Por qué el Transformer salió peor?** (Andrés; diapositiva 13 de respaldo)
> Para el caudal diario basta resumir la precipitación reciente y la humedad acumulada, que la LSTM hace por construcción. Su atención lo confirma: mira sobre todo los últimos 2 a 5 días. Es una sola semilla, pero perdió en 68 de 95 cuencas.

**4. ¿Cómo saben que no hubo fuga de información?** (Diego)
> Hay tres controles: no hay caudal ni firmas hidrológicas en la entrada; se retienen sistemas de ríos completos; y la estandarización se calculó solo con las cuencas y años de entrenamiento.

**5. ¿Sirve para alertas tempranas?** (Sebas; diapositiva 12 de respaldo)
> No. Detecta el 15 % de las crecientes en el día correcto; acierta la temporada, no el día. Sirve para planear: concesiones, prefactibilidad, meses secos. Por eso el visor tiene un aviso de uso.

**6. ¿Y Magdalena-Cauca?** (Diego)
> Es la limitación principal: su sistema principal siempre queda en el entrenamiento, así que solo se evaluaron 6 cuencas pequeñas de esa región sin estación.

**7. ¿Cómo usaron la IA generativa?** (cualquiera)
> Para la documentación, el preprocesamiento y el modelado. Todo resultado se verificó al final contra los archivos que genera el código, y cada cita contra el artículo original.

**8. ¿Qué harían con más tiempo?** (Sebas)
> Preentrenar con miles de cuencas de Caravan, usar otra fuente de precipitación, como MSWEP, usar el caudal de una donante muy parecida y representar los embalses.
