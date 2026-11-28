# TG03 — Auditoría de calidad y seguridad del Sprint 1

**El KPI 4 de privacidad alcanza el 100 % (24 de 24 casos superados).** Los casos se ejecutaron el 28/11/2026 sobre el commit de [`develop` auditado](https://github.com/candeladavila/AURA/commit/fb945731bae17ae650c0e504e47b1b45529a8f02), después del cierre del sprint del 9 al 22 de noviembre. [Issue #21](https://github.com/candeladavila/AURA/issues/21) · [TG03 en ClickUp](https://app.clickup.com/t/869fkpy0r) · [Plan del sprint](P4%20-%20Primer%20Sprint.md).

## Resultados del KPI 4

[TG01](TG01-auditoria-backlog.md) dejó pendiente cómo identificar las pruebas críticas. Para esta auditoría se cuenta cada caso ejecutable de las dos suites de HU03 que pide TG03. Las entradas sin secretos también cuentan porque comprueban que el enmascarado conserva el texto legítimo. Cada fila parametrizada cuenta como un caso, aunque haga varias comprobaciones. La fórmula es `casos críticos superados / casos críticos evaluados × 100`.

| Medición | Valor | Hallazgo y fuente |
| --- | --- | --- |
| HU03-T04 · Enmascarado, restauración y aislamiento (RF-11, RF-12) | 11/11 | Se conservaron las entradas limpias, se asignaron marcadores a las coincidencias y cada petición solo restauró los de su propio mapeo. [Suite y comprobaciones](../../src/masking/mask-request.test.ts) · [PR #46](https://github.com/candeladavila/AURA/pull/46). |
| HU03-T05 · Dataset sintético y ausencia de fugas (RF-11, RNF-01) | 13/13 | Ocho entradas con secretos y cinco sin ellos coincidieron con la salida esperada. Los valores originales etiquetados estuvieron ausentes de la salida enmascarada y de los logs capturados. [Suite y comprobaciones](../../src/masking/mask-secrets.dataset.test.ts) · [PR #38](https://github.com/candeladavila/AURA/pull/38). |
| KPI 4 · Privacidad | **24/24 = 100 %** | Cumple el umbral del 100 %. Hubo cero fallos críticos en la ejecución y el aviso de la regla 4 queda sin activar. [Catálogo de métricas locales](M%C3%A9tricas%20locales-20261127173908.md) · [Evidencia de ejecución](#evidencia-de-ejecución). |
| KPI 4 · Enrutamiento, clasificación y optimización | Sin datos | Las suites auditadas corresponden a privacidad y el enrutamiento automático (RF-08) queda fuera de las tres historias del sprint. [Plan del sprint](P4%20-%20Primer%20Sprint.md) · [DGR](../Documento%20General%20de%20Requisitos.md#12-configuración-de-proveedores-y-selección-de-modelos). |

Si una reevaluación detecta un fallo crítico, el aviso de la regla 4 debe recoger el caso, el requisito, el commit y la evidencia sin valores sensibles. Un fallo de privacidad impide cerrar la historia afectada según el catálogo.

## Hallazgos de calidad y seguridad

| Comprobación | Valor | Hallazgo y fuente |
| --- | --- | --- |
| Verificación unitaria del código | 405/405 en 24 archivos, tipos correctos | La suite completa pasó. [Evidencia de ejecución](#evidencia-de-ejecución). |
| Integración en VS Code 1.95.0 (RF-06, RF-09, RNF-02) | 10/10 en Linux | Las pruebas verificaron la activación, la apertura del chat y la vista de proveedores, incluida la presentación de una clave enmascarada. [Suite de integración](../../src/test/integration/index.ts) · [Evidencia de ejecución](#evidencia-de-ejecución). |
| Envío e historial de chat (RF-09, RF-11, RF-12, RNF-01) | 16/16 en la suite de historial | La prueba de reapertura comprobó que el proveedor simulado recibe el marcador y que SQLite y los logs capturados quedan libres del valor original. Otra prueba confirmó el aislamiento entre peticiones simultáneas. [Pruebas de historial](../../src/chat/chatHistory.test.ts#L50). |
| Almacenamiento y presentación de claves (RNF-02) | 35/35 en la suite de credenciales y 7/7 en la de enmascarado de claves | Las pruebas del almacén simulado verificaron la ubicación de escritura, la vista enmascarada y la ausencia de claves en las salidas de diagnóstico. [Pruebas del almacén](../../src/credentials/secretStorageCredentialStore.test.ts#L207) · [Pruebas de enmascarado](../../src/credentials/maskApiKey.test.ts). |
| Tasa de detección en el uso real | Sin datos | El corpus sintético mide los casos etiquetados. [Dataset](../../src/masking/mask-secrets.dataset.test.ts) · [Condiciones de verificación del sprint](TG05-conops-requisitos-sprint1.md). |
| Cifrado en reposo por sistema operativo (RNF-02) | Sin datos | Las pruebas unitarias de credenciales ejercitan la interfaz de `SecretStorage` con un almacén simulado. [Pruebas del almacén](../../src/credentials/secretStorageCredentialStore.test.ts) · [Condiciones de verificación del sprint](TG05-conops-requisitos-sprint1.md). |

## Evidencia de ejecución

Entorno local con Node.js 24.19.0 y Vitest 3.2.7. Se reproducen los conteos de salida de la ejecución sobre el commit indicado arriba.

```text
$ npm test -- src/masking/mask-request.test.ts src/masking/mask-secrets.dataset.test.ts --reporter=verbose
Test Files  2 passed (2)
     Tests  24 passed (24)

$ npm run check
Test Files  24 passed (24)
     Tests  405 passed (405)

$ npm run test:integration
10 correctas, 0 fallidas (10 en total)
```

`npm run compile` también terminó correctamente.

El resultado consolidado queda en el [registro de métricas](Logs%20registro%20de%20m%C3%A9tricas-20261127173816.md) para el [cierre de iteración TG04](https://github.com/candeladavila/AURA/issues/22).
