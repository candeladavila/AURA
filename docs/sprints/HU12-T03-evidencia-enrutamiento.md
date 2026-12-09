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
