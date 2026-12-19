# ADR-006: Enrutador multinivel con degradación elegante

## Estado

Sustituido por [ADR-012](012-enrutador-multinivel-experimental.md)

## Requisitos relacionados

- RF-08, RNF-08, RNF-12

## Contexto

El modo auto debe clasificar la consulta y elegir proveedor y modelo según coste y capacidades, encadenando tres niveles: reglas por palabras (nivel 0), embeddings con KNN (nivel 1) y un LLM local (nivel 2) (RF-08, RNF-08). Los niveles 1 y 2 necesitan un runtime de modelos que funcione en el equipo del desarrollador, sin enviar el prompt fuera. Embeber un LLM completo en la extensión haría el paquete enorme.

## Opciones consideradas

- **`onnxruntime` con un modelo de embeddings pequeño empaquetado (nivel 1) y Ollama como runtime opcional (nivel 2)**: el nivel 1 funciona sin instalar nada más y el nivel 2 solo se activa si el usuario ya tiene Ollama. Depende de un runtime externo para el nivel 2.
- **LLM local embebido en la extensión**: no exige instalar nada, pero hace el paquete muy pesado y consume recursos del editor.
- **Clasificar con un LLM de un proveedor externo**: sencillo, pero añade coste a cada petición, contradice RNF-12 y envía el prompt a un tercero antes de decidir.

## Decisión

El diseño encadena los tres niveles y se detiene en el primero que decide con suficiente confianza. El nivel 0 usa reglas por palabras; el nivel 1 calcula embeddings con ONNX Runtime y clasifica con KNN; el nivel 2 usa un LLM local mediante Ollama de forma opcional. Si ningún nivel puede decidir, se conserva la pareja seleccionada manualmente (RF-07). Los tres niveles forman la arquitectura requerida por RF-08 y RNF-08; este ADR de diseño no afirma que estén implementados o preparados para decidir automáticamente.

Se elige **`Xenova/paraphrase-multilingual-MiniLM-L12-v2`**, revisión `2c4055b12046f11709e9df2c122e59ffbdc2f900`, cuantizado en ONNX, como modelo del nivel 1 para el diseño y la implementación posterior. La elección se basa en las [mediciones de calidad, latencia y tamaño](../investigacion/hu12-evaluacion-embeddings.md): sus archivos de modelo y tokenizador usados ocupan 135.391.039 bytes; en VS Code 1.95 con AURA activa y tokenizador JavaScript, tres procesos registraron 431,67–432,26 MB de RSS máximo y un P95 de 1,95–2,04 ms para 40 consultas. Las cifras se refieren a una máquina y no incluyen todos los archivos del paquete o procesos del editor.

La calidad aún no habilita decisiones automáticas: el filtro combinado acertó 3/4 decisiones y cubrió 4/70 consultas conocidas en una muestra externa sintética. Se elige MiniLM como base concreta del diseño, **no se declara validado para producción**. HU12-T02 deberá conservar la selección manual hasta que la configuración que se vaya a usar alcance los objetivos acordados de al menos 95 % de precisión entre decisiones y 20 % de cobertura de conocidas, con datos adecuados y revisión de etiquetas. Los umbrales experimentales y los criterios de abstención de cada nivel están en el [diseño](../hu12-diseno-enrutamiento.md#secuencia-y-umbrales).

## Consecuencias

- El nivel 1 está diseñado para funcionar localmente sin APIs externas; su implementación y empaquetado corresponden a HU12-T02.
- El nivel 2 se plantea solo con un modelo de Ollama instalado en local. Su umbral propuesto es 0,95 sobre la puntuación de la categoría, pero aún no está calibrado ni habilitado para decisiones; hay que avisar de qué nivel decide cada petición para reflejarlo en el historial (RF-15).
- Los umbrales medidos son experimentales y no acreditan los objetivos de calidad; la selección manual es el respaldo mientras no se validen las decisiones automáticas.
- El tamaño final empaquetado, las dependencias, la equivalencia del tokenizador y el comportamiento en otros equipos deberán comprobarse en la implementación.
