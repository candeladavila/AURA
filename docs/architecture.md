# Arquitectura de AURA

Este documento es el mapa del proyecto: muestra dónde está cada cosa y las reglas que no se ven leyendo el código. Solo cubre lo que cambia poco y se revisa de vez en cuando, no en cada cambio.

> **Estado:** borrador derivado del [Documento General de Requisitos](Documento%20General%20de%20Requisitos.md). El stack de la extensión está fijado en [ADR-001](adr/001-stack-extension.md); las secciones marcadas como pendientes se completan a medida que exista código.

## Visión general

AURA se ejecuta como extensión de Visual Studio Code (RNF-09). El flujo propuesto en el [ADR-011](adr/011-optimizacion-local-de-prompts.md) enmascara los secretos, selecciona el proveedor y el modelo a partir del prompt original enmascarado y después optimiza el prompt con el contador de la pareja elegida, antes de enviarlo. El optimizador está implementado (HU05-T03) y el envío lo llama (HU05-T05); el modo auto está pendiente de implementación. La respuesta vuelve por el mismo camino, donde se revierte el enmascarado si es necesario y se adjuntan las alertas de seguridad.

El siguiente diagrama representa ese flujo propuesto:

```mermaid
flowchart LR
    Dev["Desarrollador<br/>(VS Code)"] --> Ext["Extensión AURA"]
    Ext --> Mask["Enmascaramiento<br/>de secretos"]
    Mask --> Router["Selección de proveedor y modelo<br/>(manual o modo auto)"]
    Router --> Opt["Optimización<br/>con el contador de la pareja"]
    Opt -->|"HTTPS"| Prov["Proveedores de IA"]
    Ext --> DB[("Base de datos local")]
```

Las decisiones y su estado están en los [ADRs](adr/).

## Mapa del código

```text
AURA/
├── README.md               # Visión general del proyecto
├── CONTRIBUTING.md         # Flujo de trabajo y convención de commits
├── AGENTS.md               # Instrucciones para agentes de IA
├── GLOSSARY.md             # Vocabulario del dominio
├── package.json            # Scripts y dependencias (TypeScript, Vitest)
├── docs/
│   ├── Documento General de Requisitos.md
│   ├── architecture.md     # Este documento
│   ├── patrones-de-secretos.md  # Catálogo de patrones y sus límites
│   ├── investigacion/      # Notas de investigación con sus fuentes
│   ├── ui/                 # Diseño de las vistas de la extensión
│   ├── backend/            # Modelo de datos del backend de cuentas
│   └── adr/                # Decisiones de arquitectura
├── backend/                # Backend de cuentas (ADR-002), paquete npm propio (ADR-010)
│   ├── compose.yaml        # PostgreSQL local con las migraciones aplicadas
│   ├── db/migrations/      # Esquema de usuarios y sesiones, en SQL
│   ├── src/                # API: registro, inicio y cierre de sesión, solo por HTTPS
│   └── test/               # Base de datos en memoria para las pruebas
└── src/
    ├── account/            # Cuenta en la extensión: cliente HTTPS del backend, sesión en SecretStorage y comandos (HU01, HU08)
    ├── chat/               # Historial y comunicación HTTPS con el proveedor de IA
    ├── extension.ts        # Activación de la extensión
    ├── credentials/        # Almacén cifrado de API Keys sobre SecretStorage y su enmascarado (ADR-007)
    ├── history/            # Vista del historial de peticiones (HU11)
    ├── persistence/        # Acceso a la base de datos local (único módulo que la toca)
    └── masking/            # Enmascarado local y almacenamiento seguro de mapeos
```

Los tests viven junto al código que prueban, con el sufijo `.test.ts`.

## Módulos

Módulos lógicos que se desprenden de los requisitos. No tienen por qué ser procesos separados.

### Cuentas y autenticación

Registro, sesión, edición, recuperación y baja de cuenta (RF-01 a RF-05). Valida contraseñas y unicidad de correo (RNF-04), exige sesión activa en operaciones críticas (RNF-05) y garantiza que la baja no deja datos huérfanos sin anonimizar (RNF-06).

