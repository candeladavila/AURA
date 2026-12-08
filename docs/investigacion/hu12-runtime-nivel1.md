# HU12 (#122): runtime del nivel 1 en Node

Comparación de los dos runtimes de ONNX para ejecutar el modelo del nivel 1 dentro de la extensión, hecha el 8 de diciembre de 2026 antes de implementar la #122. Es una prueba desechable, fuera del repositorio, con consultas sintéticas y sin datos de usuario.

## Configuración

- Modelo `Xenova/paraphrase-multilingual-MiniLM-L12-v2`, revisión `2c4055b12046f11709e9df2c122e59ffbdc2f900`, `onnx/model_quantized.onnx` (118.308.126 bytes, SHA-256 `66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc`), `tokenizer.json` (SHA-256 `b60b6b43406a48bf3638526314f3d232d97058bc93472ff2de930d43686fa441`) y `tokenizer_config.json` (SHA-256 `3f5961b9ac86288cccdb97f32fb848d6187c78e1603958c53f3ea1f296b7d8a2`). Los tres coinciden con los de la [evaluación de HU12-T01](hu12-evaluacion-embeddings.md).
- Tokenizador `@huggingface/tokenizers` 0.2.0, truncado a 128 tokens, media de vectores con máscara y similitud coseno, como en HU12-T01.
- Un hilo de cálculo. Linux x64, Node.js 24.19.0, fuera de VS Code.
- 64 referencias y 40 consultas de evaluación del [corpus v4](hu12-consultas-sinteticas-v4.json), con el filtro combinado del diseño (similitud ≥ 0,6765 y margen ≥ 0,2415).

## Resultado

| | `onnxruntime-web` 1.31.1 (WebAssembly) | `onnxruntime-node` 1.31.1 (nativo) |
| :--- | ---: | ---: |
| Pico de memoria del proceso | 850–950 MB | 539 MB |
| Mediana / P95 por consulta | 15 / 18 ms | 6,5 / 8 ms |
| Carga del modelo y el tokenizador | 1,0–1,5 s | 0,9 s |
| Decisiones (correctas / tomadas, de 32 conocidas) | 7 / 7 | 7 / 7 |

Con WebAssembly, crear la sesión del modelo añade unos 470 MB y no baja con ninguna de las opciones probadas (sin optimización del grafo, sin arena de memoria, sin pre-empaquetado de pesos). Supera el límite provisional de 750 MB del proceso, así que la #122 usa el runtime nativo. `onnxruntime-node` incluye los binarios de CPU de Windows, macOS y Linux (unos 295 MB en `node_modules`, de 25 a 87 MB por plataforma); su script de instalación solo descarga binarios si se pide CUDA.

## Medición dentro de VS Code

Con la implementación de la #122 (`createMiniLmLevel`) cargada en el host de extensiones de VS Code 1.95.0 (Electron 32.2.1, Node.js 20.18.0), en el mismo equipo Linux x64, con el modelo ya descargado:

| Medida | Resultado |
| :--- | ---: |
| Memoria del host de extensiones antes de cargar el nivel 1 | 133 MB |
| Pico de memoria del host de extensiones | 450 MB |
| Carga del modelo y vectores de las 64 referencias | 1,7 s |
| Mediana / P95 por consulta (40 consultas de evaluación) | 6,3 / 8,8 ms |
| Decisiones (correctas / tomadas, de 32 conocidas) | 7 / 7 |

El pico queda por debajo del límite provisional de 750 MB y la latencia por debajo de los 2 s del nivel 2. La carga ocurre en segundo plano: mientras dura, el nivel 1 se abstiene y ningún envío espera.

## Diferencias entre equipos

Con los dos runtimes, la similitud de cada consulta difiere hasta 0,03–0,04 de la registrada en HU12-T01 (macOS ARM64, ONNX Runtime 1.32.0 en Python), aunque el procedimiento y los archivos son los mismos. La causa más probable son los cálculos en int8 del modelo cuantizado, que no dan exactamente el mismo resultado en cada arquitectura. La categoría más cercana coincide en las 40 consultas, pero el margen cambia lo suficiente para que una consulta cerca del umbral decida en un equipo y no en otro. Los umbrales experimentales deben validarse en las plataformas soportadas antes de activar decisiones automáticas.
