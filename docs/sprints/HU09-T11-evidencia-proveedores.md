# HU09-T11 · Pruebas de los cinco proveedores y evidencia para el KPI 4

La suite da de alta, comprueba y usa cada uno de los cinco proveedores (OpenAI, Anthropic, Gemini, Groq y DeepSeek) con los módulos reales encadenados: el servicio de proveedores, el almacén de claves sobre `SecretStorage`, la comprobación de conectividad, el historial SQLite y el envío de la conversación. Los proveedores se simulan con `MockAgent` en las direcciones reales del catálogo, sin salir a internet. Las claves son inventadas. La ejecución parte de `origin/develop` en `c9f161d`. [Pruebas](../../src/providers/fiveProviders.test.ts) · [HU09-T11](https://github.com/candeladavila/AURA/issues/87) · [Auditoría del KPI 4](https://github.com/candeladavila/AURA/issues/81)

## Qué se comprueba en cada proveedor

| Id | Caso | Criterio de la #87 |
| --- | --- | --- |
| CP-01 | Alta con una clave válida: la comprobación usa la autenticación del proveedor (Bearer; `x-api-key` y versión en Anthropic; `x-goog-api-key` en Gemini), la clave solo queda en `SecretStorage` y el listado la muestra enmascarada. | Conectividad y alta |
| CP-02 | Alta con una clave rechazada (`401`; en Gemini, `400` con `API_KEY_INVALID`): `invalid-key` y nada guardado. | Conectividad y alta |
| CP-03 | Alta con un fallo de red: `network` y nada guardado. | Conectividad y alta |
| CP-04 | Envío: el proveedor recibe el modelo elegido y el prompt enmascarado, con su autenticación y su protocolo, y la respuesta llega. | Envío |
| CP-05 | Envío con un error del proveedor: mensaje fijo y ninguna respuesta guardada. | Envío |
| **CP-06** | **Caso crítico.** Alta, cambio de clave rechazado, envío con la clave pegada por error en el prompt, fallo del proveedor y prueba de conexión con fallo de red: ni la clave guardada ni la rechazada aparecen en ningún resultado, error, listado, log, `globalState` (revisado tras cada paso), cuerpo enviado ni historial en disco, y solo viajan en su cabecera de autenticación hacia su propio proveedor, también en la petición que falla por red. Si hay una fuga, la prueba informa de todos los sitios donde aparece. | La clave no aparece en resultados, errores ni logs |

Son 30 pruebas: 6 casos por cada uno de los 5 proveedores.

El envío se prueba llamando directamente a `sendConversation` con la dirección de chat del catálogo, sin pasar por el manejador de la conversación (`handleConversationMessage`) ni por la elección de pareja (`resolvePair`), que ya cubren sus propias pruebas y las de HU07-T03.

```bash
npm ci
npm test -- src/providers/fiveProviders.test.ts
```

## Resultado

| Ejecución | Resultado |
| --- | --- |
| Suite sin alterar | 30 de 30 pruebas correctas. |
| `sendPrompt` escribe la clave con `console.warn` | Fallan las 5 pruebas del caso crítico: «presente en logs». |
| El mensaje de error del envío incluye la clave | Fallan 10: CP-05 y el caso crítico de los 5 proveedores. |
| El servicio guarda la clave en `globalState` | Fallan las 5 pruebas del caso crítico: «presente en globalState». |
| El envío a Anthropic usa `Authorization: Bearer` en lugar de `x-api-key` | Fallan 2: CP-04 y el caso crítico de Anthropic. |
| La comprobación de Gemini usa Bearer en lugar de `x-goog-api-key` | Fallan 2: CP-01 y el caso crítico de Gemini. |
| La clave pegada en el prompt no se oculta antes de enviarlo y guardarlo | Fallan las 5 pruebas del caso crítico: «presente en cuerpos enviados». |

Tras la revisión de la #113 se añadieron tres comprobaciones más, verificadas del mismo modo:

| Ejecución | Resultado |
| --- | --- |
| La clave rechazada se escribe en un log al cambiarla | Fallan las 5 pruebas del caso crítico: «clave rechazada … presente en logs». Antes no se buscaba. |
| La clave pegada en el prompt no se oculta | Ahora se informa de todos los sitios donde aparece (resultados e historial en disco), no solo del primero. |
| La prueba de conexión que falla por red no registra sus cabeceras | Fallan las 5 pruebas del caso crítico: «No se registró la petición con fallo de red». Se comprueba esa petición en concreto, no cualquiera que vaya a la misma ruta. |

Las alteraciones fueron temporales y no se commitearon. Al retirarlas, la suite volvió a pasar. La del `globalState` no se detectaba en la primera versión de la prueba, que solo lo revisaba al final del flujo: una escritura posterior borraba el rastro. Desde entonces se revisa tras cada operación.

## Dato para el KPI 4

| Métrica | Valor |
| --- | --- |
| Casos críticos de privacidad de los cinco proveedores (CP-06) | **5/5 = 100 %**. Hubo cero fallos críticos y el aviso de la [regla 4](https://github.com/candeladavila/AURA/issues/81) (avisar al equipo si falla un caso crítico) queda sin activar. |
| Pruebas de conectividad, alta y envío | 25/25 en los 5 proveedores. |

## Entornos

| Entorno | Resultado |
| --- | --- |
| Linux con Node.js (sin VS Code) | Verificado: la suite se ejecuta con Vitest y los proveedores simulados. |
| VS Code de escritorio en Windows, macOS y Linux | No verificado en esta tarea. La interfaz de proveedores y la elección de modelo se probaron en VS Code real en HU09-T07 y HU07-T03. |
| Web (vscode.dev) | No disponible: la extensión usa módulos de Node.js. |
| iOS y Android | No aplica. |

No se prueban proveedores reales: las claves de prueba son inventadas y la suite bloquea cualquier conexión de red.