Vive en el backend de cuentas ([ADR-002](adr/002-arquitectura-cliente-servidor.md)), no en la extensión. Los usuarios y sus sesiones se guardan en PostgreSQL según el [modelo de datos](backend/modelo-er.md); la base de datos rechaza los valores de contraseña sin el formato de hash argon2id. La [API](backend/api-cuentas.md) (Fastify) genera el hash con argon2id, abre sesiones con tokens de 60 minutos de los que solo guarda el SHA-256 y solo se sirve por HTTPS. Sus logs no incluyen cuerpos, cabeceras ni detalles de error. HU08 define la modificación de la cuenta con dos operaciones protegidas, `PATCH /auth/me` (nombre, apellidos y correo) y `PUT /auth/me/password` (contraseña, que cierra las demás sesiones), y un formulario nativo en la extensión ([diseño](ui/hu08-modificacion-cuenta.md)).

### Proveedores y modelos

CRUD de proveedores de IA y sus API Keys, con comprobación de conectividad (RF-06), y selección manual del modelo (RF-07). Las API Keys se guardan cifradas en `SecretStorage` y se muestran enmascaradas (RNF-02). La configuración no sensible de cada proveedor se guarda en `globalState` ([ADR-004](adr/004-almacen-de-credenciales.md), [ADR-007](adr/007-almacenamiento-de-proveedores.md)).

[`ProvidersService`](../src/providers/providersService.ts) implementa el CRUD de HU09-T03 sobre `globalState` (`aura.providers`). El catálogo incluye OpenAI, Anthropic, Gemini, Groq y DeepSeek (HU09-T09). El alta y el cambio de clave delegan la comprobación de conectividad antes de escribir, y la edición de modelos comprueba que la selección pertenezca al catálogo sin repetir la comprobación de la clave. El listado solo consulta `getMaskedApiKey`. Si una escritura de configuración falla tras cambiar una clave, el servicio intenta restaurar ambos almacenes y comunica cualquier fallo de restauración con mensajes fijos.

El servicio recibe el almacén de credenciales y la comprobación de conectividad como dependencias. La [prueba de contrato](../src/providers/connectivityAdapter.test.ts) comprueba el adaptador y el transporte con `fetch` simulado. La comprobación usa los listados de modelos de OpenAI, Anthropic, Gemini, Groq y DeepSeek por HTTPS, sin redirecciones: Anthropic usa `x-api-key` y su versión de API, Gemini `x-goog-api-key`, y los demás autorización Bearer. No incluye claves en resultados ni errores. La vista ofrece los cinco proveedores a través del catálogo y los identificadores del adaptador.

### Enmascaramiento de secretos

El envío y la persistencia reciben `MaskedText` después del enmascarado local (RF-11). El flujo de chat obtiene ese texto mediante `ChatHistory.savePrompt`, que conserva el mapeo por petición para el desenmascarado local (RF-12). [`maskSecrets`](../src/masking/mask-secrets.ts) permite enmascarar texto sin crear un mapeo. El catálogo y sus límites están en [patrones-de-secretos.md](patrones-de-secretos.md).

### Optimización de prompts

Transforma el prompt antes del envío y conserva el original para que el usuario pueda compararlos (RF-10).

La [estrategia de HU05-T01](hu05-estrategia-optimizacion.md) y el [ADR-011](adr/011-optimizacion-local-de-prompts.md) proponen reglas locales conservadoras y su evaluación. El [diseño de HU05-T02](hu05-modulo-optimizacion.md) define la interfaz `optimizePrompt`, qué pasa si falla y su posición en el envío.

HU05-T03 lo implementa en [`src/optimization/`](../src/optimization/):

- [`promptRules.ts`](../src/optimization/promptRules.ts) aplica las dos reglas solo a la prosa. Conserva tal cual el código, las listas, las tablas, las citas, los títulos, el texto indentado y el JSON (entero, desde la línea que lo abre hasta la que lo cierra, aunque alguna parezca prosa), y deja todo el prompt sin cambios si un bloque de código o un JSON no se cierra, o si hay un bloque HTML según CommonMark (`<pre>`, `<div>`, comentarios, etc.).
- [`markers.ts`](../src/optimization/markers.ts) descarta el candidato si cambia el contenido, el número o el orden de los marcadores.
- [`tokenCounters.ts`](../src/optimization/tokenCounters.ts) cuenta los tokens en local con `gpt-tokenizer` (vocabulario `o200k_base`): de forma exacta para OpenAI y como estimación, marcada con `estimate: true`, para el resto de proveedores.

