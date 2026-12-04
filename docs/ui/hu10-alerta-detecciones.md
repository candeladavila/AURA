# Diseño de la alerta de detecciones en la conversación (HU10-T03)

Este documento describe cómo se muestra, entre cada mensaje del usuario y su respuesta, la alerta con los datos sensibles que AURA ocultó en el prompt antes de enviarlo. Es la referencia de HU10-T04, que la adjunta a la respuesta.

- **Tarea:** HU10-T03 ([#73](https://github.com/candeladavila/AURA/issues/73)), parte de HU10 ([#57](https://github.com/candeladavila/AURA/issues/57)).
- **Requisitos:** RF-13 y RNF-11, además de RNF-01 (nunca el valor original) y RNF-13 (fecha de recuperación).
- **Decisiones relacionadas:** [ADR-009](../adr/009-interfaz-conversacion.md) (webview para la conversación) y [ADR-005](../adr/005-deteccion-y-enmascarado-de-secretos.md) (enmascarado y mapeo).
- **Estructura del informe:** [`docs/informe-de-detecciones.md`](../informe-de-detecciones.md) (HU10-T01).
- **Referencias de interfaz:** [`docs/ui-references/README.md`](../ui-references/README.md), en especial la decisión 8 del Grill Me (escudo discreto y aviso desplegable que muestra tipo, cantidad y marcadores sin valores originales), y la referencia V11.

## Alcance

Incluye la posición y el aspecto de la alerta, su contenido, los estados con y sin detecciones, los textos que ve el usuario, el mensaje que la lleva a la webview y la accesibilidad.

Queda fuera:

- generar el informe (HU10-T02, #72);
- adjuntarlo a la respuesta en el flujo de envío (HU10-T04, #74);
- las pruebas del informe (HU10-T05, #75);
- las vulnerabilidades de código, que RF-13 menciona pero que AURA aún no detecta;
- guardar el informe en el historial (HU11).

## Principios

1. **Nunca el valor.** La alerta no muestra el valor original ni ninguna parte de él: ni prefijos, ni sufijos, ni su longitud, ni la línea que lo rodea. Solo lo que trae el informe (RNF-01).
2. **Junto a la respuesta.** Como en la referencia V11, la alerta va entre el mensaje del usuario y la respuesta a la que corresponde, no en una notificación ni arriba de la conversación.
3. **Discreta.** Un escudo y una línea de resumen, cerrada por defecto. Informa de lo que se hizo, sin prometer una seguridad absoluta.
4. **Sin detecciones, sin alerta.** Si el informe no tiene detecciones, no aparece nada.

## Estructura de la alerta

La alerta es un bloque desplegable entre el mensaje del usuario y la respuesta. Cerrado, muestra solo el resumen:

```text
                          Revisa esta configuración: …

  > (escudo) AURA ocultó 3 datos sensibles antes de enviar

AURA
  Usa variables de entorno para las credenciales y no las
  escribas en el código.
```

Abierto, muestra una fila por detección y la fecha de recuperación:

```text
  v (escudo) AURA ocultó 3 datos sensibles antes de enviar
    ID de clave de acceso de AWS      Línea 2, columna 19   [SECRET_1]
    Secreto asignado entre comillas   Línea 3, columna 16   [SECRET_2]
    Token de GitHub                   Línea 5, columna 8    [SECRET_3]
    Podrás ver los valores originales en este chat hasta
    el 1 ene 2027, 16:30.
```

| Elemento | Contenido | Campo del informe |
| :--- | :--- | :--- |
| Resumen | «AURA ocultó N datos sensibles antes de enviar» (A-01 y A-02), donde N es el número de detecciones. | Longitud de `detections` |
| Tipo | Nombre del tipo de secreto. | `typeLabel` |
| Ubicación | «Línea L, columna C», donde empieza el secreto en el prompt que escribió el desarrollador. | `location.line` y `location.column` |
| Marcador | Abreviado, `[SECRET_n]`, con `n` el número final del marcador. El marcador completo aparece en el texto de ayuda al pasar el ratón. | `marker` |
| Fecha de recuperación | «Podrás ver los valores originales en este chat hasta el {fecha}» (A-03), en hora local. | `recoverableUntil` |

Las filas siguen el orden del informe, que es el orden en que los secretos aparecen en el prompt.

## Ejemplo con varias detecciones

Prompt que escribe el desarrollador, con secretos inventados:

```text
Revisa esta configuración:
AWS_ACCESS_KEY_ID=AKIAEXAMPLE000000000
db_password = "fake-Pa55-w0rd-9xQ"
GITHUB_ACTIONS=true
token: ghp_FAKEexampleTOKEN00000000000000000000
```

Informe que recibe la webview (formato de HU10-T01). La última actividad del chat es el 2 de diciembre de 2026 a las 15:30 UTC:

```json
{
  "requestId": "9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90",
  "recoverableUntil": "2027-01-01T15:30:00.000Z",
  "detections": [
    {
      "type": "aws-access-key-id",
      "typeLabel": "ID de clave de acceso de AWS",
      "location": { "line": 2, "column": 19 },
      "marker": "<SECRET_9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90_1>"
    },
    {
      "type": "generic-quoted-assignment",
      "typeLabel": "Secreto asignado entre comillas",
      "location": { "line": 3, "column": 16 },
      "marker": "<SECRET_9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90_2>"
    },
    {
      "type": "github-token",
      "typeLabel": "Token de GitHub",
      "location": { "line": 5, "column": 8 },
      "marker": "<SECRET_9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90_3>"
    }
  ]
}
```

Alerta abierta, en un equipo con la hora de Madrid:

```text
  v (escudo) AURA ocultó 3 datos sensibles antes de enviar
    ID de clave de acceso de AWS      Línea 2, columna 19   [SECRET_1]
    Secreto asignado entre comillas   Línea 3, columna 16   [SECRET_2]
    Token de GitHub                   Línea 5, columna 8    [SECRET_3]
    Podrás ver los valores originales en este chat hasta
    el 1 ene 2027, 16:30.
```

Al pasar el ratón sobre `[SECRET_3]` aparece `<SECRET_9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90_3>`. Ni `AKIAEXAMPLE000000000`, ni `fake-Pa55-w0rd-9xQ`, ni `ghp_FAKEexampleTOKEN00000000000000000000`, ni ninguna parte de ellos aparecen en la alerta.

## Estados

| Estado | Qué se ve |
| :--- | :--- |
| Sin detecciones | Nada. La respuesta se muestra sin alerta. |
| Una detección | Resumen en singular (A-01) y una fila. |
| Varias detecciones | Resumen en plural (A-02) y una fila por detección. |
| Fallo al enviar | Nada, porque no hay respuesta. Si el reintento sale bien, la alerta aparece encima de esa respuesta. |
| Cerrada (por defecto) | Solo el resumen. |
| Abierta | Las filas y la fecha de recuperación. |

## Catálogo de mensajes

Los textos están en español. Ninguno incluye el valor de un secreto ni partes de él.

| Id | Cuándo | Texto |
| :--- | :--- | :--- |
| A-01 | Resumen con una detección | AURA ocultó 1 dato sensible antes de enviar |
| A-02 | Resumen con varias detecciones | AURA ocultó {N} datos sensibles antes de enviar |
| A-03 | Fecha de recuperación | Podrás ver los valores originales en este chat hasta el {fecha}. |
| A-04 | Ubicación de una detección | Línea {L}, columna {C} |

`{fecha}` es `recoverableUntil` en la hora local del equipo, con día, mes abreviado, año y hora (por ejemplo, «1 ene 2027, 16:30»). El tipo es el `typeLabel` del informe, que ya viene en español; para los secretos conocidos es «Secreto enmascarado antes en este chat».

## Mensaje entre la extensión y la webview

La alerta reutiliza el mensaje `reply` del [diseño de HU07](hu07-seleccion-modelo.md#mensajes-entre-la-webview-y-la-extensión), con un campo opcional más:

| `type` | Campos | Cuándo |
| :--- | :--- | :--- |
| `reply` | `text`, `report?` | Respuesta del proveedor. `report` es el informe de detecciones de esa petición, con el formato de HU10-T01, y solo va cuando tiene alguna detección. |

- El informe no contiene ningún secreto, así que puede llegar a la webview (ADR-009).
- La webview coloca la alerta encima del texto de la respuesta, debajo del mensaje del usuario.
- La webview no calcula nada a partir del prompt: solo muestra lo que trae el informe.
- Si `report` no llega o no tiene detecciones, no se muestra alerta.

## Contrato con otras tareas

| Pieza | De quién | Uso |
| :--- | :--- | :--- |
| Estructura del informe (`DetectionReport`) | HU10-T01 (#71) | Campos que muestra la alerta. |
| Generación del informe | HU10-T02 (#72) | Informe de cada petición, a partir del enmascarado. |
| Adjuntar el informe a la respuesta | HU10-T04 (#74) | Envía el `reply` con `report` y pinta la alerta con este diseño. |

## Entornos

Como en HU07 y HU09, la extensión está soportada en VS Code de escritorio. Las pruebas de integración se ejecutan en Linux; en Windows y macOS está soportada pero no se verifica de forma automática. En la web (vscode.dev) no está disponible porque usa módulos de Node.js, y en iOS y Android no aplica. HU10-T05 registra el resultado.

## Accesibilidad

- La alerta es un `<details>` con su `<summary>` nativos: se abre y se cierra con Enter o Espacio, y el lector de pantalla anuncia si está abierta o cerrada.
- El escudo es decorativo y no se lee; el resumen ya dice lo que pasó.
- Las filas son una tabla con cabeceras (Tipo, Ubicación y Marcador) para que el lector de pantalla las relacione. En un panel estrecho, cada detección pasa a ocupar varias líneas en lugar de desbordar.
- El marcador completo está en el texto de ayuda, que no se alcanza con el teclado. No hace falta para entender la alerta: el número del marcador abreviado basta para relacionarlo con el texto.
- Los colores son los del tema de VS Code y la alerta no depende solo del color: el resumen y las filas son texto.
