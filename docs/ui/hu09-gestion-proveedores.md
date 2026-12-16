# Diseño de la UI de gestión de proveedores de IA (HU09-T02)

Este documento describe la vista de la extensión desde la que el usuario lista, añade, edita, elimina y prueba sus proveedores de IA. Es la referencia de HU09-T07, que la implementa en `src/providers/ui/`.

- **Tarea:** HU09-T02 ([#13](https://github.com/candeladavila/AURA/issues/13)), parte de HU09 ([#3](https://github.com/candeladavila/AURA/issues/3)).
- **Requisitos:** RF-06, RNF-01, RNF-02, RNF-09, RNF-10 y RNF-11.
- **Decisiones relacionadas:** [ADR-004](../adr/004-almacen-de-credenciales.md), [ADR-007](../adr/007-almacenamiento-de-proveedores.md) (modelo de almacenamiento de proveedores) y [ADR-008](../adr/008-componentes-nativos-para-vistas.md) (componentes nativos para las vistas).

## Alcance

Incluye la estructura de la vista, los flujos de lista, alta, edición, eliminación y prueba de conexión, sus estados (vacío, carga, éxito y error), los textos que ve el usuario, las reglas de enmascarado en la interfaz y los entornos en los que se verifica.

Queda fuera:

- el CRUD y la validación de campos (HU09-T03, #14);
- el almacén cifrado de las API Keys y la función de enmascarado (HU09-T04, #15);
- la comprobación de conectividad (HU09-T05, #16);
- el selector manual de modelos (RF-07), que es otra historia aunque compartirá contenedor con esta vista;
- ofrecer más proveedores que OpenAI. Depende de que la comprobación de HU09-T05 admita otras formas de enviar la clave y de ampliar el catálogo de HU09-T03, y se hará en tareas aparte (ver «Alta»).

## Principios

1. **La API Key solo existe en claro mientras el usuario la escribe.** La interfaz nunca la vuelve a mostrar, ni la rellena de nuevo en un campo, ni la copia al portapapeles. No hay botón para revelarla.
2. **Todo lo que se muestra de una clave es la versión enmascarada** que devuelve el backend, con el formato del ADR-007: `••••••••` seguido de los 4 últimos caracteres (por ejemplo `••••••••a1b2`), o solo `••••••••` si la clave tiene menos de 16 caracteres. La interfaz no calcula el enmascarado.
3. **Ningún texto lleva la clave**: ni los mensajes, ni los títulos, ni los tooltips, ni los argumentos de los comandos, ni los logs (RNF-01). Los comandos reciben solo el identificador del proveedor.
4. **Componentes nativos de VS Code** (ADR-008). La vista hereda el tema, el teclado y el lector de pantalla del editor.
5. **El estado nunca se transmite solo con un icono o un color.** Siempre va acompañado de texto en el tooltip y en la etiqueta accesible.

## Estructura de la vista

La extensión añade un contenedor **AURA** a la barra de actividad. Dentro está la vista **Proveedores de IA** (`aura.providers`), un `TreeView` de un solo nivel con un elemento por proveedor configurado.

```text
AURA
  PROVEEDORES DE IA                       [Añadir] [Actualizar]
    (ok)   OpenAI    ••••••••a1b2   [Probar] [Editar] [Eliminar]
```

`(ok)` representa el icono de estado (tabla siguiente). La lista contiene los proveedores configurados del catálogo.

Los botones de cada fila aparecen al pasar el ratón o al seleccionarla con el teclado, y también en el menú contextual.

| Zona | Contenido |
| :--- | :--- |
| Barra de título | **Añadir proveedor** (`$(add)`) y **Actualizar** (`$(refresh)`). |
| Etiqueta del elemento | Nombre del proveedor. |
| Descripción | Clave enmascarada, o `Sin API Key` si el proveedor no tiene clave guardada. |
| Icono | Estado del proveedor (tabla siguiente). |
| Tooltip | Estado en texto, modelos seleccionados y fecha de la última comprobación en hora local. |
| Acciones de la fila | **Probar conexión** (`$(plug)`), **Editar** (`$(edit)`) y **Eliminar** (`$(trash)`). |

| Estado (`ProviderStatus`) | Icono | Texto del tooltip |
| :--- | :--- | :--- |
| `unchecked` | `$(circle-outline)` | Sin comprobar |
| `valid` | `$(pass)` | Conexión correcta |
| `invalid` | `$(error)` | La última comprobación falló |
| Sin API Key | `$(warning)` | Este proveedor no tiene API Key. Edítalo para añadirla. |

El estado «Sin API Key» cubre el caso del ADR-007 en que la configuración y la clave se desincronizan. El servicio de HU09-T03 ejecuta las operaciones de una en una, así que dos acciones lanzadas a la vez no se mezclan.

### Comandos

| Comando | Título | Dónde aparece |
| :--- | :--- | :--- |
| `aura.providers.add` | Añadir proveedor | Barra de título, estado vacío y paleta de comandos |
| `aura.providers.refresh` | Actualizar | Barra de título y estado de error |
| `aura.providers.testConnection` | Probar conexión | Fila y menú contextual |
| `aura.providers.edit` | Editar | Fila y menú contextual |
| `aura.providers.delete` | Eliminar | Fila y menú contextual |

Los comandos de fila no aparecen en la paleta de comandos: necesitan un proveedor seleccionado.

## Flujos

### Lista

Al abrir la vista se cargan los proveedores. Mientras tanto, la vista muestra su barra de progreso (`window.withProgress` con la ubicación de la vista).

- **Con proveedores:** se muestra la lista.
- **Sin proveedores (vacío):** la vista muestra un mensaje de bienvenida (`viewsWelcome`): «Todavía no has configurado ningún proveedor de IA. Añade uno para empezar a usar AURA.» y el botón **Añadir proveedor**.
- **Error al cargar:** mensaje de bienvenida alternativo: «No se pudieron cargar los proveedores.» y el botón **Reintentar**.

### Alta

```mermaid
flowchart TD
    A["Añadir proveedor"] --> B{"¿Quedan proveedores<br/>del catálogo sin configurar?"}
    B -- No --> B1["Aviso: ya están configurados<br/>todos los proveedores disponibles"]
    B -- Sí --> C["Paso 1/3: elegir proveedor<br/>(QuickPick)"]
    C --> D["Paso 2/3: elegir modelos<br/>(QuickPick múltiple)"]
    D --> E["Paso 3/3: API Key<br/>(InputBox oculto)"]
    E --> F["Comprobando la conexión…<br/>(notificación de progreso)"]
    F -- Correcta --> G["Se guarda el proveedor<br/>y se actualiza la lista"]
    G --> H["Notificación de éxito"]
    F -- Falla --> I["Notificación de error con el motivo.<br/>No se guarda nada."]
    I -- "Volver a introducir la API Key" --> E
    C & D & E -- Esc --> X["Cancelado sin guardar"]
```

1. **Elegir proveedor.** `QuickPick` con los proveedores del catálogo cuya conexión se puede comprobar y que aún no están configurados. El catálogo y el adaptador de conectividad admiten OpenAI, Anthropic, Gemini, Groq y DeepSeek (HU09-T08 y HU09-T09). Hay una sola configuración por proveedor, porque su identificador es el del catálogo (ADR-007). Si no queda ninguno, se informa y el flujo termina.
2. **Elegir modelos.** `QuickPick` de selección múltiple con los modelos del catálogo para ese proveedor, todos marcados por defecto. Hay que dejar al menos uno («Selecciona al menos un modelo.»).
3. **Introducir la API Key.** `InputBox` con `password: true` e `ignoreFocusOut: true`, para que no se pierda lo escrito al cambiar de ventana. Título: «Añadir {proveedor}», y VS Code muestra el paso «3/3». Prompt: «Pega la API Key de {proveedor}. Se guardará cifrada en el almacén seguro del sistema.» El campo no puede quedar vacío ni con solo espacios («La API Key no puede estar vacía.»).
4. **Comprobar y guardar.** Se muestra una notificación de progreso: «Comprobando la conexión con {proveedor}…». Según el orden del ADR-007, la clave se comprueba antes de guardar:
   - **Correcta:** se guarda, la lista se actualiza con el nuevo proveedor en estado `valid` y aparece «{proveedor} se ha añadido y la conexión es correcta.»
   - **Falla:** no se guarda nada. Se muestra el error correspondiente del [catálogo de mensajes](#catálogo-de-mensajes) con la acción **Volver a introducir la API Key**, que reabre el paso 3 con el campo vacío y conserva el proveedor y los modelos elegidos.

Los pasos 2 y 3 tienen un botón **Atrás** que vuelve al paso anterior conservando lo ya elegido: el proveedor al volver al paso 1 y los modelos al volver al paso 2. La clave nunca se conserva: al volver al paso 3, el campo está vacío. Pulsar Esc en cualquier paso cancela el alta sin guardar nada y sin mostrar mensaje.

En una ventana local y de confianza, **Añadir proveedor** también ofrece **Suscripción ChatGPT** mientras no haya un plan conectado. Al seleccionarla, AURA abre el consentimiento de ChatGPT en el navegador. La cuenta autorizada aporta su propio catálogo de modelos y se puede gestionar en **Proveedores → Suscripciones**. [ADR-018](../adr/018-chatgpt-con-oauth-local.md)

### Edición

La acción **Editar** abre un `QuickPick` «Editar {proveedor}» (paso 1/2) con dos opciones. El paso 2 tiene un botón **Atrás** que vuelve a este menú con la opción elegida marcada:

- **Cambiar la API Key.** `InputBox` oculto y vacío. Prompt: «La clave actual termina en {últimos 4 caracteres} (••••••••a1b2). La nueva clave la sustituirá.» Después se comprueba y se guarda igual que en el alta. Si la comprobación falla, **se conserva la clave anterior** y se muestra el error con la acción **Volver a introducir la API Key**. Si tiene éxito: «Se ha actualizado la API Key de {proveedor}.»
- **Cambiar los modelos.** `QuickPick` múltiple con los modelos actuales marcados; si el usuario vuelve atrás y entra de nuevo, se conservan los que había marcado. Al aceptar se guarda sin volver a comprobar la conexión, porque la clave no cambia. Mensaje: «Se han actualizado los modelos de {proveedor}.»

Si el proveedor no tiene API Key, la edición va directamente a «Cambiar la API Key», sin menú ni botón **Atrás**, con el prompt «Pega la API Key de {proveedor}.». Pulsar Esc en cualquier paso cancela la edición sin guardar nada.

### Eliminación

1. Diálogo modal de advertencia: «¿Eliminar {proveedor}?», con el detalle «Se borrará su configuración y su API Key de este equipo. Esta acción no se puede deshacer.» y los botones **Eliminar** y **Cancelar**. Esta es la confirmación que el ADR-007 pide antes de borrar.
2. Si se confirma, la vista muestra su barra de progreso (un `TreeView` no tiene progreso por fila) y se elimina el proveedor (primero la clave y después la configuración, según el ADR-007).
3. **Éxito:** desaparece de la lista y aparece «Se ha eliminado {proveedor}.». Si era el último, la vista pasa al estado vacío.
4. **Error:** el proveedor sigue en la lista y aparece «No se pudo eliminar {proveedor}. Inténtalo de nuevo.».

### Prueba de conexión

1. Se comprueba la clave guardada mientras se muestra la notificación «Comprobando la conexión con {proveedor}…». Un `TreeView` no tiene progreso por fila.
2. **Correcta:** el proveedor pasa a `valid`, se actualiza la fecha de la última comprobación y aparece «La conexión con {proveedor} es correcta.».
3. **Falla:** el proveedor pasa a `invalid` y se actualiza la fecha. Si el proveedor rechaza la clave, aparece M-E02 con la acción **Editar API Key**, que abre el cambio de clave. En los demás casos aparece el error correspondiente con **Reintentar**, que repite la prueba.
4. Si el proveedor no tiene clave guardada, el servicio rechaza la prueba y aparece su mensaje: «El proveedor no tiene API Key.».

## Matriz de estados

| Pantalla | Vacío | Carga | Éxito | Error |
| :--- | :--- | :--- | :--- | :--- |
| Lista | Bienvenida con **Añadir proveedor** | Barra de progreso de la vista | Lista con nombre, clave enmascarada y estado | Bienvenida alternativa con **Reintentar** (M-E07) |
| Alta | Aviso si no quedan proveedores por configurar (M-I01) | Notificación «Comprobando la conexión…» | M-S01 y proveedor nuevo en la lista | M-E01 a M-E06, M-E09 o un error de validación del servicio; no se guarda nada |
| Edición | — | Notificación «Comprobando la conexión…» (solo al cambiar la clave) | M-S02 o M-S03 | M-E01 a M-E06, M-E09 o un error de validación del servicio; se conserva la clave anterior |
| Eliminación | La vista pasa a vacío si era el último | Barra de progreso de la vista | M-S04 | M-E08; el proveedor sigue en la lista |
| Prueba de conexión | — | Notificación «Comprobando la conexión…» | M-S05 y estado `valid` | M-E02 a M-E05 y estado `invalid` |

## Catálogo de mensajes

Los textos de la interfaz están en español. `{proveedor}` es el nombre visible del proveedor. **Ningún mensaje incluye la API Key ni el cuerpo de la respuesta del proveedor**, que podría repetir la clave.

| Id | Tipo | Cuándo | Texto | Acción |
| :--- | :--- | :--- | :--- | :--- |
| M-S01 | Información | Alta correcta | {proveedor} se ha añadido y la conexión es correcta. | — |
| M-S02 | Información | Clave actualizada | Se ha actualizado la API Key de {proveedor}. | — |
| M-S03 | Información | Modelos actualizados | Se han actualizado los modelos de {proveedor}. | — |
| M-S04 | Información | Proveedor eliminado | Se ha eliminado {proveedor}. | — |
| M-S05 | Información | Prueba correcta | La conexión con {proveedor} es correcta. | — |
| M-I01 | Información | No quedan proveedores en el catálogo | Ya están configurados todos los proveedores disponibles. | — |
| M-V01 | Validación (en el campo) | Clave vacía o solo espacios | La API Key no puede estar vacía. | — |
| M-V02 | Validación (en el campo) | Ningún modelo seleccionado | Selecciona al menos un modelo. | — |
| M-E01 | Error | El almacén rechaza la clave (`InvalidApiKeyError`) | La API Key no es válida. Revísala e inténtalo de nuevo. | Volver a introducir la API Key |
| M-E02 | Error | El proveedor rechaza la clave | {proveedor} ha rechazado la API Key. Comprueba que es correcta y que sigue activa. | Volver a introducir la API Key (alta y edición) / Editar API Key (prueba de conexión) |
| M-E03 | Error | Fallo de red | No se pudo conectar con {proveedor}. Comprueba tu conexión a internet. | Reintentar |
| M-E04 | Error | Tiempo agotado (hoy no se muestra: la comprobación de HU09-T05 cuenta el tiempo agotado como fallo de red, M-E03) | {proveedor} no ha respondido a tiempo. Inténtalo de nuevo más tarde. | Reintentar |
| M-E05 | Error | Error del proveedor | {proveedor} ha devuelto un error inesperado. Inténtalo de nuevo más tarde. | Reintentar |
| M-E06 | Error | Almacén seguro no disponible (`CredentialStoreUnavailableError`) | No se puede acceder al almacén seguro del sistema. La API Key no se ha guardado. | — |
| M-E07 | Error (en la vista) | No se pudo cargar la lista | No se pudieron cargar los proveedores. | Reintentar |
| M-E08 | Error | No se pudo eliminar | No se pudo eliminar {proveedor}. Inténtalo de nuevo. | — |
| M-E09 | Error | Cualquier otro error, incluido un fallo al cargar el catálogo o el proveedor al empezar | Se ha producido un error inesperado. Inténtalo de nuevo. | — |

**Reintentar** en el alta o la edición vuelve a pedir la API Key con el campo vacío, porque la clave no se conserva en memoria fuera de la operación (ADR-007). En la prueba de conexión de un proveedor guardado, repite la prueba sin pedir nada.

Los errores de validación del servicio de HU09-T03 (`ProviderValidationError`) se muestran con su propio texto, que es fijo y nunca incluye la clave; por ejemplo, «El proveedor ya está configurado.». `InvalidProviderIdError` no debería darse desde la interfaz, porque el identificador sale siempre del catálogo. Si ocurre, se muestra M-E09.

## Enmascarado y seguridad en la interfaz

| Regla | Cómo se cumple |
| :--- | :--- |
| La clave se escribe sin que se vea | `InputBox` con `password: true`. |
| La clave no se vuelve a mostrar | El campo de clave siempre empieza vacío. No hay opción para revelarla ni copiarla. |
| Solo se muestra enmascarada | La descripción del elemento y el prompt de edición usan la clave enmascarada que devuelve el backend. |
| No sale en textos | Mensajes fijos del catálogo, sin interpolar la clave ni respuestas del proveedor. |
| No viaja por los comandos | Los comandos, el `id` y el `contextValue` de los elementos solo llevan el identificador del proveedor. |
| No se registra | La interfaz no escribe la clave en la consola ni en un `OutputChannel`, y no registra los errores del servicio, que podrían contenerla. |
| No se retiene | La interfaz pasa la clave al backend y no la guarda en ningún estado propio. |

En las pruebas de HU09-T07 solo se usan claves inventadas, como `sk-test-FAKE-000000000000a1b2`.

## Contrato con el backend

La interfaz solo habla con el servicio de proveedores de HU09-T03 (`src/providers/providersService.ts`). No usa directamente el almacén de credenciales.

| Operación del servicio | Uso en la interfaz |
| :--- | :--- |
| `listProviders()` | Lista, y proveedor actual al editar o eliminar. Devuelve `ProviderView`, con `maskedApiKey` y nunca la clave en claro. |
| `listCatalog()` | Proveedores y modelos del alta, y modelos de la edición. |
| `addProvider(id, models, apiKey)` | Alta. Comprueba la clave y solo guarda si es correcta. |
| `updateApiKey(id, apiKey)` | Cambio de clave. Comprueba la nueva y, si falla, conserva la anterior. |
| `updateModels(id, models)` | Cambio de modelos, sin comprobar la conexión. |
| `deleteProvider(id)` | Eliminación, primero la clave y después la configuración. |
| `testConnection(id)` | Prueba de conexión. Comprueba la clave guardada y actualiza el estado y la fecha, sin cambiar la clave. |

| Dato | Dirección | ¿En claro? |
| :--- | :--- | :--- |
| API Key al añadir o cambiarla | Interfaz → servicio | Sí, solo como argumento de la llamada |
| API Key al listar | Servicio → interfaz | No: solo `maskedApiKey` |
| Motivo de un fallo | Servicio → interfaz | Categoría fija (`invalid-key`, `network`, `timeout` o `provider-error`), sin la clave ni el cuerpo de la respuesta |

Los errores del almacén (`InvalidApiKeyError` y `CredentialStoreUnavailableError`) llegan a la interfaz tal cual y se traducen a M-E01 y M-E06. Se reconocen por el nombre que fija el contrato del ADR-007.

### Adaptador de la comprobación de conectividad

El servicio recibe la comprobación como `checkConnection(id, apiKey)`. El adaptador de `src/providers/connectivityAdapter.ts` la conecta con la de HU09-T05 (`validateConnectivity`):

- Guarda las direcciones de comprobación de OpenAI, Anthropic, Gemini, Groq y DeepSeek, y de ahí sale la lista de proveedores comprobables para el alta. El alta ofrece solo los que también están en el catálogo.
- Traduce los resultados: `valid` a correcto, `invalid` a `invalid-key`, `network_error` a `network` y `provider_error` a `provider-error`.
- Nunca deja pasar un error. `ProviderError` se traduce según su código (`AUTHENTICATION` a `invalid-key`, `NETWORK` a `network`, `PROVIDER` y `ENDPOINT` a `provider-error`), y cualquier otro error a `provider-error`, sin conservar su texto.

Lo cubre una prueba de contrato que usa la comprobación real de HU09-T05 con `fetch` simulado.

### Supuestos del diseño

| Id | Supuesto | Resultado |
| :--- | :--- | :--- |
| S-1 | Cambiar solo los modelos no vuelve a comprobar la conexión. | Confirmado por HU09-T03 (`updateModels`). |
| S-2 | El usuario elige un subconjunto de los modelos del catálogo. | Confirmado por HU09-T03, que valida que sean del catálogo. |
| S-3 | Las categorías de fallo son `invalid-key`, `network`, `timeout` y `provider-error`. | Confirmado por HU09-T03. HU09-T05 usa otros nombres y cuenta el tiempo agotado (15 s) como fallo de red; lo resuelve el adaptador. |
| S-4 | El ADR-007 se acepta sin cambios en el formato de la clave enmascarada ni en el orden de operaciones. | Confirmado. |
| S-5 | Los textos están solo en español en el Sprint 1; la traducción queda fuera de alcance. | Se mantiene. |

## Entornos

HU09 pide registrar el resultado en los entornos de VS Code soportados e indicar qué pruebas no están disponibles en iOS, Android y web. Para una extensión de VS Code se interpreta así:

| Entorno | Estado | Motivo |
| :--- | :--- | :--- |
| VS Code de escritorio en Linux | Soportado y verificado | Las pruebas de integración se ejecutan aquí, en VS Code 1.95.0 (la versión mínima que admite la extensión). `SecretStorage` usa libsecret o KWallet; sin servicio de llavero, VS Code avisa al usuario (ADR-007) y AURA muestra M-E06 si el almacén falla. |
| VS Code de escritorio en Windows | Soportado, no verificado | No se ejecutan pruebas automáticas en Windows. `SecretStorage` usa DPAPI. |
| VS Code de escritorio en macOS | Soportado, no verificado | No se ejecutan pruebas automáticas en macOS. `SecretStorage` usa el Llavero. |
| VS Code en remoto (SSH, WSL, Codespaces) | No verificado | La extensión se ejecutaría en la máquina remota; queda para más adelante. |
| Web (vscode.dev, github.dev) | No disponible | La extensión usa módulos de Node.js (`node:fs`, `node:path`, `node:crypto`…), que no existen en el navegador, y solo declara un punto de entrada para Node (`main`), no para la web (`browser`). Por eso VS Code para la web no la carga y estas pruebas no se pueden hacer ahí (ADR-001). |
| iOS y Android | No aplica | VS Code no tiene aplicación para móviles; en el navegador del móvil se aplicaría lo mismo que en la web. |

### Cómo se verifica

Las pruebas de integración (`npm run test:integration`, con `@vscode/test-electron`) lanzan VS Code de escritorio sin pantalla, en la versión mínima que admite la extensión (1.95.0), y comprueban la extensión de verdad. Las pruebas unitarias (`npm test`) cubren los flujos con dobles de la API de VS Code.

| Comprobación | Cómo |
| :--- | :--- |
| La extensión se activa | Integración |
| El contenedor AURA y la vista se abren | Integración |
| La lista muestra la clave enmascarada y el estado, también sin clave | Integración (elementos reales de VS Code) y unitarias |
| Estados vacío, carga y error de la lista | Unitarias |
| Alta, edición y eliminación, con **Atrás** y Esc | Unitarias |
| Prueba de conexión de un proveedor guardado | Unitarias (flujo y servicio, también con el almacén real y un proveedor simulado) e integración (el comando existe) |
| Alta y cambio de clave con una clave rechazada o un fallo de red: no se guarda nada | Unitarias |
| La clave no aparece en ningún mensaje, elemento ni en la consola | Unitarias e integración |

No se puede automatizar escribir en el `InputBox` real (VS Code no tiene una API pública para teclear en él) ni el aspecto visual (icono, mensajes de bienvenida o temas). Las pruebas de integración se ejecutan en Linux; en Windows y macOS la extensión está soportada, pero no se verifica de forma automática.

## Accesibilidad

- Los componentes nativos se manejan con el teclado y los lee el lector de pantalla.
- Cada elemento tiene una etiqueta accesible con el nombre, el estado en texto y el final de la clave, por ejemplo: «OpenAI, conexión correcta, clave terminada en a1b2».
- Los iconos de estado son iconos del tema (`ThemeIcon`) y se adaptan a los temas claro, oscuro y de alto contraste.
