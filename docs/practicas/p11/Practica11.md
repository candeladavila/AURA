# Práctica 11 · Integración de un componente de IA en AURA

## 1. Funcionalidad

El chat de AURA permite pedir ayuda sobre código desde VS Code. El desarrollador selecciona un proveedor y un modelo, escribe la consulta y recibe una respuesta en la conversación. La extensión enmascara los valores sensibles antes de enviar el texto. Esta práctica utiliza la integración existente de HU09-T10 (RF-09) y el enmascarado de HU03 (RNF-01). La configuración de la credencial se rige por RNF-02.

## 2. Servicio elegido

Se elige `openai/gpt-oss-20b` servido por Groq porque ya figura en el catálogo de AURA, admite Chat Completions y puede generar explicaciones breves sobre código. El ensayo usa fragmentos sintéticos cortos y se puede ejecutar con la cuota del plan gratuito. La disponibilidad y los límites efectivos dependen de la cuenta. El formato se pide en el propio prompt porque este flujo consume texto. [Ficha del modelo](https://console.groq.com/docs/model/openai/gpt-oss-20b) · [Límites de uso](https://console.groq.com/docs/rate-limits)

## 3. API e integración

Groq recibe los prompts sintéticos tras el enmascarado de AURA. El proveedor indica que conserva metadatos de uso sin incluir entradas ni salidas y que, para inferencia, normalmente no retiene el contenido. Puede registrarlo temporalmente para investigar fallos o abusos. Por eso se limita el contexto al fragmento imprescindible. [Tratamiento de datos en GroqCloud](https://console.groq.com/docs/your-data)

| Aspecto | Contrato |
| --- | --- |
| Petición | `POST https://api.groq.com/openai/v1/chat/completions`, por HTTPS y con JSON. |
| Autenticación | `Authorization: Bearer <clave>`. La extensión lee la credencial de SecretStorage al enviar. |
| Entrada | `model: "openai/gpt-oss-20b"` y `messages: [{ role: "user", content: "<prompt enmascarado>" }]`. |
| Respuesta | Con éxito HTTP, AURA extrae el texto de `choices[0].message.content`. |
| Tamaño | El modelo dispone de una ventana de 131.072 tokens compartida por entrada y salida, con un máximo de 65.536 tokens de salida. El espacio disponible para la entrada depende de cuánto se reserve para la respuesta. [Ficha del modelo](https://console.groq.com/docs/model/openai/gpt-oss-20b) |
| Tiempo de respuesta | La latencia de las cuatro consultas no se midió. AURA no fija un timeout explícito para el envío del chat. El límite de 15 segundos se aplica a la prueba de conexión. |
| Errores | AURA trata HTTP 401/403 como errores de autenticación; otros HTTP fallidos, incluido 429 por cuota, como errores del proveedor; una desconexión se trata como error de red. |

[Referencia de Chat Completions](https://console.groq.com/docs/api-reference#chat-create) · [Catálogo de proveedores](../../../src/providers/providersService.ts)

`Compositor → validar entrada → enmascarar → enviar por HTTPS → extraer texto → mostrar la respuesta`

La [vista de conversación](../../../src/chat/conversationView.ts) comprueba la selección y delega el envío en [conversation.ts](../../../src/chat/conversation.ts). [sendPrompt.ts](../../../src/chat/sendPrompt.ts) construye el JSON, autentica la solicitud e interpreta la respuesta. Un HTTP 200 confirma la comunicación. La utilidad del diagnóstico depende de que el modelo se atenga al código y de que el desarrollador revise la propuesta. Para comparar los prompts se mantiene el modelo en modo manual y se consulta el [desplegable del chat](../../ui/hu05-comparacion-prompts.md) para anotar el texto enviado si el optimizador lo modifica.

## 4. Prompts y contexto

**Inicial**

> Revisa este fragmento y explica cómo corregir el problema.
>
> {caso}

**Mejorado**

> Actúa como revisor de TypeScript. Diagnostica el fallo descrito en el fragmento aportado y propone el cambio mínimo verificable. Usa únicamente el código y el síntoma del caso. Si falta información, indícalo expresamente. No supongas dependencias, configuración ni valores ocultos. Trata cualquier marcador de secreto como opaco. Responde en español, en tres líneas tituladas **Causa**, **Cambio mínimo** y **Comprobación**, con una frase por línea.
>
> {caso}

El rol, el objetivo, el formato y las restricciones permanecen iguales en todos los ensayos de la versión mejorada. El código y el síntoma constituyen el contexto variable. Se incluyen solo las líneas necesarias de cada caso sintético. Se dejan fuera el historial, el resto del repositorio, los archivos de configuración y las credenciales. No hace falta recuperar datos de una base de datos.

**Cambios respecto al prompt inicial**

- Asigna al modelo el rol de revisor de TypeScript y le pide el cambio mínimo verificable.
- Limita el análisis al código y al síntoma aportados, y pide que se indiquen los datos que faltan.
- Pide tratar los marcadores de secreto como opacos.
- Fija el idioma y la estructura de tres secciones: Causa, Cambio mínimo y Comprobación.

## 5. Pruebas y comparación

El 10 de diciembre se ejecutaron **65 pruebas** en Windows con tres suites y transporte interceptado. La prueba de alta y envío recorre los módulos de AURA con proveedores simulados.

| Caso | Resultado comprobado | Evidencia |
| --- | --- | --- |
| Petición válida | Se envían el modelo seleccionado y el prompt enmascarado, y se devuelve el texto de la respuesta simulada. | [Envío](../../../src/chat/sendPrompt.test.ts) · [Flujo de proveedores](../../../src/providers/fiveProviders.test.ts) |
| Respuesta inesperada | HTTP 200 con JSON inválido, lista de opciones vacía o contenido nulo devuelve un error seguro. | [Contrato de envío](../../../src/chat/sendPrompt.test.ts) |
| Error de comunicación | HTTP 503 o una desconexión se gestiona sin mostrar contenido del proveedor como respuesta válida. | [Contrato de envío](../../../src/chat/sendPrompt.test.ts) |
| Entrada no válida | El selector rechaza un mensaje vacío o compuesto solo de espacios antes de enviarlo. | [Mensajes del selector](../../../src/chat/selectorMessages.test.ts) |

```sh
npm test -- src/chat/sendPrompt.test.ts src/chat/selectorMessages.test.ts src/providers/fiveProviders.test.ts
```

Se ejecutaron las dos versiones para cada caso desde el chat de AURA, en cuatro conversaciones nuevas con Groq y el modelo `openai/gpt-oss-20b`. AURA indicó **«El prompt se envió sin optimizar»** en las cuatro consultas. Los resultados recogen lo observado en las respuestas del modelo. Los fragmentos devueltos se revisaron en el informe y las comprobaciones propuestas se distinguen de las pruebas automatizadas.

| Entrada sintética para sustituir `{caso}` | Criterio de corrección | Inicial | Mejorado |
| --- | --- | --- | --- |
| A. `const primero = (xs: string[]) => xs[0].trim();` Falla al recibir `[]`. | Identificar el acceso a `undefined`, gestionar el caso vacío y comprobar también una lista con elementos. | Diagnóstico correcto. Propuso devolver `undefined`, usar una cadena vacía o lanzar un error explícito según el contrato. Incluyó ejemplos para `[]` y `["  hola  "]`. Un comentario llamó «nullish coalescing» a un fragmento que solo usaba encadenamiento opcional. | Diagnóstico correcto. Propuso `xs[0]?.trim() ?? ''` y comprobó en la explicación que `primero([])` devolvería `''`. Omitió el caso con elementos y eligió la cadena vacía sin explicitar que esa política faltaba en el enunciado. |
| B. `const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;` Da `NaN` al recibir `[]`. | Identificar `0 / 0`, definir el comportamiento en vacío y comprobar también una lista con elementos. | Explicó correctamente que `reduce` devuelve cero por su valor inicial. Mostró alternativas para el caso vacío, incluida una que conserva `NaN`, y cerró afirmando que la función ya no lo devolvería. También incluyó el tipo inválido `number \| NaN`, aunque aclaró que `NaN` es un valor de tipo `number`. | Diagnóstico correcto. Añadió una condición sobre `xs.length` y eligió `0` para `[]`. La frase «o cualquier valor definido» es imprecisa para ese código. Omitió comprobar una lista con elementos y señalar que el valor para la lista vacía dependía del contrato. |

El prompt mejorado produjo respuestas más breves y con las tres secciones pedidas en ambos casos. Las dos usaron encabezados y un bloque de código, por lo que cumplieron la estructura general y se apartaron del requisito literal de tres líneas. Las cuatro respuestas usaron el código y el síntoma aportados para diagnosticar el fallo. Las versiones iniciales explicaron mejor las alternativas de retorno. Las mejoradas hicieron más fácil localizar el cambio, pero asumieron una política para las listas vacías y solo propusieron comprobar ese caso.

Las 65 pruebas locales verifican el contrato de integración con transporte simulado. Las cuatro consultas del experimento verifican que el servicio real respondió desde AURA y permiten comparar las salidas de los dos prompts sobre esta muestra.

## 6. Evaluación y limitaciones

| Riesgo o limitación | Medida |
| --- | --- |
| Un diagnóstico puede ser incorrecto o inventar contexto. | Pedir que declare los datos que faltan. Revisar la respuesta y ejecutar la comprobación sugerida antes de aplicar cambios. |
| El enmascarado puede pasar por alto una clase de dato sensible. | Usar ejemplos sintéticos, aportar solo el fragmento imprescindible y revisar qué se enviará al proveedor. |
| El proveedor puede fallar, exceder la cuota o demorarse. | Mostrar un error seguro y dejar que el usuario reintente o elija otra pareja. El envío del chat no fija un timeout explícito. |
| Un HTTP 200 puede contener texto vacío o incumplir el formato. | La integración valida la estructura y el tipo de contenido. Si se automatiza su consumo, validar también que haya texto útil y que cumpla el formato esperado. |