HU05-T05 lo integra en [`conversation.ts`](../src/chat/conversation.ts): `sendConversation` optimiza el original enmascarado para la pareja del envío. Comprueba las claves configuradas en el resultado antes de enviarlo o guardarlo en el mensaje del usuario en las columnas `optimized_content` y `optimized`, que `ChatStore` expone como `optimizedContent` (solo existe si el mensaje se optimizó). Si el optimizador devuelve `failed` o rechaza la promesa, envía el original y la respuesta lleva el aviso O-01, que la webview muestra antes de la respuesta. La [prueba de contrato](../src/chat/optimization.contract.test.ts) cubre la interfaz de HU05-T02.

HU05-T04 muestra la comparación en la conversación ([diseño](ui/hu05-comparacion-prompts.md)). Tras una respuesta correcta, `sendConversation` entrega con `onSent` el prompt enmascarado que se envió realmente y, si se optimizó, el optimizado, y la extensión los manda a la webview en un mensaje `comparison` justo antes del `reply`. La webview lo pinta como un bloque desplegable entre la alerta de detecciones y el aviso O-01, con los secretos como marcadores.

### Enrutador (modo auto)

El [diseño del enrutador](hu12-diseno-enrutamiento.md) encadena reglas por palabras, embeddings con KNN y un LLM local para clasificar la consulta y elegir proveedor y modelo según coste y capacidades (RF-08, RNF-08). El [ADR-006](adr/006-enrutador-multinivel.md), sustituido por el [ADR-012](adr/012-enrutador-multinivel-experimental.md), elige MiniLM multilingüe para el nivel de embeddings a partir de las mediciones de HU12-T01. HU12-T02 lo implementa en [`src/routing/`](../src/routing/):

- `ruleLevel.ts` (nivel 0), `knnLevel.ts` (nivel 1, con un generador de embeddings inyectable) y `localLlmLevel.ts` con `ollamaDecide.ts` (nivel 2, solo Ollama en `127.0.0.1`).
- `levelChain.ts` encadena los niveles y se detiene en el primero que decide; un nivel que falla se abstiene.
- `pairPolicy.ts` elige la pareja: gama según la categoría y, dentro de ella, la más barata disponible.
- `autoRouter.ts` y `routerFromSettings.ts` cumplen el contrato `ChoosePair` con los ajustes `aura.routing.experimental` (desactivado por defecto: ningún nivel decide, ADR-012) y `aura.routing.localModel`.

