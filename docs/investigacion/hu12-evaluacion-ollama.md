# HU12-T01: ensayo exploratorio del nivel local con Ollama

## Objetivo y procedimiento

Comprobar si una configuración pequeña del nivel 2 distingue las intenciones y se abstiene cuando corresponde. Se usó `qwen2.5:0.5b` de [Ollama](https://ollama.com/library/qwen2.5:0.5b-instruct), modelo cuantizado de aproximadamente 398 MB, con Ollama 0.40.15 en macOS arm64 (Apple M5). Se ejecutó un servidor aislado en localhost y se almacenó el modelo en una carpeta temporal; solo recibió las 16 consultas inventadas de calibración de [hu12-consultas-sinteticas-v2.json](hu12-consultas-sinteticas-v2.json).

El prototipo solicitó JSON con una de las cuatro categorías o `abstencion`, temperatura 0, semilla 42 y máximo 40 tokens de salida. El esquema restringe la salida a esas etiquetas; no devuelve una puntuación de confianza. El programa está en la rama local experimental `prototype/hu12-t01-clasificacion`, commit `1246804`, archivo `src/chat/prototipo-hu12-ollama.py`. Los [resultados](hu12-calibracion-ollama.json) contienen etiquetas y tiempos, sin datos reales.

## Resultado y decisión

Las 16 respuestas fueron `depuracion`: acertó 3/16 y falló las otras 13, incluidas las cuatro entradas que requerían abstención. La primera petición tardó 1.076,47 ms, incluida la carga; la mediana de las 15 siguientes fue 74,69 ms. Son medidas de extremo a extremo en este equipo y configuración, no un límite de latencia ni una evaluación representativa. El esquema JSON o el orden de las categorías pueden influir; este ensayo no permite atribuir la causa ni generalizar a otros prompts o modelos.

**No se adopta esta configuración del nivel 2.** Una salida con formato válido no demuestra que la clasificación sea correcta, ni justifica un umbral de confianza. Hasta que otro procedimiento supere una evaluación independiente y se acuerde con HU12-T02, el diseño debe tratar este nivel como no disponible y continuar con la selección manual cuando el nivel anterior no decida. El servidor temporal se detuvo al terminar.
