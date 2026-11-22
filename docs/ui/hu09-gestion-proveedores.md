# Diseño de la UI de gestión de proveedores de IA (HU09-T02)

Este documento describe la vista de la extensión desde la que el usuario lista, añade, edita, elimina y prueba sus proveedores de IA. Es la referencia para implementarla en HU09-T07.

- **Tarea:** HU09-T02 ([#13](https://github.com/candeladavila/AURA/issues/13)), parte de HU09 ([#3](https://github.com/candeladavila/AURA/issues/3)).
- **Requisitos:** RF-06, RNF-01, RNF-02, RNF-09, RNF-10 y RNF-11.
- **Decisiones relacionadas:** [ADR-004](../adr/004-almacen-de-credenciales.md), ADR-007 (modelo de almacenamiento de proveedores, en revisión en la [PR #30](https://github.com/candeladavila/AURA/pull/30)) y [ADR-008](../adr/008-componentes-nativos-para-vistas.md) (componentes nativos para las vistas).

## Alcance

Incluye la estructura de la vista, los flujos de lista, alta, edición, eliminación y prueba de conexión, sus estados (vacío, carga, éxito y error), los textos que ve el usuario, las reglas de enmascarado en la interfaz y los entornos en los que se verifica.

Queda fuera:

- el CRUD y la validación de campos (HU09-T03, #14);
- el almacén cifrado de las API Keys y la función de enmascarado (HU09-T04, #15);
- la comprobación de conectividad (HU09-T05, #16);
- el selector manual de modelos (RF-07), que es otra historia aunque compartirá contenedor con esta vista.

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
    ( )    Mistral   ••••••••77de
    (x)    Gemini    ••••••••9f3c
    (!)    Groq      Sin API Key
```

`(ok)`, `( )`, `(x)` y `(!)` representan los iconos de estado de la tabla siguiente.

Los botones de cada fila aparecen al pasar el ratón o al seleccionarla con el teclado, y también en el menú contextual.

| Zona | Contenido |
| :--- | :--- |
| Barra de título | **Añadir proveedor** (`$(add)`) y **Actualizar** (`$(refresh)`). |
| Etiqueta del elemento | Nombre del proveedor. |
| Descripción | Clave enmascarada, o `Sin API Key` si el proveedor no tiene clave guardada. Mientras se comprueba la conexión, `Comprobando…`. |
| Icono | Estado del proveedor (tabla siguiente). |
| Tooltip | Estado en texto, modelos seleccionados y fecha de la última comprobación en hora local. |
| Acciones de la fila | **Probar conexión** (`$(plug)`), **Editar** (`$(edit)`) y **Eliminar** (`$(trash)`). |

| Estado (`ProviderStatus`) | Icono | Texto del tooltip |
| :--- | :--- | :--- |
| `unchecked` | `$(circle-outline)` | Sin comprobar |
| `valid` | `$(pass)` | Conexión correcta |
| `invalid` | `$(error)` | La última comprobación falló: {motivo} |
| Comprobación en curso | `$(loading~spin)` | Comprobando la conexión… |
| Sin API Key | `$(warning)` | Este proveedor no tiene API Key. Edítalo para añadirla. |

El estado «Sin API Key» cubre el caso del ADR-007 en que la configuración y la clave se desincronizan. Mientras una operación sobre un proveedor está en curso, sus acciones se desactivan para que no se lancen dos a la vez.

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

1. **Elegir proveedor.** `QuickPick` con los proveedores del catálogo que aún no están configurados. Hay una sola configuración por proveedor, porque su identificador es el del catálogo (ADR-007). Si no queda ninguno, se informa y el flujo termina.
2. **Elegir modelos.** `QuickPick` de selección múltiple con los modelos del catálogo para ese proveedor, todos marcados por defecto. Hay que dejar al menos uno («Selecciona al menos un modelo.»).
3. **Introducir la API Key.** `InputBox` con `password: true` e `ignoreFocusOut: true`, para que no se pierda lo escrito al cambiar de ventana. Título: «Añadir {proveedor} (3/3)». Prompt: «Pega la API Key de {proveedor}. Se guardará cifrada en el almacén seguro del sistema.» El campo no puede quedar vacío ni con solo espacios («La API Key no puede estar vacía.»).
4. **Comprobar y guardar.** Se muestra una notificación de progreso: «Comprobando la conexión con {proveedor}…». Según el orden del ADR-007, la clave se comprueba antes de guardar:
   - **Correcta:** se guarda, la lista se actualiza con el nuevo proveedor en estado `valid` y aparece «{proveedor} se ha añadido y la conexión es correcta.»
   - **Falla:** no se guarda nada. Se muestra el error correspondiente del [catálogo de mensajes](#catálogo-de-mensajes) con la acción **Volver a introducir la API Key**, que reabre el paso 3 con el campo vacío y conserva el proveedor y los modelos elegidos.

Los pasos 2 y 3 tienen un botón **Atrás**. Pulsar Esc en cualquier paso cancela el alta sin guardar nada y sin mostrar mensaje.

### Edición

La acción **Editar** abre un `QuickPick` «Editar {proveedor}» con dos opciones:

- **Cambiar la API Key.** `InputBox` oculto y vacío. Prompt: «La clave actual termina en {últimos 4 caracteres} (••••••••a1b2). La nueva clave la sustituirá.» Después se comprueba y se guarda igual que en el alta. Si la comprobación falla, **se conserva la clave anterior** y se muestra el error con la acción **Volver a introducir la API Key**. Si tiene éxito: «Se ha actualizado la API Key de {proveedor}.»
- **Cambiar los modelos.** `QuickPick` múltiple con los modelos actuales marcados. Al aceptar se guarda sin volver a comprobar la conexión, porque la clave no cambia. Mensaje: «Se han actualizado los modelos de {proveedor}.»

Si el proveedor no tiene API Key, la edición va directamente a «Cambiar la API Key», con el prompt «Pega la API Key de {proveedor}.».

### Eliminación

1. Diálogo modal de advertencia: «¿Eliminar {proveedor}?», con el detalle «Se borrará su configuración y su API Key de este equipo. Esta acción no se puede deshacer.» y los botones **Eliminar** y **Cancelar**. Esta es la confirmación que el ADR-007 pide antes de borrar.
2. Si se confirma, la fila muestra su progreso y se elimina el proveedor (primero la clave y después la configuración, según el ADR-007).
3. **Éxito:** desaparece de la lista y aparece «Se ha eliminado {proveedor}.». Si era el último, la vista pasa al estado vacío.
4. **Error:** el proveedor sigue en la lista y aparece «No se pudo eliminar {proveedor}. Inténtalo de nuevo.».

### Prueba de conexión

1. La fila pasa a «Comprobación en curso»: icono girando y descripción `Comprobando…`.
2. **Correcta:** estado `valid`, se actualiza la fecha de la última comprobación y aparece «La conexión con {proveedor} es correcta.».
3. **Falla:** estado `invalid`, el motivo aparece en el tooltip y se muestra el error correspondiente con la acción **Editar API Key** si el motivo es la clave.

## Matriz de estados

| Pantalla | Vacío | Carga | Éxito | Error |
| :--- | :--- | :--- | :--- | :--- |
| Lista | Bienvenida con **Añadir proveedor** | Barra de progreso de la vista | Lista con nombre, clave enmascarada y estado | Bienvenida alternativa con **Reintentar** (M-E07) |
| Alta | Aviso si no quedan proveedores por configurar (M-I01) | Notificación «Comprobando la conexión…» | M-S01 y proveedor nuevo en la lista | M-E01 a M-E06; no se guarda nada |
| Edición | — | Notificación «Comprobando la conexión…» (solo al cambiar la clave) | M-S02 o M-S03 | M-E01 a M-E06; se conserva la clave anterior |
| Eliminación | La vista pasa a vacío si era el último | Progreso en la fila | M-S04 | M-E08; el proveedor sigue en la lista |
| Prueba de conexión | — | Icono girando y `Comprobando…` | M-S05 y estado `valid` | M-E02 a M-E05 y estado `invalid` |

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
| M-E02 | Error | El proveedor rechaza la clave | {proveedor} ha rechazado la API Key. Comprueba que es correcta y que sigue activa. | Volver a introducir la API Key / Editar API Key |
| M-E03 | Error | Fallo de red | No se pudo conectar con {proveedor}. Comprueba tu conexión a internet. | Reintentar |
| M-E04 | Error | Tiempo agotado | {proveedor} no ha respondido a tiempo. Inténtalo de nuevo más tarde. | Reintentar |
| M-E05 | Error | Error del proveedor | {proveedor} ha devuelto un error inesperado. Inténtalo de nuevo más tarde. | Reintentar |
| M-E06 | Error | Almacén seguro no disponible (`CredentialStoreUnavailableError`) | No se puede acceder al almacén seguro del sistema. La API Key no se ha guardado. | — |
| M-E07 | Error (en la vista) | No se pudo cargar la lista | No se pudieron cargar los proveedores. | Reintentar |
| M-E08 | Error | No se pudo eliminar | No se pudo eliminar {proveedor}. Inténtalo de nuevo. | — |
| M-E09 | Error | Cualquier otro error | Se ha producido un error inesperado. Inténtalo de nuevo. | — |

**Reintentar** en el alta o la edición vuelve a pedir la API Key con el campo vacío, porque la clave no se conserva en memoria fuera de la operación (ADR-007). En la prueba de conexión de un proveedor ya guardado, repite la prueba sin pedir nada.

`InvalidProviderIdError` no debería darse desde la interfaz, porque el identificador sale siempre del catálogo. Si ocurre, se muestra M-E09.

## Enmascarado y seguridad en la interfaz

| Regla | Cómo se cumple |
| :--- | :--- |
| La clave se escribe sin que se vea | `InputBox` con `password: true`. |
| La clave no se vuelve a mostrar | El campo de clave siempre empieza vacío. No hay opción para revelarla ni copiarla. |
| Solo se muestra enmascarada | La descripción del elemento y el prompt de edición usan la clave enmascarada que devuelve el backend. |
| No sale en textos | Mensajes fijos del catálogo, sin interpolar la clave ni respuestas del proveedor. |
| No viaja por los comandos | Los comandos, el `id` y el `contextValue` de los elementos solo llevan el identificador del proveedor. |
| No se registra | La interfaz no escribe la clave en la consola ni en un `OutputChannel`. |
| No se retiene | La interfaz pasa la clave al backend y no la guarda en ningún estado propio. |

En las pruebas de HU09-T07 solo se usan claves inventadas, como `sk-test-FAKE-000000000000a1b2`.

## Contrato con el backend (propuesta)

La interfaz solo habla con el servicio de proveedores de HU09-T03. No usa directamente el almacén de credenciales. Esta interfaz es una **propuesta pendiente de acordar** con los responsables de HU09-T03 (#14) y HU09-T05 (#16). HU09-T07 la usará con un doble cubierto por una prueba de contrato hasta que exista la implementación real.

```ts
/** Lo que la interfaz recibe de cada proveedor. Nunca contiene la API Key en claro. */
interface ProviderView {
  id: string;
  name: string;
  models: string[];
  status: "unchecked" | "valid" | "invalid";
  lastCheckedAt?: string;     // ISO 8601
  maskedApiKey?: string;      // formato del ADR-007; undefined si no tiene clave
}

/** Entrada del catálogo de proveedores soportados (HU09-T03). */
interface CatalogEntry {
  id: string;
  name: string;
  models: string[];
}

/** Resultado de comprobar la conexión (HU09-T05). */
type ConnectionResult =
  | { ok: true }
  | { ok: false; reason: "invalid-key" | "network" | "timeout" | "provider-error" };

interface ProvidersService {
  listProviders(): Promise<ProviderView[]>;
  listCatalog(): Promise<CatalogEntry[]>;
  /** Comprueba la clave y, si es correcta, guarda el proveedor. Si falla, no guarda nada. */
  addProvider(id: string, models: string[], apiKey: string): Promise<ConnectionResult>;
  /** Comprueba la clave nueva y, si es correcta, sustituye la anterior. Si falla, conserva la anterior. */
  updateApiKey(id: string, apiKey: string): Promise<ConnectionResult>;
  updateModels(id: string, models: string[]): Promise<void>;
  deleteProvider(id: string): Promise<void>;
  testConnection(id: string): Promise<ConnectionResult>;
}
```

| Dato | Dirección | ¿En claro? |
| :--- | :--- | :--- |
| API Key al añadir o cambiarla | Interfaz → servicio | Sí, solo como argumento de la llamada |
| API Key al listar | Servicio → interfaz | No: solo `maskedApiKey` |
| Motivo de un fallo | Servicio → interfaz | Categoría fija, sin la clave ni el cuerpo de la respuesta |

Los errores del almacén (`InvalidApiKeyError` y `CredentialStoreUnavailableError`) llegan a la interfaz tal cual y se traducen a M-E01 y M-E06.

### Supuestos pendientes de confirmar

| Id | Supuesto | Con quién |
| :--- | :--- | :--- |
| S-1 | Cambiar solo los modelos no vuelve a comprobar la conexión. | HU09-T03 (#14) |
| S-2 | El usuario elige un subconjunto de los modelos del catálogo. | HU09-T03 (#14) |
| S-3 | Las categorías de fallo son `invalid-key`, `network`, `timeout` y `provider-error`, y el tiempo límite lo fija HU09-T05. | HU09-T05 (#16) |
| S-4 | El ADR-007 se acepta sin cambios en el formato de la clave enmascarada ni en el orden de operaciones. | HU09-T01 (#12) y HU09-T04 (#15) |
| S-5 | Los textos están solo en español en el Sprint 1; la traducción queda fuera de alcance. | Equipo |

Si alguno cambia, este documento se actualiza antes de cerrar HU09-T07.

## Entornos

HU09 pide registrar el resultado en los entornos de VS Code soportados e indicar qué pruebas no están disponibles en iOS, Android y web. Para una extensión de VS Code se interpreta así:

| Entorno | Estado | Motivo |
| :--- | :--- | :--- |
| VS Code de escritorio en Windows | Soportado | Entorno principal. `SecretStorage` usa DPAPI. |
| VS Code de escritorio en macOS | Soportado | `SecretStorage` usa el Llavero. |
| VS Code de escritorio en Linux | Soportado | `SecretStorage` usa libsecret o KWallet. Sin servicio de llavero, VS Code avisa al usuario (ADR-007) y AURA muestra M-E06 si el almacén falla. |
| VS Code en remoto (SSH, WSL, Codespaces) | No verificado en el Sprint 1 | La extensión se ejecutaría en la máquina remota; queda para más adelante. |
| Web (vscode.dev, github.dev) | No disponible | La extensión se ejecuta sobre Node.js (ADR-001) y no tiene versión web. |
| iOS y Android | No aplica | VS Code no tiene aplicación nativa para móviles. |

HU09-T07 registra el resultado en su pull request con esta lista de comprobación por cada entorno soportado en el que se pruebe (versión de VS Code y sistema operativo):

- [ ] Estado vacío y alta del primer proveedor.
- [ ] Alta con una clave rechazada: no se guarda nada y se muestra M-E02.
- [ ] Lista con la clave enmascarada y el estado correcto.
- [ ] Edición de la clave y de los modelos.
- [ ] Prueba de conexión correcta y fallida.
- [ ] Eliminación con confirmación, y vuelta al estado vacío.
- [ ] La clave no aparece en ningún mensaje, tooltip ni en la salida de la extensión.
- [ ] Todo el flujo se puede hacer solo con el teclado.

## Accesibilidad

- Los componentes nativos se manejan con el teclado y los lee el lector de pantalla.
- Cada elemento tiene una etiqueta accesible con el nombre, el estado en texto y el final de la clave, por ejemplo: «OpenAI, conexión correcta, clave terminada en a1b2».
- Los iconos de estado son iconos del tema (`ThemeIcon`) y se adaptan a los temas claro, oscuro y de alto contraste.