El nivel 1 ([#122](https://github.com/candeladavila/AURA/issues/122)) va en la cadena entre las reglas y el LLM local. `modelFiles.ts` descarga MiniLM de la revisión fijada en el ADR-006 al almacenamiento global de la extensión y comprueba su tamaño y su SHA-256; `miniLmEmbed.ts` lo ejecuta con `onnxruntime-node` y `@huggingface/tokenizers`; `deferredLevel.ts` lo prepara en segundo plano y se abstiene mientras tanto; `miniLmLevel.ts` lo une con `knnLevel.ts` y las referencias del corpus v4 (`knnReferences.ts`). Solo se descargan archivos del modelo: ningún prompt sale del equipo para clasificarlo. `sendConversation` enruta con el original enmascarado ya guardado, lee la clave del proveedor elegido, optimiza para esa pareja y registra en el historial la pareja y el nivel (`ChatHistory.saveSentPair`).

### Chat

Gestiona las sesiones, envía el prompt al proveedor elegido y persiste las conversaciones en la base de datos local (RF-09, RNF-07).

El comando `aura.chat.open` abre la conversación en una webview ([ADR-009](adr/009-interfaz-conversacion.md)) sin preguntar antes por el modelo. El compositor incluye el selector de modo y de pareja de proveedor y modelo ([diseño de HU07](ui/hu07-seleccion-modelo.md)): solo ofrece los proveedores configurados con clave y con dirección de chat, y los que tienen la clave inválida aparecen en gris con su motivo. La extensión vuelve a leer los proveedores y comprueba la pareja antes de cada envío y de cada reintento; si ya no está disponible, avisa y el texto se conserva. También vuelve a enviar la lista cuando el panel vuelve a estar visible y cuando la vista de proveedores avisa de un cambio, así que un chat abierto sin proveedores se activa al añadir uno. La pareja de cada chat se guarda en `globalState` (`ChatSelections`) solo con el proveedor y el modelo, y se borra con el chat. El modo **Auto** (HU12-T02) consulta el enrutador en cada envío y reintento; su enganche (`resolveAutoPair`) usa la pareja manual si el enrutador no decide ([ADR-006](adr/006-enrutador-multinivel.md)), y la respuesta indica la pareja y el nivel. `sendConversation` guarda y enmascara el prompt antes del envío, guarda la respuesta y obtiene el texto apto para mostrar desde `ChatHistory`. Un fallo del proveedor muestra un error fijo y permite reenviar el mismo prompt enmascarado sin duplicarlo. La webview no recibe API Keys ni mapeos; muestra contenido como texto. El envío de otros proveedores y la reapertura de conversaciones anteriores desde la vista están pendientes.

La persistencia vive en `src/persistence/chatStore.ts` (`ChatStore`), el único módulo que accede a la base de datos (ADR-003). Guarda los chats en un fichero SQLite dentro del almacenamiento global de la extensión y lo vuelca a disco tras cada escritura, mediante un fichero temporal que se renombra, para no perder ni corromper datos si VS Code se cierra de golpe.

SQLite guarda los títulos, los prompts y las respuestas como `MaskedText`, junto con el identificador de petición de cada mensaje que lo tenga. Al borrar un chat, SQLite borra sus mensajes y sobrescribe con ceros el contenido eliminado (`secure_delete`). El [almacén de mapeos](../src/masking/secretMapStore.ts) guarda los valores originales en `SecretStorage`, agrupados por chat y petición ([ADR-004](adr/004-almacen-de-credenciales.md), [ADR-005](adr/005-deteccion-y-enmascarado-de-secretos.md)).

#### Contrato del historial con enmascarado (HU03-T03)

La activación de la extensión entrega [`ChatHistory`](../src/chat/chatHistory.ts) al consumidor del chat.

- `savePrompt(chatId, text)` lee primero el mapeo del chat y enmascara con el catálogo y los valores conocidos, incluso pegados a otras letras. Los valores repetidos reciben marcadores de la nueva petición, sin reutilizar los anteriores. Guarda el mapeo (también si está vacío) antes de registrar el mensaje y devuelve el prompt enmascarado para el envío junto con su `requestId`.
- `saveReply(chatId, requestId, text)` guarda la respuesta enmascarada asociada a la misma petición. Aplica el catálogo y cubre también los valores conocidos de todo el chat que la respuesta repita literalmente, incluso pegados a otras letras. Si un valor figura en varias peticiones, prioriza su marcador en la petición actual; los marcadores ajenos siguen sin restaurarse en ese mensaje. Rechaza las respuestas pendientes cuyo mapeo se haya borrado o caducado, incluso si el plazo vence durante la lectura del almacén seguro, antes de guardarlas o devolverlas para reutilización.
- `getMaskedMessages(chatId)` devuelve el historial apto para el proveedor. `getMessagesForDisplay(chatId)` reconstruye el texto para la vista local y conserva los marcadores ajenos a la petición. El historial sigue mostrando marcadores si el mapeo falta, caducó o no puede leerse.
- `deleteChat(chatId)` borra primero el mapeo y luego el chat. `clearMapping(chatId)` permite borrar solo el mapeo de inmediato.

La última escritura de un mensaje determina la actividad del chat. Los mapeos caducados se eliminan al arrancar, cada hora con la extensión activa y antes de que el chat vuelva a registrar actividad o a recuperar su texto original. La vista, los avisos de RNF-13 y el borrado asociado a la cuenta requieren sus flujos de integración. La [prueba de contrato](../src/chat/chatHistory.test.ts) comprueba el envío con un proveedor simulado y el historial al reabrir SQLite.

#### Contrato de envío al proveedor (HU02-T01 y HU09-T10)

El llamador usa `sendPrompt({ provider, model, prompt }, credentials)`, de [src/chat/sendPrompt.ts](../src/chat/sendPrompt.ts). Entrega el modelo seleccionado y un `MaskedText` producido por el enmascarado local. El tipo conserva la marca del prompt durante la compilación. Es responsabilidad del llamador obtenerlo del módulo de enmascarado antes de invocar el envío.

La selección manual (HU07-T02) y el enrutamiento (HU12-T02) usan el mismo contrato. El llamador selecciona el identificador y el modelo, y resuelve el destino de confianza en `CatalogEntry.chat`, que contiene `url` y `protocol`. La extensión vuelve a resolver la pareja y su destino desde el catálogo con cada envío y reintento. Para el envío manual, `ProvidersService` obtiene las claves de los proveedores configurados dentro del proceso de la extensión, en serie con los cambios de configuración. Cada intento requiere esa lectura para enmascarar el prompt y autenticar con la clave seleccionada.

El envío usa un POST por HTTPS con el modelo y el prompt enmascarado. El transporte rechaza redirecciones y usa dos protocolos.

- Chat Completions para OpenAI, Gemini, Groq y DeepSeek. Autentica con `Authorization: Bearer`. Envía `messages` con un mensaje de usuario y lee el texto en `choices[0].message.content`. [OpenAI](https://developers.openai.com/api/reference/resources/chat/subresources/completions/methods/create) · [Gemini](https://ai.google.dev/gemini-api/docs/openai) · [Groq](https://console.groq.com/docs/api-reference) · [DeepSeek](https://api-docs.deepseek.com/api/create-chat-completion/)
- Messages para Anthropic. AURA usa `x-api-key` y fija `anthropic-version` en `2023-06-01`. Solicita hasta 1024 tokens de salida por respuesta y concatena los bloques de tipo `text`. [Autenticación](https://platform.claude.com/docs/en/manage-claude/api-keys) · [Versiones](https://platform.claude.com/docs/en/api/versioning)

Si alguna clave configurada aparece en el prompt, el enmascarado local la sustituye por `<SECRET_API_KEY>` antes de guardar en SQLite y mostrar el mensaje aceptado. El marcador es irreversible y queda fuera del informe de recuperación. Las demás detecciones conservan la ubicación del prompt original. La lectura omite las claves ajenas ausentes o en blanco y exige la clave seleccionada para autenticar. Si el almacén seguro falla al cargar la selección o al obtener las claves del envío, el chat muestra «No se puede acceder al almacén seguro del sistema.» y conserva el borrador o la petición pendiente.

Al reintentar, el chat vuelve a enmascarar con las claves vigentes antes de optimizar. Conserva el `requestId` y actualiza el contenido optimizado en el mismo mensaje. El transporte rechaza una respuesta que repita la clave del proveedor seleccionado. El chat aplica el marcador a las demás claves configuradas antes de guardar y vuelve a aplicarlo al texto visible después de reidentificarlo con el mapeo.

HU09-T09 (#85) habilita la gestión de los cinco proveedores. El chat ofrece los modelos configurados que tienen un descriptor de envío en el catálogo.

Ante un fallo, la promesa se rechaza con un `ProviderError` de mensaje fijo. El código permite al llamador distinguir el motivo.

| Código | Motivo |
| --- | --- |
| `ENDPOINT` | La URL es inválida, contiene credenciales o carece de HTTPS. |
| `AUTHENTICATION` | La clave falta, el almacén no puede entregarla o el proveedor responde 401 o 403. |
| `NETWORK` | Falla la conexión, se rechaza una redirección o se interrumpe la lectura. |
| `PROVIDER` | El proveedor devuelve otro estado de error, una respuesta sin el texto esperado o su propia API Key en el texto. |

La prueba de contrato verifica la petición y la respuesta de los cinco destinos con transporte simulado. La prueba de conversación recorre `ready`, `select` y `send` con los cinco proveedores del catálogo real. Comprueba el modelo, la autenticación, el enmascarado, la respuesta y los errores fijos. También verifica el reintento con otra pareja y el rechazo de redirecciones. [Prueba de contrato](../src/chat/sendPrompt.contract.test.ts) · [Prueba de conversación](../src/chat/conversationView.test.ts)

### Auditoría e historial

Registra los secretos interceptados (RF-14) y cada petición procesada con fecha, modelo, tokens y resumen de detecciones, con filtros (RF-15).

Las incidencias de secreto (RF-14) se guardan en el backend de cuentas, con el usuario de la sesión, el tipo de credencial y la fecha y hora, nunca con el valor ([ADR-015](adr/015-incidencias-en-el-backend.md), [contrato](backend/api-cuentas.md#incidencias-de-secretos-hu04)). El historial de peticiones es local. HU04-T01 transmite desde la extensión solo el tipo y el instante de detección. La cola de SQLite conserva las incidencias pendientes y la huella SHA-256 de su sesión hasta que se puedan enviar o se borren con la baja.

Cada envío de una incidencia tiene un plazo de dos segundos. Si se agota, se trata como un fallo de conexión y la incidencia queda pendiente de reintento. Al desactivar la extensión, la espera por el gestor de incidencias se limita a tres segundos antes de cerrar el historial.

HU04-T03 recupera los metadatos de la cuenta de la sesión con `GET /incidents`. El backend entrega solo el tipo y el instante de detección. La vista nativa se abre desde **Cuenta** y filtra por día local con un intervalo de inicio inclusivo y fin exclusivo. Un cambio de sesión invalida las consultas pendientes de la vista.

#### Modelo y contrato del historial de peticiones (HU11-T01)

[Contrato TypeScript](../src/persistence/requestHistory.ts) · [Prueba de contrato](../src/persistence/requestHistory.contract.test.ts).

RF-15 se modela como un registro local de metadatos en SQLite (RNF-07, [ADR-003](adr/003-base-de-datos-local.md)). Cada envío al proveedor tiene un identificador propio (`id`) y queda ligado al chat por `chatId`. Un reintento que realiza un nuevo envío obtiene otro identificador. Volver a guardar el mismo envío actualiza su entrada. Los chats anteriores sin registro de consumo no se rellenan con datos estimados.

| Campo | Contenido |
| --- | --- |
| `sentAt` | Instante del envío en milisegundos desde la época Unix. La vista decide cómo presentar la fecha. |
| `pair` | Proveedor y modelo realmente utilizados. Incluye el nivel 0, 1 o 2 si el enrutador decidió, conforme a `SentPair`. |
| `tokens` | Tokens de entrada, salida y total comunicados por el proveedor. Cada campo admite `null` si falta el dato. Cero representa un valor confirmado. |
| `detections` | Tipos y recuentos positivos, agrupados a partir de las detecciones del enmascarador. Una lista vacía indica que no hubo detecciones. |

El registro contiene únicamente los campos anteriores y los identificadores de envío y chat. Comparte el ámbito local de los chats de la extensión y se puede usar con o sin sesión. El contrato carece de campos para prompts, respuestas, marcadores, mapeos o valores originales de secretos (RNF-01). Los identificadores y tipos proceden de los componentes internos y del catálogo.

- `save(entry)` guarda la entrada en el almacén local. HU11-T02 conecta esta escritura al flujo y conserva la entrega de la respuesta si el registro falla.
- `list(filter?)` devuelve las entradas de más reciente a más antigua, con el identificador ascendente como desempate estable. Proveedor y modelo se comparan por identificador exacto. Los filtros se combinan con AND y los omitidos no restringen la lectura. `hasDetections: false` selecciona solo entradas sin detecciones. Esta es la lectura que consumen HU11-T03 y HU11-T04.
- `deleteAll()` borra todas las entradas del almacén local, incluidas las creadas sin sesión. Es idempotente y rechaza la operación si falla el borrado persistente. HU06-T05 coordina esta llamada con el borrado de chats y mapeos y gestiona las escrituras en curso durante la baja.

Al borrar un chat, sus entradas del historial se eliminan en cascada mediante la relación por `chatId`. Tras volver a consultar el almacén, la vista deja de mostrar esas entradas y su acción de borrado del mapeo. Para borrar de inmediato solo el mapeo de un chat, la vista llama a `ChatHistory.clearMapping(chatId)` (ADR-005). En ese caso se conservan el chat y sus entradas con el resumen de detecciones.

HU11-T02 guarda estas entradas en la tabla local `request_history`, ligada al chat con borrado en cascada. `ChatHistory.listRequests(filter?)` expone la lectura para la vista. Los perfiles de SQLite anteriores incorporan la tabla al abrirse.

El flujo de envío conserva `onPrepared` tras el enmascarado y antes del envío. En ese mismo punto, HU04-T01 notifica en segundo plano los tipos distintos del prompt recién preparado, sin volver a crear incidencias al reintentar ese prompt. `onAttempt` recibe la fecha del intento y los recuentos de tokens comunicados por el proveedor. HU11-T02 combina esos datos con la pareja final y agrupa las detecciones en tipos y cantidades. Un intento que llega al transporte y falla también se registra, con los recuentos ausentes como `null`. El transporte conserva su resultado si falla el registro.

Para HU09-T12, `sendPrompt` interpreta el estado HTTP, las cabeceras y los códigos documentados. Su callback `onUsage` entrega una categoría de aviso. La conversación la asocia a la pareja que realmente se usó, en manual o Auto, y la muestra en el chat. La lectura de los metadatos es opcional, con un plazo acotado, y conserva la respuesta o el error habitual. [Señales por proveedor y criterios de aviso](investigacion/hu09-t12-saldo-y-limites.md).

Para HU11-T05 (RNF-01), el registro del envío prepara la entrada con `createRequestHistoryEntry` antes de llamar a `save`. Esta función copia los metadatos estructurados y agrupa las detecciones del enmascarador por tipo reconocido. La entrada conserva solo el tipo y el recuento de cada grupo. La vista usa esa proyección y, si muestra el título del chat, debe usar el título enmascarado de SQLite. Los errores de lectura o escritura se comunican con mensajes fijos, sin registrar excepciones, entradas ni datos del enmascarador.

### Interfaz de la extensión

Vistas de VS Code para el selector de modelos, el panel de proveedores y el historial (RNF-10), con notificaciones de éxito y error y alertas legibles junto a la respuesta (RNF-11). Las vistas de gestión usan componentes nativos dentro de un contenedor AURA en la barra de actividad ([ADR-008](adr/008-componentes-nativos-para-vistas.md)). El diseño de la vista de proveedores está en [`ui/hu09-gestion-proveedores.md`](ui/hu09-gestion-proveedores.md). La vista **Historial** muestra las peticiones de la más reciente a la más antigua, permite filtrarlas por proveedor, modelo y datos sensibles, y borrar al momento los datos sensibles guardados de un chat ([diseño](ui/hu11-historial.md)).

## Flujos de datos

### Envío de un prompt

Los pasos de selección automática y optimización siguen el [ADR-011](adr/011-optimizacion-local-de-prompts.md). El optimizador existe (HU05-T03) y el envío lo llama (HU05-T05); el modo auto está pendiente.

1. El desarrollador escribe un prompt en la extensión.
2. El módulo de enmascaramiento sustituye los secretos detectados y guarda el mapeo cifrado por petición, asociado al chat.
3. Si el modo auto está activo, el enrutador elige proveedor y modelo a partir del prompt original enmascarado; si no decide o se usa el modo manual, se emplea la pareja seleccionada manualmente.
4. El optimizador transforma el prompt enmascarado y comprueba la reducción con el contador de la pareja elegida. Conserva el original enmascarado y lo usa si no puede verificar el resultado o falla; en este último caso avisa con O-01. El historial guarda el optimizado, también enmascarado, junto al original.
5. El prompt se envía al proveedor por un canal cifrado (RNF-03).
6. La extensión guarda la respuesta enmascarada y desenmascara el texto que entrega a la vista local. El flujo de alertas adjunta el informe de secretos y vulnerabilidades ([estructura del informe](informe-de-detecciones.md)).
7. La auditoría registra los secretos interceptados mediante sus metadatos, de acuerdo con RNF-01.

## Interfaces externas

| Sistema | Dirección | Protocolo | Qué se intercambia |
| :--- | :--- | :--- | :--- |
| Proveedores de IA | Saliente | HTTPS | Prompts enmascarados y respuestas |
| Servicio de correo | Saliente | SMTP; en local, Mailpit ([ADR-013](adr/013-envio-de-correo.md)) | Correos con el código de recuperación de contraseña (RF-04) |
| Visual Studio Code | Entrante | Extension API | Comandos, vistas y notificaciones |

## Invariantes

- El valor real de un secreto interceptado nunca sale del equipo del desarrollador ni se escribe en claro en logs, informes, incidencias o historial (RNF-01).
- Ningún prompt llega a un proveedor sin pasar antes por el enmascaramiento.
- Las API Keys y credenciales nunca se almacenan sin cifrar (RNF-02).
