# HU12-T01: diseño inicial del enrutamiento automático

**Estado:** diseño de HU12-T01; implementación y validación de decisiones automáticas pendientes en HU12-T02. Requisitos RF-08, RNF-08 y RNF-12; decisiones relacionadas: [ADR-006](adr/006-enrutador-multinivel.md), sustituido por el [ADR-012](adr/012-enrutador-multinivel-experimental.md), y [ADR-011](adr/011-optimizacion-local-de-prompts.md).

## Decisiones provisionales de producto

Candela ha confirmado el 6 de diciembre de 2026 que se prioriza evitar decisiones erróneas: si un nivel no tiene confianza suficiente, se pasa al siguiente o se usa la selección manual. También ha fijado dos presupuestos provisionales para la evaluación: hasta 150 MB para los archivos del modelo y tokenizador, sin incluir el runtime, y hasta 750 MB de memoria del proceso. Ambos deben verificarse en Node y VS Code antes de considerarlos cumplidos por la extensión.

La [medición en VS Code 1.95](investigacion/hu12-evaluacion-embeddings.md#medición-en-el-anfitrión-de-extensiones-de-vs-code) con MiniLM y AURA activada registró un pico de 755,60–755,84 MB en tres procesos con el tokenizador nativo. Una [alternativa JavaScript](investigacion/hu12-evaluacion-embeddings.md#alternativa-de-tokenizador-en-vs-code) redujo los picos a 431,67–432,26 MB y coincidió en los identificadores de 175 ejemplos; hace falta ampliar la verificación de equivalencia y probar otras condiciones. El tamaño de modelo y tokenizador medido fue de 135,39 MB, sin el runtime. Son resultados de prototipo, no una garantía de consumo de la extensión final.

Para el nivel de embeddings ha fijado además objetivos provisionales de al menos **95 % de precisión entre decisiones tomadas** y **20 % de cobertura entre consultas de categoría conocida**. Las entradas que requieren abstención y reciben categoría cuentan como decisiones incorrectas. Estos objetivos deben contrastarse con un conjunto suficientemente amplio: alcanzarlos en unos pocos ejemplos no demuestra que se alcancen en producción.

## Alcance e interfaz

El enrutador recibe el prompt original ya enmascarado y las parejas disponibles. No recibe el mapeo ni credenciales. El contrato existente `ChoosePair` devuelve asíncronamente una pareja disponible y el nivel que decidió, o nada. Si devuelve nada, falla o devuelve una pareja fuera de la lista, `resolveAutoPair` utiliza la pareja manual; véase [`pairChooser.ts`](../src/chat/pairChooser.ts). La selección se realiza antes de optimizar, de acuerdo con la propuesta del ADR-011.

La clasificación debe ejecutarse localmente. El nivel 2 solo usa Ollama local si está disponible; no debe llamar a un proveedor externo ni registrar prompts o secretos. Los marcadores de enmascarado deben tratarse como opacos. Si no queda ninguna pareja disponible, el llamador debe avisar y conservar el prompt en vez de enviar a una pareja inexistente.

## Trabajo paralelo consultado

Revisión de PR abiertas el 5 de diciembre de 2026; sus propuestas no forman parte de `develop` hasta que se integren:

| PR | Relación con HU12-T01 |
| :--- | :--- |
| [#106](https://github.com/candeladavila/AURA/pull/106) | Propone la interfaz del optimizador y el orden enmascarado → enrutado → optimizado → envío. Señala que la posición está pendiente de acuerdo con HU12-T02 y HU10-T04 y que el código actual aún resuelve la pareja antes de enmascarar. |
| [#88](https://github.com/candeladavila/AURA/pull/88) | Propuesta de transporte para cinco proveedores: direcciones y protocolos proceden del catálogo y la extensión mantiene las credenciales. Está en borrador y pendiente del catálogo de #85. |
| [#107](https://github.com/candeladavila/AURA/pull/107) | Pruebas de integración de la selección manual y del envío enmascarado; no implementa el modo auto. |
| [#89](https://github.com/candeladavila/AURA/pull/89) | Pruebas base de optimización y privacidad; está en borrador a la espera del optimizador. |
| [#109](https://github.com/candeladavila/AURA/pull/109) | Comprobación de conectividad de cinco proveedores; Groq y DeepSeek quedan pendientes de incorporación al catálogo por #85. |

El [acuerdo con HU12-T02](hu05-modulo-optimizacion.md#acuerdo-con-hu12-t02) conserva la interfaz `ChoosePair` y clasifica el original enmascarado. El flujo previsto es comprobar la pareja manual → enmascarar y guardar → `resolveAutoPair` en modo auto → optimizar → enviar. La integración del optimizador ya existe; la selección automática sigue pendiente de HU12-T02.

## Categorías para evaluar

El ensayo inicial distingue **depuración**, **implementación**, **pruebas** y **explicación**. Son categorías de intención, no una medida directa de dificultad, calidad o coste. Una consulta con varias intenciones o sin información suficiente debe poder quedar sin clasificar. Las categorías y etiquetas necesitan validación con ejemplos representativos y con el responsable de HU12-T02 antes de fijarlas como contrato.

## Secuencia y umbrales

1. **Nivel 0: reglas locales.** El umbral del [prototipo](investigacion/hu12-prototipo-reglas.md) exige exactamente una categoría coincidente; cero o varias producen abstención. Como estas reglas clasificaron solicitudes generales, se consideran no disponibles para decisiones automáticas hasta validar también su control de dominio.
2. **Nivel 1: embeddings y KNN.** El diseño usa MiniLM multilingüe cuantizado y `K=1`, con similitud coseno y referencias etiquetadas. El filtro experimental exige simultáneamente similitud **≥ 0,6765026169656927** y margen frente a la mejor categoría distinta **≥ 0,24152580220061282**; en otro caso se abstiene. Estos valores son puntuaciones, no probabilidades, y están ligados al modelo, las referencias y el preprocesado de los ensayos. Su evaluación externa no alcanzó los objetivos acordados, por lo que **no habilitan el nivel para decidir automáticamente**.
3. **Nivel 2: LLM local opcional.** El criterio de diseño propuesto exige que la categoría más probable tenga una puntuación **≥ 0,95**, que sea una de las cuatro categorías y que supere a las demás opciones, incluida `abstencion`. Para un modelo de decisión compatible, [Ollama expone puntuaciones por opción](https://docs.ollama.com/capabilities/decision); solo se utilizaría un modelo instalado localmente, nunca una variante `:cloud`. Si faltan puntuaciones, son inválidas, hay empate, gana `abstencion`, el servicio falla o se supera el tiempo límite, el nivel se abstiene. La puntuación del modelo no es una probabilidad garantizada de acierto: **0,95 es un umbral provisional de diseño, no un valor calibrado**. El ensayo disponible no produjo puntuaciones y no lo valida; hasta evaluar una configuración con etiquetas fiables y al menos el 95 % de precisión observada entre decisiones, este nivel permanece deshabilitado y se usa el respaldo manual.
4. **Respaldo.** Cuando ningún nivel decide, devuelve nada para que el contrato aplique la selección manual. No se envía el prompt a otra API para clasificarlo.

Los umbrales anteriores definen el comportamiento de este diseño y no acreditan calidad de producción. Antes de activar decisiones automáticas, HU12-T02 debe comprobar la configuración elegida frente a los objetivos acordados, con precisión, cobertura y errores por categoría e idioma; si no se cumplen, se mantiene la abstención y el respaldo manual.

El [primer ensayo de Ollama](investigacion/hu12-evaluacion-ollama.md) no se adopta: el modelo devolvió la misma categoría en las 16 consultas. Un método experimental basado en el margen entre categorías alcanzó los objetivos numéricos con dos modelos [en una muestra sintética pequeña](investigacion/hu12-evaluacion-embeddings.md#evaluación-reservada-del-margen), pero aún requiere validación externa. Mientras no haya un nivel validado, se usa la selección manual.

## Selección de la pareja

La categoría por sí sola no acredita que un modelo tenga calidad suficiente. La decisión debe filtrar primero las parejas disponibles por capacidades necesarias y límites de contexto y, entre candidatas con calidad verificada para la tarea, comparar el coste estimado de entrada y salida. Las tarifas y capacidades de referencia, sus fuentes y fecha están en [modelos-precios-capacidades.md](investigacion/modelos-precios-capacidades.md); requieren actualización antes de usarse. Si faltan datos fiables para una comparación o no hay una candidata apta, se mantiene la selección manual. HU12-T02 fija la política en el apartado siguiente.

## Política de selección de HU12-T02

Acordada con el responsable de HU12-T02 el 8 de diciembre de 2026. Combina capacidades y coste (RF-08) en dos pasos:

1. **Gama según la categoría.** Depuración e implementación necesitan un modelo de **gama alta**; pruebas y explicación se atienden con uno de **gama económica**.
2. **El más barato de la gama** entre las parejas disponibles. El coste de referencia es la suma de la tarifa de entrada y la de salida por millón de tokens; en DeepSeek se toma el extremo alto (tarifa punta). Si dos parejas cuestan lo mismo, gana la primera del catálogo.

Si no hay ninguna pareja disponible de la gama necesaria, o la pareja no figura en la tabla, el enrutador no decide y se usa la pareja manual. No se cambia de gama.

| Modelo | Gama | Coste de referencia (USD por millón, entrada + salida) |
| :--- | :--- | ---: |
| `gpt-4.1` | Alta | 10 |
| `gpt-4.1-mini` | Económica | 2 |
| `claude-sonnet-5` | Alta | 12 |
| `claude-haiku-4-5-20251001` | Económica | 6 |
| `gemini-3.6-flash` | Alta | 4,50 |
| `gemini-3.5-flash-lite` | Económica | 2,80 |
| `openai/gpt-oss-120b` (Groq) | Alta | 1,04 |
| `openai/gpt-oss-20b` (Groq) | Económica | 0,53 |
| `deepseek-v4-pro` | Alta | 5,28 |
| `deepseek-flash` | Económica | 1,50 |

La gama de cada modelo es la de su proveedor: cada uno ofrece en el catálogo un modelo mayor y uno menor. Las tarifas son las de [modelos-precios-capacidades.md](investigacion/modelos-precios-capacidades.md), consultadas el 5 y el 7 de diciembre de 2026, y viven en una tabla fija del código (`src/routing/pairPolicy.ts`). Hay que actualizarlas cuando cambien; por ejemplo, Gemini 3.6 Flash sube de precio el 1 de enero de 2027.

## Activación experimental

Como ningún nivel ha alcanzado los objetivos de calidad, el modo **Auto** de HU12-T02 no toma decisiones salvo que el usuario active el ajuste `aura.routing.experimental` (desactivado por defecto). Con el ajuste desactivado, el enrutador siempre se abstiene y cada envío usa la pareja manual, como exige el [ADR-006](adr/006-enrutador-multinivel.md). Esta activación experimental no está prevista en el ADR-006: la decide el [ADR-012](adr/012-enrutador-multinivel-experimental.md), que lo sustituye. Con el ajuste activado, los niveles deciden con los umbrales de este diseño y la conversación indica la pareja y el nivel que decidió.

El nivel 1 se implementa con el KNN y los umbrales de este diseño sobre un generador de embeddings inyectable. El runtime de ONNX, el tokenizador y la distribución del modelo MiniLM llegan con la [#122](https://github.com/candeladavila/AURA/issues/122), descrita a continuación.

## Runtime del nivel 1 (#122)

El nivel 1 usa `onnxruntime-node` con el modelo y el tokenizador del ADR-006. La versión WebAssembly superaba el límite de memoria ([comparación](investigacion/hu12-runtime-nivel1.md)).

- **Distribución del modelo.** No va dentro de la extensión. La primera vez que el modo **Auto** lo necesita, con el ajuste experimental activado, se descargan de Hugging Face los tres archivos de la revisión fijada. Se comprueban su tamaño y su SHA-256, y se guardan en el almacenamiento global de la extensión. Solo se descargan archivos del modelo: nunca sale ningún prompt. Mientras se descarga, o si la descarga o la comprobación fallan, el nivel 1 se abstiene y la cadena sigue con el nivel 2.
- **Referencias.** Las 64 referencias del [corpus v4](investigacion/hu12-consultas-sinteticas-v4.json); sus vectores se calculan una vez por sesión.
- **Medición.** En VS Code 1.95 el host de extensiones pasa de 133 MB a un pico de 450 MB, y cada consulta tarda 6,3 ms de mediana y 8,8 ms en el P95 ([medición](investigacion/hu12-runtime-nivel1.md#medición-dentro-de-vs-code)).
- **Umbrales.** Los del apartado «Secuencia y umbrales». Las similitudes varían hasta 0,04 entre arquitecturas, así que deben validarse en las plataformas soportadas antes de activar decisiones automáticas.

## Entrega a HU12-T02

HU12-T02 (#77) implementa la cadena, la política de selección, el ajuste experimental y el modo **Auto** en la conversación. La #122 añade el runtime del nivel 1. Queda pendiente la validación de las decisiones automáticas.

- Implementar el contrato existente y verificar las decisiones automáticas antes de habilitarlas; el prototipo y el ADR no implementan el modo auto.
- Acordar la política concreta de selección de pareja y su validación con el responsable de HU12-T02, manteniendo el respaldo manual cuando falten datos fiables.
