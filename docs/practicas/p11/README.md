# Práctica 11 · Integración de un componente de IA en AURA

## 1. Funcionalidad

El chat de AURA permite pedir ayuda sobre código desde VS Code. El desarrollador selecciona un proveedor y un modelo, escribe la consulta y recibe una respuesta en la conversación. La extensión enmascara los valores sensibles antes de enviar el texto. Esta práctica utiliza la integración existente de HU09-T10 (RF-09) y el enmascarado de HU03 (RNF-01). La configuración de la credencial se rige por RNF-02.

## 2. Servicio elegido

Se elige `gpt-4.1-mini` en OpenAI porque ya figura en el catálogo, puede generar explicaciones breves sobre código y admite Chat Completions. La tarea del ensayo se limita a diagnosticar fallos a partir de fragmentos sintéticos cortos. La ficha del modelo indica una ventana de 1.047.576 tokens, una salida máxima de 32.768 y precios de 0,40 USD de entrada y 1,60 USD de salida por millón de tokens. La disponibilidad y las cuotas dependen de la cuenta. El formato se pide en el propio prompt porque este flujo consume texto. [Ficha y tarifas del modelo](https://developers.openai.com/api/docs/models/gpt-4.1-mini)

## 3. API e integración

| Aspecto | Contrato |
| --- | --- |
| Petición | `POST https://api.openai.com/v1/chat/completions`, por HTTPS y con JSON. |
| Autenticación | `Authorization: Bearer <clave>`. La extensión lee la credencial de SecretStorage al enviar. |
| Entrada | `model: "gpt-4.1-mini"` y `messages: [{ role: "user", content: "<prompt enmascarado>" }]`. |
| Respuesta | Con éxito HTTP, AURA extrae el texto de `choices[0].message.content`. |
| Errores | AURA trata HTTP 401/403 como errores de autenticación; otros HTTP fallidos, incluido 429 por cuota, como errores del proveedor; una desconexión se trata como error de red. |

[Referencia de Chat Completions](https://platform.openai.com/docs/api-reference/chat/create) · [Catálogo de proveedores](../../../src/providers/providersService.ts)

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

Para comprobar la generación real, enviar ambas versiones con cada caso al mismo modelo, en cuatro conversaciones nuevas. Anotar por respuesta la causa, el cambio, la comprobación, el cumplimiento del formato y cualquier afirmación que el fragmento no sustente.

| Entrada sintética para sustituir `{caso}` | Criterio de corrección | Inicial | Mejorado |
| --- | --- | --- | --- |
| A. `const primero = (xs: string[]) => xs[0].trim();` Falla al recibir `[]`. | Identifica el acceso a `undefined`; propone gestionar la lista vacía y comprobar también una lista con elementos. | Pendiente | Pendiente |
| B. `const media = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;` Da `NaN` al recibir `[]`. | Identifica la división `0 / 0`; propone definir qué devolver en vacío y comprobar un caso no vacío. | Pendiente | Pendiente |

Las 65 pruebas verifican la integración simulada. No había una credencial de OpenAI disponible en el entorno de ejecución, así que quedan pendientes las cuatro respuestas reales y la comparación de su calidad.

## 6. Evaluación y limitaciones

| Riesgo o limitación | Medida |
| --- | --- |
| Un diagnóstico puede ser incorrecto o inventar contexto. | Pedir que declare los datos que faltan. Revisar la respuesta y ejecutar la comprobación sugerida antes de aplicar cambios. |
| El enmascarado puede pasar por alto una clase de dato sensible. | Usar ejemplos sintéticos, aportar solo el fragmento imprescindible y revisar qué se enviará al proveedor. |
| El proveedor puede fallar, exceder la cuota o demorarse. | Mostrar un error seguro y dejar que el usuario reintente o elija otra pareja. El envío del chat no fija un timeout explícito. |
| Un HTTP 200 puede contener texto vacío o incumplir el formato. | La integración valida la estructura y el tipo de contenido. Si se automatiza su consumo, validar también que haya texto útil y que cumpla el formato esperado. |
