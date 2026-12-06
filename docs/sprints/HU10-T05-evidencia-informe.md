# HU10-T05 · Evidencia para el KPI 4

La suite envía cada prompt del dataset sintético de HU03-T05 desde la conversación real hasta un proveedor HTTPS simulado. Después comprueba el informe que recibe la webview y la alerta que pinta su página. La ejecución parte de `origin/develop` en `335897f`. [Pruebas](../../src/chat/detectionReport.dataset.test.ts) · [Dataset](../../src/masking/synthetic-prompts.fixture.ts) · [HU10-T05](https://github.com/candeladavila/AURA/issues/75) · [Auditoría del KPI 4](https://github.com/candeladavila/AURA/issues/81)

## Qué se comprueba en cada caso

| Comprobación | Criterio de la #75 | Casos |
| --- | --- | --- |
| Ni el informe, ni la alerta, ni la consola, ni la petición al proveedor contienen ningún valor etiquetado, ni en texto plano ni escapado en JSON. | El valor original no aparece en el informe, la alerta ni los logs. **Caso crítico.** | Los 13 casos del dataset. |
| El informe trae el tipo, la etiqueta, la línea, la columna y el marcador enviado de cada detección, en orden. La alerta muestra una fila con el mismo tipo y la misma ubicación. | Tipo y ubicación de cada detección. | Los 8 casos con secretos (10 detecciones). |
| Los prompts sin secretos no traen informe y no muestran alerta. | Sin detecciones no hay alerta (HU10). | Los 5 casos sin secretos. |

El tipo y la ubicación esperados se deducen a mano del [catálogo de patrones](../patrones-de-secretos.md) y de las reglas del [informe](../informe-de-detecciones.md). Los dos casos que no salen de una sola coincidencia son las coincidencias solapadas, que toman el tipo de la que empieza antes (`generic-quoted-assignment`), y la clave repetida, que produce dos detecciones con marcadores distintos.

```bash
npm ci
npm test -- src/chat/detectionReport.dataset.test.ts
```

## Resultado

| Ejecución | Resultado |
| --- | --- |
| Suite sin alterar | 13 de 13 casos correctos. |
| El informe enviado a la webview incluye el prompt original | Fallan los 8 casos con secretos: «presente en el informe». |
| La alerta incluye el texto enviado | Fallan los 8 casos con secretos: «presente en la alerta». |
| Un `console.warn` escribe el prompt original | Fallan los 8 casos con secretos: «presente en los logs». |
| La columna de cada detección se desplaza una posición | Fallan los 8 casos con secretos en la comparación del informe. |

Las cuatro alteraciones fueron temporales y no se commitearon. Al retirarlas, la suite volvió a pasar.

## Dato para el KPI 4

| Métrica | Valor |
| --- | --- |
| Casos críticos de privacidad del informe y la alerta | **13/13 = 100 %**. Hubo cero fallos críticos y el aviso de la regla 4 queda sin activar. |
| Detecciones con tipo y ubicación correctos | 10/10 en 8 prompts. |

## Entornos

| Entorno | Resultado |
| --- | --- |
| VS Code de escritorio en Linux | Verificado: la suite se ejecutó en Linux con Node.js y la página de la conversación en happy-dom. |
| VS Code de escritorio en Windows y macOS | Soportado, sin verificación automática. |
| Web (vscode.dev) | No disponible: la extensión usa módulos de Node.js. |
| iOS y Android | No aplica. |

La suite no cubre el historial de chats, que es de HU11 (Sprint 3).
