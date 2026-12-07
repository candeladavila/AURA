# HU12-T01: evaluación exploratoria de embeddings locales

**Primer ensayo:** 5 de diciembre de 2026. Ningún candidato alcanzó su condición exploratoria de calibración. Los apartados posteriores amplían las mediciones; el [ADR-006](../adr/006-enrutador-multinivel.md) elige un modelo para el diseño sin considerar validados los umbrales de decisión automática.

## Protocolo

Se compararon las versiones ONNX cuantizadas de [paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2/tree/main/onnx) y [multilingual-e5-small](https://huggingface.co/Xenova/multilingual-e5-small/tree/main/onnx). Ambas se ejecutaron localmente con ONNX Runtime en CPU; solo se descargaron pesos y tokenizadores. El corpus usa exclusivamente consultas inventadas, sin credenciales ni datos de usuario.

El [corpus versionado](hu12-consultas-sinteticas.json) contiene 16 referencias KNN, 16 casos de calibración y 20 de evaluación, con cuatro categorías y casos que requieren abstenerse. Se usa el vecino más cercano por similitud coseno, truncamiento a 128 tokens y media de vectores con máscara. Para E5 se añade `query: ` tanto a referencias como a consultas, según la [ficha del modelo original](https://huggingface.co/intfloat/multilingual-e5-small). Se buscaron umbrales de similitud en calibración: al menos cuatro decisiones y 90 % de aciertos entre las decisiones tomadas. Es un criterio exploratorio, no una garantía de calidad ni un requisito acordado con el equipo.

Los datos se redactaron para este experimento: son pequeños, tienen una sola etiqueta manual y no representan tráfico real. Las particiones son distintas pero no son un conjunto externo independiente. Los cuatro ejemplos con etiqueta `abstencion` no tienen una única categoría; clasificarlos se cuenta como error en la calibración. No se debe inferir rendimiento en producción a partir de estas cifras.

## Resultados

Medidos en macOS 27.2.1, Apple M5, arm64, Python 3.13.15, ONNX Runtime 1.32.0 y CPU. La carga incluye sesión ONNX y tokenizador; el primer cálculo y las latencias calientes incluyen tokenización e inferencia. Se calculó la mediana y el percentil 95 sobre solo 20 consultas, después de un calentamiento y de vectorizar las referencias. No se midió memoria ni consumo energético.

| Candidato | Modelo + tokenizador | Carga | Primera consulta | Mediana caliente | P95 caliente | Aciertos del vecino más próximo en 16 consultas etiquetadas de evaluación | Umbral que satisface la calibración |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: | :--- |
| MiniLM multilingüe | 135.391.039 bytes | 269,61 ms | 2,41 ms | 1,29 ms | 1,52 ms | 11/16 | Ninguno |
| E5 multilingüe pequeño | 135.390.915 bytes | 336,39 ms | 1,60 ms | 1,55 ms | 2,08 ms | 13/16 | Ninguno |

El tamaño suma los dos archivos utilizados, no el runtime, la extensión completa ni dependencias. Los aciertos del vecino más próximo se dan sin umbral y excluyen las consultas que requerían abstención: no representan una política segura de decisión. Al no encontrar umbral en calibración, la política ensayada se abstendría en 20/20 casos de evaluación para ambos modelos. Su precisión entre decisiones no es calculable porque no hubo decisiones. Contar las cuatro abstenciones esperadas como aciertos daría 4/20; las 16 abstenciones restantes no cumplen sus etiquetas esperadas.

E5 obtuvo más aciertos de vecino en esta muestra, mientras MiniLM tardó menos en mediana y P95. La diferencia es demasiado pequeña y el corpus demasiado limitado para afirmar que un modelo sea mejor en general. Este primer ensayo no permite fijar un umbral fiable; los ensayos posteriores documentan la elección de diseño y sus límites.

## Repetición y presupuestos provisionales

Se repitió la medición tres veces por candidato, cada una en un proceso Python independiente y con los archivos ya en caché. Los [resultados resumidos](hu12-mediciones-repetidas.json) contienen cada ejecución. La carga osciló entre 232 y 479 ms para MiniLM y entre 217 y 225 ms para E5; las medianas de inferencia caliente oscilaron entre 1,36 y 2,30 ms y entre 1,50 y 1,59 ms respectivamente. El P95 de cada ejecución se calculó sobre 20 consultas, por lo que su estabilidad es limitada. En todas las repeticiones se mantuvo la abstención total por falta de un umbral que alcanzara la condición exploratoria.

El pico de memoria del proceso completo, obtenido mediante `getrusage` en macOS, estuvo entre 608.485.376 y 609.124.352 bytes. Incluye Python, librerías, tokenizador, modelo y datos; no mide la memoria incremental del modelo ni el consumo de Node o VS Code. Candela ha fijado provisionalmente 150 MB para modelo más tokenizador y 750 MB para el proceso. Los archivos caben en el primer presupuesto y esta medición exploratoria está por debajo del segundo, pero falta comprobar ambos en la extensión real con el runtime definitivo. La decisión prioriza abstenerse ante incertidumbre frente a aumentar la cobertura.

## Segunda calibración exploratoria

Se amplió el conjunto de referencias de 16 a 36 ejemplos y se definió una evaluación nueva en [hu12-consultas-sinteticas-v2.json](hu12-consultas-sinteticas-v2.json), guardado antes de ejecutar esta calibración. Se conservó la misma partición de 16 ejemplos de calibración; por ello ya no es independiente de las decisiones que guiaron la ampliación. Se verificó que ninguna referencia sea exactamente igual a un ejemplo de calibración o evaluación, pero puede haber similitudes semánticas. El [resultado completo](hu12-calibracion-v2.json) conserva todas las puntuaciones y los posibles umbrales sin evaluar la partición final.

Con el mismo vecino más próximo, en calibración MiniLM llega a 5 aciertos en 5 decisiones con umbral de similitud aproximado 0,5842; E5 llega a 8 aciertos en 8 decisiones con umbral aproximado 0,8841. Hay 12 consultas con categoría conocida y cuatro para abstenerse, por lo que la cobertura conocida es respectivamente 5/12 y 8/12 en esos puntos. Estos 5 y 8 casos son insuficientes para garantizar la precisión real. Son resultados de ajuste, no de evaluación final; los umbrales exactos están en el JSON y deben elegirse únicamente tras acordar los objetivos de precisión y cobertura.

El script que produce esta calibración es el commit `5ac724d` de la rama experimental, con `--offline --solo-calibracion`. El conjunto final de la segunda versión no se ha ejecutado. Para comparar candidatos de forma justa se fijarán primero los criterios y se dejará constancia del umbral elegido antes de ejecutar esa evaluación.

## Criterios fijados antes de evaluar

El 6 de diciembre de 2026 Candela fijó los objetivos provisionales de al menos 95 % de precisión entre decisiones tomadas y 20 % de cobertura de consultas con categoría conocida. Se mantiene la exigencia exploratoria de al menos cuatro decisiones en calibración. Entre los umbrales observados que cumplen ambas condiciones se elige el de mayor número de decisiones; si hay empate, el menor umbral. Esta selección usa solo calibración, no el conjunto reservado.

| Candidato | Umbral coseno exacto elegido | Calibración: decisiones correctas / decisiones | Cobertura de conocidas |
| :--- | ---: | :--- | :--- |
| MiniLM multilingüe | 0,5842116601944473 | 5/5 | 5/12 |
| E5 multilingüe pequeño | 0,884103336738403 | 8/8 | 8/12 |

Los valores se fijan para la segunda versión del corpus y el método KNN de un vecino. No son probabilidades ni umbrales de producción: deben comprobarse en el conjunto reservado y, antes de desplegar, en una muestra independiente suficientemente amplia.

## Evaluación reservada de la segunda versión

Tras registrar los umbrales y objetivos, se ejecutó el conjunto reservado de 20 consultas, 16 conocidas y cuatro que requieren abstención. Los [resultados completos](hu12-evaluacion-v2.json) usan el mismo script experimental `5ac724d` con `--offline --precision 0.95 --min-coverage 0.20`.

| Candidato | Decisiones correctas / tomadas | Precisión de decisiones | Consultas conocidas con decisión / 16 | Abstenciones requeridas clasificadas incorrectamente |
| :--- | :--- | :--- | :--- | :--- |
| MiniLM multilingüe | 4/7 | 57,1 % | 7/16 (43,8 %) | 0/4 |
| E5 multilingüe pequeño | 4/9 | 44,4 % | 8/16 (50 %) | 1/4 |

Ambos superan la cobertura mínima, pero incumplen el objetivo del 95 % de precisión. El pequeño tamaño y la autoría común de las particiones impiden extrapolar el resultado, incluso para descartar el modelo en otras condiciones. En particular, E5 clasificó una consulta de intención mixta que debía abstenerse. La calibración de 5 y 8 decisiones no generalizó a estos casos; por ello **no se adopta ninguno de estos dos umbrales** ni se acepta el ADR-006 con este experimento. Se requiere mejorar y volver a evaluar el método con una nueva muestra independiente, sin reajustar usando este conjunto como si siguiera reservado.

## Protocolo fijado para la tercera versión

El [corpus v3](hu12-consultas-sinteticas-v3.json) se registró antes de esta evaluación: 64 referencias derivadas de v2, 30 consultas nuevas de calibración y 40 consultas nuevas de evaluación. Las tres particiones no comparten texto exacto. Los ejemplos, sin embargo, siguen siendo sintéticos y redactados por la misma persona; la evaluación no es representativa de uso real ni constituye una muestra etiquetada independientemente.

Se compararán MiniLM multilingüe y E5 con el candidato adicional [distiluse-base-multilingual-cased-v2](https://huggingface.co/sentence-transformers/distiluse-base-multilingual-cased-v2). Para este último se medirá la versión ONNX cuantizada [Xenova](https://huggingface.co/Xenova/distiluse-base-multilingual-cased-v2/tree/main/onnx), con media enmascarada y la capa oficial `2_Dense` de 768 a 512 dimensiones con activación `tanh`; omitir esta proyección no reproduce el modelo original. Modelo, tokenizador y capa deben caber juntos en el presupuesto de 150 MB. Se usan las mismas reglas de calibración ya acordadas: 95 % de precisión entre las decisiones tomadas, 20 % de cobertura de conocidas y al menos cuatro decisiones en calibración. Se fija un umbral por candidato con calibración antes de mirar la partición de evaluación.

La calibración se ha ejecutado con el programa experimental `38ff508`, usando únicamente las 30 consultas de calibración. El [resultado completo](hu12-calibracion-v3.json) conserva las puntuaciones. Con el criterio fijado se seleccionan estos puntos antes de ejecutar la evaluación reservada:

| Candidato | Umbral coseno | Precisión de calibración | Cobertura de conocidas |
| :--- | ---: | :--- | :--- |
| MiniLM multilingüe | 0,6765026169656927 | 8/8 | 8/24 |
| E5 multilingüe pequeño | 0,9073365199248957 | 9/9 | 9/24 |
| DistilUSE multilingüe | Ninguno | Ningún umbral cumple ambos objetivos | — |

Los valores son experimentales y los tamaños de muestra siguen siendo pequeños. El modelo DistilUSE y el tokenizador se obtienen de la revisión `cad454171d918d9873a2701ba245054b6c1760dd` de Xenova; la proyección procede de `sentence-transformers/distiluse-base-multilingual-cased-v2`, revisión `bfe45d0732ca50787611c0fe107ba278c7f3f889`.

## Evaluación reservada de la tercera versión

La evaluación se ejecutó después de registrar los umbrales, con `--offline --precision 0.95 --min-coverage 0.20` y el programa experimental `38ff508`. Los [resultados completos](hu12-evaluacion-v3.json) incluyen hashes y tamaños. Las 40 consultas comprenden 32 con categoría conocida y ocho que requieren abstención.

| Candidato | Modelo y archivos usados | Decisiones correctas / tomadas | Precisión de decisiones | Cobertura de conocidas | Abstenciones requeridas clasificadas incorrectamente |
| :--- | ---: | :--- | :--- | :--- | :--- |
| MiniLM multilingüe | 135.391.039 bytes | 4/5 | 80 % | 4/32 (12,5 %) | 1/8 |
| E5 multilingüe pequeño | 135.390.915 bytes | 6/6 | 100 % | 6/32 (18,75 %) | 0/8 |
| DistilUSE multilingüe | 139.811.747 bytes | 0/0 | No calculable | 0/32 (0 %) | 0/8 |

DistilUSE se abstuvo siempre porque no encontró un umbral válido en calibración. E5 acertó las seis decisiones que tomó, pero quedó una consulta por debajo de la cobertura mínima del 20 %. MiniLM no alcanzó ni precisión ni cobertura. **Ninguno cumple ambos objetivos con el procedimiento fijado.** No se reajustaron los umbrales usando este conjunto. El resultado de E5 es prometedor, pero seis decisiones son insuficientes para demostrar que su precisión real sea al menos del 95 %; además, las consultas son sintéticas y no han sido etiquetadas por una persona independiente.

La cobertura de E5 tampoco fue uniforme: decidió tres consultas de pruebas, dos de explicación y una de implementación, pero ninguna de las ocho de depuración. Los porcentajes globales no deben ocultar categorías o idiomas que el método no cubra.

En esta ejecución exploratoria, la carga fue de 324,25 ms para MiniLM, 417,17 ms para E5 y 237,37 ms para DistilUSE; el P95 caliente sobre solo 40 consultas fue de 2,99, 2,10 y 2,68 ms respectivamente. El tamaño suma los archivos usados para cada modelo, incluida la proyección de DistilUSE, pero no el runtime. Son medidas en el entorno Python/CPU ya descrito, no del paquete o proceso de VS Code.

## Protocolo de control fuera de dominio

Como control adicional se evaluará la abstención en [MASSIVE 1.1](https://huggingface.co/datasets/AmazonScience/massive), conjunto público multilingüe CC BY 4.0 de interacciones con asistentes generales, no de programación. Se utilizarán sus particiones `test` de español e inglés: 25 identificadores emparejados por intención entre `weather_query`, `alarm_set`, `music_query` y `datetime_query`, elegidos con semilla fija 42. Se sustituyó `general_greet` por `datetime_query` antes de evaluar al comprobar que la partición solo tenía un saludo emparejado. Las 200 consultas de esas cuatro intenciones generales se tratarán como fuera de dominio: la salida esperada será abstención. Se registrarán solamente identificadores, agregados y hash de la descarga; no se copiarán los textos al repositorio ni se enviarán a servicios externos.

Se usarán los umbrales de v3 ya fijados y las mismas referencias y modelos, sin recalibrar con MASSIVE. La tasa de decisiones indebidas se comunicará por idioma e intención. Este control no evalúa el rendimiento en consultas de desarrollo ni sustituye un conjunto revisado independientemente; supone que estas cuatro intenciones no son categorías de AURA. Solo se evaluarán MiniLM y E5, pues DistilUSE no obtuvo umbral en calibración.

El control se ejecutó con el programa experimental `6bc006e`. Los dos modelos se abstuvieron en **200/200 consultas**: 100 en español y 100 en inglés; no hubo decisiones indebidas en ninguna de las cuatro intenciones. Son 100 identificadores con versiones emparejadas, no 200 ejemplos independientes. Los [resultados agregados](hu12-evaluacion-massive.json) incluyen la semilla, identificadores y SHA-256 del archivo descargado; los textos permanecen únicamente en la copia temporal. El conjunto fue publicado por Amazon Science con [licencia CC BY 4.0](https://huggingface.co/datasets/AmazonScience/massive/blob/main/LICENSE).

Este resultado indica que ambos métodos rechazaron estas consultas generales concretas, no que detecten de forma fiable todo texto fuera de dominio. Tampoco resuelve el incumplimiento de precisión o cobertura de la evaluación de programación v3.

## Protocolo fijado para el margen entre categorías

Como los umbrales de similitud anteriores no cumplieron ambos objetivos, se ensayará una puntuación alternativa: similitud del vecino más próximo menos la mayor similitud de un vecino de categoría distinta. Se conserva KNN con un vecino para la etiqueta. Se elegirá el menor margen que permita al menos el 95 % de precisión y el 20 % de cobertura conocida en calibración, con al menos cuatro decisiones; si ningún margen cumple, el modelo se abstiene. No se combinan ni ajustan otros umbrales en este ensayo.

El [corpus v4](hu12-consultas-sinteticas-v4.json) conserva las 64 referencias de v3 y utiliza sus 70 consultas anteriores como desarrollo, pues ya se han examinado. Reserva 40 consultas sintéticas nuevas para evaluación. No hay duplicados exactos entre particiones, pero los ejemplos se han redactado por la misma persona y pueden ser semánticamente parecidos: no son una muestra independiente de usuarios. Se compararán los tres modelos con el mismo método. Los umbrales se registrarán antes de ejecutar la nueva evaluación; los resultados no constituyen una validación de producción.

Con el programa experimental `17d08b6`, la [calibración](hu12-calibracion-v4.json) seleccionó los siguientes valores antes de evaluar las 40 consultas reservadas:

| Candidato | Margen elegido | Decisiones correctas / tomadas | Cobertura de conocidas |
| :--- | ---: | :--- | :--- |
| MiniLM multilingüe | 0,24152580220061282 | 15/15 | 15/56 |
| E5 multilingüe pequeño | 0,011514883905864082 | 40/42 | 41/56 |
| DistilUSE multilingüe | 0,1784520156839694 | 31/32 | 31/56 |

El margen es una diferencia de similitudes, no una probabilidad. Estos puntos se seleccionan sobre datos previamente observados y no demuestran que los objetivos se cumplan fuera de calibración.

## Evaluación reservada del margen

Tras registrar los márgenes se ejecutó el conjunto v4 reservado de 40 consultas: 32 con categoría conocida y ocho que requieren abstención. Los [resultados completos](hu12-evaluacion-v4.json) se obtuvieron con el programa `17d08b6`, usando `--offline --precision 0.95 --min-coverage 0.20 --score margen`.

| Candidato | Decisiones correctas / tomadas | Precisión observada | Cobertura de conocidas | Clasificaciones de casos que requerían abstención |
| :--- | :--- | :--- | :--- | :--- |
| MiniLM multilingüe | 10/10 | 100 % | 10/32 (31,25 %) | 0/8 |
| E5 multilingüe pequeño | 21/27 | 77,78 % | 24/32 (75 %) | 3/8 |
| DistilUSE multilingüe | 14/14 | 100 % | 14/32 (43,75 %) | 0/8 |

MiniLM y DistilUSE superan los dos objetivos numéricos **en esta muestra**. MiniLM tomó decisiones en las cuatro categorías: dos de depuración, dos de implementación, dos de pruebas y cuatro de explicación. DistilUSE tomó dos de depuración, cinco de pruebas y siete de explicación, pero ninguna de implementación. E5 no alcanzó el objetivo de precisión y clasificó tres consultas que debían rechazarse.

Los 10 y 14 aciertos no prueban una precisión real del 95 %: las muestras de decisiones son muy pequeñas y las consultas sintéticas de calibración y evaluación fueron redactadas por la misma persona. Antes de desplegar hace falta evaluación externa, revisión independiente de etiquetas y medición en Node/VS Code. La evaluación v4 ya se ha observado y no debe reutilizarse como conjunto reservado para ajustar otro umbral.

Se repetirá el control de abstención MASSIVE con los márgenes fijados en v4, la misma muestra y los tres modelos. El control ya fue observado con el método anterior de similitud y no es una muestra nueva; se presenta como regresión exploratoria, sin recalibrar sobre él.

El [resultado agregado](hu12-evaluacion-massive-margen.json), obtenido con el prototipo `e8e5f5d`, muestra decisiones indebidas en 5/200 consultas generales para MiniLM (1 en español y 4 en inglés), 66/200 para E5 (26 en español y 40 en inglés) y 8/200 para DistilUSE (3 en español y 5 en inglés). El resto se abstuvo. Las 200 consultas corresponden a 100 identificadores emparejados, por lo que las versiones en dos idiomas no son observaciones independientes. Se supuso que las cuatro intenciones generales están fuera de las categorías de AURA; no se ha revisado manualmente cada etiqueta.

Este resultado contrasta con el control basado en similitud, que rechazó esas 200 consultas para MiniLM y E5. **No se adopta el margen como umbral de producción**: puede dar una categoría de programación a solicitudes ajenas. Los resultados no deben mezclarse como si los corpus sintético y MASSIVE tuvieran la misma distribución de uso. Hay que evaluar un método de detección de dominio con otro conjunto reservado y datos revisados antes de decidir.

## Protocolo exploratorio para combinar filtros

Después de observar los resultados anteriores se propone, **a posteriori**, exigir tanto el umbral de similitud de v3 como el margen de v4, ambos ya registrados, sin reajustarlos. Solo MiniLM y E5 tienen ambos umbrales. El resultado en v4 se utilizará como diagnóstico, no como prueba independiente, porque el criterio combinado se plantea después de observar esa evaluación.

Para un control nuevo fuera de dominio se seleccionarán 25 identificadores emparejados de cada una de las intenciones `calendar_set`, `calendar_query`, `play_music` y `cooking_recipe` de la partición `test` de MASSIVE 1.1 en español e inglés, usando semilla 43. Son intenciones distintas de las del primer control y se comprobará que no se repitan identificadores. Se compararán las decisiones de MiniLM y E5 con los dos filtros simultáneos; se esperan abstenciones y solo se guardarán los identificadores y agregados. Este control tampoco evalúa precisión en consultas de programación ni garantiza la detección de todos los textos fuera de dominio.

Con el prototipo `1844e03`, ambos modelos se abstuvieron en las 200 consultas de este [nuevo control](hu12-evaluacion-massive-doble.json): 100 identificadores, cada uno en español e inglés. El código comprobó que no coinciden con los identificadores del control anterior. Esto no demuestra que no existan falsos positivos fuera de las cuatro intenciones ensayadas.

Como diagnóstico **a posteriori**, al aplicar ambos filtros a los resultados v4 ya observados, MiniLM acertó 7/7 decisiones y cubrió 7/32 consultas conocidas (21,875 %); no decidió ninguna de implementación. E5 acertó 11/14 decisiones, cubrió 12/32 conocidas y clasificó erróneamente dos consultas que requerían abstención. Estos resultados no son una evaluación reservada del filtro combinado y no permiten afirmar que MiniLM cumpla los objetivos en uso real. Antes de decidir hacen falta un conjunto nuevo con etiquetas revisadas de manera independiente, cobertura por categoría e idioma y medición del runtime en VS Code.

## Medición exploratoria en Node.js

Se midió MiniLM con el filtro combinado en tres procesos independientes en macOS ARM64, Node.js 24.21.0, `onnxruntime-node` 1.31.1 y `tokenizers` 0.23.2. El prototipo temporal `a2c7e19`, de la rama local `prototype/hu12-t01-clasificacion`, carga el modelo cuantizado y el tokenizador, calcula las 64 referencias y procesa las 40 consultas v4 una a una. No se añadieron dependencias al proyecto. Los [resultados](hu12-medicion-node.json) registran puntuaciones y etiquetas, sin textos.

| Ejecución | Carga del modelo y tokenizador | Primera inferencia | Mediana de las 40 consultas | P95 de las 40 consultas | RSS máximo del proceso |
| :--- | ---: | ---: | ---: | ---: | ---: |
| 1 | 280,16 ms | 5,91 ms | 1,62 ms | 2,32 ms | 643,55 MB |
| 2 | 236,78 ms | 2,30 ms | 1,83 ms | 2,57 ms | 643,33 MB |
| 3 | 246,05 ms | 2,39 ms | 1,78 ms | 2,56 ms | 643,78 MB |

El RSS máximo procede de `process.resourceUsage().maxRSS`, expresado en KiB en el archivo y convertido aquí a MB decimales. Incluye el proceso Node, el runtime y el modelo; el archivo recoge también muestras puntuales de RSS, menores que el máximo. Las tres ejecuciones tomaron las mismas siete decisiones, todas correctas, coherentes con el diagnóstico exploratorio anterior. Estos tiempos incluyen la tokenización, la inferencia y la comparación con referencias, pero no la descarga ni la puesta en marcha de VS Code; los procesos pudieron beneficiarse de la caché del sistema operativo.

El máximo observado queda por debajo de los 750 MB provisionales en esta máquina, pero **no demuestra que la extensión cumpla el presupuesto**: falta medir el anfitrión real de extensiones de VS Code, su consumo de base e incremental, otras plataformas y cargas. Tampoco resuelve la falta de cobertura de implementación ni convierte v4 en una evaluación independiente. El paquete del modelo y tokenizador medido previamente ocupa 135.391.039 bytes, sin el runtime ni los demás archivos que pueda necesitar la distribución final.

## Medición en el anfitrión de extensiones de VS Code

Se repitió el experimento en tres procesos independientes del anfitrión de extensiones de VS Code 1.95.0, la versión mínima del proyecto, en macOS ARM64. Cada ejecución activó AURA y después cargó MiniLM con ONNX Runtime 1.31.1 y `tokenizers` 0.23.2 en el mismo proceso, con Node 20.18.0 incluido en VS Code. Se empleó una copia temporal de la rama y el runner `npm run test:integration`, con un punto de entrada experimental; las bibliotecas y el modelo permanecieron fuera del repositorio. La prueba no representa una integración del enrutador en el producto.

| Ejecución | RSS tras activar AURA | Carga | Primera inferencia | Mediana de 40 consultas | P95 de 40 consultas | RSS máximo del proceso |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1 | 130,66 MB | 385,33 ms | 6,53 ms | 1,65 ms | 1,89 ms | 755,66 MB |
| 2 | 130,33 MB | 336,01 ms | 2,68 ms | 1,60 ms | 1,84 ms | 755,84 MB |
| 3 | 130,71 MB | 320,55 ms | 4,03 ms | 1,67 ms | 1,96 ms | 755,60 MB |

El RSS máximo procede de `process.resourceUsage().maxRSS` y se expresa en MB decimales. **Las tres ejecuciones superan el presupuesto provisional de 750 MB para el proceso**, por unos 5,6–5,8 MB. Las muestras puntuales de RSS tras cada inferencia son inferiores al pico; usar solo esas muestras ocultaría el máximo. El RSS tras activar AURA es una referencia inicial, no una medición exacta del coste incremental del modelo. No se contabilizan otros procesos de VS Code ni otras extensiones. Las tres ejecuciones reprodujeron las siete decisiones correctas del diagnóstico v4, sin decisiones de implementación.

Los tiempos excluyen la descarga y pueden beneficiarse de la caché del sistema operativo. Los resultados corresponden a una sola máquina, longitud de entrada y versión de VS Code; no justifican extrapolar a otras condiciones. Antes de dar por cumplido el presupuesto hay que reducir y volver a medir el pico o acordar otro límite. El [registro](hu12-medicion-vscode.json) conserva las tres ejecuciones sin texto de consultas. El punto de entrada y el código experimental están en la rama local `prototype/hu12-t01-clasificacion`, commit `ca895d3`.

Para intentar reducir el pico se midieron otras dos configuraciones de ONNX Runtime, con tres procesos nuevos cada una y el mismo procedimiento. Desactivar el asignador de memoria de CPU y limitar a un hilo (`enableCpuMemArena: false`, `intraOpNumThreads: 1`) produjo picos de **754,97–755,60 MB** y P95 de 2,13–2,15 ms. Además de esos dos ajustes, desactivar la optimización del grafo (`graphOptimizationLevel: disabled`) produjo picos de **755,40–758,25 MB** y P95 de 2,66–2,76 ms. En las seis ejecuciones se mantuvieron las siete decisiones correctas del diagnóstico v4. Ninguna variante cumplió el límite de 750 MB; la segunda aumentó la latencia observada.

Estas configuraciones se eligieron después de observar la primera medición y se presentan como exploración, no como una comparación estadística ni una optimización definitiva. Los [resultados](hu12-medicion-vscode-ajustes.json) incluyen opciones y mediciones individuales; el prototipo `d9a1a0c` reproduce la segunda variante y la primera omite únicamente la opción de optimización del grafo.

## Alternativa de tokenizador en VS Code

Una medición por etapas con el tokenizador nativo situó el RSS tras cargar la sesión ONNX en 321,50 MB y tras cargar el tokenizador en 729,91 MB. Se probó como alternativa local [`@huggingface/tokenizers` 0.2.0](https://github.com/huggingface/tokenizers.js), sin dependencias añadidas a AURA, usando el mismo `tokenizer.json` y `tokenizer_config.json` de la revisión del modelo. La implementación experimental trunca a 128 tokens conservando el token final. Se compararon los identificadores con `tokenizers` 0.23.2 en las 174 consultas de referencia, calibración y evaluación v4, más una consulta larga sintética: **175/175 coincidieron**. Esto no demuestra equivalencia para todo texto Unicode o todos los casos de truncamiento.

Con la configuración original de ONNX Runtime y el nuevo tokenizador se ejecutaron tres procesos de VS Code 1.95 con AURA activada. Los picos fueron **432,26, 431,67 y 431,98 MB**, por debajo de los 750 MB provisionales en esta máquina; los P95 de las 40 consultas fueron 2,04, 2,04 y 1,95 ms. Los identificadores de categoría y las puntuaciones de las 40 consultas coincidieron exactamente con las del experimento original, y se conservaron las siete decisiones correctas. No se incluyen los demás procesos de VS Code ni otras extensiones y no se garantiza el presupuesto en otros entornos.

También se midió la variante con un hilo, sin arena de CPU y sin optimización del grafo: picos de 432,85–433,41 MB y P95 de 2,75–3,13 ms. Sus resultados coinciden con la variante de idéntica configuración y tokenizador nativo, pero sus puntuaciones difieren de la configuración original hasta 0,03754 en similitud; las decisiones fueron iguales en estos 40 casos. No se debe cambiar la configuración de inferencia tras calibrar sin volver a evaluar los umbrales.

El [registro](hu12-medicion-vscode-tokenizerjs.json) conserva las seis ejecuciones y las opciones; los prototipos y la comparación están en la rama local `prototype/hu12-t01-clasificacion`, commits `864e0d1` y `99cf318`. Esta alternativa permite continuar la evaluación bajo el límite medido, pero siguen pendientes una muestra independiente con etiquetas revisadas, cobertura de implementación y verificación en otros equipos y cargas.

## Evaluación exploratoria con etiquetas del autor

Se evaluaron las 40 [consultas etiquetadas por el mismo agente que las redactó](hu12-revision-etiquetas.md), con las 64 referencias y los umbrales combinados ya registrados, sin reajustarlos. Se utilizó el prototipo `99cf318` en VS Code 1.95 con el tokenizador JavaScript. Las etiquetas se fijaron en el commit `307f2b7` antes de obtener los resultados. Estos ejemplos y etiquetas no son independientes ni representan tráfico real.

El enrutador acertó **4 de 4 decisiones** y cubrió **4 de 32 consultas con categoría conocida (12,5 %)**, por debajo del objetivo provisional de 20 %. Las cuatro decisiones fueron de explicación; no decidió ninguna de depuración, implementación o pruebas, y se abstuvo en los ocho casos etiquetados como abstención. Después de ejecutar se detectó que R13 coincide exactamente con una referencia. Excluyendo ese caso contaminado, acertó **3 de 3** y cubrió **3 de 31 conocidas (9,68 %)**. La muestra es demasiado pequeña para demostrar precisión del 95 %; no debe usarse para recalibrar como si siguiera reservada.

Los [resultados por identificador](hu12-evaluacion-etiquetas-exploratorias.json) registran puntuaciones y decisiones. Quedan pendientes ejemplos de origen independiente y etiquetas revisadas por otra persona. El resultado actual no permite aceptar el filtro combinado como cumplimiento de los objetivos acordados.

## Diagnóstico de umbrales por categoría

Para investigar la baja cobertura se compararon, a posteriori y excluyendo R13 por duplicación, los resultados ya observados de las 39 consultas restantes. Con solo el umbral de similitud previamente registrado habría 7 aciertos en 8 decisiones y 8/31 conocidas con decisión: se cubren las cuatro categorías, pero una consulta de implementación se clasifica como depuración. Con solo el margen habría 3 aciertos en 4 decisiones, 3/31 conocidas con decisión y un caso de abstención clasificado. El filtro combinado mantuvo 3 aciertos en 3 decisiones y 3/31 conocidas con decisión. Son diagnósticos sobre datos ya vistos, no evaluaciones independientes.

También se exploró un margen diferente para cada categoría predicha, eligiendo con la calibración v4 el menor margen con al menos cuatro decisiones y 95 % de precisión en esa categoría. Para pruebas no se encontró ningún margen; esa categoría se abstiene. Los umbrales y recuentos están en el [resultado completo](hu12-exploracion-umbrales-categoria.json). En las 39 consultas ya observadas el método habría acertado **6 de 8 decisiones (75 %)** y cubierto **6/31 conocidas (19,35 %)**. Clasificó dos casos etiquetados como abstención, uno de ellos una solicitud de buscar alojamiento; no tomó decisiones de pruebas. Esta variante tampoco cumple los objetivos y no se adopta.

El criterio por categoría se diseñó después de observar las evaluaciones anteriores, y la calibración v4 y las etiquetas tienen las limitaciones ya descritas. Los resultados se obtuvieron mediante el prototipo `5569012` de la rama local experimental. El aumento de cobertura al relajar filtros no justifica sacrificar la precisión acordada: se necesita mejorar el método y evaluarlo con una muestra nueva, separada y revisada independientemente.

## Otros modelos sobre los ejemplos exploratorios

Se ejecutaron DistilUSE y E5 con el prototipo Python `17d08b6`, sus referencias y los umbrales de margen v4 ya fijados, sin reajustar con estas consultas. Se excluyó R13 por coincidir con una referencia. La comparación se realiza después de observar los resultados de MiniLM: no es una prueba independiente ni permite elegir el mejor modelo para uso real.

| Modelo | Decisiones correctas / tomadas | Precisión observada | Conocidas con decisión / 31 | Casos que debían abstenerse clasificados |
| :--- | :--- | :--- | :--- | :--- |
| DistilUSE, margen v4 | 11/13 | 84,62 % | 12/31 (38,71 %) | 1/8 |
| E5, margen v4 | 18/23 | 78,26 % | 20/31 (64,52 %) | 3/8 |

En esta muestra ambos superan la cobertura mínima, pero incumplen el objetivo de precisión del 95 %. DistilUSE tomó al menos una decisión para cada categoría; E5 también. Estas cifras no son directamente comparables con el filtro combinado de MiniLM como si fueran el mismo método. Los [resultados completos](hu12-evaluacion-otros-candidatos-39.json) registran etiquetas, puntuaciones y revisiones sin copiar los textos. No se ha medido el consumo de estos candidatos en el anfitrión de VS Code con el tokenizador alternativo.

## Protocolo exploratorio: ampliar las referencias

Para investigar si la falta de ejemplos cercanos limita la cobertura de MiniLM, se probará una ampliación de las 64 referencias v4. Se tomarán las cuatro primeras consultas de cada categoría conocida en la calibración v4 como referencias adicionales; las restantes consultas de esa partición, incluidas todas las abstenciones, servirán para ajustar los umbrales. Se elegirá la combinación de similitud y margen que produzca más decisiones en esa calibración, con al menos cuatro decisiones, precisión mínima del 95 % y cobertura mínima del 20 % de las conocidas. Si hay empate se preferirán umbrales más altos. Si no se encuentra ninguna combinación válida, el prototipo se abstendrá.

Se aplicará la combinación seleccionada a las 39 consultas exploratorias ya observadas, sin R13. Tanto las nuevas referencias como la calibración y las consultas de diagnóstico han sido vistas durante el desarrollo; el criterio se propone después de observar sus resultados. Esta prueba solo sirve para orientar el diseño, no para demostrar generalización ni cumplimiento en una evaluación independiente. Las consultas de abstención no se incorporan como referencias.

El prototipo `cab4f43` añadió 16 referencias y dejó 40 consultas conocidas y 14 abstenciones para calibración. Seleccionó similitud **0,6188906394387887** y margen **0,24173581054185533**: tomó nueve decisiones en calibración, todas correctas, con cobertura de 9/40 conocidas (22,5 %). En las 39 consultas exploratorias tomó **tres decisiones, las tres correctas**, con cobertura de **3/31 conocidas (9,68 %)**; todas fueron de explicación y rechazó las ocho abstenciones. No mejoró la cobertura frente al filtro combinado anterior en esta muestra. Los [resultados](hu12-exploracion-referencias-ampliadas.json) incluyen puntuaciones, etiquetas y umbrales, sin textos. La ejecución se hizo en Python, no en VS Code; las cifras de calidad no son una evaluación independiente.

## Diagnóstico de reglas y cascada

Se aplicaron sin modificarlas las reglas originales del [primer prototipo](hu12-prototipo-reglas.md), solas y delante del filtro combinado de embeddings: si las reglas deciden una sola categoría se usa esa decisión; si se abstienen, se consulta embeddings. En los 39 casos exploratorios ya observados y etiquetados por el autor, las reglas acertaron **12/12 decisiones** y la cascada **14/14**, con cobertura de **14/31 conocidas (45,16 %)** y sin clasificar las ocho abstenciones de esa muestra. Los [resultados por identificador](hu12-exploracion-cascada-reglas.json) no son una validación independiente.

Como regresión se aplicaron las reglas a las 400 consultas generales de los dos controles MASSIVE ya observados: se abstuvieron en todas. Son 200 identificadores con versiones emparejadas en dos idiomas, no 400 observaciones independientes; se guardaron solo [agregados](hu12-exploracion-reglas-massive.json). Este control es limitado: cuatro consultas sintéticas generales adicionales muestran que `Crea una lista de la compra` y `Escribe una carta de cumpleaños` se clasifican como implementación, `Explica cómo funciona una lavadora` como explicación y `Prueba una receta de cocina` como pruebas. Todas deberían abstenerse para el dominio de programación.

**No se adopta la cascada**: los verbos de las reglas también aparecen fuera de las tareas de desarrollo y pueden originar decisiones equivocadas. Los casos generales adicionales se redactaron después de observar las reglas para buscar este fallo; no cuantifican su frecuencia. Los programas experimentales están en el commit `f382737` de la rama local de prototipos. Hace falta un control de dominio y una evaluación separada antes de utilizar reglas como un nivel automático.

## Protocolo exploratorio: control léxico de dominio

Se probará exigir una señal técnica explícita antes de permitir que las reglas decidan. La lista provisional de señales es: `código`, `code`, `función`, `function`, `método`, `method`, `clase`, `class`, `javascript`, `typescript`, `python`, `sql`, `api`, `json`, `yaml`, `html`, `css`, `programa`, `program`, `aplicación`, `application`, `servidor`, `server`, `base de datos`, `database`, `promesa`, `promise`, `migración`, `migration`, `algoritmo`, `algorithm`, `compilador`, `compiler`, `repositorio`, `repository`, `git`, `variable`, `array`, `parser`, `null`, `undefined`, `caché`, `cache`, `paginación`, `pagination`, `asincrona`, `async`, `hilo` y `thread`. Se admitirán las variantes sin tilde y límites de palabra Unicode; se considerará también una valla de código. Estas palabras son pistas, no garantías: aparecen igualmente fuera del desarrollo y no cubren todos los prompts técnicos.

Si una regla identifica exactamente una categoría y existe una señal, la cascada usará esa categoría; en otro caso pasará al filtro combinado de embeddings ya medido. Se aplicará a las 39 consultas exploratorias ya observadas y a los controles generales anteriores. Las señales se definieron después de observar ejemplos y fallos, por lo que estos resultados solo sirven para descartar o guiar alternativas. No se modificarán los umbrales de embeddings ni se considerará esta evaluación independiente.

Con el prototipo `2055421`, las reglas con control tomaron cuatro decisiones, todas correctas, y la cascada tomó **seis decisiones correctas de seis**: cobertura de **6/31 conocidas (19,35 %)**, por debajo del objetivo provisional de 20 %. Se abstuvo en las ocho consultas etiquetadas como abstención. Las reglas con control también rechazaron las 400 consultas MASSIVE ya utilizadas y las cuatro frases generales que habían revelado el fallo anterior. Esto no demuestra que la cascada rechace otras consultas generales, pues en este control MASSIVE solo se ejecutaron las reglas; el resultado anterior del filtro combinado corresponde al segundo grupo de 200 consultas.

Se añadieron dos casos adversariales sintéticos después de fijar la lista: `Crea un programa para la fiesta` se clasificó como implementación y `Explica cómo funciona una aplicación de maquillaje` como explicación. En ambos, un término de la lista aparece en un contexto no técnico. El [resultado completo](hu12-exploracion-control-dominio.json) contiene identificadores y salidas, sin textos de MASSIVE. La muestra y las etiquetas son las ya observadas y los adversariales se crearon para buscar fallos; no estiman la frecuencia de errores. **No se adopta el control**: no alcanza la cobertura fijada en esta muestra y puede confundir palabras polisémicas con contexto de programación.

## Protocolo exploratorio: control semántico de dominio

Se comparará la máxima similitud del prompt con las 64 referencias de programación con su máxima similitud con las primeras siete consultas de abstención de la calibración v4. La diferencia es una puntuación de separación, no una probabilidad. Esas siete consultas incluyen casos ambiguos y no representan todos los usos ajenos a programación. Las 63 consultas restantes de calibración v4 se utilizarán para elegir el umbral de separación con más decisiones entre los que alcancen al menos 95 % de precisión entre decisiones de la cascada, 20 % de cobertura de conocidas y cuatro decisiones; en caso de empate se elegirá el mayor. Si no existe ninguno, el control no permitirá decisiones de las reglas.

El control permitirá la decisión de las reglas originales solo si supera el umbral; de lo contrario, se aplicará el filtro combinado de embeddings con sus umbrales ya registrados. La calibración evaluará la cascada completa. Después se registrarán las decisiones de las 39 consultas exploratorias, las 400 consultas MASSIVE ya observadas y los seis casos adversariales anteriores. La selección de este método responde a fallos ya vistos, así que ninguno de estos controles constituye una validación independiente ni una estimación de producción.

El prototipo `6153652` seleccionó una separación de **0,0864384299491262**. En calibración, la cascada acertó **20 de 21 decisiones (95,24 %)** y cubrió **21/56 conocidas (37,5 %)**. En las 39 consultas ya observadas acertó **12 de 12 decisiones**, cubriendo **12/31 conocidas (38,71 %)**; decidió al menos una consulta de cada categoría y se abstuvo en las ocho etiquetadas como abstención. Los aciertos son pocos y las etiquetas no son independientes.

En los dos controles MASSIVE previamente observados, la cascada completa rechazó las 400 consultas (200 identificadores con versiones emparejadas). De los seis casos generales adversariales rechazó cuatro, pero clasificó `Crea una lista de la compra` y `Crea un programa para la fiesta` como implementación. Estos dos falsos positivos impiden considerar fiable el control fuera de dominio, aunque supere los objetivos numéricos en las muestras pequeñas. Los [resultados](hu12-exploracion-control-semantico.json) registran puntuaciones, decisiones e identificadores; no contienen textos de MASSIVE. La ejecución se hizo en Python con el modelo MiniLM y el tokenizador nativo, no en VS Code.

## Protocolo para una muestra externa de programación

Se evaluará la partición `data/test.jsonl` de [py-harness task intents](https://huggingface.co/datasets/YauhenBichel/py-harness-intents), revisión `9ab1009b7a8c8c47f695e021b9122c66f475f027`, licencia Apache-2.0. El conjunto es sintético, en inglés y fue generado y etiquetado mediante dos pases del mismo modelo; sus autores advierten de posibles sesgos compartidos. Es externo a los ejemplos de AURA, pero no equivale a tráfico real ni a etiquetas revisadas independientemente por una persona.

Se seleccionarán todas las filas de esa partición con estas correspondencias fijadas de antemano: `bugfix` → `depuracion`, `add_feature` → `implementacion`, `write_tests` → `pruebas` y `question` → `explicacion`. Las otras ocho intenciones se excluirán porque no existe una correspondencia acordada con nuestras categorías o abstención. No se modificarán las etiquetas para ajustarlas al resultado; se informarán posibles diferencias semánticas. Se comprobarán y excluirán duplicados exactos con referencias y calibración de AURA. Solo se conservarán identificadores, agregados, huella y puntuaciones, no los textos externos.

Se medirán, sin recalibrar, el filtro combinado de MiniLM y la cascada con control semántico cuyos umbrales ya están registrados. Se comunicará precisión entre decisiones, cobertura y errores por categoría. Esta muestra solo contiene categorías conocidas: la abstención fuera de dominio y las consultas multilingües requieren controles separados. No se usará la partición para ajustar el método y luego presentarla como prueba reservada.

La partición contiene 203 filas, de las que 70 pertenecen a las cuatro intenciones elegidas: 17 de depuración, 18 de implementación, 17 de pruebas y 18 de explicación. No se encontraron coincidencias exactas con las referencias ni la calibración de AURA. El [resultado](hu12-evaluacion-intents-externo.json), obtenido con el prototipo `fdba8a8`, registra la huella SHA-256 de la partición e identificadores sin copiar sus textos.

| Método | Decisiones correctas / tomadas | Precisión observada | Cobertura de conocidas | Decisiones por categoría esperada |
| :--- | :--- | :--- | :--- | :--- |
| MiniLM, filtro combinado | 3/4 | 75 % | 4/70 (5,71 %) | 0 depuración, 2 implementación, 1 pruebas, 1 explicación |
| Cascada con control semántico | 11/12 | 91,67 % | 12/70 (17,14 %) | 0 depuración, 2 implementación, 9 pruebas, 1 explicación |

En ambos métodos la única decisión incorrecta clasificó como implementación una solicitud breve de escribir una prueba con `pytest`. La cascada no alcanzó ninguno de los dos objetivos y no decidió ninguna consulta de depuración. Las 12 decisiones son insuficientes para estimar la precisión real con confianza. La muestra externa no se había usado para ajustar las referencias o umbrales, pero es sintética, solo en inglés y sus etiquetas proceden de un modelo; no es una revisión humana independiente. Se ejecutó en Python y no mide el consumo del método en VS Code.

## Protocolo exploratorio: clasificador lineal sobre embeddings

Se probará un clasificador de cuatro clases entrenado localmente sobre los embeddings de MiniLM: regresión logística multinomial con sesgos, pérdida de entropía cruzada, regularización L2 de 0,1, pesos inversos al tamaño de cada clase, descenso de gradiente completo con paso 0,5 y 500 iteraciones, inicializado a cero. No se añadirá código ni dependencias de producción. El modelo subyacente y su preprocesado serán los de los experimentos anteriores. El clasificador no tiene una clase explícita de abstención; sus probabilidades softmax son puntuaciones sin calibrar y pueden ser altas fuera de dominio.

El entrenamiento combinará las 64 referencias de programación v4 con todas las filas `bugfix`, `add_feature`, `write_tests` y `question` de la partición `data/train.jsonl` de py-harness, usando las correspondencias ya registradas. Se comprobarán duplicados exactos con las 70 consultas de calibración v4 y la partición externa `test`, sin cambiar etiquetas. La calibración v4 se utilizará para elegir la puntuación mínima que permita al menos cuatro decisiones, 95 % de precisión entre ellas y 20 % de cobertura conocida; entre las opciones válidas se elegirá la de mayor número de decisiones y, en caso de empate, el umbral mayor. Si no se encuentra ninguna, el clasificador se abstendrá.

Los 70 ejemplos externos `test` ya se han observado al evaluar otros métodos; se emplearán como diagnóstico de desarrollo, no como prueba reservada. Se evaluará también el control MASSIVE ya observado para detectar posibles errores fuera de dominio. No se leerá ni evaluará la partición `gold` durante este ajuste. Los datos de entrenamiento son mayoritariamente sintéticos y en inglés; los resultados no demuestran calidad en tráfico real ni generalización multilingüe.

El prototipo `984546d` entrenó con **357 consultas**: 87 de depuración, 93 de implementación, 87 de pruebas y 90 de explicación. No se encontraron duplicados exactos del entrenamiento con la calibración v4 ni con la muestra externa `test` seleccionada. No se encontró ningún umbral que cumpliera a la vez las tres condiciones de calibración; por ello el método se abstuvo en las 70 consultas de calibración, las 70 externas de diagnóstico y las 400 generales. La precisión entre decisiones no es calculable y la cobertura es 0 %.

Como diagnóstico, el umbral que obtuvo mejor precisión entre los que decidían al menos 12 consultas conocidas en calibración produjo **27 aciertos de 30 decisiones (90 %)** y cubrió 27/56 conocidas. No cumple el objetivo de precisión y no se aplicó como política. El [registro](hu12-exploracion-clasificador-lineal.json) conserva hashes, puntuaciones y etiquetas sin textos. Este único ajuste no descarta otros clasificadores, pero no justifica adoptar este. La partición `gold` permanece sin evaluar en este experimento.

## Protocolo: KNN con referencias externas de entrenamiento

Para mantener la arquitectura KNN requerida por RF-08, se probará `K=1` de MiniLM con las 64 referencias v4 y las consultas de las cuatro categorías de entrenamiento de py-harness ya utilizadas en el ensayo lineal. Se excluyen del entrenamiento los duplicados exactos con calibración v4 y con la muestra externa `test`. Sobre las 70 consultas de calibración v4 se seleccionará la pareja de umbrales de similitud y margen que produzca más decisiones entre las que cumplan al menos cuatro decisiones, 95 % de precisión y 20 % de cobertura de conocidas; en caso de empate se elegirán los valores mayores. Si no existe, el método se abstendrá.

Se registrarán los resultados en las 70 consultas externas `test` y los 400 casos MASSIVE ya observados. Estos conjuntos son de diagnóstico: ya se han examinado durante el desarrollo y no son una evaluación final independiente. No se modificarán las etiquetas para ajustarlas al resultado ni se consultará la partición `gold` durante la calibración.

El [prototipo KNN](../prototipos/hu12-knn-ampliado.py), versión experimental `9090aaf`, utilizó 357 referencias, sin duplicados exactos con las dos particiones comprobadas. **Ninguna pareja de umbrales cumplió los tres requisitos en calibración**. La mejor precisión entre las opciones con al menos 12 consultas conocidas clasificadas fue **15/16 (93,75 %)**, con 15/56 conocidas cubiertas (26,79 %); no alcanza el 95 % y no se adopta. Conforme al protocolo, el método se abstiene en las 70 consultas externas y en las 400 generales: esto no constituye una evaluación útil de precisión. El [resultado completo](hu12-exploracion-knn-ampliado.json) conserva las puntuaciones e identificadores sin textos. El programa requiere NumPy, ONNX Runtime y `tokenizers` en un entorno temporal, así como los archivos del modelo y conjuntos descritos; no añade dependencias al proyecto.

## Protocolo: votación KNN con varios vecinos

Se compararán, en los mismos datos, KNN con `K=3`, `5` y `7`. Cada vecino votará por su categoría; si hay empate en el primer puesto, el método se abstendrá. La puntuación de similitud será la del vecino más próximo y el margen será la diferencia entre el número de votos de las dos categorías más votadas, dividido por K. Para cada valor de K se seleccionarán en calibración los umbrales de similitud y margen que produzcan más decisiones y cumplan al menos cuatro decisiones, 95 % de precisión y 20 % de cobertura de conocidas; en caso de empate se elegirán los umbrales mayores. Si no existen, ese valor de K se abstendrá.

La muestra externa `test` y MASSIVE, ya observadas, solo se usarán como diagnóstico. Comparar varias opciones sobre la misma calibración también introduce ajuste: aunque alguna alcance los objetivos en esos datos, hará falta una evaluación nueva y separada antes de darla por validada.

Con [el prototipo](../prototipos/hu12-knn-varios-vecinos.py), ninguna de las tres opciones obtuvo umbrales válidos en calibración. Por tanto, las tres se abstienen en las muestras de diagnóstico; no hay precisión entre decisiones calculable. Las puntuaciones y los identificadores, sin textos, están en los [resultados](hu12-exploracion-knn-varios-vecinos.json).

## Protocolo: ampliar el control de dominio

Se añadirán a las reglas originales los términos ingleses `debug` y `fix` para depuración y `pytest` para pruebas; si las reglas coinciden en varias categorías, se abstendrán. Para reforzar el control semántico se añadirán como referencias negativas cinco identificadores de la partición `train` de MASSIVE por cada una de las ocho intenciones generales usadas anteriormente, emparejados en español e inglés (80 textos), seleccionados con semilla 44. No se utilizarán identificadores de las particiones de evaluación como referencias. Se conservan las 64 referencias de programación y las siete referencias negativas sintéticas previas.

Se calibrará la cascada sobre las 63 consultas restantes de calibración v4: elegir la separación semántica con más decisiones entre las que alcancen al menos cuatro decisiones, 95 % de precisión y 20 % de cobertura conocida; si hay empate, elegir el mayor umbral. Si no existe ninguno, las reglas no decidirán. El nivel de embeddings conservará los umbrales anteriores. Los 70 ejemplos externos y los 400 casos MASSIVE de `test` ya se han observado; servirán solo como diagnóstico, sin ajustar el umbral sobre ellos. Se registrarán los seis casos adversariales anteriores. Ninguno de estos resultados será una evaluación final independiente.

La primera variante alcanzó 20/21 aciertos en calibración y 14/14 en los ejemplos externos ya observados, pero clasificó una de las seis frases adversariales generales. Después de observar ese fallo se incorporaron las seis frases adversariales como referencias negativas, por lo que dejan de ser evaluación. La variante refinada, con 93 referencias negativas, seleccionó el umbral **0,08643842994912632**: obtuvo **19/20 decisiones correctas (95 %) y 20/56 conocidas cubiertas (35,71 %)** en calibración; en los 70 ejemplos externos ya observados obtuvo **14/14 decisiones correctas y 14/70 conocidas cubiertas (20 %)**; rechazó los 400 casos MASSIVE ya observados. Estos números no son independientes ni bastan para afirmar precisión real del 95 %. Los [resultados](hu12-exploracion-dominio-ampliado.json) incluyen identificadores y puntuaciones, sin textos externos.

## Protocolo: evaluación externa de la cascada refinada

Sin volver a ajustar reglas ni umbrales, se evaluarán ejemplos de [MiMo Coding Synthetic 5.4K](https://huggingface.co/datasets/himanshunakrani9/mimo-coding-synthetic-5k), revisión `a6b39d5a65f6eeb92d80023cc76046b942eb51a4`, licencia Apache-2.0. Se seleccionarán mediante semilla 45, a partir de identificadores ordenados, 25 instrucciones de cada una de las categorías `debugging`, `code_generation`, `test_generation` y `code_explanation`, correspondientes respectivamente a depuración, implementación, pruebas y explicación. Se evaluará únicamente el campo `instruction`, sin el código de contexto ni la respuesta. Se excluirán duplicados exactos con referencias y calibración y se informará de ellos. El conjunto es sintético, en inglés y no tiene revisión humana de etiquetas; puede contener instrucciones con varias intenciones.

Para el control fuera de dominio se seleccionarán con semilla 45, de la partición `test` de MASSIVE, 25 identificadores emparejados de cada intención `lists_createoradd`, `iot_cleaning`, `alarm_query` y `email_sendemail`, distintas de las ocho usadas previamente. Serán 200 textos en dos idiomas de 100 identificadores, no 200 observaciones independientes. Se excluirán duplicados con las referencias negativas y se guardarán solo identificadores, agregados y puntuaciones, sin los textos externos. Este control mide algunas solicitudes generales, no todos los usos fuera de dominio. Las 100 instrucciones de programación y este control se evaluarán una sola vez con la configuración fijada; cualquier ajuste posterior convertirá esta muestra en desarrollo.

En las 100 instrucciones seleccionadas, la cascada tomó **24 decisiones, de las que acertó 18 (75 %)**: cobertura del **24 %**, pero por debajo del objetivo de precisión. Por categoría tomó 10 decisiones de depuración, cinco de implementación, seis de pruebas y tres de explicación; acertó respectivamente 10, una, seis y una. Se abstuvo en los 200 textos del nuevo control MASSIVE. No se encontraron duplicados exactos en las comprobaciones previstas. El [registro](hu12-evaluacion-cascada-mimo.json) conserva hashes, identificadores y puntuaciones; las etiquetas son sintéticas y no han sido revisadas por una persona. Esta variante no cumple los objetivos y no se adopta.

## Protocolo: evitar la señal ambigua «error»

En la muestra MiMo, seis decisiones erróneas contenían la palabra `error` en instrucciones de implementación o explicación. Para la siguiente iteración se retirará únicamente esa coincidencia genérica de depuración; se mantendrán las demás reglas, `debug`, `fix`, `pytest` y las referencias de dominio. El filtro de embeddings no cambia. Se comprobarán los conjuntos ya observados y se recalibrará el control solo con calibración v4; MiMo pasa a ser desarrollo. Si la variante parece prometedora, se reservarán datos nuevos antes de considerarla validada.

Con las [reglas revisadas](../prototipos/hu12-reglas-dominio-v2.cjs), el umbral recalibrado fue **0,04136040040915906**. La cascada obtuvo 19/20 decisiones correctas y 20/56 conocidas cubiertas en calibración. En los datos de desarrollo ya observados acertó 18/18 decisiones sobre 70 ejemplos de py-harness y 24/24 sobre los primeros 100 de MiMo; rechazó los 400 casos MASSIVE anteriores y los 200 del primer control MiMo. Estas muestras ya se usaron para decidir cambios y **no son validación independiente**. El [registro](hu12-exploracion-reglas-v2.json) conserva las puntuaciones e identificadores sin textos.

## Protocolo: comprobación reservada de las reglas revisadas

Sin volver a cambiar reglas ni umbrales, se seleccionarán con semilla 46 otras **50 instrucciones por cada una de las cuatro categorías MiMo** ya mapeadas, excluyendo los 100 identificadores del ensayo anterior y los duplicados exactos con referencias o calibración. Se volverá a usar únicamente `instruction`. También se tomarán 25 identificadores emparejados por intención de `lists_remove`, `news_query`, `transport_query` e `iot_coffee` de la partición `test` de MASSIVE, distintas de las doce intenciones empleadas anteriormente: 200 textos en dos idiomas de 100 identificadores. Se excluirán coincidencias con las referencias negativas.

Se registrarán precisión entre todas las decisiones tomadas —incluidas las decisiones indebidas sobre casos generales—, cobertura de las conocidas y resultados por categoría e idioma. Los conjuntos son sintéticos o de asistentes generales, no representan tráfico real de AURA; MiMo está en inglés y sus etiquetas no tienen revisión humana. Las versiones en dos idiomas de MASSIVE no son observaciones independientes. Se guardarán identificadores, agregados y puntuaciones, sin textos externos. Si se modifica el método tras observar estos resultados, esta muestra pasará a ser desarrollo.

La cascada tomó **64 decisiones y acertó 58 (90,63 %)** sobre las 200 instrucciones MiMo; cubrió el **32 %** de conocidas. Se abstuvo en los 200 textos MASSIVE. Por categoría, acertó 31/32 decisiones de depuración, 0/3 de implementación, 25/25 de pruebas y 2/4 de explicación. No se hallaron duplicados exactos en las comprobaciones previstas. El [resultado](hu12-evaluacion-cascada-mimo-v2.json) conserva identificadores, puntuaciones y hashes. Dos supuestos errores corresponden a instrucciones que piden expresamente pruebas, pero el conjunto etiqueta como generación de código; se mantienen las etiquetas originales y las cifras sin corregir. En todo caso, la precisión observada no alcanza el objetivo del 95 %.

## Protocolo: reglas con intención explícita

Para reducir los errores observados se limitarán `debug` y `fix` al comienzo de la solicitud, opcionalmente precedidos de `please`, y se añadirá `explain` como señal de explicación. Si aparecen señales de más de una categoría, la regla se abstendrá. Se mantienen las referencias y la calibración del control de dominio; el filtro de embeddings no cambia. Las muestras MiMo anteriores pasan a ser desarrollo y no se modificarán sus etiquetas. Se registrará la calibración antes de usar ejemplos reservados nuevos.

La variante tomó 21 decisiones en calibración, con 20 aciertos, y obtuvo 62 aciertos de 68 decisiones (91,18 %) sobre las 200 instrucciones MiMo ya observadas. Se abstuvo en los 200 textos generales de ese ensayo. No alcanza el objetivo de precisión. El [registro](hu12-exploracion-reglas-v3.json) conserva las puntuaciones e identificadores; no es una evaluación independiente.

## Protocolo: KNN con control semántico de dominio

Para medir el nivel de embeddings por separado, se comparará el KNN de un vecino sobre las 357 referencias de programación con las 93 referencias negativas ya preparadas. La puntuación de dominio será la máxima similitud con programación menos la máxima similitud con una referencia negativa; el margen de categoría será la diferencia entre las dos mejores categorías de programación. Se añadirán a calibración cinco identificadores emparejados de la partición `train` de MASSIVE por cada una de las ocho intenciones anteriores, elegidos con semilla 46 y excluyendo las referencias negativas (80 textos). Se combinarán con las 63 consultas restantes de calibración v4.

Se elegirán los umbrales de dominio y de margen que den más decisiones con al menos cuatro decisiones, 95 % de precisión y 20 % de cobertura conocida; en caso de empate, se elegirán los mayores. Si no existen, el nivel se abstendrá. Las muestras MiMo, py-harness y MASSIVE de `test` ya observadas servirán solo como diagnóstico; se medirá la precisión del nivel KNN sin usar las reglas ni la salida de la cascada. Las etiquetas sintéticas y los idiomas limitados impiden extrapolar estos resultados a producción.

El [prototipo](../prototipos/hu12-knn-dominio.py) seleccionó separación de dominio **0,15710753684800904** y margen **0,12600033661598187**. En calibración acertó 14/14 decisiones y cubrió 14/56 conocidas. Sin embargo, en los conjuntos ya observados acertó **22/26** decisiones en py-harness y **9/12** en MiMo; además, clasificó erróneamente un caso general en cada uno de los dos controles MASSIVE. Por ello no cumple el objetivo de precisión en estos diagnósticos. El [registro](hu12-exploracion-knn-dominio.json) conserva identificadores, puntuaciones y agregados sin textos.

## Protocolo: calibración con consultas externas

Se separarán de la partición de entrenamiento py-harness 15 ejemplos por cada categoría, seleccionados con semilla 47, para incorporarlos a calibración sin usarlos como referencias. Se mantendrán las 64 referencias de programación v4, las referencias negativas y las consultas de calibración anteriores. Se comprobarán duplicados exactos y se elegirá el umbral con el mismo criterio de precisión, cobertura y desempate del ensayo anterior. Las muestras `test` de py-harness, MiMo y MASSIVE ya han sido observadas; servirán solo para descartar configuraciones, no como prueba independiente ni como criterio para ajustar el umbral.

El [prototipo](../prototipos/hu12-knn-calibracion-externa.py) seleccionó separación **0,15710753684800904** y margen **0,12412996502139795**: en calibración acertó 31/32 decisiones y cubrió 32/116 conocidas. En los datos de desarrollo ya observados acertó **21/25** decisiones en py-harness y **11/16** en MiMo; además clasificó un caso general en cada control MASSIVE. La precisión de contraste no alcanza el 95 %. El [registro](hu12-exploracion-calibracion-externa.json) no contiene textos externos.

## Protocolo: proyección supervisada y KNN

Se probará una proyección lineal de los embeddings de MiniLM aprendida con las referencias de entrenamiento de la iteración anterior. Se entrenará una regresión logística multinomial de cuatro clases con pesos equilibrados, inicialización a cero, descenso de gradiente completo, regularización L2 0,001, paso 0,5 y 1.000 iteraciones. Se usará el vector de cuatro puntuaciones resultante como representación para KNN con un vecino. La separación de dominio seguirá calculándose en los embeddings originales frente a las referencias negativas; el margen entre categorías se calculará en la representación proyectada.

Las particiones de entrenamiento, calibración y diagnóstico, y la selección de umbrales, serán las mismas del ensayo anterior. Los conjuntos `test` ya se han observado y solo permiten descartar la variante, no validarla. No se usará la partición `gold` para el ajuste. Si funciona en desarrollo, se necesitará una evaluación nueva y separada antes de adoptar el método.

## Reproducibilidad y artefactos

Los [resultados completos](hu12-resultados-embeddings.json) registran revisiones exactas, SHA-256, tamaños, puntuaciones y etiquetas, sin prompts reales. El programa experimental está en la rama local `prototype/hu12-t01-clasificacion`, commit `57199a2`, archivo `src/chat/prototipo-hu12-embeddings.py`; se ejecutó con `tokenizers` 0.23.3 y `huggingface-hub` 2.6.0 en un entorno temporal, sin añadir dependencias a la extensión. Recibe como argumento la ruta al corpus y descarga las revisiones fijadas en su código; `--offline --model minilm` o `--offline --model e5` repite cada candidato en un proceso separado tras descargarlo. El tiempo de descarga y la creación inicial de la caché quedan fuera de las latencias.

El [ADR-006](../adr/006-enrutador-multinivel.md) elige MiniLM para el diseño. Para habilitar decisiones automáticas siguen faltando ejemplos independientes y multilingües, revisión de etiquetas, validación de umbrales y comprobación del tamaño y consumo final en la implementación de HU12-T02.
