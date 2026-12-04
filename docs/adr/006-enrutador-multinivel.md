# ADR-006: Enrutador multinivel con degradación elegante

## Estado

Propuesto

## Requisitos relacionados

- RF-08, RNF-08, RNF-12

## Contexto

El modo auto debe clasificar la consulta y elegir proveedor y modelo según coste y capacidades, encadenando tres niveles: reglas por palabras (nivel 0), embeddings con KNN (nivel 1) y un LLM local (nivel 2) (RF-08, RNF-08). Los niveles 1 y 2 necesitan un runtime de modelos que funcione en el equipo del desarrollador, sin enviar el prompt fuera. Embeber un LLM completo en la extensión haría el paquete enorme.

## Opciones consideradas

- **`onnxruntime` con un modelo de embeddings pequeño empaquetado (nivel 1) y Ollama como runtime opcional (nivel 2)**: el nivel 1 funciona sin instalar nada más y el nivel 2 solo se activa si el usuario ya tiene Ollama. Depende de un runtime externo para el nivel 2.
- **LLM local embebido en la extensión**: no exige instalar nada, pero hace el paquete muy pesado y consume recursos del editor.
- **Clasificar con un LLM de un proveedor externo**: sencillo, pero añade coste a cada petición, contradice RNF-12 y envía el prompt a un tercero antes de decidir.

## Decisión

El enrutador encadena los tres niveles y se detiene en el primero que decide con suficiente confianza. El nivel 0 son reglas por palabras. El nivel 1 calcula embeddings con `onnxruntime` y un modelo pequeño empaquetado, y clasifica con KNN. El nivel 2 consulta un LLM local mediante Ollama y es opcional: si no está disponible, el enrutador se queda en el nivel 1, y si este no decide con confianza, se usa el modelo seleccionado manualmente (RF-07).

El modelo de embeddings concreto queda abierto y se elige con una medición real de calidad, latencia y tamaño, según RNF-12.

## Consecuencias

- El modo auto funciona sin dependencias externas hasta el nivel 1.
- El nivel 2 queda disponible solo para quien tenga Ollama, y hay que avisar al usuario de qué nivel ha decidido cada petición, para que el historial lo refleje (RF-15).
- Hay que definir qué mide «confianza suficiente» en cada nivel y el conjunto de ejemplos para el KNN.
- La elección del modelo de embeddings debe quedar anotada en este ADR o en uno nuevo cuando se mida.
- Hay que valorar el tamaño que añade el modelo empaquetado al paquete de la extensión.
