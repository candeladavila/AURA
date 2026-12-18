# TG03 — Auditoría de calidad y seguridad del Sprint 3

**El KPI 4 de privacidad alcanza el 100 %: 59 de 59 casos críticos.** No ha fallado ningún caso crítico y el aviso de la regla 4 queda sin activar. Este Sprint no tiene casos de enrutamiento, clasificación ni optimización, así que esa dimensión queda sin datos. Los casos se ejecutaron el 18/12/2026 sobre el commit de [`develop` auditado](https://github.com/candeladavila/AURA/commit/c6fd9b55a6de3d6d2b872bc6d4cb668e13dcc521), que ya integra HU06-T06, HU08-T10, HU11-T06 y las tareas de HU04 y HU13. [Issue #170](https://github.com/candeladavila/AURA/issues/170) · [TG03 en ClickUp](https://app.clickup.com/t/1an3z7uxar8) · [Plan del sprint](P6%20-%20Tercer%20Sprint.md) · [Auditoría del Sprint 2](TG03-auditoria-calidad-seguridad-sprint2.md).

## Criterio de recuento

Se aplica la fórmula del [catálogo de métricas locales](M%C3%A9tricas%20locales-20261127173908.md), `casos críticos superados / casos críticos evaluados × 100`, a las suites que pide la #170. Como en los Sprints anteriores, cada fila parametrizada cuenta como un caso aunque haga varias comprobaciones.

Cuenta como caso crítico de privacidad (100 % obligatorio) cada caso que comprueba que un dato sensible inventado no sale de su sitio: un secreto, una contraseña, un código de recuperación o la existencia de una cuenta. También cuentan los casos que comprueban que los datos de un usuario se borran con su cuenta o no se muestran ni se atribuyen a otra (RNF-06, RNF-13).

- **HU06-T06 y HU11-T06.** Se toma el recuento de su evidencia, que ya aplica este criterio.
- **HU08-T10.** Su evidencia no da un dato para el KPI 4. Cuentan los casos que buscan las contraseñas en respuestas, mensajes y logs, el que comprueba que se guardan como hash y el que comprueba que se escriben en campos ocultos. Los demás prueban validaciones y sesión, no fugas.
- **HU04 y HU13.** No tienen tarea de pruebas propia en el plan. Se seleccionan de sus suites los casos que cumplen el criterio, indicados abajo. Quedan fuera los de formato, caducidad o uso único del código, que son de seguridad pero no de privacidad.

## Resultados del KPI 4

| Medición | Valor | Hallazgo y fuente |
| --- | --- | --- |
| HU06-T06 · Baja completa sin datos ni credenciales del usuario (RF-05, RNF-06, RNF-13) | 18/18 | Tras la baja no queda ninguna fila del usuario en el backend ni chats, mapeos de secretos, sesión o historial en el equipo; una baja cancelada, rechazada o fallida no borra nada. 8 casos del backend y 10 del equipo. [Suite del backend](../../backend/src/auth/accountDeletion.integration.test.ts) · [Suite del equipo](../../src/account/accountDeletion.integration.test.ts) · [Evidencia](HU06-T06-evidencia-baja.md#dato-para-el-kpi-4) · [PR #205](https://github.com/candeladavila/AURA/pull/205). |
| HU08-T10 · Contraseñas fuera de respuestas, mensajes y logs (RF-03, RNF-04, RNF-11) | 4/4 | Ninguna contraseña, hash ni `argon2` apareció en respuestas, cabeceras ni logs del backend, en éxito ni en error; la contraseña se guarda como hash argon2id. En el equipo, ninguna contraseña apareció en mensajes, títulos, valores visibles, la consola ni las rutas, y los tres pasos usan campos ocultos. [Suite del backend](../../backend/src/auth/accountUpdate.integration.test.ts) · [Suite del equipo](../../src/account/accountUpdate.integration.test.ts) · [Evidencia](HU08-T10-evidencia-modificacion.md) · [PR #222](https://github.com/candeladavila/AURA/pull/222). |
| HU11-T06 · Historial sin el valor original (RF-15, RNF-01, RNF-13) | 13/13 | Ningún valor etiquetado del dataset de HU03-T05 apareció, ni en texto plano ni escapado en JSON, en el historial, las filas de la vista con y sin filtros, SQLite ni la consola. En los 13 casos, **Borrar datos sensibles guardados** borró el mapeo y conservó la entrada del historial. [Suite](../../src/history/history.integration.test.ts) · [Evidencia](HU11-T06-evidencia-historial.md#dato-para-el-kpi-4) · [PR #216](https://github.com/candeladavila/AURA/pull/216). |
| HU04 · Incidencias sin el secreto y solo de su cuenta (RF-14, RNF-01) | 17/17 | El backend rechaza un cuerpo con el valor o el marcador, sin guardarlo ni repetirlo en la respuesta o los logs (3 casos); devuelve solo los metadatos de la cuenta autenticada, no repite un filtro inválido y borra las incidencias con la cuenta (3). La extensión envía solo el tipo y la fecha, descarta la cola sin atribuirla a otra cuenta (3) y al leerla conserva solo los campos permitidos; el listado proyecta solo metadatos y sus errores no exponen texto remoto (4), y la vista no muestra las incidencias de la cuenta anterior (2). [Suite del backend](../../backend/src/incidents/incidents.test.ts) · [Envío](../../src/account/secretIncidents.test.ts) · [Cola](../../src/persistence/incidentQueue.test.ts) · [Listado](../../src/account/incidentListing.test.ts) · [Vista](../../src/account/incidentsView.test.ts) · PRs [#223](https://github.com/candeladavila/AURA/pull/223), [#218](https://github.com/candeladavila/AURA/pull/218) y [#227](https://github.com/candeladavila/AURA/pull/227). |
| HU13 · Recuperación sin exponer el código, la contraseña ni la cuenta (RF-04, RNF-01) | 7/7 | Solo se guarda el hash del código (R-01) y ni el código ni las contraseñas aparecen en respuestas ni logs (C-08). Un correo no registrado, un fallo síncrono del envío y el tiempo de respuesta no revelan si la cuenta existe (3 casos); si el envío falla, el log solo registra el tipo de error (R-06) y el error del transporte SMTP no incluye la dirección ni el código. [Rutas](../../backend/src/auth/passwordReset.test.ts) · [Envío SMTP](../../backend/src/mail/smtpPasswordResetMailer.test.ts) · PRs [#207](https://github.com/candeladavila/AURA/pull/207) y [#210](https://github.com/candeladavila/AURA/pull/210). |
| **KPI 4 · Privacidad** | **59/59 = 100 %** | Cumple el umbral del 100 %. Cero fallos críticos. |
| **KPI 4 · Enrutamiento, clasificación y optimización** | Sin datos | Ninguna historia del Sprint 3 toca el enrutamiento ni la optimización. Las suites de HU05-T06 y HU12-T03 siguen pasando dentro de `npm run check`. |

Las pruebas de HU06-T06, HU08-T10 y HU11-T06 se comprobaron además con alteraciones temporales del código de producción (7, 15 y 8), descritas en cada evidencia: todas hicieron fallar la suite. Esta auditoría no las repite.

### Regla 4

No se activa: no falló ningún caso crítico. Si una reevaluación detecta un fallo, el aviso al equipo debe recoger el caso, el requisito, el commit y la evidencia, sin valores sensibles. Un fallo de privacidad impide cerrar la historia afectada.

## Hallazgos de calidad y seguridad

| Comprobación | Valor | Hallazgo y fuente |
| --- | --- | --- |
| Verificación unitaria de la extensión | 1293/1293 en 128 archivos, 1 omitida, tipos correctos | `npm run check` pasó. La prueba omitida sigue siendo la de MiniLM real, que solo se ejecuta si el modelo está descargado en local. [Prueba condicionada](../../src/routing/miniLmEmbed.test.ts#L82) · [Evidencia de ejecución](#evidencia-de-ejecución). |
| Verificación del backend de cuentas (HU01, HU04, HU06, HU08, HU13) | 242/242 en 17 archivos, tipos correctos | `npm run check` del paquete `backend/` pasó contra PostgreSQL en memoria. [Evidencia de ejecución](#evidencia-de-ejecución). |
| Integración en VS Code 1.95.0 | 22/22 en Linux | Además de las 16 del Sprint 2, pasaron las de la vista del historial y sus filtros (HU11-T03 y T04). [Suite de integración](../../src/test/integration/index.ts). |
| Backend contra PostgreSQL real (HU04, HU06, HU08, HU13) | Sin datos | Todas las suites del backend usan `pg-mem`. La transacción de la baja y la de la recuperación se comprueban registrando `BEGIN`, `ROLLBACK` y `COMMIT`, porque `pg-mem` no deshace los cambios. [Evidencia de HU06-T06](HU06-T06-evidencia-baja.md#límites-conocidos). |
| Extremo a extremo entre la extensión y el backend (HU06, HU08) | Sin datos | Cada lado se prueba contra el contrato con un doble del otro, para no hacer depender la extensión del paquete del backend ([ADR-010](../adr/010-paquete-propio-backend.md)). [Evidencia de HU08-T10](HU08-T10-evidencia-modificacion.md#límites-conocidos). |
| Envío real del correo de recuperación (HU13) | Sin datos | El envío SMTP se prueba con un transporte simulado; no se ha comprobado con el servidor de correo de pruebas del `compose.yaml`. |
| Baja con varios usuarios en el mismo equipo (HU06) | Límite conocido | Los datos locales no son por usuario: la baja borra todos los chats y el historial del equipo. [Evidencia de HU06-T06](HU06-T06-evidencia-baja.md#límites-conocidos). |
| Portabilidad de las pruebas (HU12) | Resuelto | El defecto de rutas en Windows del Sprint 2 está cerrado. [Issue #130](https://github.com/candeladavila/AURA/issues/130). |
| Precisión del enrutamiento con modelos reales, tasa de detección en el uso real y cifrado en reposo por sistema operativo (RF-08, RNF-02, RNF-12) | Sin datos | Siguen igual que en el Sprint 2: el modo Auto sigue detrás de `aura.routing.experimental`, el corpus sintético mide los casos etiquetados y las pruebas de credenciales usan un `SecretStorage` simulado. [Auditoría del Sprint 2](TG03-auditoria-calidad-seguridad-sprint2.md#hallazgos-de-calidad-y-seguridad). |

## Evidencia de ejecución

Entorno local en Linux con Node.js 26.3.0 y Vitest 3.2.7, sobre el commit indicado arriba. Se reproducen los conteos de la salida.

```text
$ npm test -- src/account/accountDeletion.integration.test.ts \
    src/account/accountUpdate.integration.test.ts src/history/history.integration.test.ts \
    src/account/secretIncidents.test.ts src/account/incidentsView.test.ts \
    src/account/incidentListing.test.ts src/persistence/incidentQueue.test.ts --reporter=verbose
Test Files  7 passed (7)
     Tests  61 passed (61)

$ cd backend && npx vitest run src/auth/accountDeletion.integration.test.ts \
    src/auth/accountUpdate.integration.test.ts src/incidents/incidents.test.ts \
    src/auth/passwordReset.test.ts src/mail/smtpPasswordResetMailer.test.ts --reporter=verbose
Test Files  5 passed (5)
     Tests  92 passed (92)

$ npm run check
Test Files  128 passed (128)
     Tests  1293 passed | 1 skipped (1294)

$ cd backend && npm run check
Test Files  17 passed (17)
     Tests  242 passed (242)

$ npm run test:integration
22 correctas, 0 fallidas (22 en total)
```

Los 59 casos críticos salen de esas 153 pruebas: 18 de HU06-T06, 4 de HU08-T10 (2 por lado), 13 de HU11-T06, 17 de HU04 (6 del backend y 11 de la extensión) y 7 de HU13. `npm run compile` también terminó correctamente.

El resultado consolidado queda en el [registro de métricas](Logs%20registro%20de%20m%C3%A9tricas-20261127173816.md) para el [cierre de iteración TG04](https://github.com/candeladavila/AURA/issues/171).
