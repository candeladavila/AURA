# Diseño de la vista del historial de peticiones (HU11-T03 y HU11-T04)

Este documento describe la vista de la extensión desde la que el usuario consulta sus peticiones a los proveedores de IA, de la más reciente a la más antigua, las filtra y borra al momento los datos sensibles guardados de un chat. La implementación está en `src/history/`.

- **Tareas:** HU11-T03 ([#158](https://github.com/candeladavila/AURA/issues/158)) y HU11-T04 ([#159](https://github.com/candeladavila/AURA/issues/159)), parte de HU11 ([#155](https://github.com/candeladavila/AURA/issues/155)).
- **Requisitos:** RF-15, RNF-01, RNF-09, RNF-10 y RNF-13.
- **Decisiones relacionadas:** [ADR-005](../adr/005-deteccion-y-enmascarado-de-secretos.md) (enmascarado y mapeo de secretos) y [ADR-008](../adr/008-componentes-nativos-para-vistas.md) (componentes nativos para las vistas).
- **Contrato de datos:** modelo y almacén del historial de HU11-T01 ([#156](https://github.com/candeladavila/AURA/issues/156)), en [`src/persistence/requestHistory.ts`](../../src/persistence/requestHistory.ts).

## Alcance

Incluye la estructura de la vista, sus estados (carga, vacío, sin resultados, error y con peticiones), los filtros por proveedor, modelo y datos sensibles, el borrado inmediato de los datos sensibles guardados de un chat y los textos que ve el usuario.

Queda fuera:

- registrar cada petición en el almacén (HU11-T02);
- las pruebas de integración de la historia con el dataset sintético (HU11-T06, [#161](https://github.com/candeladavila/AURA/issues/161)).

## Principios

1. **La vista solo muestra metadatos.** Fecha, proveedor, modelo, tokens y número y tipo de datos sensibles, que es lo que guarda el contrato de HU11-T01, y el título del chat, que ya está enmascarado. Nunca muestra un prompt, una respuesta, un marcador ni un valor original (RNF-01).
2. **El vocabulario es el de la alerta de HU10** ([diseño](hu10-alerta-detecciones.md)): «datos sensibles» para lo que AURA ocultó, y el mismo nombre de cada tipo.
3. **Componentes nativos de VS Code** (ADR-008), como la vista de proveedores ([diseño](hu09-gestion-proveedores.md)).
4. **El estado nunca se transmite solo con un icono.** Siempre va acompañado de texto en la descripción y en la etiqueta accesible.

## Estructura de la vista

La vista **Historial** (`aura.history`) está en el contenedor **AURA** de la barra de actividad, debajo de **Proveedores de IA**. Es un `TreeView` de un solo nivel con una fila por petición, en el orden que devuelve el almacén: de la más reciente a la más antigua.

```text
AURA
  PROVEEDORES DE IA
  HISTORIAL                                          [Filtrar…] [Quitar filtros] [Actualizar]
  Filtrado por: proveedor OpenAI · con datos sensibles
    (escudo)  11/12/2026, 14:05   OpenAI · gpt-4.1-mini · 25 tokens · 2 datos sensibles   [Borrar]
    (círculo) 11/12/2026, 13:40   Groq · openai/gpt-oss-20b · tokens sin datos · sin datos sensibles
    (círculo) 10/12/2026, 18:02   OpenAI · gpt-4.1 · 310 tokens · sin datos sensibles
```

| Zona | Contenido |
| :--- | :--- |
| Barra de título | **Filtrar historial…** (`$(filter)`), **Quitar filtros** (`$(clear-all)`), solo con algún filtro activo, y **Actualizar historial** (`$(refresh)`). |
| Mensaje de la vista | Con algún filtro activo, «Filtrado por:» y los filtros activos, encima de las filas ([Filtros](#filtros)). Sin filtros, no hay mensaje. |
| Etiqueta | Fecha y hora del envío, en la hora local del equipo (`dd/mm/aaaa, hh:mm`). |
| Descripción | Proveedor · modelo · tokens · datos sensibles. |
| Icono | `$(shield)` si AURA ocultó algún dato sensible y `$(circle-outline)` si no. |
| Tooltip | El chat, los tokens, los datos sensibles por tipo y, si la pareja la eligió el modo Auto, su nivel (tabla siguiente). |
| Etiqueta accesible | Lo mismo que la etiqueta y la descripción, separado por comas; por ejemplo: «11/12/2026, 14:05, OpenAI, gpt-4.1-mini, 25 tokens, 2 datos sensibles». |
| Acción de la fila | **Borrar datos sensibles guardados** (`$(trash)`), al pasar el ratón y en el menú contextual. No aparece en la paleta de comandos. |

| Dato | Texto |
| :--- | :--- |
| Proveedor | Nombre del catálogo de proveedores. Si ya no está en el catálogo, su identificador. |
| Tokens en la descripción | «N tokens», «1 token» o «tokens sin datos» si el proveedor no comunicó el total. Cero es un dato conocido: «0 tokens». |
| Datos sensibles en la descripción | «N datos sensibles», «1 dato sensible» o «sin datos sensibles». N es la suma de todos los tipos. |
| Primera línea del tooltip | «Chat: {título}». |
| Tokens en el tooltip | «Tokens: {entrada} de entrada, {salida} de salida, {total} en total». Cada dato que falta dice «sin datos»; si faltan los tres, «Tokens: sin datos». |
| Datos sensibles en el tooltip | «Datos sensibles:» y una línea por tipo, por ejemplo «Token de GitHub: 2», con el nombre de la alerta de HU10. Sin detecciones, «Sin datos sensibles». |
| Modo Auto | «Elegido por el modo Auto (nivel {N})», solo si el enrutador eligió la pareja. |

## Flujos

### Lista

Al abrir la vista se lee el historial. Mientras tanto, la vista muestra su barra de progreso.

- **Con peticiones:** se muestra la lista.
- **Sin peticiones (vacío):** mensaje de bienvenida: «Todavía no hay peticiones en el historial. Cada petición que envíes desde el chat aparecerá aquí.»
- **Error al leer:** «No se pudo cargar el historial.» con el botón **Reintentar**. El error no se muestra ni se registra, porque podría contener datos sensibles.

- **Ninguna petición cumple los filtros (sin resultados):** «Ninguna petición cumple los filtros.» con el enlace **Quitar filtros**. Sustituye al mensaje de historial vacío mientras haya algún filtro activo.

**Actualizar historial** vuelve a leer el historial, con los filtros activos.

La vista lee el historial desde un único punto (`src/history/historyReader.ts`), que es lo único que conoce el contrato del almacén: pide `list()` sin filtros, o `list(filtro)` con los filtros activos. El historial es local y no depende de la sesión. Mientras HU11-T02 no conecte el almacén en SQLite, la extensión registra la vista con una lectura vacía (`readRequestHistory` en `src/extension.ts`) y la vista muestra su estado vacío.

### Filtros

Cumplen el filtrado por modelo o proveedor y por datos sensibles detectados de HU11 (RF-15). La vista pasa los filtros al almacén con `list(filtro)` del contrato de HU11-T01: se combinan entre sí y proveedor y modelo se comparan por identificador exacto.

**Filtrar historial…** abre una lista con los tres filtros y su valor actual, y **Quitar filtros**:

```text
Filtrar historial
  Proveedor          Todos
  Modelo             Todos
  Datos sensibles    Con y sin datos sensibles
  ─────────
  Quitar filtros
```

Al elegir un filtro se abren sus opciones, con el botón **Atrás**:

| Filtro | Opciones |
| :--- | :--- |
| Proveedor | «Todos» y los proveedores, por orden alfabético. |
| Modelo | «Todos» y los modelos, por orden alfabético. Con un proveedor elegido, solo los suyos; si no, cada modelo una vez, con los proveedores que lo usaron al lado. |
| Datos sensibles | «Con y sin datos sensibles», «Con datos sensibles» y «Sin datos sensibles». |

- Al elegir una opción, el filtro se aplica al momento y se vuelve a la lista de filtros con el valor nuevo, para combinarlos. **Atrás** vuelve sin cambiar nada y Esc cierra la lista.
- Al elegir un proveedor, si el modelo elegido no es de ese proveedor, el filtro de modelo vuelve a «Todos». Así nunca se combinan un proveedor y un modelo que no van juntos.
- «Todos» y «Con y sin datos sensibles» quitan ese filtro.
- **Quitar filtros** quita los tres, cierra la lista y vuelve a mostrar todo el historial. También está en la barra de título y en el mensaje sin resultados.
- Los filtros duran mientras VS Code está abierto; no se guardan.

Las opciones de proveedor y modelo salen del propio historial, sin filtros: son los proveedores y modelos de alguna petición, con el nombre del catálogo o, si ya no está en él, su identificador. El catálogo ofrecería opciones que nunca darían resultados y no tendría los proveedores retirados. Sin peticiones, proveedor y modelo solo ofrecen «Todos».

El mensaje de la vista nombra solo los filtros activos, por ejemplo «Filtrado por: proveedor OpenAI · modelo gpt-4.1-mini · con datos sensibles» o «Filtrado por: sin datos sensibles». El lector de pantalla lo lee.

### Borrar los datos sensibles guardados de un chat

Cumple la opción de borrar el mapeo de un chat de forma inmediata que piden el ADR-005 y RNF-13.

1. El usuario pulsa **Borrar datos sensibles guardados** en una fila.
2. Un diálogo modal pide confirmación: «¿Borrar los datos sensibles guardados de «{título del chat}»?», con el detalle «Los datos sensibles de este chat ya no se podrán mostrar con su valor real. El chat y su historial se conservan. Esta acción no se puede deshacer.» y el botón **Borrar**.
3. Al confirmar, se borra el mapeo de todo el chat con `ChatHistory.clearMapping`, mientras la vista muestra su barra de progreso.
4. Éxito: «Se han borrado los datos sensibles guardados de este chat.»
5. Error: «No se pudieron borrar los datos sensibles guardados. Inténtalo de nuevo.» El error no se muestra ni se registra.

La acción borra el mapeo del chat entero, no solo el de esa petición: el mapeo se guarda por chat (ADR-005). El diálogo lo deja claro al nombrar el chat.

### Casos límite

- **Se elimina un chat.** El contrato de HU11-T01 borra sus entradas del historial en cascada, y eliminar el chat ya borra su mapeo. Al volver a leer el historial, sus filas desaparecen. Si el chat se elimina justo entre la lectura del historial y la de los chats, sus entradas tampoco se muestran. Si así se omiten todas las filas, la vista muestra el estado vacío.
- **El mapeo ya no existe**, porque caducó a los 30 días o porque ya se borró. El almacén seguro no permite saberlo sin leer el mapeo, y borrarlo dos veces no falla. La acción sigue disponible y el mensaje de éxito es cierto: el chat ya no tiene datos sensibles guardados.
- **Un filtro deja de tener resultados**, por ejemplo porque se eliminó el único chat con ese modelo. Al actualizar, la vista muestra el mensaje sin resultados con **Quitar filtros**.
- **El chat se elimina con la vista abierta.** Hasta que se actualiza la vista, su fila sigue en pantalla. Si el usuario pulsa la acción en esa fila, no se pregunta ni se borra nada.

## Matriz de estados

| Pantalla | Carga | Vacío | Con datos | Error |
| :--- | :--- | :--- | :--- | :--- |
| Lista | Barra de progreso de la vista | Mensaje de bienvenida | Filas de la más reciente a la más antigua | «No se pudo cargar el historial.» y **Reintentar** |
| Lista con filtros | Barra de progreso de la vista | «Ninguna petición cumple los filtros.» y **Quitar filtros** | «Filtrado por: …» y las filas que cumplen los filtros | «No se pudo cargar el historial.» y **Reintentar** |
| Borrar datos sensibles guardados | Barra de progreso de la vista | — | «Se han borrado los datos sensibles guardados de este chat.» | «No se pudieron borrar los datos sensibles guardados. Inténtalo de nuevo.» |

## Seguridad en la interfaz

- La vista solo recibe los campos del contrato de HU11-T01, que no tiene ningún campo para prompts, marcadores ni valores originales.
- Los filtros y su mensaje solo usan identificadores y nombres de proveedor y modelo, que ya se muestran en las filas. Una prueba comprueba con un token inventado en el título del chat que tampoco aparece con filtros activos.
- El título del chat se guarda enmascarado en SQLite al crear el chat. Una prueba crea un chat con un token inventado y comprueba que no aparece en la etiqueta, la descripción, el tooltip ni la etiqueta accesible.
- Los comandos reciben la fila, que solo lleva identificadores y textos ya mostrados.
- Ni la lectura ni el borrado muestran o registran el texto de un error.

## Accesibilidad

- Los componentes nativos se manejan con el teclado y los lee el lector de pantalla.
- Cada fila tiene una etiqueta accesible con la fecha, el proveedor, el modelo, los tokens y los datos sensibles.
- El icono de datos sensibles siempre va acompañado del mismo dato en texto.

## Entornos

Como el resto de vistas del contenedor AURA, está soportada en VS Code de escritorio y aparece en las dos versiones de la extensión que genera `npm run build:variants`. Las pruebas de integración se ejecutan en Linux.
