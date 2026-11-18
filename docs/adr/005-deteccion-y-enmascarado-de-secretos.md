# ADR-005: Detección local por patrones y mapeo cifrado con caducidad

## Estado

Propuesto

## Requisitos relacionados

- RF-11, RF-12, RF-13
- RNF-01, RNF-13

## Contexto

Los secretos del prompt deben ocultarse antes de salir del equipo (RF-11), y el usuario debe poder ver el valor real en la respuesta (RF-12). El valor real no puede aparecer en texto plano en logs, informes, incidencias ni historial (RNF-01). Hay que decidir cómo se detecta, dónde vive el mapeo entre marcador y valor, y cuánto tiempo.

## Opciones consideradas

- **Catálogo propio de expresiones regulares con comprobación de entropía**: funciona sin salir del equipo, cubre tipos conocidos (AWS, GitHub, JWT, claves privadas) y detecta claves genéricas por entropía. Hay que mantenerlo. Se puede partir de las reglas de gitleaks (licencia MIT), importándolas como datos sin ejecutar el binario.
- **Ejecutar gitleaks o detect-secrets**: aporta reglas ya hechas, pero añade un binario o dependencia externa por plataforma.
- **Detectar con un LLM**: queda descartado, porque el secreto tendría que salir del equipo para detectarlo.
- **Mapeo solo en memoria**: es lo más seguro, pero tras reiniciar VS Code el historial muestra solo marcadores y pierde utilidad.
- **Mapeo persistido y cifrado con caducidad**: mantiene el historial legible a costa de que el secreto real viva más tiempo en el equipo.

## Decisión

La detección usa un catálogo propio de expresiones regulares por tipo de secreto, con entropía para claves genéricas, y se ejecuta siempre en local antes del envío. Cada secreto se sustituye por un marcador, y el prompt que se guarda en SQLite y se envía al proveedor ya va enmascarado.

El mapeo entre marcadores y valores reales se guarda cifrado en `SecretStorage` (ADR-004), ligado a cada chat. Se borra a los 30 días desde la última actividad del chat, al eliminar el chat y al eliminar la cuenta. Pasado ese plazo, los marcadores de ese chat quedan sin resolver. El plazo es fijo y no configurable.

El usuario es informado en tres puntos (RNF-13): el informe de RF-13 que acompaña a la respuesta indica hasta qué fecha es recuperable el valor, un aviso la primera vez que se enmascara un secreto explica que se guarda cifrado en el llavero del equipo, y el panel de historial ofrece borrar el mapeo de un chat de forma inmediata.

## Consecuencias

- Los valores reales nunca llegan a SQLite, logs, informes, incidencias ni historial, y las incidencias de secreto (RF-14) solo guardan el tipo de secreto y el usuario.
- El secreto real permanece cifrado en el equipo hasta 30 días tras la última actividad del chat, lo que aumenta la superficie de ataque respecto a un mapeo solo en memoria. Está justificado por la utilidad del historial.
- Hay que mantener el catálogo de patrones y medir los falsos positivos y negativos.
- Hay que implementar un proceso que borre los mapeos caducados al arrancar la extensión y de forma periódica.
- RNF-13 se añade al DGR con esta decisión.
