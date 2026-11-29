# Guion de la presentación final: miércoles 2/12, 5:30 pm

**Formato:** 12 minutos de presentación y 5 de preguntas. El archivo es `presentacion-final.pptx`, que también va al padlet.

**Cómo usar este guion:**
- El texto está escrito para decirse en voz alta, a unas 140 palabras por minuto. No hay que leerlo palabra por palabra: sirve para ensayar y para saber qué cabe en cada tiempo.
- Las cifras en **negrita** son las que hay que decir exactas.
- Cada bloque cierra con la frase que le da paso al siguiente.

| Diapositivas | Quién | Tiempo | Acumulado |
|---|---|---|---|
| 1–4: título, problema, propuesta, estado del arte | Santi | 3:25 | 3:25 |
| 5–6: datos, modelo y validación | Diego | 2:30 | 5:55 |
| 7–10: resultados y errores | Andrés | 3:55 | 9:50 |
| 11–12: despliegue y conclusiones | Sebas | 2:15 | 12:05 |

**Si se va el tiempo:** recortar primero la diapositiva 4, dejando solo la tabla y el vacío, y luego la 10, dejando solo las tres cifras. Las diapositivas 8 y 12 no se recortan.

---

## Santi (3:25)

### 1. Título (0:20)
> Buenas tardes. Somos Santiago, Diego, Andrés y Sebastián. Nuestra pregunta es sencilla: **¿cuánta agua lleva un río que nadie mide?** Es decir, si se puede estimar el caudal diario de un río sin estación de medición, usando solo el clima y las características de su cuenca.

### 2. El problema (1:15)
> Colombia depende del agua y sufre sus dos extremos. Cerca del **70 %** de la electricidad viene de centrales hidráulicas. La Niña de 2010–2011 afectó a **5,2 millones** de personas, y el IDEAM da un **75 %** de probabilidad de que el próximo El Niño sea el más fuerte registrado.
>
> Para operar un embalse, entregar una concesión de agua o planear una obra hace falta conocer el caudal del río. Pero el caudal solo se conoce donde hay una estación de aforo, y la mayoría de los ríos del país no la tiene.
>
> Hay modelos de aprendizaje profundo que estiman el caudal en cuencas sin estación, pero se han probado en climas templados, con cientos de cuencas. En el trópico, con pocas cuencas y lluvia estimada por satélite, no sabemos cuánto rinden. Esa es la pregunta del proyecto.

### 3. Propuesta (1:00)
> Proponemos un solo modelo regional, una red LSTM, entrenada con las cuencas aforadas de todo el país. Recibe el clima diario y los atributos de la cuenca, nunca el caudal observado, y se aplica a cuencas que no vio.
>
> Tenemos cuatro objetivos: preparar los datos, predecir en cuencas con estación, predecir en cuencas sin estación y desplegar el modelo en un visor.
>
> Medimos con el **NSE**: 1 es perfecto y 0 equivale a predecir siempre el promedio, que en una cuenca sin estación tampoco se conoce. Las metas salen de Kratzert 2019, que logró 0,74 con estación y 0,69 sin ella en 531 cuencas de Estados Unidos. Como tenemos menos de la mitad de cuencas y lluvia satelital, pusimos **0,70 con estación y 0,50 sin estación**.

### 4. Estado del arte (0:50)
> La LSTM regional es la referencia en la literatura: en Estados Unidos, India y los Grandes Lagos llega a un NSE de 0,69 a 0,75 sin estación. Liu y colegas, en 2025, compararon once Transformers con la LSTM, y en caudal diario la LSTM ganó.
>
> Lo que falta es evidencia en el trópico, y una validación que no haga trampa: muchos trabajos no evitan que se filtre el caudal de las cuencas conectadas. Diego les cuenta cómo lo resolvimos.

---

## Diego (2:30)

