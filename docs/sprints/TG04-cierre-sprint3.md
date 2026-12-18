# TG04 — Cierre del Sprint 3 e informe de estado final del proyecto

Informe del 18 de diciembre de 2026. Responsable: @migueel26. Revisor: @IgnacioUMA. [Issue #171](https://github.com/candeladavila/AURA/issues/171) · [TG04 en ClickUp](https://app.clickup.com/t/1an3z7uxar5) · Sprint 3 (7–20/12/2026).

Fuentes: [plan P6](P6%20-%20Tercer%20Sprint.md), [TG01](TG01-auditoria-backlog-sprint3.md), [TG02](TG02-indicadores-sprint3.md), [TG03](TG03-auditoria-calidad-seguridad-sprint3.md) y [registro de métricas](Logs%20registro%20de%20m%C3%A9tricas-20261127173816.md). El estado de GitHub y ClickUp se consultó el 18/12 a las 16:07 (Madrid). El Sprint 3 es el último del proyecto, así que este informe cierra también el seguimiento de los tres sprints.

## Resumen

| Indicador | Resultado | Valoración |
| --- | --- | --- |
| KPI 1 · Cumplimiento de historias | **7/7 (100 %)**: todas las tareas comprometidas cerradas y sus criterios cubiertos por revisión o evidencia integrada. | Aceptable (≥ 85 %). Falta marcar los criterios en las issues y pasar las historias a completado en ClickUp. |
| KPI 3 · Desviación del esfuerzo | **Pendiente**: ClickUp no tiene ninguna entrada de tiempo del 7 al 20/12. Con el factor histórico de TG02, **+5,5 %** orientativo. | Sin valor observado. |
| KPI 4 · Calidad y seguridad | Privacidad **69/69 (100 %)**. Enrutamiento y optimización sin datos nuevos en este sprint. | Cumple el 100 % obligatorio. |
| Tareas | **31/31** de desarrollo y **3/4** de gestión cerradas; TG04 es este informe. | — |
| Pruebas automáticas | Extensión 1293 (1 omitida), backend 242/242 e integración en VS Code 22/22 en Linux. | — |

El equipo ha entregado todo lo que quedaba del backlog: auditoría de incidentes, baja y modificación de la cuenta, historial de peticiones, recuperación de contraseña, avisos de saldo y suscripciones de proveedores, y la corrección de las pruebas de HU12 en Windows. A diferencia del Sprint 2, todas las historias se cerraron dentro del calendario y sin esperas largas, salvo el contrato de HU04. Quedan pendientes la publicación de la versión final en `main` y el registro de horas reales.

## 1. Entregado

| Historia | Tareas y PRs | Resultado y aceptación |
| --- | --- | --- |
| **HU04 · Auditoría de incidentes** (RF-14) | T01 [#223](https://github.com/candeladavila/AURA/pull/223), T02 [#218](https://github.com/candeladavila/AURA/pull/218) y [#220](https://github.com/candeladavila/AURA/pull/220), T03 [#227](https://github.com/candeladavila/AURA/pull/227) | Cada detección tras el enmascarado envía al backend solo el tipo y la fecha, con cola local y reintentos. El usuario consulta sus incidencias en la extensión y las filtra por fecha. [Revisión: correcta y completa](https://github.com/candeladavila/AURA/issues/133#issuecomment-7801499972). Cerrada el 17/12. |
| **HU06 · Eliminación de una cuenta** (RF-05) | T01 a T06, [#199](https://github.com/candeladavila/AURA/pull/199) a [#205](https://github.com/candeladavila/AURA/pull/205) | Baja con confirmación e identidad; borra los datos del backend y del equipo (chats, mapeos, sesión e historial) sin dejar estados intermedios. [Evidencia con los 7 criterios](HU06-T06-evidencia-baja.md#criterios-de-aceptación-de-hu06-cubiertos). Cerrada el 14/12. |
| **HU08 · Modificar una cuenta** (RF-03) | T01 a T10, [#181](https://github.com/candeladavila/AURA/pull/181), [#185](https://github.com/candeladavila/AURA/pull/185), [#186](https://github.com/candeladavila/AURA/pull/186), [#193](https://github.com/candeladavila/AURA/pull/193), [#194](https://github.com/candeladavila/AURA/pull/194), [#196](https://github.com/candeladavila/AURA/pull/196), [#198](https://github.com/candeladavila/AURA/pull/198), [#209](https://github.com/candeladavila/AURA/pull/209), [#222](https://github.com/candeladavila/AURA/pull/222) | Formulario para cambiar nombre, apellidos, correo y contraseña, con validación de formato, unicidad y contraseña actual. [Evidencia de los criterios](HU08-T10-evidencia-modificacion.md#criterios-de-aceptación-cubiertos). Cerrada el 15/12. |
| **HU11 · Historial de peticiones** (RF-15) | T01 a T06, [#190](https://github.com/candeladavila/AURA/pull/190), [#195](https://github.com/candeladavila/AURA/pull/195), [#202](https://github.com/candeladavila/AURA/pull/202), [#206](https://github.com/candeladavila/AURA/pull/206), [#208](https://github.com/candeladavila/AURA/pull/208), [#216](https://github.com/candeladavila/AURA/pull/216) | Historial por fecha dentro de VS Code, con filtros por proveedor, modelo y detección. Solo guarda texto enmascarado y permite borrar el mapeo de un chat (RNF-13). [Evidencia de los criterios](HU11-T06-evidencia-historial.md#cobertura-de-los-criterios-de-hu11). Cerrada el 14/12. |
| **HU13 · Recuperación de contraseña** (RF-04) | T01 [#182](https://github.com/candeladavila/AURA/pull/182), T02 [#207](https://github.com/candeladavila/AURA/pull/207), T03 [#210](https://github.com/candeladavila/AURA/pull/210) | Código de un solo uso por correo SMTP (ADR-013) y comando **AURA: Recuperar contraseña**; tras el cambio se inicia sesión con la contraseña nueva y se conservan los datos. Criterios cubiertos en la trazabilidad de la #207. Cerrada el 14/12. |
| **HU09 · Proveedores** (T12 y T13, RF-16 y RF-17) | T12 [#213](https://github.com/candeladavila/AURA/pull/213), T13 [#189](https://github.com/candeladavila/AURA/pull/189) | Avisos de saldo y límites de uso en el chat, indicando «sin datos» cuando el proveedor no los da. T13 informa de que la API se factura aparte de la suscripción. |
| **HU12 · Corrección en Windows** (#130) | [#212](https://github.com/candeladavila/AURA/pull/212) | Las pruebas de `modelFiles` usan la ruta nativa y pasan en Windows. |

**Trabajo fuera del plan.** Se integraron además las mejoras de interfaz de [#174](https://github.com/candeladavila/AURA/issues/174) (icono, chat lateral, acciones agrupadas, Markdown seguro y estética común), el gasto mensual por proveedor ([#211](https://github.com/candeladavila/AURA/issues/211), RF-06) y la conexión de suscripciones de ChatGPT con sus cuotas ([#228](https://github.com/candeladavila/AURA/issues/228), RF-17). P6 reservó hasta 3,7 h para las cuatro tareas de UX previstas en el [reajuste del 14/12](P6%20-%20Tercer%20Sprint.md#reajuste-del-14122026); el resto no tiene estimación.

## 2. KPI 1 · Cumplimiento de historias

El catálogo da por completada una historia cuando todas sus tareas han terminado y se cumplen sus criterios de aceptación. El denominador de P6 son siete historias; en HU09 y HU12 solo cuenta el trabajo de este sprint (T12, T13 y #130).

**7 ÷ 7 × 100 = 100 % (aceptable, ≥ 85 %).** Las siete tienen todas sus tareas cerradas en GitHub antes del 17/12, dentro del calendario. Los criterios están acreditados por la revisión de HU04, las evidencias de HU06, HU08 y HU11, la trazabilidad de la #207 en HU13 y las PRs de HU09 y HU12. [Catálogo global](M%C3%A9tricas%20globales-20261127173828.md) · [TG02](TG02-indicadores-sprint3.md#2-indicador-1-proyección-de-cumplimiento-a-mitad-de-sprint).

La aceptación formal está por conciliar: las casillas de los criterios siguen sin marcar en HU04, HU06, HU08, HU11 y HU13, y en ClickUp esas cinco historias siguen «en curso». No cambia el resultado, pero sí debe quedar hecho antes de la publicación.

La evolución durante el sprint: 2/7 con todas sus tareas cerradas a mitad de sprint (13/12), con una proyección de 6/7 en la que HU04 era la única en riesgo. HU04 se recuperó tras el reajuste y cerró el 17/12.

## 3. KPI 3 · Desviación del esfuerzo

P6 asignó **85 h de 103 h de capacidad (82,5 %)**: 59 h de desarrollo, 8,5 h de gestión y 17,5 h de revisión. El KPI 3 se calcula sobre las tareas y excluye las revisiones. [Plan P6](P6%20-%20Tercer%20Sprint.md#carga-de-trabajo).

La consulta de `Time Tracked` de todos los usuarios del espacio del 7 al 20/12 devolvió **cero entradas**, igual que en TG01 y TG02. **La desviación observada queda pendiente** hasta que cada responsable registre sus horas. Como referencia se mantiene el escenario de TG02, que multiplica las estimaciones por el factor del Sprint 1 (48 ÷ 45,5):

| Conjunto de tareas | Estimado | Escenario histórico | Desviación del escenario |
| --- | ---: | ---: | ---: |
| 34 tareas cerradas al 18/12 (31 de desarrollo, TG01, TG02 y TG03) | 65,5 h | 69,10 h | +5,5 % |
| Las 35 tareas de P6, incluida TG04 | 67,5 h | 71,21 h | +5,5 % |

El +5,5 % es el mismo en cualquier conjunto porque sale de un factor común; no mide el esfuerzo de este sprint. Sin horas reales solo hay señales indirectas: HU04-T02 necesitó un reajuste de capacidad para entregarse, mientras que los 32 ciclos medidos por TG02 quedaron dentro del umbral de 3 días laborables.

## 4. Desviaciones y su análisis

- **Contrato de HU04 (bloqueo).** La PR del contrato de HU04-T02 se abrió 110 h después de integrar P6, por encima del umbral de 48 h, y bloqueó HU04-T01. El 14/12 se reasignó la tarea a Gonzalo, que subió 3 h su disponibilidad. HU04 cerró el 17/12. *Causa:* la tarea estaba asignada a quien después asumió las tareas de UX no planificadas. *Lección:* aplicar la acción de las 48 h (borrador y transporte simulado) en cuanto se detecta el retraso, sin esperar a reajustar el plan. [TG02](TG02-indicadores-sprint3.md#seguimiento-de-contratos-y-acciones) · [Reajuste #217](https://github.com/candeladavila/AURA/pull/217).
- **Alcance añadido a mitad de sprint.** Las tareas de UX, el gasto por proveedor y la continuación de suscripciones (#228) entraron sin estimación individual ni revisor fijado en el plan. No impidieron cerrar las historias comprometidas, pero su esfuerzo no entra en ningún indicador.
- **Horas reales sin registrar.** Es la tercera vez que falta `Time Tracked` (Sprint 2 y Sprint 3 enteros). Sin horas, el KPI 3 y el indicador 6 solo se pueden estimar.
- **Desfase entre GitHub y ClickUp.** Las tareas se cerraron en GitHub, pero 24 de las 28 subtareas de las cinco historias de la lista siguen pendientes en ClickUp y TG04 no tenía asignados. [TG01](TG01-auditoria-backlog-sprint3.md#incidencias-y-seguimiento).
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

| Sprint | Historias | KPI 1 | KPI 3 | KPI 4 · Privacidad | KPI 4 · Enrutamiento |
| --- | --- | --- | --- | --- | --- |
| 1 (9–22/11) | HU02, HU03, HU09 | 67 % al cierre; 100 % el 27/11 | **+6,2 %** observado | 24/24 (100 %) | Sin datos |
| 2 (23/11–6/12) | HU01, HU05, HU07, HU09, HU10, HU12 | 16,7 % acreditado al corte | Pendiente (+5,5 % estimado) | 27/27 (100 %) | 16/16 (100 %) |
| 3 (7–20/12) | HU04, HU06, HU08, HU09, HU11, HU12, HU13 | **100 %** | Pendiente (+5,5 % estimado) | 69/69 (100 %) | Sin datos nuevos |

Con este sprint quedan implementadas todas las historias del backlog (HU01 a HU13 y la antigua HU14, fusionada en HU12). En ningún sprint ha fallado una prueba crítica de privacidad: en los casos evaluados, ningún secreto inventado aparece en texto plano en logs, historial, incidencias ni peticiones a proveedores (RNF-01). El modo Auto (RF-08) sigue siendo experimental y desactivado por defecto ([ADR-012](../adr/012-enrutador-multinivel-experimental.md)), porque no se ha medido su precisión con modelos reales.

La planificación mejoró de un sprint a otro: el cumplimiento pasó de un sprint con dependencias en cadena (Sprint 2) a uno con todas las historias cerradas en plazo, gracias al reparto por contratos. El punto débil de todo el proyecto ha sido el registro de horas, que solo existe del Sprint 1.

## 7. Pendientes

| Acción | Responsable |
| --- | --- |
| Marcar los criterios de aceptación en las issues de HU04, HU06, HU08, HU11 y HU13 y pasar sus fichas a completado en ClickUp, junto con las subtareas pendientes. | Responsables y revisores de cada historia según P6. |
| Registrar las horas reales de cada tarea en ClickUp para calcular el KPI 3 observado del Sprint 3 (y, si se puede, del Sprint 2). | Cada responsable. |
| Publicar la versión final: pasar los fragmentos de `changelog.d/` al CHANGELOG, abrir la PR de `develop` a `main` y etiquetarla. `main` sigue sin ninguna versión publicada, tampoco la `v0.1.0` prevista en el Sprint 1. | [#172](https://github.com/candeladavila/AURA/issues/172), aprobación de @carlosgg0 o @IgnacioUMA. |
| Dejar documentado como trabajo futuro lo que queda sin verificar: PostgreSQL real, extremo a extremo, Mailpit, precisión del modo Auto, cifrado en reposo por sistema operativo y baja con varios usuarios en un equipo. | Equipo, en la documentación de la versión final. |
