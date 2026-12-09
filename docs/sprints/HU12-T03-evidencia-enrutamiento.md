# HU12-T03 · Pruebas del enrutamiento automático y evidencia para el KPI 4

[Issue #78](https://github.com/candeladavila/AURA/issues/78) · RF-08, RNF-01 y RNF-12.

La [suite del modo Auto](../../src/chat/autoMode.test.ts) compara la pareja de proveedor y modelo y el nivel obtenido con el resultado esperado para 11 consultas. El envío entra por `handleConversationMessage` en modo Auto y utiliza el enrutador de producción. KNN usa vectores de prueba y Ollama responde mediante un doble. El transporte a los proveedores está interceptado y la red externa está deshabilitada. Una prueba adicional fuerza una elección sin destino y comprueba que la vista excluye esa pareja y envía a la manual.

| Grupo de casos | Casos | Resultado esperado |
| --- | ---: | --- |
| Reglas | 4 | Gama alta para depuración e implementación, gama económica para pruebas y explicación. |
| KNN | 1 | Las reglas se abstienen y el nivel 1 elige una pareja de gama alta. |
| Ollama | 1 | Los niveles anteriores se abstienen y el nivel 2 elige una pareja de gama alta. |
| Respaldo manual | 5 | Consulta mixta o ambigua sin LLM, confianza insuficiente, abstención del LLM y servidor local inaccesible. |

El caso crítico se verifica en cada envío. El clasificador recibe el prompt con el secreto sintético enmascarado. Cuando se consulta a Ollama, el cuerpo de la petición contiene ese mismo prompt enmascarado. El proveedor de destino recibe el texto enmascarado tanto en las decisiones automáticas como en el respaldo manual.

| Medición | Resultado | Objetivo |
| --- | ---: | ---: |
| Casos automáticos en los que el envío respeta la pareja y el nivel esperados, con entradas controladas | 6/6 (100 %) | ≥ 90 % en la suite |
| Respaldos manuales correctos | 5/5 (100 %) | 5/5 |
| Enmascarado antes de clasificar y enviar (caso crítico) | 11/11 (100 %) | 100 % |

La comprobación de tipos y la suite de contrato pasaron en Windows. En la ejecución completa, tres pruebas de `modelFiles.test.ts` esperan rutas con `/` y reciben rutas con `\`. Ese archivo no forma parte de este cambio.

La muestra mide el comportamiento del flujo y su política de selección en condiciones reproducibles. La evaluación semántica con los modelos reales se recoge en el [diseño del enrutamiento](../hu12-diseno-enrutamiento.md) y sus ensayos enlazados.

## Entornos de ejecución

Criterio de aceptación de la [HU12 (#58)](https://github.com/candeladavila/AURA/issues/58) sobre los entornos de VS Code soportados.

| Entorno | Resultado | Observaciones |
| --- | --- | --- |
| VS Code de escritorio en Windows | Tipos y suite de contrato en verde. Fallan 3 pruebas de `modelFiles.test.ts`. | Las pruebas esperan rutas con `/` y reciben `\`. El fallo está en la prueba (helper `listFiles`), no en el enrutamiento. Queda para el Sprint 3 en la [#130](https://github.com/candeladavila/AURA/issues/130). |
| VS Code de escritorio en Linux | Pruebas unitarias de `src/routing` y `src/chat` en verde (349 pasan y 1 se omite) sobre `develop` tras la PR #128. | No se han ejecutado las pruebas de integración en VS Code. |
| VS Code de escritorio en macOS | No probado. | Sin equipo disponible en el Sprint 2. |
| VS Code para la Web (vscode.dev, github.dev) | No disponible. | La extensión no declara punto de entrada `browser`. El nivel 1 usa binarios nativos (`onnxruntime-node`) y el nivel 2 llama a Ollama en `127.0.0.1`, que no existen en el navegador. |
| iOS y Android | No disponible. | No existe VS Code para estas plataformas, así que no hay pruebas posibles. |

En los entornos de escritorio, si el modelo del nivel 1 o el servidor de Ollama no están disponibles, ese nivel se abstiene y la cadena sigue con los demás: el nivel 0 (reglas) se consulta siempre. Solo si ningún nivel decide, la petición usa la pareja manual, como comprueban los casos de respaldo de la suite.
