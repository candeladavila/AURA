# TG03 — Auditoría de calidad y seguridad del Sprint 3

**El KPI 4 de privacidad alcanza el 100 %: 69 de 69 casos críticos.** No ha fallado ningún caso crítico y el aviso de la regla 4 queda sin activar. La dimensión de enrutamiento, clasificación y optimización queda sin datos: el único cambio del Sprint en HU12, la corrección #130, no aporta una medición nueva de las decisiones de enrutamiento. Los casos se ejecutaron el 18/12/2026 sobre el commit de [`develop` auditado](https://github.com/candeladavila/AURA/commit/c6fd9b55a6de3d6d2b872bc6d4cb668e13dcc521), que ya integra HU06-T06, HU08-T10, HU11-T06 y las tareas de HU04 y HU13. [Issue #170](https://github.com/candeladavila/AURA/issues/170) · [TG03 en ClickUp](https://app.clickup.com/t/1an3z7uxar8) · [Plan del sprint](P6%20-%20Tercer%20Sprint.md) · [Auditoría del Sprint 2](TG03-auditoria-calidad-seguridad-sprint2.md).

## Criterio de recuento

Se aplica la fórmula del [catálogo de métricas locales](M%C3%A9tricas%20locales-20261127173908.md), `casos críticos superados / casos críticos evaluados × 100`, a las suites que pide la #170. Como en los Sprints anteriores, cada fila parametrizada cuenta como un caso aunque haga varias comprobaciones.

Cuenta como caso crítico de privacidad (100 % obligatorio) cada caso que comprueba que un dato sensible inventado no sale de su sitio: un secreto, una contraseña, un código de recuperación o la existencia de una cuenta. También cuentan los casos que comprueban que los datos de un usuario se borran con su cuenta o no se muestran ni se atribuyen a otra (RNF-06, RNF-13).

