# ADR-012: Enrutador multinivel con activación experimental opcional

## Estado

Propuesto. Al aceptarse, sustituye al [ADR-006](006-enrutador-multinivel.md), que pasará a `Sustituido por ADR-012`. Lo implementan HU12-T02 (#77, PR #123) y su seguimiento #122 (PR #126).

## Requisitos relacionados

- RF-07, RF-08, RF-15
- RNF-08, RNF-12

## Contexto

El [ADR-006](006-enrutador-multinivel.md) fija el enrutador de tres niveles y el modelo del nivel 1, y exige conservar la selección manual hasta que la configuración alcance al menos un 95 % de precisión entre decisiones y un 20 % de cobertura de consultas conocidas. No prevé ninguna forma de usar los niveles antes de esa validación.

Al implementar HU12-T02 aparecen tres hechos que el ADR-006 no recoge:

- **Validación.** Validar los umbrales necesita datos reales o un conjunto etiquetado y revisado por el equipo, que aún no existe. Sin ninguna forma de activar los niveles, el modo **Auto** no se puede probar en el editor ni recoger datos con los que validarlo.
- **Umbrales.** La similitud de cada consulta varía hasta 0,04 entre arquitecturas con el mismo modelo y el mismo procedimiento (medición de la #122 en `docs/investigacion/hu12-runtime-nivel1.md`, PR #126), así que los umbrales deben validarse en cada plataforma soportada.
- **Empaquetado.** El ADR-006 habla de un modelo de embeddings empaquetado, pero los archivos de MiniLM ocupan 135 MB y el runtime nativo añade binarios por plataforma.

## Opciones consideradas

- **Mantener el ADR-006 sin excepciones**: el enrutador siempre se abstiene hasta la validación. Cumple el objetivo de calidad, pero el modo **Auto** no se puede usar ni probar, y no hay forma de recoger datos de uso.
- **Activar las decisiones automáticas por defecto**: el modo **Auto** funciona para todos, pero con umbrales sin validar. Contradice el objetivo de calidad y puede enviar consultas a un modelo de una gama equivocada sin que el usuario lo haya pedido.
- **Activación experimental opcional, desactivada por defecto**: por defecto se comporta como pide el ADR-006. Quien quiera probar el modo **Auto** lo activa a sabiendas en los ajustes, y la conversación indica en cada respuesta qué nivel decidió.

Para distribuir el modelo del nivel 1:

- **Empaquetarlo en la extensión**: funciona sin conexión desde el primer uso, pero añade 135 MB a todas las instalaciones, también a las de quien nunca activa el modo **Auto**.
- **Descargarlo bajo demanda**: solo lo descarga quien activa el modo **Auto** experimental. Exige fijar la revisión y comprobar la integridad, y el nivel 1 no está disponible hasta que termina la descarga.

## Decisión

Se mantiene el diseño del ADR-006:

- **Cadena.** El enrutador encadena las reglas (nivel 0), los embeddings con KNN (nivel 1) y un LLM local con Ollama, opcional (nivel 2). Se detiene en el primer nivel que decide y, si ninguno decide, conserva la pareja seleccionada manualmente (RF-07).
- **Modelo del nivel 1.** `Xenova/paraphrase-multilingual-MiniLM-L12-v2`, revisión `2c4055b12046f11709e9df2c122e59ffbdc2f900`, cuantizado en ONNX.
- **Objetivos de calidad.** Siguen siendo al menos un 95 % de precisión y un 20 % de cobertura, con datos adecuados y etiquetas revisadas, para que los niveles decidan por defecto.

Se añaden estas decisiones:

1. **Activación experimental.** Los niveles solo deciden si el usuario activa el ajuste `aura.routing.experimental`, que está desactivado por defecto. Con el ajuste desactivado, la opción **Auto** del chat aparece desactivada con el motivo, el enrutador no se consulta y cada envío usa la pareja manual, como exige el ADR-006. Con el ajuste activado, la conversación indica la pareja y el nivel de cada envío, y el historial los registra (RF-15). El ajuste se describe como experimental en la configuración.
2. **Activación por defecto.** Que los niveles decidan por defecto exige un ADR nuevo, con la validación que alcance los objetivos de calidad en las plataformas soportadas.
3. **Runtime del nivel 1.** `onnxruntime-node`, con un hilo de cálculo. Se descartó `onnxruntime-web` (WebAssembly) porque superaba el límite de memoria (comparación de la #122 en `docs/investigacion/hu12-runtime-nivel1.md`, PR #126).
4. **Distribución del modelo.** El modelo no va dentro de la extensión. La primera vez que el modo **Auto** experimental lo necesita, se descarga de la revisión fijada al almacenamiento global de la extensión, y se comprueban el tamaño y el SHA-256 de cada archivo. Solo se descargan archivos del modelo: ningún prompt sale del equipo para clasificarlo. Mientras falta, o si la descarga falla, el nivel 1 se abstiene y ningún envío espera.

## Consecuencias

- **Por defecto:** nadie recibe decisiones automáticas sin validar ni descarga el modelo si no activa el ajuste.
- **Con el ajuste activado:** el modo **Auto** se puede probar en el editor, y el historial registra las parejas y los niveles con los que analizar su comportamiento.
- **Quien activa el ajuste** acepta decisiones con umbrales sin validar. La pareja manual sigue siendo el respaldo cuando ningún nivel decide.
- **Primera vez sin conexión:** el nivel 1 necesita conexión la primera vez y no está disponible hasta que termina la descarga, de unos 135 MB.
- **Pendiente:** el paquete de la extensión deberá publicarse por plataforma por los binarios de `onnxruntime-node`, y los umbrales deberán validarse en cada plataforma soportada antes de cualquier activación por defecto.
