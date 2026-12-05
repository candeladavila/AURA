# Estructura del informe de detecciones (HU10-T01)

Este documento define los campos del informe que acompaña a la respuesta del proveedor cuando AURA detecta secretos en el prompt (RF-13). Es el acuerdo de interfaz entre quien genera el informe y quien lo muestra.

- **Tarea:** HU10-T01 ([#71](https://github.com/candeladavila/AURA/issues/71)), parte de HU10 ([#57](https://github.com/candeladavila/AURA/issues/57)).
- **Requisitos:** RF-13, RNF-01 y RNF-13 (la fecha de recuperación que ADR-005 exige en este informe).
- **Decisión relacionada:** [ADR-005](adr/005-deteccion-y-enmascarado-de-secretos.md).
- **Lo usan:** HU10-T02 ([#72](https://github.com/candeladavila/AURA/issues/72)), que genera el informe a partir de la salida de HU03; HU10-T03 ([#73](https://github.com/candeladavila/AURA/issues/73)), que diseña la alerta que lo presenta; HU10-T04 ([#74](https://github.com/candeladavila/AURA/issues/74)), que la adjunta a la respuesta, y HU10-T05 ([#75](https://github.com/candeladavila/AURA/issues/75)), que lo prueba.

## Alcance

El informe recoge los secretos que el enmascarado de HU03 ([`src/masking/`](../src/masking/)) detecta en un prompt. RF-13 menciona también vulnerabilidades de código, pero AURA aún no tiene ningún detector de vulnerabilidades. Cuando exista, ampliará esta estructura.

Queda fuera:

- el aspecto de la alerta, sus textos y el formato con que se muestra cada marcador (HU10-T03);
- dónde se adjunta el informe a la respuesta (HU10-T04);
- si el informe se guarda en el historial (HU11, Sprint 3).

## Cuándo hay informe

Cada petición tiene su informe. Si no se enmascara ningún secreto, el informe queda vacío (`detections` es una lista vacía), como pide HU10-T02, y no se muestra ninguna alerta.

## Campos

```ts
interface DetectionReport {
  /** Identificador de la petición, el mismo que devuelve el enmascarado. */
  requestId: string;
  /** Última actividad del chat al generar el informe más 30 días, en ISO 8601 (UTC). */
  recoverableUntil: string;
  /** Una entrada por secreto enmascarado, en el orden en que aparecen en el prompt. Vacía si no hay ninguno. */
  detections: Detection[];
}

interface Detection {
  /** Tipo de secreto: el identificador del catálogo de patrones, o "known-secret". */
  type: SecretPatternId | "known-secret";
  /** Nombre del tipo para mostrar al desarrollador. */
  typeLabel: string;
  /** Ubicación aproximada del secreto en el prompt. */
  location: { line: number; column: number };
  /** Marcador que sustituyó al secreto en el prompt enviado. */
  marker: string;
}
```

El número de secretos enmascarados es la longitud de `detections`; no hay un campo aparte.

### `requestId`

Es el identificador que genera `maskRequest` para la petición. Relaciona el informe con la petición y con su mapeo en `SecretStorage`, sin contener ningún secreto.

### `recoverableUntil`

Es el aviso de retención que exige RNF-13. El mapeo de un chat se borra a los 30 días de su última actividad (ADR-005). Por tanto, el campo es la última actividad registrada del chat (`lastActivityAt`) en el momento de generar el informe más 30 días, con fecha y hora. No se cuenta desde el envío del prompt porque guardar la respuesta también actualiza la última actividad, y el aviso daría una fecha distinta de la que aplica el historial. Se usa fecha y hora para no tener que redondear a un día que quizá no llegue a estar completo. La alerta (HU10-T03) decide cómo mostrarlo en la hora local. Si el chat vuelve a usarse, el plazo se amplía, y el informe de esa nueva petición mostrará la fecha nueva.

### `type` y `typeLabel`

`type` es el identificador del patrón del [catálogo](patrones-de-secretos.md) que detectó el secreto (`SecretPatternId` en [`secret-patterns.ts`](../src/masking/secret-patterns.ts)). `typeLabel` es la `description` de ese patrón, que el catálogo reserva para informes e incidencias. Va en el informe porque la webview de la conversación no tiene el catálogo para traducir `type`.

Hay dos casos en que el tipo no sale directamente de una sola coincidencia:

- **Coincidencias solapadas.** El enmascarado une las coincidencias que se solapan en un solo tramo y un solo marcador.
- **Secretos ya conocidos.** El enmascarado también oculta los valores que ya se enmascararon en peticiones anteriores del mismo chat, aunque ningún patrón los reconozca en este prompt.

La regla es una sola: el tipo de un tramo es el de la coincidencia del catálogo que empieza antes dentro de él y, si varias empiezan en la misma posición, el del patrón que va antes en el catálogo. Los valores ya conocidos no cuentan para elegir el tipo. Solo si ninguna coincidencia del catálogo forma parte del tramo, el tipo es `known-secret` y `typeLabel` es «Secreto enmascarado antes en este chat».

### `location`

Indica la línea y la columna en las que empieza el secreto en el prompt que escribió el desarrollador, no en el enmascarado. Ambas empiezan en 1. Las columnas se cuentan en unidades UTF-16, como en las posiciones de VS Code y de las cadenas de JavaScript. Tanto `\n` como `\r\n` cuentan como un solo salto de línea.

Se usa el prompt original porque es el que conoce el desarrollador. En el prompt enmascarado las líneas pueden cambiar, porque una clave privada de varias líneas se sustituye por un marcador de una sola.

Es la «ubicación aproximada» de RF-13: indica dónde empieza el secreto, pero no dónde acaba, para no revelar su longitud.

### `marker`

Es el marcador exacto que sustituyó al secreto en el prompt enviado al proveedor, con el formato `<SECRET_<requestId>_<n>>` de `maskRequest`. Representa el enmascaramiento aplicado, y la alerta decide cómo mostrarlo (por ejemplo, `[SECRET_1]` en la referencia [V11](ui-references/03-seguridad/V11-enmascaramiento.png)).

## Lo que el informe nunca contiene

El informe puede aparecer en la vista de conversación, en logs y, más adelante, en el historial. Por eso, ningún campo puede contener el valor original ni nada derivado de él (RNF-01):

- ni el valor, ni un prefijo, ni un sufijo, ni sus últimos caracteres (el enmascarado de las API Keys del ADR-007, con los 4 últimos caracteres, no se aplica aquí);
- ni la longitud del valor, ni la posición en la que acaba;
- ni un hash o huella del valor, que permitiría comprobar por fuerza bruta un secreto corto;
- ni la línea o el fragmento del prompt que lo rodea, que puede contener otros secretos que el catálogo no detecta.

Como el informe no lleva ningún secreto, la extensión puede enviarlo a la webview de la conversación (ADR-009).

## Ejemplo

Prompt que escribe el desarrollador, con secretos inventados:

```text
Revisa esta configuración:
AWS_ACCESS_KEY_ID=AKIAEXAMPLE000000000
db_password = "fake-Pa55-w0rd-9xQ"
```

Prompt enmascarado que se envía al proveedor:

```text
Revisa esta configuración:
AWS_ACCESS_KEY_ID=<SECRET_9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90_1>
db_password = "<SECRET_9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90_2>"
```

Informe de la petición. La última actividad registrada del chat al generarlo es el 2 de diciembre de 2026 a las 15:30 UTC:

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
    }
  ]
}
```

Ni `AKIAEXAMPLE000000000` ni `fake-Pa55-w0rd-9xQ`, ni ninguna parte de ellos, aparecen en el informe.

## Generación del informe en HU10-T02

[`maskRequest`](../src/masking/mask-secrets.ts) devuelve los metadatos de detección en el orden de los marcadores emitidos. [`createDetectionReport`](../src/chat/detectionReport.ts) recibe el identificador de petición, esos metadatos y la última actividad registrada del chat. Obtiene las etiquetas del catálogo, calcula la fecha de recuperación y copia solo los campos del contrato, incluidos los de `location`.

La [prueba de contrato](../src/chat/detectionReport.test.ts) usa la salida real de `maskRequest` y comprueba la correspondencia con los marcadores, la lista vacía y la exclusión de campos adicionales. HU10-T04 se encarga de adjuntar el informe a la respuesta.

## Adjuntar el informe a la respuesta en HU10-T04

[`ChatHistory.savePromptWithDetections`](../src/chat/chatHistory.ts) guarda el prompt enmascarado y devuelve sus metadatos de detección, que se conservan con la petición pendiente para que un reintento muestre el mismo informe. Tras guardar la respuesta, [`sendConversation`](../src/chat/conversation.ts) genera el informe con la hora de ese guardado como última actividad del chat y lo entrega por `onReport` solo si hay alguna detección. La vista lo envía en el mensaje `reply` y la webview pinta la alerta según el [diseño de HU10-T03](ui/hu10-alerta-detecciones.md).

## Pruebas del informe en HU10-T05

La [suite del dataset](../src/chat/detectionReport.dataset.test.ts) envía cada prompt del dataset sintético de HU03-T05 desde la conversación hasta un proveedor simulado. Comprueba el tipo y la ubicación de cada detección en el informe y en la alerta, y que ningún valor original aparece en el informe, la alerta, los logs ni la petición. El resultado para el KPI 4 está en la [evidencia de HU10-T05](sprints/HU10-T05-evidencia-informe.md).

## Acuerdo

| Tarea | Estado |
| :--- | :--- |
| HU10-T02 Generar el informe | Pendiente de confirmar en la revisión |
| HU10-T03 Diseñar formato de alerta | Pendiente de confirmar en la revisión |

Cualquier cambio en estos campos después del acuerdo se hace en este documento y se avisa a los responsables de HU10-T02 a HU10-T05.
