# TG04 — Cierre del Sprint 2 e informe de estado externo

Informe del 10 de diciembre de 2026. Responsable: @fernan92005. Revisor: @GonzaloPDM. [Issue #82](https://github.com/candeladavila/AURA/issues/82) · [Tarea de seguimiento en ClickUp](https://app.clickup.com/t/869fkpytj).

## Resumen

AURA es una extensión de VS Code que procesa los prompts antes de enviarlos a proveedores de IA. Al corte del Sprint 2, `develop` incorporaba el registro, inicio y cierre de sesión, la selección manual de proveedor y modelo, las alertas de secretos y el envío a los cinco proveedores previstos. Después se integraron las pruebas conjuntas de los cinco proveedores, la optimización local y la primera versión experimental del modo Auto. [Plan P5](P5%20-%20Segundo%20Sprint.md) · [Estado de `develop` al corte](https://github.com/candeladavila/AURA/commit/c9f161dfb30c56c35703cd3556e0ddb9566a342a).

| Indicador | Resultado |
| --- | --- |
| KPI 1 · Tareas completadas | **57,1 %** al fin del sprint (16 de 28 tareas, 06/12): crítico, por debajo del 70 %. El plan se completó el 12/12 (28 de 28). |
| Historias aceptadas | **1/6 (16,7 %) acreditada por criterios al corte reconstruido**. Tres historias tenían sus tareas completas y dos de ellas aún carecían del registro de entornos exigido. Falta contrastar la aceptación formal con ClickUp. |
| KPI 3 · Desviación del esfuerzo | **+14,6 %** observado (65 h estimadas, 74,5 h reales): aceptable, en el límite del margen. HU12 llega al +24,0 %. Calculado el 18/12 en el [informe del KPI 3](TG04-kpi3-observado-sprint2.md). |
| KPI 4 · Calidad y seguridad | Auditoría posterior del 09/12: **27/27 en privacidad** y **16/16 en enrutamiento y optimización**, ambos al 100 % en pruebas controladas. |

## 1. Fecha de corte y alcance

Se reconstruye el fin previsto del Sprint 2 al **6 de diciembre de 2026, fin del día en Madrid (CET)**. La primera reunión del 24/11 sitúa el inicio el día anterior, el equipo describe dos semanas de trabajo y la primera versión de TG01 fecha su corte el 06/12. P5 fija el alcance, y queda pendiente confirmar la fecha oficial en el calendario de ClickUp. [Primera reunión](../meetings/sprint_2/meeting-24-11-2026.txt) · [Primera versión de TG01](https://github.com/candeladavila/AURA/blob/84f2c3a5cb485a65e111e14b4fcb357563598bda/docs/sprints/TG01-auditoria-backlog-sprint2.md) · [Plan P5](P5%20-%20Segundo%20Sprint.md).

TG01 actualizó su corte de seguimiento al 08/12 y TG02 tomó una captura ese mismo día. El acta etiquetada como reunión final del 03/12 se incorporó el 09/12 y menciona la auditoría TG03 y otras entregas todavía posteriores al 06/12. Las fechas de integración y el estado de aceptación se reconstruyen con las fusiones en `develop`, las issues y sus evidencias. [Cambio de corte de TG01](https://github.com/candeladavila/AURA/commit/e93096e301c6d0139f3d5ce42abee2a5b2b7ea04) · [TG02](TG02-indicadores-sprint2.md) · [Acta final](../meetings/sprint_2/meeting-03-12-2026.txt) · [PR #179](https://github.com/candeladavila/AURA/pull/179) · [PR de TG03 #132](https://github.com/candeladavila/AURA/pull/132).

## 2. Entregas por historia y aceptación

| Historia comprometida | Integrado al 06/12 | Integración posterior y aceptación |
| --- | --- | --- |
| **HU01 · Cuentas** | **3/3**. Backend de cuentas, registro e inicio y cierre de sesión desde la extensión. [PR #93](https://github.com/candeladavila/AURA/pull/93) · [PR #96](https://github.com/candeladavila/AURA/pull/96) · [PR #100](https://github.com/candeladavila/AURA/pull/100). | La issue se cerró el 08/12. La revisión acredita la funcionalidad y la protección de credenciales. Documenta Linux y Windows y deja pendientes macOS o su justificación y la nota de web y móviles. **Aceptación al corte pendiente de confirmar**. [Issue #54 y revisión](https://github.com/candeladavila/AURA/issues/54#issuecomment-7522505095). |
| **HU05 · Optimización de prompts** | **2/6**. Estrategia local y diseño de la interfaz del optimizador. [PR #98](https://github.com/candeladavila/AURA/pull/98) · [PR #106](https://github.com/candeladavila/AURA/pull/106). | El 07/12 se integró la transformación y el envío del prompt optimizado, con respaldo al original enmascarado y aviso O-01. El 08/12 se añadieron la comparación y las pruebas. **Incompleta al corte**. La issue se cerró el 08/12 con el registro del flujo en entornos de VS Code pendiente en la revisión. [PR #110](https://github.com/candeladavila/AURA/pull/110) · [PR #116](https://github.com/candeladavila/AURA/pull/116) · [PR #118](https://github.com/candeladavila/AURA/pull/118) · [PR #89](https://github.com/candeladavila/AURA/pull/89) · [Issue #55 y revisión](https://github.com/candeladavila/AURA/issues/55#issuecomment-7522505756). |
| **HU07 · Selección manual** | **3/3**. El chat envía a la pareja elegida tras enmascarar el prompt y avisa si la pareja deja de estar disponible. La integración en VS Code se probó en Linux. [PR #90](https://github.com/candeladavila/AURA/pull/90) · [PR #102](https://github.com/candeladavila/AURA/pull/102) · [PR #107](https://github.com/candeladavila/AURA/pull/107). | La issue se cerró el 08/12. La revisión deja pendientes Windows, macOS y la nota sobre web y móviles. **Aceptación al corte pendiente de confirmar**. [Issue #56 y revisión](https://github.com/candeladavila/AURA/issues/56#issuecomment-7522506342). |
| **HU09 · Ampliación a cinco proveedores** | **3/4** del alcance del Sprint 2. Conectividad, catálogo y envío por HTTPS para OpenAI, Anthropic, Gemini, Groq y DeepSeek. [PR #109](https://github.com/candeladavila/AURA/pull/109) · [PR #111](https://github.com/candeladavila/AURA/pull/111) · [PR #88](https://github.com/candeladavila/AURA/pull/88). | **Incompleta al corte**. T11 se integró el 07/12 con proveedores simulados, y el 08/12 se ampliaron las comprobaciones. La issue padre se cerró en el Sprint 1 y las pruebas de T11 dejan constancia de los entornos sin verificar. [Issue #3](https://github.com/candeladavila/AURA/issues/3) · [T11 #87](https://github.com/candeladavila/AURA/issues/87) · [PR #113](https://github.com/candeladavila/AURA/pull/113) · [PR #124](https://github.com/candeladavila/AURA/pull/124) · [Evidencia de proveedores](HU09-T11-evidencia-proveedores.md#entornos). |
| **HU10 · Alertas de secretos** | **5/5**. La alerta muestra tipo, ubicación y marcador si hay detecciones. El informe, la alerta y los logs preservan la privacidad en los casos evaluados. [PR #92](https://github.com/candeladavila/AURA/pull/92) · [PR #99](https://github.com/candeladavila/AURA/pull/99) · [PR #95](https://github.com/candeladavila/AURA/pull/95) · [PR #103](https://github.com/candeladavila/AURA/pull/103) · [PR #108](https://github.com/candeladavila/AURA/pull/108). | **Cuenta por evidencia disponible al corte**. T05 ya documentaba los 13 casos y el resultado por entorno, con Windows y macOS pendientes de verificación, Linux con happy-dom y la disponibilidad de web y móviles. La revisión consideró cubierto ese criterio con ese alcance. La issue se cerró el 08/12. [Evidencia de T05](HU10-T05-evidencia-informe.md#entornos) · [Issue #57 y revisión](https://github.com/candeladavila/AURA/issues/57#issuecomment-7522826604). |
| **HU12 · Modo Auto** | **0/3**. Las tres tareas comprometidas seguían pendientes de integrar. [Issue #58](https://github.com/candeladavila/AURA/issues/58). | **Incompleta al corte**. El 08/12 se integraron diseño, reglas, embeddings locales y Ollama opcional. El 09/12 entraron las pruebas controladas. Auto es experimental y está desactivado por defecto. Si los niveles no deciden, usa la pareja manual. El 10/12 se integró el registro de entornos de VS Code en la [PR #131](https://github.com/candeladavila/AURA/pull/131). La [historia #58](https://github.com/candeladavila/AURA/issues/58) sigue abierta. [PR #117](https://github.com/candeladavila/AURA/pull/117) · [PR #123](https://github.com/candeladavila/AURA/pull/123) · [PR #126](https://github.com/candeladavila/AURA/pull/126) · [PR #128](https://github.com/candeladavila/AURA/pull/128) · [ADR-012](../adr/012-enrutador-multinivel-experimental.md). |

**KPI 1 · Tareas completadas.** El catálogo divide las tareas completadas entre las comprometidas y multiplica por 100. P5 compromete 28 tareas: 24 de desarrollo y 4 de gestión. El resultado al 06/12 es **16 ÷ 28 × 100 = 57,1 % (crítico, por debajo del 70 %)**. Solo el desarrollo da 16 de 24 (66,7 %).

| Bloque | Completadas al 06/12 | Valor |
| --- | ---: | ---: |
| HU01 | 3 de 3 | 100 % |
| HU05 | 2 de 6 | 33,3 % |
| HU07 | 3 de 3 | 100 % |
| HU09 (T08–T11) | 3 de 4 | 75,0 % |
| HU10 | 5 de 5 | 100 % |
| HU12 | 0 de 3 | 0 % |
| Gestión (TG01–TG04) | 0 de 4 | 0 % |
| **Total** | **16 de 28** | **57,1 %** |

El seguimiento fue del 32,1 % (9 de 28) el 04/12, el 85,7 % (24 de 28) el 08/12 y el 100 % el 12/12, con el cierre de TG04. Las fechas son las de cierre de las issues en GitHub. El KPI 1 se mide por tareas desde el 19/12/2026 y sustituye al cumplimiento de historias. [Catálogo global](M%C3%A9tricas%20globales-20261127173828.md) · [Plan P5](P5%20-%20Segundo%20Sprint.md).

**Historias aceptadas.** Una historia exige todas las tareas terminadas y los criterios cumplidos. El denominador de P5 es seis: HU01, HU05, HU07, HU09 (solo T08–T11), HU10 y HU12 (incluye la antigua HU14). El resultado acreditado es **1 ÷ 6 × 100 = 16,7 %**. La cifra se basa en la evidencia integrada al corte y queda sujeta a la confirmación formal en ClickUp. [Catálogo global](M%C3%A9tricas%20globales-20261127173828.md) · [Plan P5](P5%20-%20Segundo%20Sprint.md).

TG02 informó **4/6** historias con todas sus subtareas cerradas en su captura del 08/12 y reconstruyó una proyección de **5/6** para el 04/12. Al terminar el 08/12, HU05-T04 ya estaba integrada y **5/6** historias tenían todas sus subtareas de P5 cerradas. HU12-T03 completó ese recuento técnico el 09/12, con HU12 aún abierta y criterios pendientes de documentar. [TG02](TG02-indicadores-sprint2.md#2-indicador-1-grado-de-cumplimiento-de-historias) · [HU05-T04 #65](https://github.com/candeladavila/AURA/issues/65) · [HU12-T03 #78](https://github.com/candeladavila/AURA/issues/78) · [Revisión de HU12](https://github.com/candeladavila/AURA/issues/58#issuecomment-7558803960).

**Gestión.** Al 06/12 se habían integrado **16/28 tareas**, todas de desarrollo. Después entraron TG01 el 08/12 y TG02 y TG03 el 09/12. Al emitir el informe, GitHub registra **27/28 tareas cerradas**, con TG04 en revisión como última tarea prevista. [TG01 #79](https://github.com/candeladavila/AURA/issues/79) · [PR #121](https://github.com/candeladavila/AURA/pull/121) · [TG02 #80](https://github.com/candeladavila/AURA/issues/80) · [PR #127](https://github.com/candeladavila/AURA/pull/127) · [TG03 #81](https://github.com/candeladavila/AURA/issues/81) · [PR #132](https://github.com/candeladavila/AURA/pull/132) · [TG04 #82](https://github.com/candeladavila/AURA/issues/82).

## 3. Esfuerzo, bloqueos y desviaciones

P5 asignó **79 h de 90 h de capacidad (87,8 %)**. Son 56,5 h de desarrollo, 8,5 h de gestión y 14 h de revisión. El KPI 3 se calcula sobre las tareas y excluye las 14 h de revisión. Las horas reales de las 28 tareas se recogieron el 18/12, después de este informe. [Plan P5](P5%20-%20Segundo%20Sprint.md#carga-de-trabajo) · [KPI 3 observado](TG04-kpi3-observado-sprint2.md).

| Historia o bloque | Horas estimadas | Horas reales | Desviación |
| --- | ---: | ---: | ---: |
| HU01 · Cuentas | 9,5 h | 10,75 h | +13,2 % |
| HU05 · Optimización | 11,5 h | 13 h | +13,0 % |
| HU07 · Selección manual | 6,5 h | 7,5 h | +15,4 % |
| HU09 · Proveedores (T08–T11) | 9,5 h | 11,25 h | +18,4 % |
| HU10 · Alertas | 7 h | 7,75 h | +10,7 % |
| HU12 · Modo Auto | 12,5 h | 15,5 h | +24,0 % |
| Gestión | 8,5 h | 8,75 h | +2,9 % |
| **Total, 28 tareas** | **65 h** | **74,5 h** | **+14,6 %** |

**KPI 3.** El catálogo aplica `(horas reales − horas previstas) ÷ horas previstas × 100`: `(74,5 − 65) ÷ 65 × 100 = +14,6 %`, dentro del margen aceptable (−15 % a +15 %) por 0,4 puntos. Solo el desarrollo da +16,4 %. HU12 supera el umbral de actuación (+20 %), y HU07 y HU09 quedan entre +15 % y +20 %. Con las revisiones previstas, el equipo usó 88,5 h de 90 h (98,3 %). El análisis está en el [informe del KPI 3](TG04-kpi3-observado-sprint2.md#4-análisis-de-las-desviaciones). [Catálogo global](M%C3%A9tricas%20globales-20261127173828.md).

Este valor sustituye al **+5,5 %** que TG02 estimó multiplicando las estimaciones por `48 ÷ 45,5`, un factor del Sprint 1, y que no medía el esfuerzo del Sprint 2. [Cálculo de TG02](TG02-indicadores-sprint2.md#4-indicador-3-desviación-del-esfuerzo).

- **Dependencias.** HU09-T10 esperó **94 h 30 min** por el catálogo de HU09-T09, por encima del umbral de 48 h. HU12 dependía de HU07 y HU09. Su última prueba se integró el 09/12, lo que retrasó TG03 y el cierre. [PR #88](https://github.com/candeladavila/AURA/pull/88) · [PR #111](https://github.com/candeladavila/AURA/pull/111) · [PR #128](https://github.com/candeladavila/AURA/pull/128) · [TG02](TG02-indicadores-sprint2.md#5-indicador-5-tiempo-de-ciclo-y-bloqueo).
- **Avance de alto riesgo.** En el seguimiento del 04/12 iban **3/12 tareas (25 %)** de HU01, HU05 y HU12, por debajo del umbral del 40 %. El 08/12, TG02 registró **9/12 (75 %)** en su captura y un ciclo medio de **0,62 días laborables** para sus 21 tareas, desde la apertura de la primera PR hasta el cierre en GitHub. [TG02](TG02-indicadores-sprint2.md#3-indicador-2-avance-en-historias-de-alto-riesgo).
- **Revisión e integración.** La estrategia de optimización necesitó corregir un identificador de ADR duplicado y acordar el orden del flujo. Pasaron 49 h 25 min entre la solicitud de cambios y la aprobación. La revisión de HU12 señala que el runtime del nivel 1 se integró con comentarios y sin aprobación registrada. [PR #98](https://github.com/candeladavila/AURA/pull/98) · [PR #126](https://github.com/candeladavila/AURA/pull/126) · [Revisión de HU12](https://github.com/candeladavila/AURA/issues/58#issuecomment-7558803960).

## 4. Calidad y seguridad

La auditoría TG03 ejecutó las pruebas el **09/12** sobre `develop` en `089e827`, que ya incluía HU05-T06, HU10-T05 y HU12-T03. El KPI 4 divide los casos críticos superados entre los evaluados en cada dimensión y multiplica por 100. [TG03](TG03-auditoria-calidad-seguridad-sprint2.md) · [Commit auditado](https://github.com/candeladavila/AURA/commit/089e82727265f61cf4f183a8f7b98c1558d9ce7f) · [Registro de métricas](Logs%20registro%20de%20m%C3%A9tricas-20261127173816.md).

| Comprobación | Resultado y alcance |
| --- | --- |
| **KPI 4 · Privacidad** | **27/27 (100 %)**. Optimización y conservación de marcadores 3/3, informe y alerta 13/13, enmascarado antes de clasificar y enviar 11/11. Cumple el 100 % exigido. Cero fallos críticos, sin aviso de regla 4. [HU05-T06](HU05-T06-evidencia-optimizacion.md) · [HU10-T05](HU10-T05-evidencia-informe.md) · [HU12-T03](HU12-T03-evidencia-enrutamiento.md). |
| **KPI 4 · Enrutamiento y optimización** | **16/16 (100 %)**. Decisión automática 6/6, respaldo manual 5/5 y transformación del prompt 5/5. Supera el 90 % exigido en pruebas controladas. [TG03](TG03-auditoria-calidad-seguridad-sprint2.md#resultados-del-kpi-4). |
| Verificación general en Linux | Extensión: 889 pruebas unitarias correctas y una omitida (MiniLM real). Backend: 60/60 con PostgreSQL en memoria. Integración en VS Code 1.95.0: 16/16. Tipos y compilación correctos. [Ejecución de TG03](TG03-auditoria-calidad-seguridad-sprint2.md#evidencia-de-ejecución). |
| Cinco proveedores simulados | 5/5 pruebas críticas de protección de API Keys y 25/25 de conectividad, alta y envío. Estas 30 pruebas quedan fuera del KPI 4 de la issue #81. [Evidencia de HU09-T11](HU09-T11-evidencia-proveedores.md) · [Issue #81](https://github.com/candeladavila/AURA/issues/81). |

Los resultados cubren datos sintéticos, proveedores simulados y decisiones controladas. En la muestra externa de MiniLM se acertaron **3/4 decisiones**, con **5,71 % de cobertura**, por debajo de los objetivos provisionales de precisión y cobertura. Sigue pendiente medir la precisión con modelos reales, la detección en uso real, la conectividad con cuentas reales y el cifrado en reposo en los almacenes de cada sistema operativo. La reducción medida para OpenAI fue **157 → 151 tokens (3,82 %)** en el conjunto de prueba. El **2,13 % de Anthropic** sigue siendo una estimación con el contador de OpenAI. [Hallazgos de TG03](TG03-auditoria-calidad-seguridad-sprint2.md#hallazgos-de-calidad-y-seguridad) · [Evaluación de embeddings](../investigacion/hu12-evaluacion-embeddings.md) · [Evidencia de optimización](HU05-T06-evidencia-optimizacion.md#medición-ejecutada) · [Entornos de HU09-T11](HU09-T11-evidencia-proveedores.md#entornos).

En la verificación de este informe el 10/12, Windows con Node.js 24.13.1 y VS Code 1.95.0 pasó **16/16 pruebas de integración**, incluidas las tres de selección manual. La suite unitaria reprodujo los tres fallos de rutas de HU12. [Base de `develop` verificada](https://github.com/candeladavila/AURA/commit/81da09fae5fc332faf924cc27fe9fa36cf14b63f) · [Issue #130](https://github.com/candeladavila/AURA/issues/130).

## 5. Pendientes y próximos pasos

| Acción | Responsable o seguimiento |
| --- | --- |
| Confirmar el calendario y la aceptación en ClickUp y conciliar los estados con GitHub. Las horas por tarea y el KPI 3 observado se completaron el 18/12 ([informe](TG04-kpi3-observado-sprint2.md)). | @joseC2209 llevó TG01 y TG02 en el Sprint 2. @candeladavila lleva ambas en el Sprint 3. [Aviso de TG01](TG01-auditoria-backlog-sprint2.md#aviso-preparado-para-el-equipo) · [TG01 #168](https://github.com/candeladavila/AURA/issues/168) · [TG02 #169](https://github.com/candeladavila/AURA/issues/169). |
| Completar el registro de entornos de cuentas, optimización y selección manual. Para HU07 ya consta aquí la prueba posterior en Windows. En HU12, conservar el registro ya integrado y mantener Auto como experimental mientras se amplía la evaluación. | Responsables de cada historia según P5. La #131 se integró el 10/12 y documenta los resultados y límites de cada entorno. [Evidencia de HU12-T03](HU12-T03-evidencia-enrutamiento.md#entornos-de-ejecución). [Revisión de HU01](https://github.com/candeladavila/AURA/issues/54#issuecomment-7522505095) · [Revisión de HU05](https://github.com/candeladavila/AURA/issues/55#issuecomment-7522505756) · [Revisión de HU07](https://github.com/candeladavila/AURA/issues/56#issuecomment-7522506342) · [PR #131](https://github.com/candeladavila/AURA/pull/131) · [Revisión de HU12](https://github.com/candeladavila/AURA/issues/58#issuecomment-7558803960). |
| Corregir en el Sprint 3 los tres fallos de rutas en las pruebas de HU12 en Windows. | @fernan92005, con revisión de @candeladavila. [Issue #130](https://github.com/candeladavila/AURA/issues/130). |
| Incorporar los avisos de saldo y límites de uso e investigar la integración de suscripciones de IA. Son tareas de HU09 programadas para el Sprint 3. | @fernan92005. Revisan @migueel26 (T12) y @carlosgg0 (T13). [HU09-T12 #166](https://github.com/candeladavila/AURA/issues/166) · [HU09-T13 #167](https://github.com/candeladavila/AURA/issues/167). |
| Ejecutar las historias ya previstas para el Sprint 3: registro de secretos interceptados, baja y modificación de cuentas, historial y recuperación de contraseña. El plan agrupa tareas dependientes y adelanta los contratos entre módulos para reducir esperas. | Reparto por tarea y revisores en P6. [Plan P6](P6%20-%20Tercer%20Sprint.md) · [PR #173](https://github.com/candeladavila/AURA/pull/173) · [HU04 #133](https://github.com/candeladavila/AURA/issues/133) · [HU06 #137](https://github.com/candeladavila/AURA/issues/137) · [HU08 #144](https://github.com/candeladavila/AURA/issues/144) · [HU11 #155](https://github.com/candeladavila/AURA/issues/155) · [HU13 #162](https://github.com/candeladavila/AURA/issues/162). |
