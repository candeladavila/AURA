# Diseño del selector de modo, proveedor y modelo en la conversación (HU07-T01)

Este documento describe cómo elige el usuario, desde la propia conversación, el modo (manual o automático) y la pareja de proveedor y modelo a la que se envía cada prompt. Es la referencia de HU07-T02, que lo implementa.

- **Tarea:** HU07-T01 ([#68](https://github.com/candeladavila/AURA/issues/68)), parte de HU07 ([#56](https://github.com/candeladavila/AURA/issues/56)).
- **Requisitos:** RF-07 y RNF-10.
- **Decisiones relacionadas:** [ADR-009](../adr/009-interfaz-conversacion.md) (webview para la conversación), [ADR-007](../adr/007-almacenamiento-de-proveedores.md) (proveedores y claves) y [ADR-012](../adr/012-enrutador-multinivel-experimental.md) (modo automático, sustituye al ADR-006).
- **Referencias de interfaz:** [`docs/ui-references/README.md`](../ui-references/README.md), en especial la decisión 9 del Grill Me: selector básico de proveedor en el compositor.

## Alcance

Incluye la posición y el aspecto del selector, los flujos de elegir, cambiar y enviar, los estados sin proveedores y con un proveedor no disponible, los textos que ve el usuario, el formato de los mensajes entre la webview y la extensión y el punto de enganche del modo automático.

Queda fuera:

- la lógica del modo automático (HU12);
- el envío a los cinco proveedores (HU09-T10, #86) y el catálogo con sus modelos (HU09-T09, #85);
- las pruebas de integración del flujo (HU07-T03).

## Principios

1. **Se elige en la conversación, justo al escribir.** El selector está pegado al campo de texto, como en los chats de IA, y se puede cambiar antes de cada mensaje.
2. **Solo se ofrece lo que se puede usar.** Aparecen los proveedores configurados con clave guardada y dirección de chat en el catálogo. Un proveedor con la clave marcada como inválida se ve, pero no se puede elegir.
3. **El prompt nunca se pierde por la selección.** Si la pareja no está disponible o el envío falla, el texto se conserva y se puede elegir otra pareja.
4. **La webview no decide nada.** La extensión le manda la lista de parejas y comprueba de nuevo la pareja recibida antes de enviar. La webview no recibe claves, ni enmascaradas, ni el mapeo de secretos (ADR-009).
5. **El enmascarado no cambia.** El prompt se sigue enmascarando en local antes de enviarlo, igual que antes.

## Estructura del compositor

El selector forma parte del compositor, en una fila pegada debajo del campo de texto.

```text
┌──────────────────────────────────────────────────────────────┐
│ Escribe un mensaje…                                          │
│                                                              │
├──────────────────────────────────────────────────────────────┤
│ (•) Manual  ( ) Auto   [ OpenAI · gpt-4.1     ▾ ]   [Enviar] │
└──────────────────────────────────────────────────────────────┘
```

| Elemento | Contenido |
| :--- | :--- |
| Modo | Dos opciones, **Manual** y **Auto**. **Auto** se ve desactivada con el texto «Disponible próximamente» hasta que exista HU12. |
| Pareja | Lista desplegable con «Proveedor · modelo», agrupada por proveedor. Solo está activa en modo manual. |
| Aviso | Texto visible junto al selector cuando alguna opción no está disponible (M-07). Las opciones desactivadas de un `<select>` no reciben el foco, así que el motivo tiene que verse también fuera de la lista. |
| Enviar | Botón del compositor. Se desactiva si no hay una pareja elegida. |

Contenido de la lista:

| Proveedor | Cómo aparece |
| :--- | :--- |
| Configurado, con clave y con dirección de chat en el catálogo, sin comprobar (`unchecked`) o con la conexión correcta (`valid`) | Una opción por cada modelo del proveedor, que se puede elegir con normalidad. |
| Con la clave marcada como inválida (`status: "invalid"`) | Sus modelos aparecen en gris, no se pueden elegir y llevan el motivo: «clave inválida, revísala en Proveedores». |
| Eliminado o sin clave guardada | No aparece. |
| Sin dirección de chat en el catálogo | No aparece. |

```text
[ Elige un modelo                         ▾ ]
  OpenAI
    gpt-4.1
    gpt-4.1-mini
  Anthropic
    claude-sonnet-5 — clave inválida, revísala en Proveedores    (gris)
```

## Flujos

### Abrir una conversación

1. El comando `aura.chat.open` abre la conversación directamente, sin preguntar antes por la pareja.
2. Mientras se carga la lista, el selector muestra «Cargando modelos…» desactivado.
3. La pareja inicial es la última que se usó en ese chat. En un chat nuevo es la última pareja usada en cualquier chat, si sigue disponible. Si no, la primera disponible de la lista.

### Elegir o cambiar la pareja

1. El usuario abre la lista y elige una pareja disponible.
2. La extensión guarda la elección para ese chat, de modo que vuelve a aparecer al reabrirlo. La elección se guarda sin ningún secreto: solo el identificador del proveedor y el nombre del modelo. Al borrar el chat, se borra también su pareja guardada.
3. El cambio se aplica al siguiente mensaje. Los mensajes ya enviados no cambian.

### Enviar

1. El usuario escribe y pulsa **Enviar** (o Ctrl+Enter; Cmd+Enter en macOS).
2. La webview manda el texto y la pareja elegida.
3. La pareja se resuelve en este momento, no al abrir el chat. La extensión vuelve a leer los proveedores y comprueba que la pareja sigue disponible:
   - **Disponible:** confirma el envío. La webview limpia el campo, muestra el mensaje y el estado de envío. El prompt se enmascara en local, se guarda y se envía a esa pareja.
   - **No disponible:** responde con un aviso (M-02). El campo conserva el texto y el usuario elige otra pareja.
4. Llega la respuesta, o el error del envío.

### Fallo al enviar

1. Si el envío falla (red, autenticación o proveedor), se muestra el error fijo con **Reintentar**, como hasta ahora.
2. El selector sigue activo: el usuario puede elegir otra pareja antes de reintentar.
3. **Reintentar** vuelve a resolver la pareja y reenvía el mismo prompt, ya enmascarado y guardado, a la que esté elegida en ese momento. No se duplica en el historial.
4. Solo se puede reintentar el último mensaje fallido. Por eso `retry` no lleva identificador del mensaje.
5. El historial registra la pareja con la que se envió finalmente el mensaje, que es la que usará el filtro por proveedor y modelo de RF-15 (HU11).

### Modo automático

1. Sin enrutador, **Auto** está desactivado y muestra «Disponible próximamente». Con el enrutador de HU12-T02, **Auto** sigue desactivado mientras el ajuste experimental `aura.routing.experimental` lo esté, y muestra M-10; al cambiar el ajuste, el chat se actualiza sin reabrirlo (#122).
2. Al elegir **Auto**, la lista de parejas se desactiva y se indica «Lo elige AURA. Si no decide, usa el modelo elegido.» (M-08); el modelo elegido en la lista queda como pareja manual de respaldo. Antes de cada envío se consulta el enrutador (ver «Enganche del modo automático»). Si el enrutador no decide, se usa la pareja manual (ADR-006). Antes de la respuesta se indica la pareja a la que se envió y el nivel que decidió, o que no decidió ninguno (M-09). El historial registra la pareja y el nivel de cada petición. Un envío en modo Auto que llegue con el ajuste desactivado se trata como manual ([diseño de HU12](../hu12-diseno-enrutamiento.md#activación-experimental)).

### Actualizar la lista

La lista se vuelve a leer al abrir la conversación, cuando el panel vuelve a estar visible y antes de cada envío. Si la pareja elegida deja de estar disponible (se eliminó el proveedor o su clave pasó a inválida), la selección queda vacía y aparece M-03.

## Matriz de estados

| Estado | Selector | Enviar | Mensaje |
| :--- | :--- | :--- | :--- |
| Cargando la lista | «Cargando modelos…», desactivado | Desactivado | — |
| Con parejas disponibles | Activo, con la pareja recordada | Activo | — |
| Con alguna opción no disponible | Activo, esas opciones en gris | Activo | M-07, visible junto al selector |
| Sin proveedores configurados | Desactivado | Desactivado | M-01, con el botón **Configurar proveedores** |
| Todos los proveedores con la clave inválida | Activo, todas las opciones en gris | Desactivado | M-04, con el botón **Configurar proveedores** |
| La pareja elegida dejó de estar disponible | Activo, sin selección | Desactivado hasta elegir otra | M-03 |
| Pareja no disponible al enviar | Activo | Desactivado hasta elegir otra | M-02; el campo conserva el texto |
| Enviando | Desactivado | Desactivado | Estado de envío en la conversación |
| Fallo al enviar | Activo | Activo | Error fijo del envío y **Reintentar** |
| Modo Auto (antes de HU12) | Opción **Auto** desactivada | — | «Disponible próximamente» |

## Catálogo de mensajes

Los textos están en español. Ninguno incluye una clave ni partes de ella.

| Id | Cuándo | Texto | Acción |
| :--- | :--- | :--- | :--- |
| M-01 | No hay proveedores configurados | Todavía no has configurado ningún proveedor de IA. | Configurar proveedores |
| M-02 | La pareja no está disponible al enviar | {proveedor} · {modelo} ya no está disponible. Elige otro modelo; tu mensaje sigue aquí. | — |
| M-03 | La pareja elegida dejó de estar disponible | El modelo que tenías elegido ya no está disponible. Elige otro. | — |
| M-04 | Todos los proveedores tienen la clave inválida | Ninguno de tus proveedores está disponible. Revisa sus claves en Proveedores. | Configurar proveedores |
| M-05 | Motivo de una opción en gris | clave inválida, revísala en Proveedores | — |
| M-06 | Modo Auto sin enrutador | Disponible próximamente | — |
| M-08 | Modo Auto elegido | Lo elige AURA. Si no decide, usa el modelo elegido. | — |
| M-09 | Respuesta en modo Auto | Enviado a {proveedor} · {modelo} (decidió el nivel {n}). / Enviado a {proveedor} · {modelo} (ningún nivel decidió; se usó el modelo elegido). | — |
| M-10 | Modo Auto con el ajuste experimental desactivado (#122) | Experimental: actívalo en Ajustes (aura.routing.experimental). | — |
| M-07 | Alguna opción de la lista no está disponible | {proveedores}: clave inválida, revísala en Proveedores. | Configurar proveedores |

**Configurar proveedores** abre la vista de proveedores (`aura.providers.focus`). Los errores del envío son los que ya tiene la conversación (HU09-T10).

## Mensajes entre la webview y la extensión

Todos los mensajes son objetos JSON con un campo `type`. La extensión ignora los tipos que no conoce y los campos con un formato inesperado. Este formato lo pueden reutilizar las tareas que añaden contenido a la conversación (la alerta de HU10, la comparación de HU05 y el modo automático de HU12).

### De la webview a la extensión

| `type` | Campos | Cuándo |
| :--- | :--- | :--- |
| `ready` | — | La webview ha cargado y pide el estado inicial. |
| `select` | `providerId`, `model` | El usuario cambia de pareja. |
| `send` | `text`, `providerId`, `model` | El usuario envía un mensaje. |
| `retry` | `providerId`, `model` | El usuario reintenta el último mensaje fallido, con la pareja elegida en ese momento. |
| `openProviders` | — | El usuario pulsa **Configurar proveedores**. |

### De la extensión a la webview

| `type` | Campos | Cuándo |
| :--- | :--- | :--- |
| `selection` | `pairs`, `selected?`, `auto` | Al cargar y cada vez que cambia la lista. `pairs` es una lista de `{ providerId, providerName, model, available, reason? }`; `selected` es `{ providerId, model }`; `auto` es `{ enabled, reason? }`. |
| `accepted` | — | La extensión acepta el envío; la webview limpia el campo y muestra el mensaje. |
| `unavailable` | `message` | La pareja no está disponible; la webview conserva el texto. |
| `reply` | `text` | Respuesta del proveedor, ya apta para mostrar. |
| `error` | `message`, `canRetry?` | Error del envío. |

`pairs` nunca incluye claves, ni enmascaradas. El texto del prompt solo viaja de la webview a la extensión.

## Enganche del modo automático

El modo automático se engancha con una función asíncrona que la extensión consulta antes de cada envío en modo **Auto**:

```text
elegirPareja(promptEnmascarado, parejasDisponibles) → Promise<{ providerId, model, level } | nada>
```

- Recibe el prompt **ya enmascarado**, nunca el original, y la lista de parejas disponibles, para no elegir una que no esté configurada.
- Es asíncrona porque los niveles 1 y 2 del enrutador no responden al instante.
- Si devuelve una pareja disponible, se envía a esa pareja y el historial registra el `level` que decidió (ADR-006, RF-15).
- Si devuelve nada, porque ningún nivel decide con confianza, o una pareja que no está disponible, se usa la pareja manual (ADR-006).

La implementa HU12-T02 (#77). El contrato y su prueba se cierran entre HU07 y HU12 antes de integrar. Hasta entonces, el modo **Auto** está desactivado.

## Contrato con otras tareas

| Pieza | De quién | Uso |
| :--- | :--- | :--- |
| `ProvidersService.listProviders()` | HU09-T03 | Proveedores configurados, con `status` y `maskedApiKey`. Sin `maskedApiKey` no tienen clave y no aparecen. |
| `ProvidersService.listCatalog()` y su dirección de chat | HU09-T09 (#85) y HU09-T10 (#86) | Modelos de cada proveedor y si tiene dirección de chat. |
| `sendConversation` | HU09-T10 (#86) | Envío a la pareja elegida, sin cambios en su contrato: recibe el proveedor resuelto en el catálogo y el modelo. La pareja se resuelve al enviar y al reintentar. |
| Enrutador del modo automático | HU12-T02 (#77) | La función del apartado anterior. |
| Mensajes del usuario en el historial | HU05-T05 (#66) | `content` (original enmascarado), `optimized_content` (optimizado enmascarado o `NULL`) y `optimized` (0/1). Los usa la comparación de HU05-T04 (#65). |

### Supuestos del diseño

| Id | Supuesto | Estado |
| :--- | :--- | :--- |
| S-1 | El enrutador recibe el prompt enmascarado y las parejas disponibles, es asíncrono y devuelve `{ providerId, model, level }` o nada; si devuelve nada, se usa la pareja manual. | Confirmado por HU12-T01 y HU12-T02 |
| S-2 | La lista provisional de proveedor y modelo de HU09-T10 se sustituye por este selector, sin cambiar la función de envío. La pareja se resuelve al enviar y al reintentar. | Confirmado por HU09-T10 |
| S-3 | La elección de cada chat se guarda en el almacenamiento de la extensión (`globalState`), con solo el identificador del proveedor y el modelo. Al borrar un chat, se borra también su pareja guardada. | Confirmado en la revisión |
| S-4 | El historial guarda en cada mensaje del usuario `content`, `optimized_content` y `optimized`, siempre enmascarados. | Confirmado por HU05-T05 |

## Entornos

Como en HU09, la extensión está soportada en VS Code de escritorio. Las pruebas de integración se ejecutan en Linux; en Windows y macOS está soportada pero no se verifica de forma automática. En la web (vscode.dev) no está disponible porque usa módulos de Node.js, y en iOS y Android no aplica. HU07-T03 registra el resultado.

## Accesibilidad

- El modo es un grupo de dos opciones con su etiqueta. **Auto** desactivado anuncia «Disponible próximamente».
- La pareja es un `<select>` nativo con la etiqueta «Modelo», agrupado por proveedor. Las opciones en gris incluyen el motivo en su texto.
- Todo se usa con el teclado: Tab entre el campo, el modo, la lista y Enviar. Ctrl+Enter (Cmd+Enter en macOS) envía.
- Como las opciones desactivadas no reciben el foco, el motivo de las que no están disponibles se repite en el aviso visible junto al selector (M-07).
- Los colores son los del tema de VS Code. El estado nunca se indica solo con el color: las opciones no disponibles llevan su motivo en texto.
