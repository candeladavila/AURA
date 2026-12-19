# TG03 — Auditoría de calidad y seguridad del Sprint 2

**El KPI 4 alcanza el 100 % en las dos dimensiones: privacidad 27 de 27 casos críticos y enrutamiento y optimización 16 de 16 casos.** No ha fallado ningún caso crítico y el aviso de la regla 4 queda sin activar. Los casos se ejecutaron el 09/12/2026 sobre el commit de [`develop` auditado](https://github.com/candeladavila/AURA/commit/089e82727265f61cf4f183a8f7b98c1558d9ce7f), que ya integra HU05-T06, HU10-T05 y HU12-T03. [Issue #81](https://github.com/candeladavila/AURA/issues/81) · [TG03 en ClickUp](https://app.clickup.com/t/869fkpy0r) · [Plan del sprint](P5%20-%20Segundo%20Sprint.md) · [Auditoría del Sprint 1](TG03-auditoria-calidad-seguridad-sprint1.md).

## Criterio de recuento

Se aplica la fórmula del [catálogo de métricas locales](M%C3%A9tricas%20locales-20261127173908.md), `casos críticos superados / casos críticos evaluados × 100`, a las tres suites que pide la #81. Como en el Sprint 1, cada fila parametrizada cuenta como un caso aunque haga varias comprobaciones.

- **Privacidad (100 % obligatorio).** Cuenta cada caso que verifica que un secreto sintético no sale de su sitio. En HU05-T06 se excluyen los casos sin marcadores, como hace su evidencia. En HU10-T05 cuentan también los prompts sin secretos, porque comprueban que no aparece un informe ni una alerta indebidos.
- **Enrutamiento, clasificación y optimización (≥ 90 %).** Cuenta cada caso que compara la decisión del flujo con el resultado esperado: la pareja y el nivel en HU12-T03 y la transformación del prompt en HU05-T06.

Un mismo caso puede aparecer en las dos dimensiones porque comprueba dos cosas distintas, por ejemplo la decisión de enrutamiento y el enmascarado del prompt enviado. En cada dimensión cuenta una sola vez.

## Resultados del KPI 4

| Medición | Valor | Hallazgo y fuente |
| --- | --- | --- |
| HU05-T06 · Marcadores tras la optimización (RF-10, RNF-01) | 3/3 | OPT-02, OPT-03 y OPT-P01 conservaron las 7 apariciones de marcadores en su orden. Las claves sintéticas no aparecieron en el cuerpo HTTP, los logs, `content`, `optimized_content` ni el archivo SQLite, tampoco al fallar el optimizador. [Suite](../../src/chat/promptOptimization.baseline.test.ts) · [Evidencia](HU05-T06-evidencia-optimizacion.md#casos-críticos-para-la-81) · [PR #89](https://github.com/candeladavila/AURA/pull/89). |
| HU10-T05 · Informe y alerta sin el valor original (RF-13, RNF-01) | 13/13 | Ningún valor etiquetado del dataset de HU03-T05 apareció, ni en texto plano ni escapado en JSON, en el informe, la alerta, la consola ni la petición al proveedor. Los 5 prompts sin secretos no generaron informe ni alerta. [Suite](../../src/chat/detectionReport.dataset.test.ts) · [Evidencia](HU10-T05-evidencia-informe.md#dato-para-el-kpi-4) · [PR #108](https://github.com/candeladavila/AURA/pull/108). |
| HU12-T03 · Enmascarado antes de clasificar y enviar (RF-08, RNF-01) | 11/11 | En cada envío, el clasificador, la petición a Ollama y el proveedor de destino recibieron el prompt con el secreto sintético enmascarado, también en el respaldo manual. [Suite](../../src/chat/autoMode.test.ts) · [Evidencia](HU12-T03-evidencia-enrutamiento.md) · [PR #128](https://github.com/candeladavila/AURA/pull/128). |
| **KPI 4 · Privacidad** | **27/27 = 100 %** | Cumple el umbral del 100 %. Cero fallos críticos. |
| HU12-T03 · Decisión automática con entradas controladas (RF-08) | 6/6 | Las reglas eligieron gama alta para depuración e implementación y gama económica para pruebas y explicación. KNN y Ollama decidieron cuando el nivel anterior se abstuvo. [Suite](../../src/chat/autoMode.test.ts) · [Evidencia](HU12-T03-evidencia-enrutamiento.md). |
| HU12-T03 · Respaldo manual (RF-08, RF-07) | 5/5 | La consulta mixta, la ambigua, la confianza insuficiente, la abstención del LLM y el servidor local inaccesible terminaron en la pareja manual. [Suite](../../src/chat/autoMode.test.ts) · [Evidencia](HU12-T03-evidencia-enrutamiento.md). |
| HU05-T06 · Transformación del prompt (RF-10) | 5/5 | OPT-01 a OPT-03 enviaron el candidato optimizado, OPT-04 devolvió `unchanged` con motivo `empty` y OPT-P01 envió el original ante un fallo del optimizador. La medición repitió los valores de la evidencia: 157 → 151 tokens en OpenAI (3,82 %). [Suite](../../src/chat/promptOptimization.baseline.test.ts) · [Evidencia](HU05-T06-evidencia-optimizacion.md#medición-ejecutada). |
| **KPI 4 · Enrutamiento, clasificación y optimización** | **16/16 = 100 %** | Supera el umbral del 90 %. Mide la lógica del flujo con entradas controladas; la precisión con modelos reales se recoge en los hallazgos. |

La prueba adicional de HU12-T03 que descarta una pareja sin destino también pasó. Queda fuera del recuento porque su evidencia la presenta aparte de los 11 casos.

### Regla 4

No se activa: no falló ningún caso crítico. Si una reevaluación detecta un fallo, el aviso al equipo debe recoger el caso, el requisito, el commit y la evidencia, sin valores sensibles. Un fallo de privacidad impide cerrar la historia afectada y un resultado de enrutamiento u optimización por debajo del 90 % obliga a revisar los criterios antes de darla por completada.

## Hallazgos de calidad y seguridad

| Comprobación | Valor | Hallazgo y fuente |
| --- | --- | --- |
| Verificación unitaria de la extensión | 889/889 en 69 archivos, 1 omitida, tipos correctos | `npm run check` pasó. La prueba omitida es la de MiniLM real, que solo se ejecuta si el modelo está descargado en local. [Prueba condicionada](../../src/routing/miniLmEmbed.test.ts#L82) · [Evidencia de ejecución](#evidencia-de-ejecución). |
| Verificación del backend de cuentas (HU01, RF-01, RF-02) | 60/60 en 8 archivos, tipos correctos | `npm run check` del paquete `backend/` pasó contra PostgreSQL en memoria. [Evidencia de ejecución](#evidencia-de-ejecución). |
| Integración en VS Code 1.95.0 (RF-06, RF-07, RF-09, RNF-02) | 16/16 en Linux | Además de las 10 pruebas del Sprint 1, pasaron las de los comandos de cuenta y las tres de HU07-T03. Estas comprueban que la petición llega a la pareja elegida, que no se envía nada si el proveedor deja de estar disponible y que el proveedor recibe el prompt enmascarado. [Suite de integración](../../src/test/integration/index.ts) · [PR #107](https://github.com/candeladavila/AURA/pull/107). |
| Claves de los cinco proveedores (HU09-T11, RNF-02) | 5/5 casos críticos CP-06 y 25/25 de conectividad, alta y envío | Ni la clave guardada ni la rechazada aparecieron en resultados, errores, listados, logs, `globalState`, cuerpos enviados ni historial. Se ejecutó con la misma suite que las tres auditadas, aunque queda fuera del KPI 4 que fija la #81. [Suite](../../src/providers/fiveProviders.test.ts) · [Evidencia](HU09-T11-evidencia-proveedores.md#dato-para-el-kpi-4). |
| Precisión del enrutamiento con modelos reales (RF-08, RNF-12) | Sin datos válidos | Los ensayos de HU12-T01 no alcanzaron los objetivos provisionales del 95 % de precisión y el 20 % de cobertura. En la muestra externa, el filtro de MiniLM acertó 3 de 4 decisiones y cubrió el 5,71 % de las consultas conocidas. Por eso el modo Auto depende del ajuste experimental `aura.routing.experimental`, desactivado por defecto, y sin él se usa siempre la pareja elegida a mano. El 100 % de HU12-T03 no acredita precisión en producción. [Diseño del enrutamiento](../hu12-diseno-enrutamiento.md) · [Evaluación de embeddings](../investigacion/hu12-evaluacion-embeddings.md). |
| Reducción de tokens fuera de OpenAI (RF-10) | Estimación | Para Anthropic, la reducción del 2,13 % se calcula con el vocabulario de OpenAI y no con el contador del proveedor. [Evidencia de HU05-T06](HU05-T06-evidencia-optimizacion.md#estimación-para-anthropic). |
| Portabilidad de las pruebas (HU12) | Defecto abierto | En Windows fallan tres pruebas de `modelFiles.test.ts` porque esperan rutas con `/`. En Linux pasan. Es un defecto de la prueba y no afecta al KPI 4. [Issue #130](https://github.com/candeladavila/AURA/issues/130). |
| Tasa de detección en el uso real y cifrado en reposo por sistema operativo (RNF-02) | Sin datos | Siguen igual que en el Sprint 1: el corpus sintético mide los casos etiquetados y las pruebas de credenciales usan un `SecretStorage` simulado. [Auditoría del Sprint 1](TG03-auditoria-calidad-seguridad-sprint1.md#hallazgos-de-calidad-y-seguridad). |

## Evidencia de ejecución

Entorno local en Linux con Node.js 26.13.0 y Vitest 3.2.7, sobre el commit indicado arriba. Se reproducen los conteos de la salida.

```text
$ AURA_OPTIMIZATION_EVIDENCE=1 npm test -- src/chat/promptOptimization.baseline.test.ts \
    src/chat/detectionReport.dataset.test.ts src/chat/autoMode.test.ts \
    src/providers/fiveProviders.test.ts --reporter=verbose
KPI4 {"id":"OPT-01",...,"before":17,"after":14,...,"difference":3,...}
KPI4 {"id":"OPT-02",...,"before":70,"after":67,...,"difference":3,...}
KPI4 {"id":"OPT-03",...,"before":94,"after":92,...,"estimate":true,"difference":2,...}
KPI4 {"id":"OPT-04",...,"before":0,"after":0,...,"percent":null}
KPI4 {"id":"OPT-P01",...,"before":70,"after":70,...,"percent":0}
Test Files  4 passed (4)
     Tests  69 passed (69)

$ npm run check
Test Files  69 passed (69)
     Tests  889 passed | 1 skipped (890)

$ cd backend && npm run check
Test Files  8 passed (8)
     Tests  60 passed (60)

$ npm run test:integration
16 correctas, 0 fallidas (16 en total)
```

Las 69 pruebas de las cuatro suites se reparten así: 5 de HU05-T06, 13 de HU10-T05, 21 de `autoMode.test.ts` (11 casos de HU12-T03, la prueba de la pareja sin destino y 9 del modo Auto de HU12-T02 y la #122) y 30 de HU09-T11. `npm run compile` también terminó correctamente.

El resultado consolidado queda en el [registro de métricas](Logs%20registro%20de%20m%C3%A9tricas-20261127173816.md) para el [cierre de iteración TG04](https://github.com/candeladavila/AURA/issues/82).
