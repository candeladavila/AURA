# Diseño de la comparación entre el prompt original y el optimizado (HU05-T04)

Este documento describe cómo se muestra en la conversación el prompt que escribió el desarrollador y el que AURA envió tras optimizarlo, o que se envió sin optimizar.

- **Tarea:** HU05-T04 ([#65](https://github.com/candeladavila/AURA/issues/65)), parte de HU05 ([#55](https://github.com/candeladavila/AURA/issues/55)).
- **Requisitos:** RF-10 (conservar el original para compararlo con el optimizado) y RNF-01 (ningún secreto en claro).
- **Decisiones relacionadas:** [ADR-009](../adr/009-interfaz-conversacion.md) (webview para la conversación) y [ADR-011](../adr/011-optimizacion-local-de-prompts.md) (optimización local).
- **Diseños relacionados:** [interfaz del optimizador](../hu05-modulo-optimizacion.md) (HU05-T02), [selección de modelo](hu07-seleccion-modelo.md) (HU07) y [alerta de detecciones](hu10-alerta-detecciones.md) (HU10).

## Alcance

Incluye la posición y el aspecto de la comparación, sus estados, los textos que ve el usuario, el mensaje que la lleva a la webview y la accesibilidad.

Queda fuera:

- optimizar el prompt y guardar el resultado en el historial (HU05-T03, #64, y HU05-T05, #66);
- el aviso O-01 cuando el optimizador falla (HU05-T05, #66);
- mostrar el número de tokens ahorrados;
- mostrar la comparación al reabrir un chat desde el historial (HU11).

## Principios

1. **Lo que se envió.** La comparación muestra el prompt que se envió realmente al proveedor, ya enmascarado, no lo que se lee del historial. Los secretos y las API Keys configuradas aparecen como marcadores, nunca con su valor (RNF-01).
2. **Junto a la respuesta.** La comparación va entre el mensaje del usuario y la respuesta a la que corresponde, debajo de la alerta de detecciones y encima del aviso O-01.
3. **Discreta.** Una línea de resumen, cerrada por defecto.
4. **Solo lo que se envió.** Solo aparece cuando el proveedor responde. Si se reintenta, compara con la optimización del reintento que salió bien.

## Estructura

La comparación es un bloque desplegable. Cerrada, muestra solo el resumen:

```text
                          Revisa   esta configuración: …

  > (escudo) AURA ocultó 1 dato sensible antes de enviar
  > AURA optimizó el prompt antes de enviarlo

AURA
  Usa variables de entorno para las credenciales.
```

Abierta, con el prompt optimizado:

```text
  v AURA optimizó el prompt antes de enviarlo
    Original
      Revisa   esta configuración:
      AWS=<SECRET_9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90_1>
    Optimizado (enviado)
      Revisa esta configuración:
      AWS=<SECRET_9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90_1>
    Los datos sensibles se muestran como marcadores.
```

Abierta, sin optimizar:

```text
  v El prompt se envió sin optimizar
    Prompt enviado
      Revisa esta configuración:
      AWS=<SECRET_9b2e4c1a-0d7f-4e8b-a6c3-5f1e2d7b8a90_1>
    Los datos sensibles se muestran como marcadores.
```

El prompt que escribió el desarrollador, con un secreto inventado, era `AWS=AKIAEXAMPLE000000000` en la segunda línea. Ese valor no aparece en ninguna parte de la comparación.

| Elemento | Contenido |
| :--- | :--- |
| Resumen | C-01 si el prompt se optimizó; C-02 si no. |
| Bloques | «Original» y «Optimizado (enviado)» si se optimizó; «Prompt enviado» si no (C-03). Cada uno muestra el prompt enmascarado tal cual, con sus espacios y saltos de línea. |
| Nota | C-04. |

El prompt se muestra como texto, sin interpretar HTML ni Markdown. En un panel estrecho, las líneas largas se parten en lugar de desbordar.

## Estados

| Estado | Qué se ve |
| :--- | :--- |
| Optimizado | C-01, el original y el optimizado. |
| Sin cambios (`unchanged`) | C-02 y el prompt enviado. |
| Fallo del optimizador (`failed`) | C-02 y el prompt enviado, seguidos del aviso O-01. |
| Fallo al enviar o pareja no disponible | Nada, porque no hay respuesta. |
| Reintento que sale bien | La comparación con la optimización de ese reintento, encima de su respuesta. |
| Cerrada (por defecto) | Solo el resumen. |
| Abierta | Los bloques y la nota. |

## Catálogo de mensajes

| Id | Cuándo | Texto |
| :--- | :--- | :--- |
| C-01 | Resumen, si el prompt se optimizó | AURA optimizó el prompt antes de enviarlo |
| C-02 | Resumen, si se envió sin optimizar | El prompt se envió sin optimizar |
| C-03 | Etiquetas de los bloques | Original · Optimizado (enviado) · Prompt enviado |
| C-04 | Nota al pie | Los datos sensibles se muestran como marcadores. |

## Mensaje entre la extensión y la webview

La extensión envía un mensaje nuevo justo antes del `reply` de la misma petición:

| `type` | Campos | Cuándo |
| :--- | :--- | :--- |
| `comparison` | `original`, `optimized?` | Antes de cada `reply`. `original` es el prompt enmascarado que entró en el optimizador en ese envío; `optimized` es el prompt optimizado y enmascarado que se envió, y solo va si el prompt se optimizó. |

- `sendConversation` lo entrega con `onSent` tras un envío correcto: es el mismo texto que salió hacia el proveedor, con las API Keys configuradas en ese momento ya ocultas. Por eso, si una clave se configura entre un envío fallido y su reintento, la comparación del reintento ya la muestra como `<SECRET_API_KEY>`, aunque el historial conserve el texto de antes.
- Un prompt cuenta como optimizado si el optimizador devolvió `optimized`.
- La comparación no se lee del historial ni de `getMessagesForDisplay`, que devuelve los valores originales: a la webview solo llega texto enmascarado (ADR-009, RNF-01).
- La webview guarda la comparación y la pinta al llegar el `reply`, después de la alerta y antes del aviso O-01 y de la respuesta. Cada comparación se usa una sola vez.
- Si llega un `reply` sin comparación previa, no se muestra nada más.

## Contrato con otras tareas

| Pieza | De quién | Uso |
| :--- | :--- | :--- |
| `onSent` de `sendConversation` | HU05-T05 (#66) | Da el prompt enmascarado y, si se optimizó, el optimizado que se envió. |
| Aviso O-01 | HU05-T05 (#66) | Se muestra debajo de la comparación. |
| Alerta de detecciones | HU10-T04 (#74) | Se muestra encima de la comparación. |

## Entornos

Como en HU07 y HU10, la extensión está soportada en VS Code de escritorio. Las pruebas de integración se ejecutan en Linux; en Windows y macOS está soportada pero no se verifica de forma automática. En la web (vscode.dev) no está disponible porque usa módulos de Node.js, y en iOS y Android no aplica.

## Accesibilidad

- La comparación es un `<details>` con su `<summary>` nativos: se abre y se cierra con Enter o Espacio, y el lector de pantalla anuncia si está abierta o cerrada.
- Cada bloque es una `<figure>` con su `<figcaption>`, así que el lector de pantalla relaciona la etiqueta con el prompt.
- Los colores son los del tema de VS Code y la comparación no depende del color: el resumen y las etiquetas son texto.
