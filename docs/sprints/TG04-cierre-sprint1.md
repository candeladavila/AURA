# TG04 — Cierre de iteración e informe de estado externo (Sprint 1)

Issue: [#22](https://github.com/candeladavila/AURA/issues/22) · [TG04 en ClickUp](https://app.clickup.com/t/869fkpytj) · Sprint 1 (9/11 - 22/11/2026) · Cierre: 28/11/2026.

Fuentes: [plan del sprint (P4)](P4%20-%20Primer%20Sprint.md), [TG01](TG01-auditoria-backlog.md), [TG02](TG02-indicadores-sprint1.md), [TG03](TG03-auditoria-calidad-seguridad-sprint1.md), [TG05](TG05-conops-requisitos-sprint1.md) y [registro de métricas](Logs%20registro%20de%20m%C3%A9tricas-20261127173816.md). Las fechas y los tiempos son los registrados en ClickUp; los tiempos reales son aproximados, como se indica en TG01 y TG02.

## Resumen

| Indicador | Resultado | Valoración |
| --- | --- | --- |
| Historias comprometidas | HU02, HU03 y HU09 | — |
| KPI 1 · Tareas completadas | **70,0 % al fin del sprint** (14 de 20, 22/11) y **100 % al cierre de la iteración** (20 de 20, 28/11) | Requiere atención al fin del sprint |
| KPI 3 · Desviación del esfuerzo | **+6,2 %** (56,5 h estimadas, 60 h reales) | Aceptable (−15 % a +15 %) |
| KPI 4 · Pruebas críticas de privacidad | **100 %** (24 de 24) | Cumple el 100 % obligatorio |
| Tareas | 15 de 15 de desarrollo y 5 de 5 de gestión | — |
| Pruebas automáticas | 405 de 405 unitarias y 10 de 10 de integración en VS Code | — |

El equipo ha entregado las tres historias comprometidas, con el esfuerzo dentro del margen previsto y sin ninguna fuga de información sensible en las pruebas críticas. El punto débil del sprint fue el flujo de trabajo: los bloqueos por dependencias y una revisión larga dejaron HU09 sin cerrar en la fecha de fin del sprint.

## 1. Entregado

| Historia | Tareas | Resultado |
| --- | --- | --- |
| **HU02 — Enviar prompts a la IA** | T01 comunicación con el proveedor ([#34](https://github.com/candeladavila/AURA/pull/34)), T02 persistencia local de chats ([#29](https://github.com/candeladavila/AURA/pull/29)), T03 pruebas de envío y recepción ([#47](https://github.com/candeladavila/AURA/pull/47)) | Comando «AURA: Abrir chat»: el usuario elige un modelo configurado, envía el prompt enmascarado por HTTPS y recibe la respuesta o un error con reintento. Los chats se guardan en local, ya enmascarados. |
| **HU03 — Ocultar credenciales y datos sensibles** | T01 patrones de detección ([#33](https://github.com/candeladavila/AURA/pull/33)), T02 detección y enmascarado ([#36](https://github.com/candeladavila/AURA/pull/36)), T03 mapeo para restaurar ([#37](https://github.com/candeladavila/AURA/pull/37)), T04 pruebas del enmascarado ([#46](https://github.com/candeladavila/AURA/pull/46)), T05 pruebas con dataset ([#38](https://github.com/candeladavila/AURA/pull/38)) | Los secretos se detectan en local y se sustituyen por marcadores antes del envío. El mapeo se guarda cifrado por petición y permite mostrar el texto original en el historial durante 30 días. |
| **HU09 — Configurar proveedores de IA** | T01 diseño del almacenamiento seguro ([#30](https://github.com/candeladavila/AURA/pull/30)), T02 diseño de la UI ([#32](https://github.com/candeladavila/AURA/pull/32)), T03 CRUD de proveedores ([#43](https://github.com/candeladavila/AURA/pull/43)), T04 almacén seguro de claves ([#40](https://github.com/candeladavila/AURA/pull/40)), T05 validación de conectividad ([#39](https://github.com/candeladavila/AURA/pull/39)), T06 pruebas de integración ([#44](https://github.com/candeladavila/AURA/pull/44)), T07 UI de gestión ([#45](https://github.com/candeladavila/AURA/pull/45)) | Vista de proveedores en la barra de actividad: alta, consulta, edición y eliminación con confirmación, y prueba de conexión. Las API Keys se guardan en el almacén seguro del sistema y solo se muestran enmascaradas. |
| **Gestión** | TG01 auditoría del backlog ([#48](https://github.com/candeladavila/AURA/pull/48)), TG02 tiempos y flujo ([#49](https://github.com/candeladavila/AURA/pull/49)), TG03 calidad y seguridad ([#52](https://github.com/candeladavila/AURA/pull/52)), TG04 este informe, TG05 ConOps y requisitos ([#51](https://github.com/candeladavila/AURA/pull/51)) | Plan, métricas, actas e informes del sprint en [`docs/sprints`](.) y [`docs/meetings/sprint_1`](../meetings/sprint_1). |

También quedan registradas las decisiones de arquitectura del sprint: ADR-001 a ADR-009 (stack, almacenamiento local, credenciales, enmascarado, proveedores, vistas nativas y webview del chat).

## 2. Pendiente

| Pendiente | Origen | Propuesta |
| --- | --- | --- |
| La comprobación de conexión solo admite OpenAI, así que la vista solo permite añadir OpenAI. En la [#45](https://github.com/candeladavila/AURA/pull/45) se acordó llegar a cinco proveedores: OpenAI, Anthropic (Claude), Gemini, Groq y DeepSeek. | HU09, criterio «al menos 3 proveedores»; [`connectivityAdapter.ts`](../../src/providers/connectivityAdapter.ts) | En tareas aparte del Sprint 2: ampliar la validación de conectividad a los cinco (incluido el tipo de autenticación de cada uno), añadir Groq y DeepSeek al catálogo y coordinar el catálogo de modelos y el envío de prompts para usarlos en el chat. |
| Avisos al usuario y borrado inmediato del mapeo de un chat (RNF-13). | [TG05](TG05-conops-requisitos-sprint1.md), dudas de HU03 | Asignarlo a una tarea del Sprint 2. |
| Verificar el cifrado en reposo en el llavero real de Windows, macOS y Linux, y la tasa de detección en uso real. | [TG03](TG03-auditoria-calidad-seguridad-sprint1.md), «Sin datos» | Prueba manual registrada por sistema operativo. |
| Registrar las pruebas en los entornos de VS Code soportados. La integración solo se ha ejecutado en Linux. | TG03, TG05 | Ejecutar `npm run test:integration` en Windows y macOS. |
| Limpieza del backlog: HU12 y HU14 duplicadas, una HU vacía y un título cortado. | [TG01](TG01-auditoria-backlog.md) | Resolverlo en la planificación del Sprint 2. |
| Publicar la versión del Sprint 1 en `main`. | [CONTRIBUTING.md](../../CONTRIBUTING.md#publicar-una-versión) | Publicar `v0.1.0` tras integrar este informe. |

## 3. Desviaciones

- **Tareas completadas al fin del sprint (70,0 %, requiere atención).** Quedaban HU09-T01 y las cinco tareas de gestión, que se terminaron después del 22/11. HU09-T01 se integró el 25/11: su PR estuvo en revisión del 18/11 al 25/11. HU09 quedó completa ese día y las tres historias constan como cerradas en ClickUp el 27/11.
- **Bloqueos por dependencias.** Seis tareas estuvieron bloqueadas entre 24 y 44 h: HU02-T03, HU03-T02, HU03-T03, HU09-T05, HU09-T06 y HU09-T07. La cadena HU03-T01 → T02 → T03 → T04 fue la que más esperó. Ninguna tarea habilitadora pasó de 48 h, salvo HU09-T01, cuyo bloqueo no se pudo desglosar.
- **Tiempo de ciclo.** La media fue de 3,7 días, por encima del objetivo de 3. Los ciclos más largos fueron HU09-T01 (11 días) y HU09-T07 (6 días).
- **Esfuerzo por tarea.** Por encima del +15 % quedaron HU02-T01 (+17 %), HU09-T07 (+17 %), TG01 (+33 %) y TG02 (+25 %). La desviación global es baja.
- **Revisiones con cambios.** HU09-T07 ([#45](https://github.com/candeladavila/AURA/pull/45)) no se integró hasta recuperar la acción de volver a probar una conexión guardada. HU02-T02 ([#29](https://github.com/candeladavila/AURA/pull/29)) partía de `main` en lugar de `develop`, lo que llevó a aclarar el flujo de ramas en `CONTRIBUTING.md`.

## 4. Tiempos

Los tiempos de las tareas de desarrollo y de TG01 son los de [TG01](TG01-auditoria-backlog.md#2-tiempo-real-aproximado). Los de TG02 a TG05 se han registrado al cerrar cada tarea.

| Bloque | Estimado | Real aprox. | Desviación |
| --- | :---: | :---: | :---: |
| HU02 (3 tareas) | 8 h | 8,5 h | +6,3 % |
| HU03 (5 tareas) | 14 h | 14,5 h | +3,6 % |
| HU09 (7 tareas) | 22 h | 23 h | +4,5 % |
| TG01 Auditoría del backlog | 1,5 h | 2 h | +33 % |
| TG02 Tiempos y flujo | 2 h | 2,5 h | +25 % |
| TG03 Calidad y seguridad | 3 h | 3,5 h | +17 % |
| TG04 Cierre e informe | 2 h | 2 h | 0 % |
| TG05 Requisitos a partir de las HUs | 4 h | 4 h | 0 % |
| **Total** | **56,5 h** | **60 h** | **+6,2 %** |

Las 10 h de revisión planificadas (0,5 h por PR) no entran en el KPI 3, que se calcula sobre las tareas. Con ellas, la carga real del equipo queda en torno al 92 % de la capacidad (70 h de 76 h), dentro del rango aceptable del indicador 6.

## 5. Calidad y seguridad

Resultados de la [auditoría TG03](TG03-auditoria-calidad-seguridad-sprint1.md), sobre `develop` del 28/11:

| Comprobación | Resultado |
| --- | --- |
| KPI 4 · Privacidad (HU03-T04 y HU03-T05) | **24/24 (100 %)**, sin fugas del valor original en la salida ni en los logs |
| KPI 4 · Enrutamiento y optimización | Sin datos: fuera del alcance del sprint |
| Pruebas unitarias y tipos | 405/405 en 24 archivos |
| Integración en VS Code 1.95 (Linux) | 10/10: activación, chat y vista de proveedores con la clave enmascarada |
| Almacén de API Keys (RNF-02) | 35/35 del almacén y 7/7 del enmascarado, con `SecretStorage` simulado |
| CI de las pull requests | Tipos, pruebas y compilación en Node 20 y 24 en cada PR a `develop` |

## 6. KPI del cierre

### KPI 1 · Tareas completadas

`tareas completadas / tareas comprometidas × 100`. Umbrales: ≥ 85 % aceptable, 70-84 % requiere atención, < 70 % crítico. P4 compromete 20 tareas: 15 de desarrollo y 5 de gestión.

| Bloque | Completadas al 22/11 | Valor |
| --- | :---: | :---: |
| HU02 | 3 de 3 | 100 % |
| HU03 | 5 de 5 | 100 % |
| HU09 | 6 de 7 | 85,7 % |
| Gestión (TG01-TG05) | 0 de 5 | 0 % |
| **Total** | **14 de 20** | **70,0 % — requiere atención** |

| Fecha | Tareas completadas | Valor |
| --- | --- | --- |
| 13/11 (mitad del sprint) | 6 de 20 | 30,0 % |
| 20/11 | 14 de 20 | 70,0 % |
| **22/11 (fin del sprint)** | 14 de 20 | **70,0 % — requiere atención** |
| 27/11 | 16 de 20 | 80,0 % |
| **28/11 (cierre de la iteración)** | 20 de 20 | **100 %** |

Solo el desarrollo llegó a 14 de 15 (93,3 %) al fin del sprint. Las fechas son las de ClickUp recogidas en [TG02](TG02-indicadores-sprint1.md#1-fechas-y-bloqueos). Muchas issues de GitHub se cerraron más tarde: con esas fechas, el 22/11 solo constarían 2 de 20.

El KPI 1 se mide por tareas desde el 19/12/2026 y sustituye al cumplimiento de historias, que dio un 67 % (2 de 3) el 22/11 y un 100 % el 27/11. [Catálogo global](M%C3%A9tricas%20globales-20261127173828.md).

### KPI 3 · Desviación del esfuerzo de planificación

`(esfuerzo real − esfuerzo estimado) / esfuerzo estimado × 100`. Margen aceptable: de −15 % a +15 %.

| Fecha | Tareas incluidas | Estimado | Real aprox. | Valor |
| --- | --- | :---: | :---: | :---: |
| 13/11 | 6 tareas terminadas | 18 h | 19 h | +5,6 % |
| 20/11 | 14 tareas | 42 h | 44 h | +4,8 % |
| 27/11 | 15 de desarrollo y TG01 | 45,5 h | 48 h | +5,5 % |
| **28/11 (cierre)** | **Las 20 tareas del sprint** | **56,5 h** | **60 h** | **+6,2 % — aceptable** |

Los valores de 13/11 a 27/11 son los de [TG02](TG02-indicadores-sprint1.md#4-indicador-3-desviación-del-esfuerzo). El del cierre añade las cuatro tareas de gestión restantes.

## 7. Próximos pasos

1. **Flujo de revisiones:** revisar las PR de tareas habilitadoras en menos de 24 h y usar mocks o interfaces simuladas cuando un bloqueo pase de 24 h (acciones de TG02).
2. **Tiempos:** registrar el tiempo en ClickUp mientras se trabaja, no al terminar (acción de TG01).
3. **HU09:** llegar a los cinco proveedores acordados en la #45 (OpenAI, Anthropic, Gemini, Groq y DeepSeek), en tareas aparte: conectividad, catálogo y uso en el chat. Con ello se cumple del todo el criterio de al menos tres proveedores.
4. **Pendientes de verificación:** RNF-13 (avisos y borrado inmediato) y la comprobación del almacén seguro y de la integración en Windows y macOS.
5. **Backlog:** fusionar HU12 y HU14, completar la HU vacía y corregir el título cortado antes de planificar el Sprint 2.
6. **Versión:** publicar `v0.1.0` en `main` con el estado de este cierre.
