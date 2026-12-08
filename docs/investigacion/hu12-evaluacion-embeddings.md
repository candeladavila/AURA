# HU12-T01: evaluación del clasificador local

Esta investigación compara modelos de embeddings para el diseño del nivel 1 del enrutador (RF-08 y RNF-12). Las pruebas se hicieron con consultas sintéticas y sin credenciales ni datos de usuario. Los resultados sirven para elegir un modelo de diseño; no demuestran que los umbrales estén listos para producción.

## Método

Se evaluaron versiones ONNX cuantizadas de MiniLM multilingüe, E5 multilingüe pequeño y DistilUSE multilingüe. Se usó KNN con un vecino, similitud coseno, truncamiento a 128 tokens y media de vectores con máscara. E5 recibió el prefijo `query: `; DistilUSE incluyó su capa de proyección oficial. Los archivos usados, revisiones y hashes están en los resultados.

El [corpus v4](hu12-consultas-sinteticas-v4.json) tiene 64 referencias, 70 consultas de calibración y 40 de evaluación, de las que 32 tienen categoría conocida y ocho requieren abstención. Los textos son sintéticos y fueron redactados por el mismo agente; no representan una muestra independiente de usuarios. Las decisiones erróneas incluyen asignar categoría a un caso que debía abstenerse.

## Evaluación reservada del margen

El margen es la diferencia entre la mayor similitud y la mejor similitud de una categoría distinta; no es una probabilidad. Los umbrales se eligieron con calibración antes de ejecutar las 40 consultas v4. Los [resultados completos](hu12-evaluacion-v4.json) conservan las puntuaciones y revisiones.

| Modelo | Umbral de margen | Decisiones correctas / tomadas | Cobertura de conocidas | Abstenciones requeridas clasificadas |
| :--- | ---: | :--- | :--- | :--- |
| MiniLM multilingüe | 0,24152580220061282 | 10/10 | 10/32 (31,25 %) | 0/8 |
| E5 multilingüe pequeño | 0,011514883905864082 | 21/27 | 24/32 (75 %) | 3/8 |
| DistilUSE multilingüe | 0,1784520156839694 | 14/14 | 14/32 (43,75 %) | 0/8 |

MiniLM y DistilUSE alcanzaron los objetivos numéricos en esta muestra pequeña; DistilUSE no tomó ninguna decisión de implementación. Diez o catorce aciertos no acreditan precisión real del 95 %. En un [control general MASSIVE](hu12-evaluacion-massive-margen.json) con 100 identificadores emparejados en español e inglés, el margen de MiniLM clasificó 5/200 textos que debían rechazarse; E5 clasificó 66 y DistilUSE ocho. El control no cubre todo el contenido fuera de dominio.

Se examinó también una combinación de los umbrales de similitud de v3 y margen de v4, ambos fijados previamente. El criterio combinado se eligió **después** de observar v4: es diagnóstico, no una evaluación reservada. En un segundo [control MASSIVE](hu12-evaluacion-massive-doble.json) rechazó 200/200 textos de 100 identificadores emparejados. En la [muestra externa py-harness](hu12-evaluacion-intents-externo.json), el filtro combinado de MiniLM acertó 3/4 decisiones y cubrió 4/70 consultas conocidas (5,71 %). La muestra es sintética, en inglés y etiquetada mediante un modelo; no prueba ausencia de errores fuera de dominio. El método no ha alcanzado de forma fiable los objetivos provisionales de 95 % de precisión y 20 % de cobertura acordados.

## Medición en el anfitrión de extensiones de VS Code

El modelo y `tokenizer.json` de MiniLM ocuparon 135.391.039 bytes, sin el runtime ni los demás archivos que pueda requerir el paquete. En macOS ARM64, tres procesos del anfitrión de extensiones de VS Code 1.95 con AURA activa y el tokenizador nativo alcanzaron un pico de 755,60–755,84 MB, por encima del límite provisional de 750 MB.

## Alternativa de tokenizador en VS Code

Con `@huggingface/tokenizers` 0.2.0 y ONNX Runtime 1.31.1 en el mismo entorno, tres procesos alcanzaron picos de **431,67–432,26 MB**. El P95 sobre 40 consultas fue de **1,95–2,04 ms** y la carga del modelo y tokenizador de 306,64–318,87 ms. Son medidas de un prototipo, en una máquina y con archivos ya disponibles; no incluyen otros procesos de VS Code ni el tamaño final distribuido. Los [resultados](hu12-medicion-vscode-tokenizerjs.json) conservan las ejecuciones.

Los identificadores de ambos tokenizadores coincidieron en 175 ejemplos, incluido uno largo, y las puntuaciones del ensayo coincidieron con la misma configuración de ONNX. Esto no demuestra equivalencia para todo texto o truncamiento. Antes de activar decisiones automáticas hay que comprobar las dependencias, el empaquetado y los objetivos de calidad en la configuración final.

## Reproducción del ensayo de embeddings

El [prototipo experimental](../prototipos/hu12-evaluar-embeddings.py) recibe el corpus como argumento y usa NumPy, ONNX Runtime, `tokenizers`, `huggingface-hub` y `safetensors` en un entorno temporal; no añade dependencias al proyecto. Para repetir la comparación v4 se usa el corpus enlazado, `--score margen --precision 0.95 --min-coverage 0.20` y la caché de modelos de las revisiones fijadas en el programa. La opción `--offline` impide descargas si los archivos ya están disponibles.

El [ADR-006](../adr/006-enrutador-multinivel.md) elige MiniLM para el diseño por sus mediciones y tamaño, manteniendo el respaldo manual. La implementación, el contraste adicional de calidad y la validación del umbral corresponden a HU12-T02.