- **HU06-T06 y HU11-T06.** Se toma el recuento de su evidencia, que ya aplica este criterio.
- **HU08-T10.** Su evidencia no da un dato para el KPI 4. Cuentan los casos que buscan las contraseñas en respuestas, mensajes y logs, el que comprueba que se guardan como hash y el que comprueba que se escriben en campos ocultos. Los demás prueban validaciones y sesión, no fugas.
- **HU04 y HU13.** No tienen tarea de pruebas propia en el plan. Se seleccionan de sus suites los casos que cumplen el criterio; cada uno se enlaza en [Casos contados de HU04, HU08 y HU13](#casos-contados-de-hu04-hu08-y-hu13). Se han revisado todas las pruebas de HU04 y HU13 de la extensión, del backend y del esquema. Quedan fuera las que no manejan ningún dato sensible ni el borrado de datos de un usuario: formato de las peticiones, validaciones sin un secreto inventado, caducidad o uso único del código, cierre de sesiones y configuración del servidor. Son de seguridad o de funcionamiento, no de privacidad.

## Resultados del KPI 4

| Medición | Valor | Hallazgo y fuente |
| --- | --- | --- |
| HU06-T06 · Baja completa sin datos ni credenciales del usuario (RF-05, RNF-06, RNF-13) | 18/18 | Tras la baja no queda ninguna fila del usuario en el backend ni chats, mapeos de secretos, sesión o historial en el equipo. Una baja cancelada o rechazada no envía nada o no borra nada. Si el backend no responde, se cierra la sesión local, se conservan los chats y los mapeos y se avisa de que la baja no está confirmada. Si falla el borrado local después de que el servidor acepte la baja, la cuenta ya no existe en el servidor: no se da la baja por terminada, no queda la sesión ni ningún mapeo sin su chat, y al reintentar se borra todo. 8 casos del backend y 10 del equipo. [Suite del backend](../../backend/src/auth/accountDeletion.integration.test.ts) · [Suite del equipo](../../src/account/accountDeletion.integration.test.ts) · [Evidencia](HU06-T06-evidencia-baja.md#dato-para-el-kpi-4) · [PR #205](https://github.com/candeladavila/AURA/pull/205). |
| HU08-T10 · Contraseñas fuera de respuestas, mensajes y logs (RF-03, RNF-04, RNF-11) | 4/4 | Ninguna contraseña, hash ni `argon2` apareció en respuestas, cabeceras ni logs del backend, en éxito ni en error; la contraseña se guarda como hash argon2id. En el equipo, ninguna contraseña apareció en mensajes, títulos, valores visibles, la consola ni las rutas, y los tres pasos usan campos ocultos. [Suite del backend](../../backend/src/auth/accountUpdate.integration.test.ts) · [Suite del equipo](../../src/account/accountUpdate.integration.test.ts) · [Evidencia](HU08-T10-evidencia-modificacion.md) · [PR #222](https://github.com/candeladavila/AURA/pull/222). |
| HU11-T06 · Historial sin el valor original (RF-15, RNF-01, RNF-13) | 13/13 | Ningún valor etiquetado del dataset de HU03-T05 apareció, ni en texto plano ni escapado en JSON, en el historial, las filas de la vista con y sin filtros, SQLite ni la consola. En los 13 casos, **Borrar datos sensibles guardados** borró el mapeo y conservó la entrada del historial. [Suite](../../src/history/history.integration.test.ts) · [Evidencia](HU11-T06-evidencia-historial.md#dato-para-el-kpi-4) · [PR #216](https://github.com/candeladavila/AURA/pull/216). |
| HU04 · Incidencias sin el secreto y solo de su cuenta (RF-14, RNF-01) | 23/23 | El backend rechaza los cuerpos que llevan un secreto inventado como tipo, como campo de más o como cuerpo, sin guardar nada ni repetirlo en la respuesta (3 casos), y responde con un 401 genérico sin guardar nada a las peticiones sin sesión válida, una de ellas con el secreto inventado; un cuarto caso comprueba además que el secreto y el marcador no aparecen en los logs ni en la tabla. Devuelve solo los metadatos de la cuenta autenticada, no repite un filtro inválido en la respuesta ni en los logs y borra las incidencias con la cuenta, también en el esquema, conservando las de la otra cuenta (4). La extensión notifica solo los tipos detectados después de enmascarar, y nada si no hay detecciones (2); envía solo el tipo y la fecha, guarda en SQLite el hash de la sesión y no el token, descarta la cola sin atribuirla a otra cuenta (3) y al leerla conserva solo los campos permitidos; el listado proyecta solo metadatos y sus errores no exponen texto remoto (4), y la vista no muestra las incidencias de la cuenta anterior (2). [Casos](#hu04-23-casos) · PRs [#223](https://github.com/candeladavila/AURA/pull/223), [#218](https://github.com/candeladavila/AURA/pull/218) y [#227](https://github.com/candeladavila/AURA/pull/227). |
| HU13 · Recuperación sin exponer el código, la contraseña ni la cuenta (RF-04, RNF-01) | 11/11 | En el backend, solo se guarda el hash del código (R-01), los códigos del usuario se borran con su cuenta sin tocar los de otra cuenta, y ni el código ni las contraseñas aparecen en respuestas ni logs (C-08). Un correo no registrado y un fallo síncrono del envío reciben la misma respuesta que uno registrado, y la ruta responde sin esperar a emitir el código (3 casos); esta última no compara latencias entre correos registrados y no registrados. Si el envío falla, el log solo registra el tipo de error (R-06) y omite la dirección y la respuesta del servidor SMTP, y el error del transporte no incluye la dirección ni el código (3). En la extensión, el código y las contraseñas se piden en campos ocultos y no aparecen en los mensajes del flujo (2). [Casos](#hu13-11-casos) · PRs [#207](https://github.com/candeladavila/AURA/pull/207) y [#210](https://github.com/candeladavila/AURA/pull/210). |
| **KPI 4 · Privacidad** | **69/69 = 100 %** | Cumple el umbral del 100 %. Cero fallos críticos. |
| **KPI 4 · Enrutamiento, clasificación y optimización** | Sin datos | El plan del Sprint 3 incluye HU12 solo por la corrección [#130](https://github.com/candeladavila/AURA/issues/130), que cambia una prueba de enrutamiento para que las rutas funcionen en Windows. No aporta una medición nueva de las decisiones de enrutamiento, y ninguna otra historia del Sprint toca el enrutamiento ni la optimización. Las suites de HU05-T06 y HU12-T03 siguen pasando dentro de `npm run check`. |

Las pruebas de HU06-T06, HU08-T10 y HU11-T06 se comprobaron además con alteraciones temporales del código de producción (7, 15 y 8), descritas en cada evidencia: todas hicieron fallar la suite. Esta auditoría no las repite.

### Casos contados de HU04, HU08 y HU13

Las filas parametrizadas cuentan una vez por fila.

#### HU08 (4 casos)

- Backend: [las contraseñas no aparecen en respuestas ni logs](../../backend/src/auth/accountUpdate.integration.test.ts#L266) y [la contraseña nueva se guarda como hash argon2id](../../backend/src/auth/accountUpdate.integration.test.ts#L191).
- Extensión: [las contraseñas no aparecen en mensajes ni logs](../../src/account/accountUpdate.integration.test.ts#L419) y [el cambio se hace en campos ocultos](../../src/account/accountUpdate.integration.test.ts#L366).

#### HU04 (23 casos)

- Backend (9): [sin sesión válida responde 401 y no guarda nada](../../backend/src/incidents/incidents.test.ts#L108), con una petición que lleva el secreto inventado; [tipo que no es del catálogo](../../backend/src/incidents/incidents.test.ts#L125), la primera fila, cuyo tipo es el secreto inventado; [campo de más y cuerpo que no es un objeto](../../backend/src/incidents/incidents.test.ts#L143), 2 filas; [el secreto y el marcador no se guardan, no se repiten ni van a los logs](../../backend/src/incidents/incidents.test.ts#L156); [la baja borra las incidencias](../../backend/src/incidents/incidents.test.ts#L172); [solo metadatos de la cuenta autenticada](../../backend/src/incidents/incidents.test.ts#L201); [filtros inválidos sin repetir su valor](../../backend/src/incidents/incidents.test.ts#L230); [el esquema borra las incidencias con el usuario y conserva las de otro](../../backend/db/schema.test.ts#L179).
- Extensión (14): [solo los tipos tras enmascarar, y nada sin detecciones](../../src/chat/conversation.test.ts#L16), 2 filas; [solo dos campos en el cuerpo](../../src/account/secretIncidents.test.ts#L38); [SQLite guarda el hash de la sesión y no el token](../../src/account/secretIncidents.test.ts#L103); [la cola no se atribuye a otra cuenta](../../src/account/secretIncidents.test.ts#L121), 3 filas; [la cola conserva solo los campos permitidos](../../src/persistence/incidentQueue.test.ts#L15); [el listado proyecta solo metadatos](../../src/account/incidentListing.test.ts#L9); [los errores del listado no exponen texto remoto](../../src/account/incidentListing.test.ts#L22), 3 filas; [respuesta anterior a un cambio de cuenta](../../src/account/incidentsView.test.ts#L66) y [árbol de la cuenta anterior](../../src/account/incidentsView.test.ts#L79).

#### HU13 (11 casos)

- Backend (9): [el esquema borra los códigos con el usuario y conserva los de otro](../../backend/db/schema.test.ts#L143), [R-01](../../backend/src/auth/passwordReset.test.ts#L82), [R-02](../../backend/src/auth/passwordReset.test.ts#L100), [R-06](../../backend/src/auth/passwordReset.test.ts#L201), [respuesta sin esperar a emitir el código](../../backend/src/auth/passwordReset.test.ts#L228), [error síncrono del envío](../../backend/src/auth/passwordReset.test.ts#L243), [C-08](../../backend/src/auth/passwordReset.test.ts#L445), [log del fallo SMTP sin dirección ni respuesta del servidor](../../backend/src/server.test.ts#L207) y [error del transporte sin dirección ni código](../../backend/src/mail/smtpPasswordResetMailer.test.ts#L53).
- Extensión (2): [código y contraseñas en campos ocultos](../../src/account/accountCommands.test.ts#L146) y [ningún mensaje incluye el código ni las contraseñas](../../src/account/accountCommands.test.ts#L194).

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
| Envío del correo de recuperación con Mailpit (HU13) | Sin datos | El transporte SMTP de producción se prueba contra un servidor SMTP de pruebas local por TCP. [Prueba de envío](../../backend/src/mail/smtpPasswordResetMailer.test.ts#L27) · [Servidor de pruebas](../../backend/test/fakeSmtpServer.ts#L39). Queda sin comprobar el envío con Mailpit en Docker Compose. |
| Baja con varios usuarios en el mismo equipo (HU06) | Límite conocido | Los datos locales no son por usuario: la baja borra todos los chats y el historial del equipo. [Evidencia de HU06-T06](HU06-T06-evidencia-baja.md#límites-conocidos). |
| Portabilidad de las pruebas (HU12) | Resuelto | El defecto de rutas en Windows del Sprint 2 está cerrado. [Issue #130](https://github.com/candeladavila/AURA/issues/130). |
| Precisión del enrutamiento con modelos reales, tasa de detección en el uso real y cifrado en reposo por sistema operativo (RF-08, RNF-02, RNF-12) | Sin datos | Siguen igual que en el Sprint 2: el modo Auto sigue detrás de `aura.routing.experimental`, el corpus sintético mide los casos etiquetados y las pruebas de credenciales usan un `SecretStorage` simulado. [Auditoría del Sprint 2](TG03-auditoria-calidad-seguridad-sprint2.md#hallazgos-de-calidad-y-seguridad). |

## Evidencia de ejecución

Entorno local en Linux con Node.js 26.3.0 y Vitest 3.2.7, sobre el commit indicado arriba. Se reproducen los conteos de la salida.

```text
$ npm test -- src/account/accountDeletion.integration.test.ts \
    src/account/accountUpdate.integration.test.ts src/history/history.integration.test.ts \
    src/account/secretIncidents.test.ts src/account/incidentsView.test.ts \
    src/account/incidentListing.test.ts src/persistence/incidentQueue.test.ts \
    src/account/accountCommands.test.ts src/chat/conversation.test.ts --reporter=verbose
Test Files  9 passed (9)
     Tests  110 passed (110)

$ cd backend && npx vitest run src/auth/accountDeletion.integration.test.ts \
    src/auth/accountUpdate.integration.test.ts src/incidents/incidents.test.ts \
    src/auth/passwordReset.test.ts src/mail/smtpPasswordResetMailer.test.ts \
    src/server.test.ts db/schema.test.ts --reporter=verbose
Test Files  7 passed (7)
     Tests  131 passed (131)

$ npm run check
Test Files  128 passed (128)
     Tests  1293 passed | 1 skipped (1294)

$ cd backend && npm run check
Test Files  17 passed (17)
     Tests  242 passed (242)

$ npm run test:integration
22 correctas, 0 fallidas (22 en total)
```

Los 69 casos críticos salen de esas 241 pruebas: 18 de HU06-T06, 4 de HU08-T10 (2 por lado), 13 de HU11-T06, 23 de HU04 (9 del backend y 14 de la extensión) y 11 de HU13 (9 del backend y 2 de la extensión). `npm run compile` también terminó correctamente.

El resultado consolidado queda en el [registro de métricas](Logs%20registro%20de%20m%C3%A9tricas-20261127173816.md) para el [cierre de iteración TG04](https://github.com/candeladavila/AURA/issues/171).