### 5. Datos y modelo (1:15)
> Partimos de CAMELS-COL: **346 cuencas** del IDEAM entre 1981 y 2022, con lluvia de CHIRPS, temperatura y evaporación. Un control de calidad descartó 98: cuencas que sacaban más agua de la que les llovía, series planas o con un régimen que no correspondía a su lluvia. Quedaron **248**.
>
> Agregamos 15 variables diarias del reanálisis ERA5-Land, como la humedad del suelo y la escorrentía. Las elegimos primero con LightGBM, que es rápido, y las confirmamos con la LSTM: el NSE de validación subió de 0,45 a 0,49, con mejora en 145 de 195 cuencas.
>
> Algo importante: quitamos las 11 firmas hidrológicas de los atributos, porque se calculan con el caudal, y en un río sin estación no existen. El modelo nunca ve caudal observado como entrada.

### 6. Validación (1:15)
> Hicimos dos evaluaciones. En la primera, el modelo se prueba en las mismas cuencas, pero en años que no vio: 2016 a 2022, mirados una sola vez.
>
> La segunda es la difícil, la cuenca sin estación. Aquí hay una trampa: **229 de las 248 cuencas están anidadas**, es decir, una está dentro de otra. Si retenemos una cuenca y entrenamos con la de aguas abajo, el modelo ya conoce su caudal. Por eso retenemos sistemas de ríos completos: 5 particiones de 19 cuencas, **95 cuencas** no vistas en total.
>
> Y no basta con el NSE: comparamos contra lo que se hace hoy, que es copiar el caudal de la estación vecina, interpolar el de las cinco más cercanas o usar el de cuencas parecidas. Andrés les muestra los resultados.

---

## Andrés (3:55)

### 7. Con estación (0:50)
> En las cuencas con estación, la LSTM con ERA5-Land llegó a un NSE mediano de **0,43**, lejos de la meta de 0,70. El Orinoco y el Amazonas sí la alcanzan; Magdalena-Cauca, que tiene más de la mitad de las cuencas, se queda en 0,38.
>
> Probamos varios cambios de entrenamiento y ninguno movió ese techo. La explicación más probable está en los datos: en muchas cuencas del Magdalena la relación entre lluvia y caudal cambió con los años, por embalses y uso del suelo, y el modelo no lo sabe.

### 8. Sin estación, el resultado central (1:15)
> Este es el resultado central. En las 95 cuencas que el modelo nunca vio, el NSE mediano fue **0,30**. No alcanza la meta de 0,50.
>
> Pero miren las barras grises: lo que se hace hoy, copiar el caudal de la estación vecina o interpolarlo, da valores negativos. La LSTM le gana al vecino y a la climatología en **82 de 95 cuencas**, y a la interpolación en 76, aunque esas referencias sí usan caudal medido.
>
> Con LightGBM empata, igual que encontró Gauch en 2021: con pocas cuencas, los árboles rinden como la LSTM.
>
> Y el Transformer, con las mismas entradas, quedó en **0,20**: peor que la LSTM en 68 de 95 cuencas, como en Liu 2025. Su atención se concentra en los últimos dos a cinco días, y eso es justamente lo que la LSTM ya resume en su memoria.

### 9. Por región (1:00)
> El desempeño depende mucho de la región. En la Orinoquia, llanuras con un régimen de lluvias marcado, llega a **0,72**, por encima de la meta. En el Pacífico se queda en 0,16.
>
> Las 21 cuencas donde el modelo falla están en zonas de montaña: el Sinú, el suroccidente andino y la Sierra Nevada. Son cuencas pequeñas, y ahí la lluvia satelital tiene más error. Además, los errores de cuencas vecinas se parecen: lo que falla parece ser la lluvia de entrada, más que el modelo.

### 10. Errores (0:50)
> El modelo acierta el volumen: el beta es **1,02**. Pero suaviza las crecientes y subestima los caudales altos en un 27 %. Solo detecta el **15 %** de las crecientes en el día correcto; con un margen de dos semanas, acierta la temporada.
>
> Conclusión práctica: sirve para conocer el régimen de un río, es decir, su estacionalidad y sus meses secos. **No sirve para alertas de creciente.** Sebastián les muestra cómo llevamos esto a un usuario.

---

## Sebas (2:15)

### 11. Despliegue (1:15)
> Desplegamos el modelo en el visor Caudal-COL. [Demo o captura: escoger una cuenca en el mapa, ver la serie estimada contra la observada, el nivel de confianza y el aviso de uso.]
>
> Por dentro, son **15 modelos** exportados a ONNX: uno por partición y semilla. Así cada cuenca se muestra con el modelo que no la vio, que es la condición real de un río sin estación. Verificamos que dan lo mismo que en PyTorch. Junto a cada serie el visor muestra la confianza de su región, para que nadie lo use donde el modelo falla.

