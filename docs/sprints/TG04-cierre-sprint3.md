# TG04 — Cierre del Sprint 3 e informe de estado final del proyecto

Informe del 18 de diciembre de 2026. Responsable: @migueel26. Revisor: @IgnacioUMA. [Issue #171](https://github.com/candeladavila/AURA/issues/171) · Sprint 3 (7–20/12/2026).

Fuentes: [plan P6](P6%20-%20Tercer%20Sprint.md), [TG01](TG01-auditoria-backlog-sprint3.md), [TG02](TG02-indicadores-sprint3.md), [TG03](TG03-auditoria-calidad-seguridad-sprint3.md) y [registro de métricas](Logs%20registro%20de%20m%C3%A9tricas-20261127173816.md). El estado de GitHub se consultó el 18/12. El Sprint 3 es el último del proyecto, así que este informe cierra también el seguimiento de los tres sprints.

## Resumen

| Indicador | Resultado | Valoración |
| --- | --- | --- |
| KPI 1 · Tareas completadas | **35/35 (100 %)**: 31 de desarrollo y 4 de gestión, cerradas el 18/12, dos días antes del fin del sprint. | Aceptable (≥ 85 %). |
| Historias completadas | **7/7**: todas sus tareas cerradas y sus criterios cubiertos por revisión o evidencia integrada. | Falta marcar los criterios en las issues. |
| KPI 3 · Desviación del esfuerzo | **+17,0 %** (67,5 h estimadas, 79 h reales). Solo desarrollo: +14,4 %. | Requiere atención: fuera del margen de ±15 %, por debajo del umbral de actuación del +20 %. |
| KPI 4 · Calidad y seguridad | Privacidad **69/69 (100 %)**. Enrutamiento y optimización sin datos nuevos en este sprint. | Cumple el 100 % obligatorio. |
| Pruebas automáticas | Extensión 1293 (1 omitida), backend 242/242 e integración en VS Code 22/22 en Linux. | — |

El equipo ha entregado todo lo que quedaba del backlog: auditoría de incidentes, baja y modificación de la cuenta, historial de peticiones, recuperación de contraseña, avisos de saldo y suscripciones de proveedores, y la corrección de las pruebas de HU12 en Windows. A diferencia del Sprint 2, todas las historias se cerraron dentro del calendario y sin esperas largas, salvo el contrato de HU04. El esfuerzo superó la estimación en un 17 %, sobre todo en las historias de backend nuevas, en la gestión y en tres personas que pasaron de su capacidad. Queda pendiente la publicación de la versión final en `main`.

## 1. Entregado

| Historia | Tareas y PRs | Resultado y aceptación |
| --- | --- | --- |
| **HU04 · Auditoría de incidentes** (RF-14) | T01 [#223](https://github.com/candeladavila/AURA/pull/223), T02 [#218](https://github.com/candeladavila/AURA/pull/218) y [#220](https://github.com/candeladavila/AURA/pull/220), T03 [#227](https://github.com/candeladavila/AURA/pull/227) | Cada detección tras el enmascarado envía al backend solo el tipo y la fecha, con cola local y reintentos. El usuario consulta sus incidencias en la extensión y las filtra por fecha. [Revisión: correcta y completa](https://github.com/candeladavila/AURA/issues/133#issuecomment-7801499972). Cerrada el 17/12. |
| **HU06 · Eliminación de una cuenta** (RF-05) | T01 a T06, [#199](https://github.com/candeladavila/AURA/pull/199) a [#205](https://github.com/candeladavila/AURA/pull/205) | Baja con confirmación e identidad; borra los datos del backend y del equipo (chats, mapeos, sesión e historial) sin dejar estados intermedios. [Evidencia con los 7 criterios](HU06-T06-evidencia-baja.md#criterios-de-aceptación-de-hu06-cubiertos). Cerrada el 14/12. |
| **HU08 · Modificar una cuenta** (RF-03) | T01 a T10, [#181](https://github.com/candeladavila/AURA/pull/181), [#185](https://github.com/candeladavila/AURA/pull/185), [#186](https://github.com/candeladavila/AURA/pull/186), [#193](https://github.com/candeladavila/AURA/pull/193), [#194](https://github.com/candeladavila/AURA/pull/194), [#196](https://github.com/candeladavila/AURA/pull/196), [#198](https://github.com/candeladavila/AURA/pull/198), [#209](https://github.com/candeladavila/AURA/pull/209), [#222](https://github.com/candeladavila/AURA/pull/222) | Formulario para cambiar nombre, apellidos, correo y contraseña, con validación de formato, unicidad y contraseña actual. [Evidencia de los criterios](HU08-T10-evidencia-modificacion.md#criterios-de-aceptación-cubiertos). Cerrada el 15/12. |
| **HU11 · Historial de peticiones** (RF-15) | T01 a T06, [#190](https://github.com/candeladavila/AURA/pull/190), [#195](https://github.com/candeladavila/AURA/pull/195), [#202](https://github.com/candeladavila/AURA/pull/202), [#206](https://github.com/candeladavila/AURA/pull/206), [#208](https://github.com/candeladavila/AURA/pull/208), [#216](https://github.com/candeladavila/AURA/pull/216) | Historial por fecha dentro de VS Code, con filtros por proveedor, modelo y detección. Solo guarda texto enmascarado y permite borrar el mapeo de un chat (RNF-13). [Evidencia de los criterios](HU11-T06-evidencia-historial.md#cobertura-de-los-criterios-de-hu11). Cerrada el 14/12. |
| **HU13 · Recuperación de contraseña** (RF-04) | T01 [#182](https://github.com/candeladavila/AURA/pull/182), T02 [#207](https://github.com/candeladavila/AURA/pull/207), T03 [#210](https://github.com/candeladavila/AURA/pull/210) | Código de un solo uso por correo SMTP (ADR-013) y comando **AURA: Recuperar contraseña**; tras el cambio se inicia sesión con la contraseña nueva y se conservan los datos. Criterios cubiertos en la trazabilidad de la #207 y de la #210 (envío del correo). Cerrada el 14/12. |
| **HU09 · Proveedores** (T12 y T13, RF-16 y RF-17) | T12 [#213](https://github.com/candeladavila/AURA/pull/213), T13 [#189](https://github.com/candeladavila/AURA/pull/189) | Avisos de saldo y límites de uso en el chat, indicando «sin datos» cuando el proveedor no los da. T13 informa de que la API se factura aparte de la suscripción. |
| **HU12 · Corrección en Windows** (#130) | [#212](https://github.com/candeladavila/AURA/pull/212) | Las pruebas de `modelFiles` usan la ruta nativa y pasan en Windows. |

**Trabajo fuera del plan.** Se integraron además las mejoras de interfaz de [#174](https://github.com/candeladavila/AURA/issues/174) (icono, chat lateral, acciones agrupadas, Markdown seguro y estética común), el gasto mensual por proveedor ([#211](https://github.com/candeladavila/AURA/issues/211), RF-06) y la conexión de suscripciones de ChatGPT con sus cuotas ([#228](https://github.com/candeladavila/AURA/issues/228), RF-17). P6 reservó hasta 3,7 h para las cuatro tareas de UX previstas en el [reajuste del 14/12](P6%20-%20Tercer%20Sprint.md#reajuste-del-14122026); el resto no tiene estimación.

## 2. KPI 1 · Tareas completadas

El catálogo divide las tareas completadas entre las comprometidas y multiplica por 100. P6 compromete 35 tareas: 31 de desarrollo y 4 de gestión. El trabajo fuera del plan no cuenta.

**35 ÷ 35 × 100 = 100 % (aceptable, ≥ 85 %).** La última fue TG04, este informe, cerrada el 18/12.

| Bloque | Completadas al 13/12 (mitad del sprint) | Completadas al 18/12 | Valor |
| --- | ---: | ---: | ---: |
| HU04 | 0 de 3 | 3 de 3 | 100 % |
| HU06 | 6 de 6 | 6 de 6 | 100 % |
| HU08 | 9 de 10 | 10 de 10 | 100 % |
| HU09 (T12 y T13) | 2 de 2 | 2 de 2 | 100 % |
| HU11 | 5 de 6 | 6 de 6 | 100 % |
| HU12 (#130) | 0 de 1 | 1 de 1 | 100 % |
| HU13 | 2 de 3 | 3 de 3 | 100 % |
| Gestión (TG01 a TG04) | 0 de 4 | 4 de 4 | 100 % |
| **Total** | **24 de 35 (68,6 %)** | **35 de 35** | **100 %** |

Las fechas son las de cierre de las issues en GitHub. El KPI 1 se mide por tareas desde el 19/12/2026 y sustituye al cumplimiento de historias. [Catálogo global](M%C3%A9tricas%20globales-20261127173828.md).

### Historias completadas

Se da por completada una historia cuando todas sus tareas han terminado y se cumplen sus criterios de aceptación. El denominador de P6 son siete historias; en HU09 y HU12 solo cuenta el trabajo de este sprint (T12, T13 y #130).

**7 de 7.** Las siete tienen todas sus tareas cerradas en GitHub hasta el 17/12, dentro del calendario. Los criterios están acreditados por la revisión de HU04, las evidencias de HU06, HU08 y HU11, la trazabilidad de la #207 y la #210 en HU13 y las PRs de HU09 y HU12. [TG02](TG02-indicadores-sprint3.md#2-indicador-1-proyección-de-cumplimiento-a-mitad-de-sprint).

La aceptación formal está por conciliar: las casillas de los criterios siguen sin marcar en HU04, HU06, HU08, HU11 y HU13. No cambia el resultado, pero sí debe quedar hecho antes de la publicación.

La evolución durante el sprint: 2/7 con todas sus tareas cerradas a mitad de sprint (13/12), con una proyección de 6/7 en la que HU04 era la única en riesgo. HU04 se recuperó tras el reajuste y cerró el 17/12.

## 3. KPI 3 · Desviación del esfuerzo

P6 asignó **85 h de 103 h de capacidad (82,5 %)**: 59 h de desarrollo, 8,5 h de gestión y 17,5 h de revisión. El KPI 3 se calcula sobre las tareas y excluye las revisiones. [Plan P6](P6%20-%20Tercer%20Sprint.md#carga-de-trabajo).

Las horas reales son las registradas por el equipo. Las de TG04 y su revisión incluyen lo que falta hasta integrar este informe.

| Bloque | Estimado | Real | Desviación |
| --- | ---: | ---: | ---: |
| HU06 · Eliminación de una cuenta | 10 h | 9,75 h | −2,5 % |
| HU08 · Modificar una cuenta | 11 h | 11,5 h | +4,5 % |
| HU11 · Historial de peticiones | 12,5 h | 13,75 h | +10,0 % |
| HU13 · Recuperación de contraseña | 9 h | 11 h | +22,2 % |
| HU04 · Auditoría de incidentes | 8,5 h | 10,75 h | +26,5 % |
| HU09 · T12 y T13 | 7 h | 9,25 h | +32,1 % |
| HU12 · #130 | 1 h | 1,5 h | +50,0 % |
| **Desarrollo** | **59 h** | **67,5 h** | **+14,4 %** |
| Gestión (TG01 a TG04) | 8,5 h | 11,5 h | +35,3 % |
| **Total** | **67,5 h** | **79 h** | **+17,0 %** |

**KPI 3.** `(79 − 67,5) ÷ 67,5 × 100 = +17,0 %`. Queda fuera del margen aceptable (−15 % a +15 %) sin llegar al umbral de actuación (+20 %), así que **requiere atención**. Solo el desarrollo queda en +14,4 %, dentro del margen. [Catálogo global](M%C3%A9tricas%20globales-20261127173828.md).

| Persona | Estimado | Real | Desviación | Carga real con revisiones (indicador 6) |
| --- | ---: | ---: | ---: | ---: |
| Carlos | 10 h | 9,75 h | −2,5 % | 13 / 15 h (87 %) |
| José Javier | 8 h | 8,75 h | +9,4 % | 11,75 / 12 h (98 %) |
| Ignacio | 8 h | 9 h | +12,5 % | 12 / 12 h (100 %) |
| José Carlos | 8 h | 9 h | +12,5 % | 11,5 / 13 h (88 %) |
| Miguel | 9,5 h | 11,25 h | +18,4 % | 13,25 / 13 h (102 %) |
| Candela | 6,5 h | 8 h | +23,1 % | 10 / 13 h (77 %) |
| Gonzalo | 9,5 h | 12,5 h | +31,6 % | 15,5 / 14 h (111 %) |
| Fernando | 8 h | 10,75 h | +34,4 % | 12,25 / 11 h (111 %) |
| **Equipo** | **67,5 h** | **79 h** | **+17,0 %** | **99,25 / 103 h (96 %)** |

La carga de Candela no incluye las tareas de UX añadidas en el reajuste, que no tienen horas desglosadas.

## 4. Desviaciones y su análisis

- **Contrato de HU04 (bloqueo).** La PR del contrato de HU04-T02 se abrió 110 h después de integrar P6, por encima del umbral de 48 h, y bloqueó HU04-T01. El 14/12 se reasignó la tarea a Gonzalo, que subió 3 h su disponibilidad. HU04 cerró el 17/12. *Causa:* la tarea estaba asignada a quien después asumió las tareas de UX no planificadas. *Lección:* aplicar la acción de las 48 h (borrador y transporte simulado) en cuanto se detecta el retraso, sin esperar a reajustar el plan. [TG02](TG02-indicadores-sprint3.md#seguimiento-de-contratos-y-acciones) · [Reajuste #217](https://github.com/candeladavila/AURA/pull/217).
- **Alcance añadido a mitad de sprint.** Las tareas de UX, el gasto por proveedor y la continuación de suscripciones (#228) entraron sin estimación individual ni revisor fijado en el plan. No impidieron cerrar las historias comprometidas, pero su esfuerzo no entra en ningún indicador.
- **Esfuerzo por encima de lo estimado (+17,0 %).** Las desviaciones mayores están en el trabajo nuevo: HU04 (+26,5 %) y HU13 (+22,2 %) estrenaban tablas, rutas y migraciones del backend, y HU09 (+32,1 %) dependía de lo que ofrece cada proveedor y de la investigación de suscripciones. Las historias que reutilizaban piezas ya hechas (HU06 y HU08) se ajustaron a la estimación. La gestión (+35,3 %) se infraestimó por tercer sprint seguido: en el Sprint 1 ya iba de 0 % a +33 %. *Lección:* estimar al alza las tareas que crean infraestructura nueva y las de gestión.
- **Sobrecarga de cinco personas.** Cinco personas superaron el tope del 90 % del acuerdo de trabajo, y tres de ellas pasaron de su capacidad: Gonzalo y Fernando llegaron al 111 % y Miguel al 102 %; Ignacio quedó al 100 % y José Javier al 98 %. En Gonzalo pesa la reasignación de HU04-T02; en Fernando, HU09-T12/T13; en Miguel, TG03 y TG04. El equipo en conjunto quedó al 96 %.
- **Lo que funcionó.** Las tres reglas de reparto de P6 (cadenas a una persona, capas unidas por contrato y esperas solo en pruebas finales) dieron un ciclo medio de **0,25 días laborables** frente a 0,62 del Sprint 2, y el avance en historias de alto riesgo llegó al **80 %** a mitad de sprint, frente al 25 % del Sprint 2. Los contratos de HU08, HU11 y HU13 se aprobaron en torno a 24 h. [TG02](TG02-indicadores-sprint3.md#5-indicador-5-tiempo-de-ciclo-y-bloqueo).
- **Proceso.** La revisión de HU04 anota que las pruebas de la cola de HU04-T01 se añadieron después de la implementación, sin el ciclo TDD, y que la #227 se integró con la casilla de CI sin marcar.

## 5. Calidad y seguridad

Resultados de la [auditoría TG03](TG03-auditoria-calidad-seguridad-sprint3.md), ejecutada el 18/12 sobre [`develop` en `c6fd9b5`](https://github.com/candeladavila/AURA/commit/c6fd9b55a6de3d6d2b872bc6d4cb668e13dcc521):

| Comprobación | Resultado |
| --- | --- |
| KPI 4 · Privacidad | **69/69 (100 %)**: HU06-T06 18/18, HU08-T10 4/4, HU11-T06 13/13, HU04 23/23 y HU13 11/11. Sin fallos críticos; la regla 4 no se activa. |
| KPI 4 · Enrutamiento y optimización | Sin datos nuevos: #130 solo corrige rutas en Windows. Las suites de HU05-T06 y HU12-T03 siguen pasando. |
| Pruebas | Extensión 1293 correctas y 1 omitida (MiniLM real), backend 242/242 con `pg-mem`, integración en VS Code 1.95.0 22/22 en Linux. |
| Sin verificar | Backend contra PostgreSQL real, extremo a extremo entre extensión y backend, envío con Mailpit en Docker Compose, precisión del modo Auto con modelos reales y cifrado en reposo en el llavero de cada sistema operativo. |
| Límite conocido | La baja borra todos los chats e historial del equipo, porque los datos locales no son por usuario. |

## 6. Estado final del proyecto

| Sprint | Historias | KPI 1 · Tareas completadas | KPI 3 | KPI 4 · Privacidad | KPI 4 · Enrutamiento |
| --- | --- | --- | --- | --- | --- |
| 1 (9–22/11) | HU02, HU03, HU09 | **70,0 %** (14/20) al fin del sprint; 100 % el 28/11 | **+6,2 %** observado | 24/24 (100 %) | Sin datos |
| 2 (23/11–6/12) | HU01, HU05, HU07, HU09, HU10, HU12 | **57,1 %** (16/28) al fin del sprint; 100 % el 12/12 | **+14,6 %** observado ([informe](TG04-kpi3-observado-sprint2.md)) | 27/27 (100 %) | 16/16 (100 %) |
| 3 (7–20/12) | HU04, HU06, HU08, HU09, HU11, HU12, HU13 | **100 %** (35/35) | **+17,0 %** | 69/69 (100 %) | Sin datos nuevos |

Con este sprint quedan implementadas todas las historias del backlog (HU01 a HU13 y la antigua HU14, fusionada en HU12). En ningún sprint ha fallado una prueba crítica de privacidad: en los casos evaluados, ningún secreto inventado aparece en texto plano en logs, historial, incidencias ni peticiones a proveedores (RNF-01). El modo Auto (RF-08) sigue siendo experimental y desactivado por defecto ([ADR-012](../adr/012-enrutador-multinivel-experimental.md)), porque no se ha medido su precisión con modelos reales.

La planificación mejoró de un sprint a otro: el cumplimiento pasó de un sprint con dependencias en cadena (Sprint 2) a uno con todas las historias cerradas en plazo, gracias al reparto por contratos. El punto débil ha sido la estimación del esfuerzo: la desviación subió en cada sprint, del +6,2 % del Sprint 1 al +14,6 % del Sprint 2 y al +17,0 % del último.

## 7. Pendientes

| Acción | Responsable |
| --- | --- |
| Marcar los criterios de aceptación en las issues de HU04, HU06, HU08, HU11 y HU13. | Responsables y revisores de cada historia según P6. |
| Publicar la versión final: pasar los fragmentos de `changelog.d/` al CHANGELOG, abrir la PR de `develop` a `main` y etiquetarla. `main` sigue sin ninguna versión publicada, tampoco la `v0.1.0` prevista en el Sprint 1. | [#172](https://github.com/candeladavila/AURA/issues/172), aprobación de @carlosgg0 o @IgnacioUMA. |
| Dejar documentado como trabajo futuro lo que queda sin verificar: PostgreSQL real, extremo a extremo, Mailpit, precisión del modo Auto, cifrado en reposo por sistema operativo y baja con varios usuarios en un equipo. | Equipo, en la documentación de la versión final. |
