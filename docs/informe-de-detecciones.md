# Estructura del informe de detecciones (HU10-T01)

Este documento define los campos del informe que acompaña a la respuesta del proveedor cuando AURA detecta secretos en el prompt (RF-13). Es el acuerdo de interfaz entre quien genera el informe y quien lo muestra.

- **Tarea:** HU10-T01 ([#71](https://github.com/candeladavila/AURA/issues/71)), parte de HU10 ([#57](https://github.com/candeladavila/AURA/issues/57)).
- **Requisitos:** RF-13, RNF-01 y RNF-13.
- **Decisión relacionada:** [ADR-005](adr/005-deteccion-y-enmascarado-de-secretos.md).
- **Lo usan:** HU10-T02 ([#72](https://github.com/candeladavila/AURA/issues/72)), que genera el informe a partir de la salida de HU03; HU10-T03 ([#73](https://github.com/candeladavila/AURA/issues/73)), que diseña la alerta que lo presenta; HU10-T04 ([#74](https://github.com/candeladavila/AURA/issues/74)), que la adjunta a la respuesta, y HU10-T05 ([#75](https://github.com/candeladavila/AURA/issues/75)), que lo prueba.

## Alcance

El informe recoge los secretos que el enmascarado de HU03 ([`src/masking/`](../src/masking/)) detecta en un prompt. RF-13 menciona también vulnerabilidades de código, pero AURA aún no tiene ningún detector de vulnerabilidades. Cuando exista, ampliará esta estructura.

Queda fuera:

- el aspecto de la alerta, sus textos y el formato con que se muestra cada marcador (HU10-T03);
- dónde se adjunta el informe a la respuesta (HU10-T04);
- si el informe se guarda en el historial (HU11, Sprint 3).

## Cuándo hay informe

Hay un informe por cada petición en la que se enmascara al menos un secreto. Si no se enmascara nada, no hay informe ni alerta.

## Campos

```ts
interface DetectionReport {
  /** Identificador de la petición, el mismo que devuelve el enmascarado. */
  requestId: string;
  /** Último día en que el valor real se puede recuperar, en formato AAAA-MM-DD. */
  recoverableUntil: string;
  /** Una entrada por secreto enmascarado, en el orden en que aparecen en el prompt. Nunca vacía. */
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

Es el aviso de retención que exige RNF-13. El mapeo de un chat se borra a los 30 días de su última actividad (ADR-005), y la petición que genera el informe es esa última actividad. Por tanto, el campo es la fecha local de la petición más 30 días. Si el chat vuelve a usarse, el plazo se amplía, y el informe de esa nueva petición mostrará la fecha nueva.

### `type` y `typeLabel`

`type` es el identificador del patrón del [catálogo](patrones-de-secretos.md) que detectó el secreto (`SecretPatternId` en [`secret-patterns.ts`](../src/masking/secret-patterns.ts)). `typeLabel` es la `description` de ese patrón, que el catálogo reserva para informes e incidencias.

Hay dos casos en que el tipo no sale directamente de una sola coincidencia:

- **Coincidencias solapadas.** El enmascarado une las coincidencias que se solapan en un solo tramo y un solo marcador. El tipo es el de la coincidencia que empieza antes y, si empiezan en la misma posición, el del patrón que va antes en el catálogo.
- **Secretos ya conocidos.** El enmascarado también oculta los valores que ya se enmascararon en peticiones anteriores del mismo chat, aunque ningún patrón los reconozca en este prompt. Si ningún patrón del catálogo forma parte del tramo, el tipo es `known-secret` y `typeLabel` es «Secreto enmascarado antes en este chat».

### `location`

Indica la línea y la columna en las que empieza el secreto en el prompt que escribió el desarrollador, no en el enmascarado. Ambas empiezan en 1. Las columnas se cuentan en unidades UTF-16, como en las posiciones de VS Code y de las cadenas de JavaScript. Tanto `\n` como `\r\n` cuentan como un solo salto de línea.

Se usa el prompt original porque es el que conoce el desarrollador. En el prompt enmascarado las líneas pueden cambiar, porque una clave privada de varias líneas se sustituye por un marcador de una sola.

La ubicación es aproximada a propósito: solo indica dónde empieza el secreto, no dónde acaba. Así no revela su longitud.

### `marker`

Es el marcador exacto que sustituyó al secreto en el prompt enviado al proveedor, con el formato `<SECRET_<requestId>_<n>>` de `maskRequest`. Representa el enmascaramiento aplicado, y la alerta decide cómo mostrarlo (por ejemplo, `[SECRET_1]` en la referencia [V11](ui-references/03-seguridad/V11-enmascaramiento.png)).

## Lo que el informe nunca contiene

El informe puede aparecer en la vista de conversación, en logs y, más adelante, en el historial. Por eso, ningún campo puede contener el valor original ni nada derivado de él (RNF-01):

- ni el valor, ni un prefijo, ni un sufijo, ni sus últimos caracteres (el enmascarado de las API Keys del ADR-007, con los 4 últimos caracteres, no se aplica aquí);
- ni la longitud del valor, ni la posición en la que acaba;
- ni un hash o huella del valor, que permitiría comprobar por fuerza bruta un secreto corto;
- ni la línea o el fragmento del prompt que lo rodea, que puede contener otros secretos que el catálogo no detecta.

Sí puede contener el nombre de la variable que el desarrollador escribió, porque está en el prompt enviado, pero el informe no lo incluye: con el tipo y la ubicación basta.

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

Informe de la petición, hecha el 2 de diciembre de 2026:

```json
{
  "requestId": "9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90",
  "recoverableUntil": "2027-01-01",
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

## Notas para HU10-T02

Hoy `maskRequest` devuelve el texto enmascarado y el mapeo, pero no el tipo ni la posición de cada secreto. Para generar el informe hay que exponer esos datos desde el enmascarado, que es el único sitio donde se conocen. Al hacerlo, el valor no debe salir de `src/masking/`: el generador del informe recibe solo el tipo, la posición de inicio y el marcador.

## Acuerdo

| Tarea | Responsable | Estado |
| :--- | :--- | :--- |
| HU10-T02 Generar el informe | José Carlos | Pendiente de confirmar en la revisión |
| HU10-T03 Diseñar formato de alerta | José Javier | Pendiente de confirmar en la revisión |

Cualquier cambio en estos campos después del acuerdo se hace en este documento y se avisa a los responsables de HU10-T02 a HU10-T05.