### 12. Conclusiones (1:00)
> En resumen, un objetivo por uno:
> - **Datos:** 248 cuencas listas y sin fuga del caudal. Cumplido.
> - **Con estación:** 0,43 frente a 0,70. No cumplido.
> - **Sin estación:** 0,30 frente a 0,50, pero mejor que todas las referencias. Cumplido a medias.
> - **Despliegue:** el visor funciona con confianza por región. Cumplido.
>
> El mensaje es este: **en Colombia, para un río sin estación, una LSTM regional estima mejor el caudal que copiar el de la estación vecina.** Sirve para conocer el régimen, no para alertas.
>
> Como trabajo futuro: preentrenar con cuencas tropicales de otros países, probar otras lluvias e incluir los embalses. Muchas gracias; quedamos atentos a sus preguntas.

---

## Preguntas probables (5 min)

Las responde quien presentó el tema. Las respuestas deben durar 30 segundos o menos.

**1. ¿Por qué no llegaron a 0,50 sin estación?** (Andrés)
> Hay tres razones, que no pudimos separar. Primera, hay pocas cuencas: 229 de entrenamiento frente a 531 en Estados Unidos, y regiones con una o dos decenas. Segunda, la lluvia satelital falla en montaña y en cuencas pequeñas: el NSE va de 0,06 en las de menos de 300 km² a 0,50 en las de más de 3000. Tercera, la calidad del caudal observado: 98 cuencas no pasaron el control.

**2. Si LightGBM empata, ¿para qué la LSTM?** (Andrés)
> En nuestros datos empatan, como predice Gauch 2021 cuando hay pocas cuencas. La LSTM tiene memoria propia; a LightGBM hay que darle a mano las medias móviles de la lluvia. Con más cuencas, por ejemplo con Caravan, la literatura muestra que la LSTM se distancia. Además, promediar las dos fue lo mejor en la etapa 1.

**3. ¿Por qué el Transformer salió peor?** (Andrés)
> Para el caudal diario basta un estado que resuma la lluvia reciente y la humedad acumulada, y eso es lo que la LSTM hace por construcción. El Transformer tiene que aprenderlo, y con 229 cuencas no le alcanza. Su atención lo confirma: mira sobre todo los últimos días. Es una sola semilla, pero perdió en 68 de 95 cuencas.

**4. ¿Cómo sabemos que no hubo fuga de información?** (Diego)
> Hay tres controles. No hay caudal ni firmas hidrológicas en la entrada. Se retienen sistemas de ríos completos, porque 229 cuencas están anidadas. Y la normalización y los índices climáticos se calcularon solo con el periodo y las cuencas de entrenamiento. La prueba se miró una sola vez.

**5. ¿Se puede usar para alertas de inundación?** (Andrés o Sebas)
> No. Detecta el 15 % de las crecientes en el día correcto. Acierta el volumen y la temporada, así que sirve para planear: concesiones, estudios de prefactibilidad, meses secos. Por eso el visor tiene un aviso de uso.

**6. ¿Qué tan independientes son las 95 cuencas de prueba?** (Diego o Andrés)
> No del todo: los errores de cuencas cercanas del mismo sistema se correlacionan en 0,38. Por eso los valores p son optimistas, pero las diferencias contra las referencias son muy grandes, de más de 80 de 95 cuencas.

**7. ¿Y Magdalena-Cauca, que es donde vive la gente?** (Diego)
> Es la limitación principal. Su sistema principal siempre queda en el entrenamiento, porque retenerlo dejaría al modelo sin la mitad de los datos. Por eso solo 6 cuencas pequeñas de esa región se evaluaron sin estación. Su desempeño sin estación no se conoce.

**8. ¿Qué harían con más tiempo?** (Sebas)
> Preentrenar con miles de cuencas de Caravan, probar la lluvia de MSWEP, usar como entrada el caudal de una cuenca donante muy parecida, como hace Wi 2025, y representar los embalses.
