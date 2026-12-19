# TG01 - Auditoría inicial del Backlog y configuración de campos

Issue: #19 · Sprint 1 (9/11 - 22/11/2026) · Compromete 15 tareas de desarrollo (HU02, HU03 y HU09) y las 5 de gestión (TG01-TG05).

## 1. Acciones

| Acción | Quién | Indicador |
|--------|-------|-----------|
| Registrar el tiempo al trabajar (Time Tracked) | Cada responsable | 3, 5, 6 |
| Cargar en ClickUp las 11 dependencias de P4 | Miguel | 5 |
| Decidir cómo marcar bloqueos y pruebas críticas | Equipo | 4, 5 |
| Decidir si capacidad y revisiones se mantienen en P4 o pasan a ClickUp | Equipo | 6 |
| Limpiar el backlog: HU `H#`, título cortado y duplicados de HU12 | Equipo | 1, 2 |

## 2. Tiempo real aproximado

| Tarea | Responsable | Estimado | Real aprox. | Desviación |
|-------|-------------|:--------:|:-----------:|:----------:|
| HU02-T01 Módulo de comunicación | Fernando | 3 h | 3,5 h | +17 % |
| HU02-T02 Persistencia de chats | Miguel | 3 h | 3 h | 0 % |
| HU02-T03 Pruebas de envío y recepción | Candela | 2 h | 2 h | 0 % |
| HU03-T01 Patrones de detección | Gonzalo | 3 h | 3 h | 0 % |
| HU03-T02 Módulo de detección | José Carlos | 4 h | 4,5 h | +13 % |
| HU03-T03 Mapeo para revertir | Carlos | 2 h | 2 h | 0 % |
| HU03-T04 Pruebas del enmascarado | Gonzalo | 2 h | 2 h | 0 % |
| HU03-T05 Pruebas con dataset | Carlos | 3 h | 3 h | 0 % |
| HU09-T01 Diseño del almacenamiento seguro | Ignacio | 2 h | 2 h | 0 % |
| HU09-T02 Diseño de la UI de proveedores | José Javier | 3 h | 3 h | 0 % |
| HU09-T03 Backend CRUD | José Carlos | 4 h | 4 h | 0 % |
| HU09-T04 Cifrado y almacenamiento seguro | Ignacio | 4 h | 4,5 h | +13 % |
| HU09-T05 Validación de conectividad | Candela | 3 h | 3 h | 0 % |
| HU09-T06 Pruebas de proveedores | Fernando | 3 h | 3 h | 0 % |
| HU09-T07 UI de gestión de proveedores | José Javier | 3 h | 3,5 h | +17 % |
| TG01 Auditoría inicial del backlog | Miguel | 1,5 h | 2 h | +33 % |
| **Total** | | **45,5 h** | **48 h** | **+5,5 %** |

Indicador 3: **+5,5 %**, dentro del margen aceptable (−15 % a +15 %).

## 3. Qué se ha completado

- Las 15 tareas de desarrollo comprometidas quedaron cerradas, cada una con su PR integrada en `develop` (#29-#47).
- **HU02 (enviar prompt):** módulo de comunicación con el proveedor (contrato `sendPrompt`, errores con código estable, sin reenviar el cuerpo de error externo), persistencia local de chats y pruebas del flujo con un proveedor simulado.
- **HU03 (enmascarar información sensible):** catálogo de patrones, módulo de detección con marcadores, mapeo por solicitud para restaurar la respuesta y pruebas con un dataset con y sin secretos.
- **HU09 (configurar proveedores):** diseño del almacenamiento seguro (ADR), backend CRUD con validación, cifrado de claves, validación de conectividad, UI de gestión y pruebas de integración.
- HU02 y HU03 terminaron el 20/11; HU09 quedó completa el 25/11, cuando se integró la PR de HU09-T01, tres días después del fin del sprint.

## 4. Problemas detectados

**Bloqueos entre tareas.** Varias tareas tuvieron que esperar a otra (detalle en `TG02-indicadores-sprint1.md`). Los más largos: HU09-T06 (44 h, esperaba a CRUD, cifrado y conectividad), HU02-T03 (36 h) y HU09-T07 (36 h). El acta del 12/11 recoge las dependencias que no estaban cargadas en ClickUp.

**Decisiones de diseño abiertas.** La persistencia de chats se paró para decidir cómo proteger los prompts guardados, que pueden contener secretos. El mapeo de restauración (#9) no se podía cerrar sin el marcador real del módulo de detección (#8) ni sin acordar que el mapeo no sale nunca del equipo local.

**Revisiones de PRs.**

| PR | Qué ocurrió |
|----|-------------|
| #29 (persistencia) | Cambios solicitados: la rama salía de `main` en lugar de `develop`. Esto llevó a actualizar `CONTRIBUTING.md` para que las PRs partan de `develop`. |
| #25 (ADR iniciales) | Cambios solicitados por el planteamiento de las cuentas de usuario; se dejó para un ADR posterior. |
| #45 (UI de proveedores, HU09-T07) | No se integró hasta resolver dos puntos: la UI solo permitía añadir OpenAI (la conectividad no cubría Anthropic ni Gemini, contra ADR-007) y se había perdido la acción de volver a probar una configuración guardada. |
| #27 | Cerrada sin integrar: duplicaba un cambio que ya estaba hecho en otra PR. |
